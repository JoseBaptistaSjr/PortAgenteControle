import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { PDFDocument } from 'pdf-lib';
import { fixedClock, WorkDates } from '@portagentecontrole/domain';
import { createClient } from '../src/db/client.js';
import { Repository } from '../src/repository.js';
import { buildServer } from '../src/server.js';
import { buildSeedData } from '../seed/data.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';

/**
 * The API against a real database.
 *
 * Skipped without DATABASE_URL, so `npm test` keeps the promise of phase 1: it
 * runs in seconds with nothing else up. The CI runs this suite with Postgres
 * running, which is where it has to pass.
 */
const connectionString = process.env['DATABASE_URL'];
const withDatabase = describe.skipIf(
  connectionString === undefined || connectionString === '',
);

const OPEN_PERIOD = 'quinzena-2';
const CLOSED_PERIOD = 'quinzena-1';
/** The site every test reads. The seed leaves it unchecked in the open
 * fortnight, which is the state the demonstration is about. */
const SITE = 'obra-1';
const WORKER = 'func-01';
const PENDING_DAY = '2026-08-28';
/** Another site, so the checking test does not disturb the one every other
 * test reads. The seed leaves it unchecked too. */
const SPARE_SITE = 'obra-2';

withDatabase('the API over a seeded database', () => {
  let prisma: PrismaClient;
  let app: FastifyInstance;

  beforeAll(() => {
    prisma = createClient(connectionString ?? '');
    app = buildServer(
      new Repository(prisma),
      fixedClock(WorkDates.workDate('2026-08-26')),
    );
  });

  afterAll(async () => {
    // The write test leaves a row behind, and the seed has to stay what it
    // says it is.
    await prisma.dailyEntry.deleteMany({
      where: { workerId: WORKER, onDay: new Date('2026-08-28T00:00:00.000Z') },
    });
    await prisma.conference.deleteMany({
      where: { periodId: OPEN_PERIOD, siteId: SPARE_SITE },
    });
    // Na ordem das chaves estrangeiras: sem apagar a conferência primeiro, o
    // período não sai, e a execução seguinte encontra o que esta deixou.
    // Prefixo próprio, e não o do seed: `adiantamento-` é o dele, e apagar por
    // esse prefixo levaria as parcelas da demonstração junto — levou, uma vez.
    // O cadastro é do seed, e o teste acima o altera: sem devolver, a
    // demonstração fica com uma diária de R$ 999,00 que ninguém pôs lá.
    const original = buildSeedData().workers.find((each) => each.id === WORKER);
    if (original !== undefined) {
      await prisma.worker.update({
        where: { id: WORKER },
        data: {
          regime: original.regime,
          dailyWageCents: original.dailyWageCents ?? null,
          allowanceCents: original.allowanceCents,
        },
      });
    }

    const doTeste = { startsWith: 'teste-' };
    await prisma.advanceInstalment.deleteMany({
      where: { advanceId: doTeste },
    });
    await prisma.advance.deleteMany({ where: { id: doTeste } });

    const criados = { periodId: { startsWith: 'fechamento-' } };
    await prisma.periodWageBase.deleteMany({ where: criados });
    await prisma.conference.deleteMany({ where: criados });
    await prisma.period.deleteMany({
      where: { id: { startsWith: 'fechamento-' } },
    });
    await app.close();
    await prisma.$disconnect();
  });

  it('answers that it is up, and says what day it thinks it is', async () => {
    const response = await app.inject({ method: 'GET', url: '/saude' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', hoje: '2026-08-26' });
  });

  it('lists the sites with a closed fortnight and an open one', async () => {
    const response = await app.inject({ method: 'GET', url: '/obras' });
    expect(response.statusCode).toBe(200);

    const sites = response.json() as ReadonlyArray<{
      name: string;
      periods: ReadonlyArray<{ status: string }>;
    }>;
    expect(sites).toHaveLength(3);
    for (const site of sites) {
      expect(site.periods.map((period) => period.status).sort()).toEqual([
        'CLOSED',
        'OPEN',
      ]);
    }
  });

  it('tells a day nobody looked at from a day with nothing on it', async () => {
    // The rule the whole project turns on, arriving over HTTP.
    const response = await app.inject({
      method: 'GET',
      url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/apuracao`,
    });
    expect(response.statusCode).toBe(200);

    const body = response.json() as {
      today: string;
      workers: ReadonlyArray<{
        tally: { days: ReadonlyArray<{ day: string; status: string }> };
      }>;
    };
    expect(body.today).toBe('2026-08-26');

    const days = body.workers[0]?.tally.days ?? [];
    const statusOn = (day: string) =>
      days.find((each) => each.day === day)?.status;

    // Nobody has checked this site yet, so no empty day means anything —
    // neither the ones already past nor the ones still ahead.
    expect(statusOn('2026-08-27')).toBe('PENDING');
    expect(statusOn(PENDING_DAY)).toBe('PENDING');
    expect(statusOn('2026-08-17')).toBe('PENDING');
    // The weekend is decided whatever anyone checks.
    expect(statusOn('2026-08-16')).toBe('WEEKEND');
  });

  it('records a day and reads it back tallied', async () => {
    const posted = await app.inject({
      method: 'POST',
      url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/lancamentos`,
      payload: { workerId: WORKER, day: PENDING_DAY, kind: 'HALF_DAY' },
    });
    expect(posted.statusCode).toBe(201);

    const response = await app.inject({
      method: 'GET',
      url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/apuracao`,
    });
    const body = response.json() as {
      workers: ReadonlyArray<{
        id: string;
        tally: {
          days: ReadonlyArray<{
            day: string;
            status: string;
            halfDays: number;
          }>;
        };
      }>;
    };
    const worker = body.workers.find((each) => each.id === WORKER);
    const day = worker?.tally.days.find((each) => each.day === PENDING_DAY);

    // Meia diária é status próprio: paga metade e zera a gratificação.
    expect(day?.status).toBe('HALF_DAY');
    expect(day?.halfDays).toBe(1);
  });

  it('undoes a record, leaving the day with nothing on it again', async () => {
    // Apagar não é esconder: o dia volta a não ter nada registrado, que é um
    // estado com significado próprio, e a tela precisa disso para corrigir
    // lançamento errado.
    await app.inject({
      method: 'POST',
      url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/lancamentos`,
      payload: { workerId: WORKER, day: PENDING_DAY },
    });

    const removed = await app.inject({
      method: 'DELETE',
      url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/lancamentos/${WORKER}/${PENDING_DAY}`,
    });
    expect(removed.statusCode).toBe(200);

    const response = await app.inject({
      method: 'GET',
      url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/apuracao`,
    });
    const body = response.json() as {
      workers: ReadonlyArray<{
        id: string;
        tally: { days: ReadonlyArray<{ day: string; status: string }> };
      }>;
    };
    const day = body.workers
      .find((each) => each.id === WORKER)
      ?.tally.days.find((each) => each.day === PENDING_DAY);
    expect(day?.status).toBe('PENDING');
  });

  it('cria um fechamento com as datas escolhidas, e ele nasce não aberto', async () => {
    // NOT_OPENED deixou de ser estado que nada alcança: é o fechamento que
    // existe e ainda não recebe lançamento.
    const response = await app.inject({
      method: 'POST',
      url: '/periodos',
      payload: { start: '2026-09-01', end: '2026-09-15' },
    });

    expect(response.statusCode).toBe(201);
    const created = response.json() as { id: string; status: string };
    expect(created.status).toBe('NOT_OPENED');

    // E não aceita lançamento antes de ser aberto.
    const lancamento = await app.inject({
      method: 'POST',
      url: `/periodos/${created.id}/obras/${SITE}/lancamentos`,
      payload: { workerId: WORKER, day: '2026-09-01', kind: 'ABSENCE' },
    });
    expect(lancamento.statusCode).toBe(400);
    expect((lancamento.json() as { erro: string }).erro).toMatch(
      /ainda não foi aberto/,
    );

    const aberto = await app.inject({
      method: 'POST',
      url: `/periodos/${created.id}/abertura`,
    });
    expect(aberto.statusCode).toBe(200);
    expect((aberto.json() as { status: string }).status).toBe('OPEN');
  });

  it('abre a apuração de um fechamento criado pela tela antes de conferir', async () => {
    // Lançar vem antes de conferir: a grade precisa abrir num fechamento que
    // acabou de nascer, quando ninguém congelou base nenhuma. O seed congela a
    // base de todo período que escreve, e por isso isto nunca apareceu nele.
    const criado = await app.inject({
      method: 'POST',
      url: '/periodos',
      payload: { start: '2026-11-02', end: '2026-11-13' },
    });
    expect(criado.statusCode).toBe(201);
    const created = criado.json() as { id: string };
    await app.inject({
      method: 'POST',
      url: `/periodos/${created.id}/abertura`,
    });

    const apuracao = await app.inject({
      method: 'GET',
      url: `/periodos/${created.id}/obras/${SITE}/apuracao`,
    });
    expect(apuracao.statusCode).toBe(200);
    const body = apuracao.json() as {
      period: { conferred: boolean };
      workers: ReadonlyArray<{ id: string }>;
    };
    expect(body.period.conferred).toBe(false);
    expect(body.workers.length).toBeGreaterThan(0);

    // O preço é que precisa da base, e a recusa dele continua sendo a da
    // conferência — não a de uma base que ainda não tinha como existir.
    const calculo = await app.inject({
      method: 'GET',
      url: `/periodos/${created.id}/obras/${SITE}/calculo`,
    });
    expect(calculo.statusCode).toBe(400);
    expect((calculo.json() as { erro: string }).erro).toMatch(
      /ainda não foi conferida/,
    );

    // E o caminho inteiro fecha: conferida, a mesma obra tem preço.
    const conferencia = await app.inject({
      method: 'POST',
      url: `/periodos/${created.id}/obras/${SITE}/conferencia`,
    });
    expect(conferencia.statusCode).toBe(200);
    const depois = await app.inject({
      method: 'GET',
      url: `/periodos/${created.id}/obras/${SITE}/calculo`,
    });
    expect(depois.statusCode).toBe(200);
  });

  it('recusa um fechamento que se sobrepõe a outro', async () => {
    // Dois fechamentos sobre o mesmo dia fariam o dia ser apurado — e pago —
    // duas vezes: o lançamento é único por pessoa e dia, então o segundo
    // período leria o dia como vazio, isto é, presença.
    const response = await app.inject({
      method: 'POST',
      url: '/periodos',
      payload: { start: '2026-08-10', end: '2026-08-20' },
    });

    expect(response.statusCode).toBe(400);
    expect((response.json() as { erro: string }).erro).toMatch(
      /um dia pertence a um fechamento só/,
    );
  });

  it('a conferência congela a base a partir do cadastro', async () => {
    // É o que a especificação §4 diz que ela faz, e o que o seed fazia no
    // lugar dela. Depois disto o cadastro pode mudar: a quinzena não muda.
    const criado = await app.inject({
      method: 'POST',
      url: '/periodos',
      payload: { start: '2026-10-01', end: '2026-10-15' },
    });
    // Sem isto, um id ausente viraria `where: { periodId: undefined }`, que no
    // Prisma não filtra nada — e a contagem seguinte mediria o banco inteiro.
    expect(criado.statusCode).toBe(201);
    const created = criado.json() as { id: string };
    await app.inject({
      method: 'POST',
      url: `/periodos/${created.id}/abertura`,
    });

    const antes = await prisma.periodWageBase.count({
      where: { periodId: created.id },
    });
    expect(antes).toBe(0);

    await app.inject({
      method: 'POST',
      url: `/periodos/${created.id}/obras/${SITE}/conferencia`,
    });

    const bases = await prisma.periodWageBase.findMany({
      where: { periodId: created.id },
      include: { worker: true },
    });
    expect(bases.length).toBeGreaterThan(0);
    for (const base of bases) {
      expect(base.regime).toBe(base.worker.regime);
      expect(base.dailyWageCents).toBe(base.worker.dailyWageCents);
    }
    // A diária ausente foi copiada como ausente, e não como zero.
    expect(
      bases.some(
        (each) =>
          each.regime === 'FORA_DO_CALCULO' && each.dailyWageCents === null,
      ),
    ).toBe(true);
  });

  it('checking a site turns its empty days into presence', async () => {
    // The act the whole tally turns on, over HTTP. Before it the grid says
    // nobody looked; after it, the same grid says the ordinary happened.
    const gridOf = async (): Promise<
      ReadonlyArray<{ day: string; status: string }>
    > => {
      const response = await app.inject({
        method: 'GET',
        url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/apuracao`,
      });
      const body = response.json() as {
        workers: ReadonlyArray<{
          tally: { days: ReadonlyArray<{ day: string; status: string }> };
        }>;
      };
      return body.workers[0]?.tally.days ?? [];
    };

    // Um dia sem lançamento, escolhido pela grade e não fixado à mão: o seed
    // muda de valores quando muda de forma, e um dia cravado aqui amarraria
    // este teste ao sorteio.
    const before = await gridOf();
    const empty = before.find((each) => each.status === 'PENDING')?.day;
    expect(empty).toBeDefined();

    const checked = await app.inject({
      method: 'POST',
      url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/conferencia`,
    });
    expect(checked.statusCode).toBe(200);

    const after = await gridOf();
    expect(after.find((each) => each.day === empty)?.status).toBe('WORKED');
  });

  it('refuses to check the same site twice', async () => {
    // Checking again would move the instant and claim something happened
    // that did not. The first one already ran, in the test above.
    const response = await app.inject({
      method: 'POST',
      url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/conferencia`,
    });

    expect(response.statusCode).toBe(400);
    expect((response.json() as { erro: string }).erro).toMatch(
      /já foi conferida/,
    );
  });

  it('refuses to close while any site is still unchecked, and names them', () => {
    // Closing before checking settles a grid nobody read — and that grid pays.
    // The period is the company's, so every site has to have been read.
    return app
      .inject({ method: 'POST', url: `/periodos/${OPEN_PERIOD}/fechamento` })
      .then((response) => {
        expect(response.statusCode).toBe(400);
        const message = (response.json() as { erro: string }).erro;
        expect(message).toMatch(/Confira todas as obras antes de fechar/);
        // Naming them is the difference between a refusal and a dead end.
        expect(message).toContain('Obra Rua Inventada');
      });
  });

  it('abona uma falta, e o abono não muda mais nada', async () => {
    const dayOff = '2026-08-24';
    const grid = async (): Promise<{
      status: string | undefined;
      waived: boolean | undefined;
      absent: number;
      waivedDays: number;
    }> => {
      const response = await app.inject({
        method: 'GET',
        url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/apuracao`,
      });
      const body = response.json() as {
        workers: ReadonlyArray<{
          id: string;
          tally: {
            absentDays: number;
            waivedDays: number;
            days: ReadonlyArray<{
              day: string;
              status: string;
              waived: boolean;
            }>;
          };
        }>;
      };
      const worker = body.workers[0];
      const cell = worker?.tally.days.find((each) => each.day === dayOff);
      return {
        status: cell?.status,
        waived: cell?.waived,
        absent: worker?.tally.absentDays ?? -1,
        waivedDays: worker?.tally.waivedDays ?? -1,
      };
    };

    const worker = (
      (
        await app.inject({
          method: 'GET',
          url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/apuracao`,
        })
      ).json() as { workers: ReadonlyArray<{ id: string }> }
    ).workers[0]?.id;

    // O seed já traz faltas abonadas, então o que se mede é a diferença.
    const before = await grid();
    expect(before.status).not.toBe('ABSENT');

    const recorded = await app.inject({
      method: 'POST',
      url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/lancamentos`,
      payload: { workerId: worker, day: dayOff, kind: 'ABSENCE', waived: true },
    });
    expect(recorded.statusCode).toBe(201);

    const after = await grid();
    // Continua sendo falta, e continua contando como falta.
    expect(after.status).toBe('ABSENT');
    expect(after.waived).toBe(true);
    expect(after.absent).toBe(before.absent + 1);
    expect(after.waivedDays).toBe(before.waivedDays + 1);

    await app.inject({
      method: 'DELETE',
      url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/lancamentos/${worker ?? ''}/${dayOff}`,
    });
  });

  it('recusa abonar o que não é falta', async () => {
    // Atestado e dia trabalhado não zeram a gratificação, então não há o que
    // abonar — guardar a marca seria guardar um estado que ninguém lê.
    const response = await app.inject({
      method: 'POST',
      url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/lancamentos`,
      payload: {
        workerId: WORKER,
        day: PENDING_DAY,
        kind: 'SICK_NOTE',
        waived: true,
      },
    });

    expect(response.statusCode).toBe(400);
    expect((response.json() as { erro: string }).erro).toMatch(
      /Só se abona falta/,
    );
  });

  it('calculates the closed fortnight, cents and all', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/calculo`,
    });
    expect(response.statusCode).toBe(200);

    const body = response.json() as {
      workers: ReadonlyArray<{
        name: string;
        breakdown: {
          gross: { formatted: string };
          toReceive: { cents: number };
          advance: { formatted: string };
          advanceBalance: { formatted: string };
        };
      }>;
    };
    const worker = body.workers.find((each) => each.name === 'Alfa Fulano');
    expect(worker?.breakdown.gross.formatted).toBe('R$ 1.711,50');
    expect(worker?.breakdown.toReceive.cents).toBe(141150);
    // Uma parcela do adiantamento cobrada aqui, e o saldo derivado viajando
    // junto: o que ainda falta não é coluna em lugar nenhum.
    expect(worker?.breakdown.advance.formatted).toBe('R$ 300,00');
    expect(worker?.breakdown.advanceBalance.formatted).toBe('R$ 300,00');
  });

  it('hands over a receipt with the amount written out', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/funcionarios/${WORKER}/recibo`,
    });
    expect(response.statusCode).toBe(200);

    const body = response.json() as { totalInWords: string; text: string };
    expect(body.totalInWords).toBe(
      'mil quatrocentos e onze reais e cinquenta centavos',
    );
    expect(body.text).toContain('Assinatura:');
    expect(body.text).toContain('Não substitui folha de pagamento');
  });

  it('marca quem está fora do cálculo, e não o omite', async () => {
    // A regra em letras miúdas da especificação: sumir com alguém seria o
    // sistema esquecendo uma pessoa.
    const response = await app.inject({
      method: 'GET',
      url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/calculo`,
    });
    const body = response.json() as {
      workers: ReadonlyArray<{
        id: string;
        regime: string;
        breakdown: { outOfCalculation: boolean; toReceive: { cents: number } };
      }>;
    };

    const fora = body.workers.filter(
      (each) => each.regime === 'FORA_DO_CALCULO',
    );
    expect(fora.length).toBeGreaterThan(0);
    for (const each of fora) {
      expect(each.breakdown.outOfCalculation).toBe(true);
      expect(each.breakdown.toReceive.cents).toBe(0);
    }

    // E os outros continuam calculados normalmente.
    expect(
      body.workers.filter((each) => each.regime !== 'FORA_DO_CALCULO').length,
    ).toBeGreaterThan(0);
  });

  it('recusa o recibo de quem está fora do cálculo', async () => {
    const calculo = await app.inject({
      method: 'GET',
      url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/calculo`,
    });
    const fora = (
      calculo.json() as {
        workers: ReadonlyArray<{ id: string; regime: string }>;
      }
    ).workers.find((each) => each.regime === 'FORA_DO_CALCULO');

    const response = await app.inject({
      method: 'GET',
      url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/funcionarios/${fora?.id ?? ''}/recibo`,
    });

    expect(response.statusCode).toBe(400);
    expect((response.json() as { erro: string }).erro).toMatch(
      /fora do cálculo neste período/,
    );
  });

  it('muda o cadastro sem mover a quinzena já conferida', async () => {
    // É o motivo inteiro de a base ser congelada, afirmado ponta a ponta.
    const congelado = async (): Promise<string> => {
      const response = await app.inject({
        method: 'GET',
        url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/calculo`,
      });
      const worker = (
        response.json() as {
          workers: ReadonlyArray<{
            id: string;
            breakdown: { toReceive: { formatted: string } };
          }>;
        }
      ).workers.find((each) => each.id === WORKER);
      return worker?.breakdown.toReceive.formatted ?? '';
    };

    const antes = await congelado();
    expect(antes).not.toBe('');

    const alterado = await app.inject({
      method: 'PATCH',
      url: `/funcionarios/${WORKER}`,
      payload: {
        regime: 'PROPRIO',
        dailyWageCents: 99900,
        allowanceCents: 0,
      },
    });
    expect(alterado.statusCode).toBe(200);

    // O cadastro mudou; a quinzena conferida não.
    expect(await congelado()).toBe(antes);

    const cadastro = (
      await app.inject({ method: 'GET', url: `/obras/${SITE}/funcionarios` })
    ).json() as ReadonlyArray<{
      id: string;
      dailyWage: { formatted: string } | null;
    }>;
    expect(
      cadastro.find((each) => each.id === WORKER)?.dailyWage?.formatted,
    ).toBe('R$ 999,00');
  });

  it('recusa deixar sem diária quem entra no cálculo', async () => {
    // Sem diária a quinzena não fecha, e é melhor recusar aqui — onde dá para
    // corrigir — do que no fechamento.
    const response = await app.inject({
      method: 'PATCH',
      url: `/funcionarios/${WORKER}`,
      payload: { regime: 'PROPRIO', dailyWageCents: null },
    });

    expect(response.statusCode).toBe(400);
    expect((response.json() as { erro: string }).erro).toMatch(
      /precisa de valor de diária/,
    );
  });

  it('registra adiantamento, cobra parcela e descobra', async () => {
    const registrado = await app.inject({
      method: 'POST',
      url: `/funcionarios/${WORKER}/adiantamentos`,
      payload: { id: 'teste-adiantamento', totalCents: 90000 },
    });
    expect(registrado.statusCode).toBe(201);

    const saldoDe = async (): Promise<{ now: string; balance: string }> => {
      const response = await app.inject({
        method: 'GET',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/adiantamentos`,
      });
      const found = (
        response.json() as ReadonlyArray<{
          id: string;
          now: { formatted: string };
          balance: { formatted: string };
        }>
      ).find((each) => each.id === 'teste-adiantamento');
      return {
        now: found?.now.formatted ?? '',
        balance: found?.balance.formatted ?? '',
      };
    };

    // Registrado e não cobrado: dever não é ser descontado.
    expect(await saldoDe()).toEqual({
      now: 'R$ 0,00',
      balance: 'R$ 900,00',
    });

    await app.inject({
      method: 'POST',
      url: `/periodos/${OPEN_PERIOD}/adiantamentos/teste-adiantamento/parcela`,
      payload: { amountCents: 30000 },
    });
    expect(await saldoDe()).toEqual({
      now: 'R$ 300,00',
      balance: 'R$ 600,00',
    });

    // Descobrar devolve o fechamento ao estado de não descontar nada.
    await app.inject({
      method: 'DELETE',
      url: `/periodos/${OPEN_PERIOD}/adiantamentos/teste-adiantamento/parcela`,
    });
    expect(await saldoDe()).toEqual({
      now: 'R$ 0,00',
      balance: 'R$ 900,00',
    });
  });

  it('recusa cobrar mais do que foi adiantado', async () => {
    // A recusa vem do domínio, sobre o quadro inteiro do adiantamento — e não
    // desta parcela isolada, que sozinha caberia.
    await app.inject({
      method: 'POST',
      url: `/funcionarios/${WORKER}/adiantamentos`,
      payload: { id: 'teste-limite', totalCents: 50000 },
    });

    const response = await app.inject({
      method: 'POST',
      url: `/periodos/${OPEN_PERIOD}/adiantamentos/teste-limite/parcela`,
      payload: { amountCents: 60000 },
    });

    expect(response.statusCode).toBe(400);
    expect((response.json() as { erro: string }).erro).toMatch(
      /não se cobra mais do que foi adiantado/,
    );
  });

  it('hands over one PDF per site, with a page per person', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/recibos.pdf`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toContain('inline');
    expect(response.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');

    // Uma folha por pessoa **com recibo a assinar**: quem está fora do cálculo
    // não tem, e por isso não entra no maço — continua aparecendo na apuração,
    // que é onde o sistema não esquece ninguém.
    const workers = {
      workers: (
        (
          await app.inject({
            method: 'GET',
            url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/calculo`,
          })
        ).json() as {
          workers: ReadonlyArray<{
            breakdown: { outOfCalculation: boolean };
          }>;
        }
      ).workers.filter((each) => !each.breakdown.outOfCalculation),
    };
    const document = await PDFDocument.load(response.rawPayload);
    expect(document.getPageCount()).toBe(workers.workers.length);
  });

  it('hands over a single receipt as its own file', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/funcionarios/${WORKER}/recibo.pdf`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-disposition']).toContain(
      `recibo-${WORKER}.pdf`,
    );
    const document = await PDFDocument.load(response.rawPayload);
    expect(document.getPageCount()).toBe(1);
  });

  describe('what it refuses, in Portuguese and without a stack trace', () => {
    it('refuses a receipt from a period still open', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/funcionarios/${WORKER}/recibo`,
      });
      expect(response.statusCode).toBe(400);
      // A quinzena aberta do seed também não foi conferida, e é isso que
      // falta primeiro: sem conferência a base não está congelada.
      expect((response.json() as { erro: string }).erro).toMatch(
        /ainda não foi conferida neste período/,
      );
    });

    it('refuses a record on a closed period', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/lancamentos`,
        payload: { workerId: WORKER, day: '2026-08-03' },
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /quinzena já apurada/,
      );
    });

    it('refuses a day outside the period', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/lancamentos`,
        payload: { workerId: WORKER, day: '2026-09-05' },
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /fora do período/,
      );
    });

    it('refuses to undo a record on a closed period', async () => {
      const response = await app.inject({
        method: 'DELETE',
        url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/lancamentos/${WORKER}/2026-08-03`,
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /quinzena já apurada/,
      );
    });

    it('refuses a PDF from a period still open', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/recibos.pdf`,
      });
      expect(response.statusCode).toBe(400);
      // A quinzena aberta do seed também não foi conferida, e é isso que
      // falta primeiro: sem conferência a base não está congelada.
      expect((response.json() as { erro: string }).erro).toMatch(
        /ainda não foi conferida neste período/,
      );
    });

    it('refuses to close what is not open', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/periodos/${CLOSED_PERIOD}/fechamento`,
      });
      expect(response.statusCode).toBe(400);
    });

    it('answers a route that does not exist without pretending', async () => {
      const response = await app.inject({ method: 'GET', url: '/nada' });
      expect(response.statusCode).toBe(404);
      expect((response.json() as { erro: string }).erro).toMatch(/não existe/);
    });
  });
});
