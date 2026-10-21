import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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
/** The site every test reads. */
const SITE = 'obra-1';
const WORKER = 'func-01';
const PENDING_DAY = '2026-08-28';
/** Another site, so a test that writes does not disturb the one every other
 * test reads. */
const SPARE_SITE = 'obra-2';

/** Os adiantamentos que os testes registram, para o `afterAll` apagá-los. */
const adiantamentosDoTeste: string[] = [];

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

  // Uma corrida de verdade, e não de sorte: dois pedidos ao mesmo tempo só
  // passam juntos pela conferência se o relógio ajudar — rodado sozinho, o
  // teste do "aberto e arquivado" passava contra o código com o defeito. A
  // barreira faz a leitura de cada pedido esperar até todos terem lido: os
  // pedidos passam juntos pela conferência, sempre, e só a gravação decide.
  const comBarreira = (pedidos: number): FastifyInstance => {
    const repository = new Repository(prisma);
    const ler = repository.period.bind(repository);
    let leram = 0;
    let solta: () => void = () => undefined;
    const todos = new Promise<void>((resolve) => {
      solta = resolve;
    });
    vi.spyOn(repository, 'period').mockImplementation(async (id) => {
      const lido = await ler(id);
      leram += 1;
      if (leram >= pedidos) solta();
      await todos;
      return lido;
    });
    return buildServer(
      repository,
      fixedClock(WorkDates.workDate('2026-08-26')),
    );
  };

  afterAll(async () => {
    // O seed não tem histórico nenhum: as linhas que os testes escreveram
    // saem, para a demonstração não mostrar alterações que ninguém fez nela.
    await prisma.historyEntry.deleteMany();
    // The write test leaves a row behind, and the seed has to stay what it
    // says it is.
    await prisma.dailyEntry.deleteMany({
      where: { workerId: WORKER, onDay: new Date('2026-08-28T00:00:00.000Z') },
    });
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
    // Os adiantamentos que os testes registram: por id, um a um. O id vem da
    // API — não se escolhe mais de fora —, e o prefixo dele é o mesmo do seed,
    // então apagar por prefixo levaria a demonstração junto. Levou, uma vez.
    await prisma.advanceInstalment.deleteMany({
      where: { advanceId: { in: [...adiantamentosDoTeste] } },
    });
    await prisma.advance.deleteMany({
      where: { id: { in: [...adiantamentosDoTeste] } },
    });

    const criados = { periodId: { startsWith: 'fechamento-' } };
    // Na ordem das chaves estrangeiras: sem apagar lançamentos e bases
    // primeiro, o período não sai, e a execução seguinte encontra o que esta
    // deixou.
    await prisma.dailyEntry.deleteMany({ where: criados });
    await prisma.periodWageBase.deleteMany({ where: criados });
    await prisma.period.deleteMany({
      where: { id: { startsWith: 'fechamento-' } },
    });
    // Quem os testes cadastram, e só eles: o prefixo é do teste. As bases deles
    // eram todas de fechamentos criados aqui, e já saíram acima.
    await prisma.employment.deleteMany({ where: { workerId: doTeste } });
    await prisma.worker.deleteMany({ where: { id: doTeste } });
    // As obras que os testes cadastram, e só elas.
    await prisma.site.deleteMany({
      where: { id: { startsWith: 'obra-teste-' } },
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

  it('reads a past empty day as presence, and leaves the days ahead pending', async () => {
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

    // Aberta, a quinzena já mostra presença em todo dia útil que passou — é a
    // prévia. Ninguém precisa declarar a obra conferida antes.
    const past = days.filter(
      (each) => each.day <= body.today && each.status !== 'WEEKEND',
    );
    expect(past.length).toBeGreaterThan(0);
    expect(past.some((each) => each.status === 'PENDING')).toBe(false);
    expect(past.some((each) => each.status === 'WORKED')).toBe(true);
    // Ninguém olha amanhã.
    expect(statusOn('2026-08-27')).toBe('PENDING');
    expect(statusOn(PENDING_DAY)).toBe('PENDING');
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
      payload: {},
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
      payload: {},
    });
    expect(aberto.statusCode).toBe(200);
    expect((aberto.json() as { status: string }).status).toBe('OPEN');
  });

  it('abre a apuração e calcula a prévia de um fechamento recém-criado', async () => {
    // Lançar vem durante a quinzena, e revisar vem no fim: a grade e a conta
    // precisam abrir num fechamento que acabou de nascer, sem base congelada
    // nenhuma — a prévia lê o cadastro.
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
      payload: {},
    });

    const apuracao = await app.inject({
      method: 'GET',
      url: `/periodos/${created.id}/obras/${SITE}/apuracao`,
    });
    expect(apuracao.statusCode).toBe(200);
    expect(
      (apuracao.json() as { workers: ReadonlyArray<{ id: string }> }).workers
        .length,
    ).toBeGreaterThan(0);

    const calculo = await app.inject({
      method: 'GET',
      url: `/periodos/${created.id}/obras/${SITE}/calculo`,
    });
    expect(calculo.statusCode).toBe(200);
    expect(
      (calculo.json() as { period: { provisional: boolean } }).period
        .provisional,
    ).toBe(true);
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

  it('o fechamento congela a base, e reabrir mantém a diária da época', async () => {
    // Uma quinzena já terminada, para poder fechar: o "hoje" dos testes é
    // 26/08, e fechar antes do último dia é recusado.
    const criado = await app.inject({
      method: 'POST',
      url: '/periodos',
      payload: { start: '2026-07-01', end: '2026-07-15' },
    });
    // Sem isto, um id ausente viraria `where: { periodId: undefined }`, que no
    // Prisma não filtra nada — e a contagem seguinte mediria o banco inteiro.
    expect(criado.statusCode).toBe(201);
    const created = criado.json() as { id: string };
    await app.inject({
      method: 'POST',
      url: `/periodos/${created.id}/abertura`,
      payload: {},
    });
    expect(
      await prisma.periodWageBase.count({ where: { periodId: created.id } }),
    ).toBe(0);

    const fechado = await app.inject({
      method: 'POST',
      url: `/periodos/${created.id}/fechamento`,
      payload: {},
    });
    expect(fechado.statusCode).toBe(200);

    const bases = await prisma.periodWageBase.findMany({
      where: { periodId: created.id },
      include: { worker: true },
    });
    // Só quem tinha vínculo em algum dia de julho: quem entrou depois não tem o
    // que congelar ali.
    expect(bases.length).toBe(
      await prisma.worker.count({
        where: {
          employments: {
            some: {
              startsOn: { lte: new Date('2026-07-15T00:00:00.000Z') },
              OR: [
                { endsOn: null },
                { endsOn: { gte: new Date('2026-07-01T00:00:00.000Z') } },
              ],
            },
          },
        },
      }),
    );
    expect(bases.length).toBeLessThan(await prisma.worker.count());
    for (const base of bases) {
      expect(base.regime).toBe(base.worker.regime);
      expect(base.dailyWageCents).toBe(base.worker.dailyWageCents);
      // O vínculo vai junto: ele decide se o dia abonado é pago.
      expect(base.bond).toBe(base.worker.bond);
    }
    // A diária ausente foi copiada como ausente, e não como zero.
    expect(
      bases.some(
        (each) =>
          each.regime === 'FORA_DO_CALCULO' && each.dailyWageCents === null,
      ),
    ).toBe(true);

    const diariaDe = async (): Promise<string | undefined> =>
      (
        (
          await app.inject({
            method: 'GET',
            url: `/periodos/${created.id}/obras/${SITE}/calculo`,
          })
        ).json() as {
          workers: ReadonlyArray<{
            id: string;
            dailyWage: { formatted: string } | null;
          }>;
        }
      ).workers.find((each) => each.id === WORKER)?.dailyWage?.formatted;
    const daEpoca = await diariaDe();
    expect(daEpoca).toBeDefined();

    // Um aumento depois do fechamento, e a quinzena reaberta para corrigir:
    // a diária dela continua a da época.
    await app.inject({
      method: 'PATCH',
      url: `/funcionarios/${WORKER}`,
      payload: { regime: 'PROPRIO', dailyWageCents: 99900, allowanceCents: 0 },
    });
    const reaberto = await app.inject({
      method: 'POST',
      url: `/periodos/${created.id}/reabertura`,
      payload: {},
    });
    expect(reaberto.statusCode).toBe(200);
    expect(await diariaDe()).toBe(daEpoca);

    // Fechar de novo não recopia quem já tinha base.
    await app.inject({
      method: 'POST',
      url: `/periodos/${created.id}/fechamento`,
      payload: {},
    });
    expect(await diariaDe()).toBe(daEpoca);
    expect(
      await prisma.periodWageBase.count({ where: { periodId: created.id } }),
    ).toBe(bases.length);
  });

  it('fechar três vezes ao mesmo tempo fecha uma vez, e os outros ouvem por quê', async () => {
    // Dois cliques no botão, ou a mesma quinzena aberta em duas abas. Os
    // pedidos liam a quinzena ainda aberta ao mesmo tempo, e o segundo batia
    // na chave da base que o primeiro acabara de congelar: 500 na tela, e
    // "erro interno" como explicação.
    const criado = await app.inject({
      method: 'POST',
      url: '/periodos',
      payload: { start: '2026-05-01', end: '2026-05-15' },
    });
    expect(criado.statusCode).toBe(201);
    const { id } = criado.json() as { id: string };
    await app.inject({
      method: 'POST',
      url: `/periodos/${id}/abertura`,
      payload: {},
    });

    const juntos = comBarreira(3);
    const fechar = () =>
      juntos.inject({
        method: 'POST',
        url: `/periodos/${id}/fechamento`,
        payload: {},
      });
    const respostas = await Promise.all([fechar(), fechar(), fechar()]);
    await juntos.close();

    expect(respostas.map((each) => each.statusCode).sort()).toEqual([
      200, 400, 400,
    ]);
    for (const recusa of respostas.filter((each) => each.statusCode === 400)) {
      expect((recusa.json() as { erro: string }).erro).toMatch(
        /acabou de ser fechada|não está em apuração/,
      );
    }

    // O histórico diz o que aconteceu: fechou uma vez. Três linhas de
    // "fechou" para um fechamento só seria o histórico mentindo.
    expect(
      await prisma.historyEntry.count({
        where: {
          action: 'POST /periodos/:periodId/fechamento',
          params: { path: ['periodId'], equals: id },
        },
      }),
    ).toBe(1);

    // E a base congelou uma vez para cada pessoa que tinha vínculo em maio.
    expect(await prisma.periodWageBase.count({ where: { periodId: id } })).toBe(
      await prisma.worker.count({
        where: {
          employments: {
            some: {
              startsOn: { lte: new Date('2026-05-15T00:00:00.000Z') },
              OR: [
                { endsOn: null },
                { endsOn: { gte: new Date('2026-05-01T00:00:00.000Z') } },
              ],
            },
          },
        },
      }),
    );
  });

  describe('os outros gestos da quinzena, com dois cliques', () => {
    // O mesmo "confere, depois age" do fechamento: a rota confere o estado, e o
    // repositório grava depois. Dois pedidos ao mesmo tempo passavam os dois
    // pela conferência.

    const quinzena = async (
      start: string,
      end: string,
      estado: 'NOT_OPENED' | 'CLOSED',
    ): Promise<string> => {
      const criado = await app.inject({
        method: 'POST',
        url: '/periodos',
        payload: { start, end },
      });
      expect(criado.statusCode).toBe(201);
      const { id } = criado.json() as { id: string };
      if (estado === 'CLOSED') {
        for (const gesto of ['abertura', 'fechamento']) {
          const r = await app.inject({
            method: 'POST',
            url: `/periodos/${id}/${gesto}`,
            payload: {},
          });
          expect(r.statusCode).toBe(200);
        }
      }
      return id;
    };
    const tres = async (id: string, gesto: string) => {
      const juntos = comBarreira(3);
      const respostas = await Promise.all(
        [1, 2, 3].map(() =>
          juntos.inject({
            method: 'POST',
            url: `/periodos/${id}/${gesto}`,
            payload: {},
          }),
        ),
      );
      await juntos.close();
      return respostas;
    };
    const linhasDe = (id: string, gesto: string) =>
      prisma.historyEntry.count({
        where: {
          action: `POST /periodos/:periodId/${gesto}`,
          params: { path: ['periodId'], equals: id },
        },
      });

    it.each([
      ['abertura', '2026-04-01', '2026-04-15', 'NOT_OPENED'],
      ['reabertura', '2026-04-16', '2026-04-30', 'CLOSED'],
      ['arquivamento', '2026-03-01', '2026-03-15', 'CLOSED'],
    ] as const)(
      '%s três vezes ao mesmo tempo acontece uma vez',
      async (gesto, start, end, estado) => {
        const id = await quinzena(start, end, estado);
        const respostas = await tres(id, gesto);

        expect(respostas.map((each) => each.statusCode).sort()).toEqual([
          200, 400, 400,
        ]);
        expect(await linhasDe(id, gesto)).toBe(1);
      },
    );

    it('desarquivar três vezes ao mesmo tempo acontece uma vez', async () => {
      const id = await quinzena('2026-03-16', '2026-03-31', 'CLOSED');
      await app.inject({
        method: 'POST',
        url: `/periodos/${id}/arquivamento`,
        payload: {},
      });
      const respostas = await tres(id, 'desarquivamento');

      expect(respostas.map((each) => each.statusCode).sort()).toEqual([
        200, 400, 400,
      ]);
      expect(await linhasDe(id, 'desarquivamento')).toBe(1);
    });

    it('arquivar e reabrir ao mesmo tempo nunca deixam a quinzena aberta e arquivada', async () => {
      // "Aberta e fora da vista": o estado que ninguém encontraria, e que a
      // recusa de reabrir o arquivado existe para impedir.
      const id = await quinzena('2026-02-01', '2026-02-15', 'CLOSED');
      const juntos = comBarreira(2);
      const [arquivar, reabrir] = await Promise.all([
        juntos.inject({
          method: 'POST',
          url: `/periodos/${id}/arquivamento`,
          payload: {},
        }),
        juntos.inject({
          method: 'POST',
          url: `/periodos/${id}/reabertura`,
          payload: {},
        }),
      ]);
      await juntos.close();

      expect([arquivar?.statusCode, reabrir?.statusCode].sort()).toEqual([
        200, 400,
      ]);
      const final = await prisma.period.findUniqueOrThrow({ where: { id } });
      expect(final.status === 'OPEN' && final.archivedOn !== null).toBe(false);
    });
  });

  it('o resumo da obra bate com os dois relatórios, obra por obra', async () => {
    // O topo da apuração não soma nada: lê as mesmas seções que os papéis
    // imprimem. Se um dia divergirem, é aqui que aparece.
    const fechamento = (
      await app.inject({
        method: 'GET',
        url: `/periodos/${OPEN_PERIOD}/relatorio-fechamento`,
      })
    ).json() as {
      sections: ReadonlyArray<{
        siteName: string;
        totals: Record<string, number>;
        lines: ReadonlyArray<{ attention: readonly string[] }>;
      }>;
    };
    const sites = (
      await app.inject({ method: 'GET', url: '/obras' })
    ).json() as ReadonlyArray<{ id: string; name: string }>;

    for (const site of sites) {
      const section = fechamento.sections.find(
        (each) => each.siteName === site.name,
      );
      if (section === undefined) continue;
      const remuneracao = (
        await app.inject({
          method: 'GET',
          url: `/periodos/${OPEN_PERIOD}/relatorio-remuneracao?obra=${site.id}`,
        })
      ).json() as {
        sections: ReadonlyArray<{
          totals: { people: number; toReceive: { cents: number } };
        }>;
      };
      const resumo = (
        await app.inject({
          method: 'GET',
          url: `/periodos/${OPEN_PERIOD}/obras/${site.id}/resumo`,
        })
      ).json() as Record<string, unknown> & { toReceive: { cents: number } };

      expect(resumo, site.id).toMatchObject({
        absentDays: section.totals['absentDays'],
        waivedDays: section.totals['waivedDays'],
        sickNoteDays: section.totals['sickNoteDays'],
        partialDays: section.totals['partialDays'],
        bonusForfeited: section.lines.filter((line) =>
          line.attention.includes('GRATIFICACAO_PERDIDA'),
        ).length,
        people: remuneracao.sections[0]?.totals.people,
      });
      expect(resumo.toReceive.cents, site.id).toBe(
        remuneracao.sections[0]?.totals.toReceive.cents,
      );
    }
  });

  it('o painel mostra a quinzena aberta mais antiga, e bate com os dois relatórios', async () => {
    // Outros testes abrem quinzenas próprias: a escolha se confere contra o
    // que estiver aberto agora, e não contra o seed.
    const get = async (url: string): Promise<Record<string, unknown>> =>
      (await app.inject({ method: 'GET', url })).json() as Record<
        string,
        unknown
      >;
    const open = (
      (await app.inject({ method: 'GET', url: '/periodos' })).json() as Array<{
        id: string;
        status: string;
      }>
    ).filter((each) => each.status === 'OPEN');
    const painel = await get('/painel');
    const chosen = (painel['period'] as { id: string }).id;
    expect(chosen).toBe(open[0]?.id);
    expect(painel['alsoOpen']).toBe(open.length - 1);

    // A mesma conta, lida de três lugares.
    const fechamento = await get(`/periodos/${chosen}/relatorio-fechamento`);
    const remuneracao = await get(`/periodos/${chosen}/relatorio-remuneracao`);
    expect(painel['people']).toBe(
      (fechamento['totals'] as { people: number }).people,
    );
    expect(painel['toReceive']).toEqual(
      (remuneracao['totals'] as { toReceive: unknown }).toReceive,
    );
  });

  it('na quinzena do seed, o painel diz os dias úteis e agrupa a atenção', async () => {
    // Um servidor que só enxerga a quinzena aberta do seed.
    const repository = new Repository(prisma);
    const all = repository.periods.bind(repository);
    vi.spyOn(repository, 'periods').mockImplementation(async () =>
      (await all()).filter(
        (each) => each.period.status !== 'OPEN' || each.id === OPEN_PERIOD,
      ),
    );
    const seedOnly = buildServer(
      repository,
      fixedClock(WorkDates.workDate('2026-08-26')),
    );
    const painel = (
      await seedOnly.inject({ method: 'GET', url: '/painel' })
    ).json() as Record<string, unknown>;

    expect(painel).toMatchObject({
      period: {
        id: OPEN_PERIOD,
        title: '16 a 31 de agosto',
        dates: '16/08/2026 a 31/08/2026',
      },
      alsoOpen: 0,
      // 26/08 é o 8º dos 11 dias úteis; faltam 27, 28 e 31.
      workdays: 11,
      workdaysPassed: 8,
      workdaysLeft: 3,
      closableFrom: '31/08/2026',
      closableNow: false,
    });
    const attention = painel['attention'] as ReadonlyArray<{
      reason: string;
      label: string;
      count: number;
      names: string;
    }>;
    expect(attention[0]).toEqual({
      reason: 'GRATIFICACAO_PERDIDA',
      label: 'Gratificação perdida',
      count: 3,
      names: 'Foxtrote Beltrano, Lima Fulano e mais 1',
    });
    expect(attention.find((each) => each.reason === 'ENTROU_NO_MEIO')).toEqual({
      reason: 'ENTROU_NO_MEIO',
      label: 'Entrou no meio da quinzena',
      count: 1,
      names: 'Quilo Fulano',
    });

    // Um cartão por obra ativa, com os números do topo da apuração dela.
    const active = (
      (
        await seedOnly.inject({ method: 'GET', url: '/obras' })
      ).json() as Array<{
        id: string;
        active: boolean;
      }>
    ).filter((each) => each.active);
    const cards = painel['sites'] as ReadonlyArray<{
      siteId: string;
      people: number;
      absentDays: number;
      sickNoteDays: number;
      toReceive: unknown;
      daily: ReadonlyArray<{
        formatted: string;
        halfDays: number;
        weekend: boolean;
        pending: boolean;
        today: boolean;
      }>;
    }>;
    expect(cards.map((each) => each.siteId).sort()).toEqual(
      active.map((each) => each.id).sort(),
    );
    for (const card of cards) {
      const resumo = (
        await seedOnly.inject({
          method: 'GET',
          url: `/periodos/${OPEN_PERIOD}/obras/${card.siteId}/resumo`,
        })
      ).json() as Record<string, unknown>;
      expect(card).toMatchObject({
        people: resumo['people'],
        absentDays: resumo['absentDays'],
        sickNoteDays: resumo['sickNoteDays'],
        toReceive: resumo['toReceive'],
      });
    }
    // Os dezesseis dias, hoje marcado, e o que vem depois ainda por vir.
    const daily = cards[0]?.daily ?? [];
    expect(daily).toHaveLength(16);
    expect(
      daily.filter((each) => each.today).map((each) => each.formatted),
    ).toEqual(['26/08']);
    expect(daily.find((each) => each.formatted === '27/08')?.pending).toBe(
      true,
    );
    expect(daily.find((each) => each.formatted === '22/08')?.weekend).toBe(
      true,
    );
  });

  it('o cálculo explica a conta de cada um em frases, para a ficha da pessoa', async () => {
    const explain = async (site: string): Promise<Map<string, unknown>> =>
      new Map(
        (
          (
            await app.inject({
              method: 'GET',
              url: `/periodos/${OPEN_PERIOD}/obras/${site}/calculo`,
            })
          ).json() as {
            workers: ReadonlyArray<{ name: string; explanation: unknown }>;
          }
        ).workers.map((each) => [each.name, each.explanation] as const),
      );
    const obra3 = await explain('obra-3');
    const obra1 = await explain(SITE);

    // 7,5 × R$ 164,35 = R$ 1.232,625: o meio centavo sobe, e a ficha diz.
    expect(obra3.get('Charlie Fulano')).toEqual({
      wages: '7,5 × R$ 164,35 — 5,5 trabalhadas + 2 de atestado',
      rounding:
        'A conta dá R$ 1.232,625. Meio centavo arredonda para cima — ADR 0002.',
      bonus: 'Sem gratificação no regime',
      bonusLost: false,
    });
    expect(obra3.get('Lima Fulano')).toMatchObject({
      rounding: null,
      bonus: 'Perdida — falta em ter, 25/08',
      bonusLost: true,
    });
    expect(obra1.get('Golfe Sicrano')).toMatchObject({
      bonus: '6 × R$ 30,00 — dias inteiros trabalhados',
      bonusLost: false,
    });
    // Fora do cálculo não tem conta a explicar.
    expect(obra3.get('Índia Sicrano')).toBeNull();
  });

  it('o resumo diz quem pede atenção, e o dia que custou a gratificação', async () => {
    const resumo = (
      await app.inject({
        method: 'GET',
        url: `/periodos/${OPEN_PERIOD}/obras/obra-3/resumo`,
      })
    ).json() as {
      attention: ReadonlyArray<{
        workerName: string;
        text: string;
        bonusLost: boolean;
      }>;
    };
    expect(resumo.attention).toEqual(
      expect.arrayContaining([
        {
          workerName: 'Lima Fulano',
          text: 'Gratificação perdida — falta em 25/08',
          bonusLost: true,
        },
        {
          workerName: 'Foxtrote Beltrano',
          text: 'Gratificação perdida — meia diária em 18/08',
          bonusLost: true,
        },
        {
          workerName: 'Índia Sicrano',
          text: 'Fora do cálculo · adiantamento em aberto',
          bonusLost: false,
        },
      ]),
    );
  });

  it('o resumo diz quanto falta para fechar, na medida da recusa', async () => {
    const resumo = (
      await app.inject({
        method: 'GET',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/resumo`,
      })
    ).json() as Record<string, unknown>;
    // Hoje é 26/08: faltam 27, 28 e 31.
    expect(resumo).toMatchObject({
      workdaysLeft: 3,
      closableFrom: '31/08/2026',
      closableNow: false,
    });
  });

  it('recusa fechar antes do último dia, e diz quantos faltam', async () => {
    // Um dia que ainda não chegou fica pendente e não paga nada: fechar antes
    // deixaria esses dias sem pagar para sempre.
    const response = await app.inject({
      method: 'POST',
      url: `/periodos/${OPEN_PERIOD}/fechamento`,
      payload: {},
    });
    expect(response.statusCode).toBe(400);
    expect((response.json() as { erro: string }).erro).toMatch(
      // 27, 28 e 31: a mesma medida que o cabeçalho da apuração mostra.
      /termina em 31\/08\/2026: faltam 3 dias úteis/,
    );
  });

  it('recusa reabrir o que não está fechado', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/periodos/${OPEN_PERIOD}/reabertura`,
      payload: {},
    });
    expect(response.statusCode).toBe(400);
    expect((response.json() as { erro: string }).erro).toMatch(
      /Só se reabre período fechado/,
    );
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
      payload: {},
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
    // Regime próprio e com carteira: o dia abonado dela é pago — R$ 1.711,50
    // dos dias trabalhados e do atestado, mais os R$ 163,50 da diária abonada
    // (ADR 0007, revisto em 2026-09-19).
    expect(worker?.breakdown.gross.formatted).toBe('R$ 1.875,00');
    expect(worker?.breakdown.toReceive.cents).toBe(157500);
    // Uma parcela do adiantamento cobrada aqui, e o saldo derivado viajando
    // junto: o que ainda falta não é coluna em lugar nenhum.
    expect(worker?.breakdown.advance.formatted).toBe('R$ 300,00');
    expect(worker?.breakdown.advanceBalance.formatted).toBe('R$ 300,00');
  });

  it('mudar o vínculo depois do fechamento não muda a quinzena fechada', async () => {
    const aReceber = async (): Promise<number | undefined> =>
      (
        (
          await app.inject({
            method: 'GET',
            url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/calculo`,
          })
        ).json() as {
          workers: ReadonlyArray<{
            id: string;
            breakdown: { toReceive: { cents: number } } | null;
          }>;
        }
      ).workers.find((each) => each.id === WORKER)?.breakdown?.toReceive.cents;

    const antes = await aReceber();
    const original = await prisma.worker.findUniqueOrThrow({
      where: { id: WORKER },
    });
    // Terceirizado não recebe o dia abonado — mas a quinzena já fechada foi
    // fechada com carteira, e é o vínculo congelado que vale nela.
    await prisma.worker.update({
      where: { id: WORKER },
      data: { bond: 'TERCEIRIZADO' },
    });
    try {
      expect(await aReceber()).toBe(antes);
    } finally {
      await prisma.worker.update({
        where: { id: WORKER },
        data: { bond: original.bond },
      });
    }
  });

  it('hands over a receipt with the amount written out', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/funcionarios/${WORKER}/recibo`,
    });
    expect(response.statusCode).toBe(200);

    const body = response.json() as { totalInWords: string; text: string };
    expect(body.totalInWords).toBe('mil quinhentos e setenta e cinco reais');
    // O dia abonado pago aparece dito, e não escondido na conta.
    expect(body.text).toContain('1 de abono');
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

  it('muda o cadastro sem mover a quinzena já fechada, e a aberta segue', async () => {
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

    // O cadastro mudou; a quinzena fechada não.
    expect(await congelado()).toBe(antes);

    // A aberta é prévia, e a prévia lê o cadastro como ele está.
    const previa = (
      await app.inject({
        method: 'GET',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/calculo`,
      })
    ).json() as {
      workers: ReadonlyArray<{
        id: string;
        dailyWage: { formatted: string } | null;
      }>;
    };
    expect(
      previa.workers.find((each) => each.id === WORKER)?.dailyWage?.formatted,
    ).toBe('R$ 999,00');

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
      payload: { totalCents: 90000 },
    });
    expect(registrado.statusCode).toBe(201);
    const adiantamento = (registrado.json() as { id: string }).id;
    adiantamentosDoTeste.push(adiantamento);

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
      ).find((each) => each.id === adiantamento);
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
      url: `/periodos/${OPEN_PERIOD}/adiantamentos/${adiantamento}/parcela`,
      payload: { amountCents: 30000 },
    });
    expect(await saldoDe()).toEqual({
      now: 'R$ 300,00',
      balance: 'R$ 600,00',
    });

    // Descobrar devolve o fechamento ao estado de não descontar nada.
    await app.inject({
      method: 'DELETE',
      url: `/periodos/${OPEN_PERIOD}/adiantamentos/${adiantamento}/parcela`,
      payload: {},
    });
    expect(await saldoDe()).toEqual({
      now: 'R$ 0,00',
      balance: 'R$ 900,00',
    });
  });

  it('registra dois adiantamentos no mesmo instante sem um virar o outro', async () => {
    // O id do adiantamento vinha do relógio, em milissegundos, e era o único
    // assim: dois registrados no mesmo milissegundo nasciam com o mesmo id, e
    // o segundo batia na chave primária do primeiro. Com o relógio parado, o
    // "mesmo milissegundo" deixa de depender da sorte da máquina.
    const parado = vi.spyOn(Date, 'now').mockReturnValue(1_774_000_000_000);
    try {
      const registrar = async (): Promise<string> => {
        const resposta = await app.inject({
          method: 'POST',
          url: `/funcionarios/${WORKER}/adiantamentos`,
          payload: { totalCents: 10000 },
        });
        expect(resposta.statusCode).toBe(201);
        const { id } = resposta.json() as { id: string };
        adiantamentosDoTeste.push(id);
        return id;
      };

      expect(await registrar()).not.toBe(await registrar());
    } finally {
      parado.mockRestore();
    }

    // E os dois existem: o segundo não passou por cima do primeiro.
    const lista = await app.inject({
      method: 'GET',
      url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/adiantamentos`,
    });
    const ids = (lista.json() as ReadonlyArray<{ id: string }>).map(
      (each) => each.id,
    );
    expect(ids).toEqual(expect.arrayContaining(adiantamentosDoTeste.slice(-2)));
  });

  it('recusa cobrar mais do que foi adiantado', async () => {
    // A recusa vem do domínio, sobre o quadro inteiro do adiantamento — e não
    // desta parcela isolada, que sozinha caberia.
    const registrado = await app.inject({
      method: 'POST',
      url: `/funcionarios/${WORKER}/adiantamentos`,
      payload: { totalCents: 50000 },
    });
    const adiantamento = (registrado.json() as { id: string }).id;
    adiantamentosDoTeste.push(adiantamento);

    const response = await app.inject({
      method: 'POST',
      url: `/periodos/${OPEN_PERIOD}/adiantamentos/${adiantamento}/parcela`,
      payload: { amountCents: 60000 },
    });

    expect(response.statusCode).toBe(400);
    expect((response.json() as { erro: string }).erro).toMatch(
      /não se cobra mais do que foi adiantado/,
    );
  });

  it('hands over one PDF per site, three people to a sheet', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/recibos.pdf`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toContain('inline');
    expect(response.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');

    // Três por folha, de quem **tem recibo a assinar**: quem está fora do
    // cálculo não tem, e por isso não entra no maço — continua aparecendo na apuração,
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
    expect(document.getPageCount()).toBe(Math.ceil(workers.workers.length / 3));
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

  describe('o recibo manual', () => {
    /** Uma pessoa de cada lado da gratificação, pelo regime do cadastro. */
    const someoneIn = async (regime: string): Promise<string> => {
      const people = (
        await app.inject({ method: 'GET', url: '/funcionarios' })
      ).json() as ReadonlyArray<{ id: string; regime: string }>;
      const found = people.find((each) => each.regime === regime);
      if (found === undefined)
        throw new Error(`Seed sem ninguém em ${regime}.`);
      return found.id;
    };

    it('gera o PDF com os valores digitados, a gratificação em recibo próprio', async () => {
      const proprio = await someoneIn('PROPRIO');
      const outro = await someoneIn('SEM_GRATIFICACAO');
      const response = await app.inject({
        method: 'GET',
        url: `/recibos-manuais.pdf?dia=2026-10-09&linhas=${proprio}:120000:30000,${outro}:90000`,
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toBe('application/pdf');
      expect(response.headers['content-disposition']).toContain(
        'recibos-manuais-2026-10-09.pdf',
      );
      // Três recibos — salário e gratificação de um, salário do outro —
      // cabem numa folha.
      const document = await PDFDocument.load(response.rawPayload);
      expect(document.getPageCount()).toBe(1);
    });

    it('recusa gratificação para quem o cadastro diz não ter', async () => {
      const outro = await someoneIn('SEM_GRATIFICACAO');
      const response = await app.inject({
        method: 'GET',
        url: `/recibos-manuais.pdf?dia=2026-10-09&linhas=${outro}:90000:30000`,
      });

      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /não é do regime próprio/,
      );
    });

    it('recusa sem a data do recebimento, e sem ninguém na tabela', async () => {
      const semDia = await app.inject({
        method: 'GET',
        url: `/recibos-manuais.pdf?linhas=${WORKER}:90000`,
      });
      expect(semDia.statusCode).toBe(400);
      expect((semDia.json() as { erro: string }).erro).toMatch(
        /Informe a data do recebimento/,
      );

      const vazia = await app.inject({
        method: 'GET',
        url: '/recibos-manuais.pdf?dia=2026-10-09',
      });
      expect(vazia.statusCode).toBe(400);
      expect((vazia.json() as { erro: string }).erro).toMatch(
        /Nenhum recibo a gerar/,
      );
    });
  });

  describe('o cadastro de obra', () => {
    const nova = {
      name: 'Obra Teste Inventada',
      location: 'Rua Inventada, 999',
      sheetType: 'DIARIA',
      attendanceControl: 'INTERNO_DIARIO',
    };

    it('cadastra, lista, edita, desativa e reativa uma obra', async () => {
      const criada = await app.inject({
        method: 'POST',
        url: '/obras',
        payload: nova,
      });
      expect(criada.statusCode).toBe(201);
      const created = criada.json() as { id: string; active: boolean };
      // O identificador sai do nome, para o endereço ser legível.
      expect(created.id).toBe('obra-teste-inventada');
      expect(created.active).toBe(true);

      const listadas = (
        await app.inject({ method: 'GET', url: '/obras' })
      ).json() as ReadonlyArray<{ id: string; sheetType: string }>;
      expect(listadas.find((each) => each.id === created.id)?.sheetType).toBe(
        'DIARIA',
      );

      const editada = await app.inject({
        method: 'PATCH',
        url: `/obras/${created.id}`,
        payload: {
          ...nova,
          name: 'Obra Teste Renomeada',
          sheetType: 'SEMANAL',
        },
      });
      expect(editada.statusCode).toBe(200);
      const detalhe = (
        await app.inject({ method: 'GET', url: `/obras/${created.id}` })
      ).json() as { id: string; name: string; sheetType: string };
      // Renomear não muda o endereço: link enviado continua valendo.
      expect(detalhe).toMatchObject({
        id: created.id,
        name: 'Obra Teste Renomeada',
        sheetType: 'SEMANAL',
      });

      const desativada = await app.inject({
        method: 'POST',
        url: `/obras/${created.id}/desativacao`,
        payload: {},
      });
      expect(desativada.statusCode).toBe(200);
      expect(
        (
          (
            await app.inject({ method: 'GET', url: `/obras/${created.id}` })
          ).json() as {
            active: boolean;
          }
        ).active,
      ).toBe(false);

      const reativada = await app.inject({
        method: 'POST',
        url: `/obras/${created.id}/reativacao`,
        payload: {},
      });
      expect(reativada.statusCode).toBe(200);
    });

    it('recusa duas obras com o mesmo nome, sem ligar para maiúsculas', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/obras',
        payload: { ...nova, name: '  obra rua INVENTADA ' },
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toBe(
        'Já existe uma obra com o nome "Obra Rua Inventada".',
      );
    });

    it('recusa desativar obra que ainda tem gente cadastrada', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/obras/${SITE}/desativacao`,
        payload: {},
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /ainda tem \d+ funcionários cadastrados/,
      );
    });

    it('recusa obra sem local, e tipo de folha que não existe', async () => {
      const semLocal = await app.inject({
        method: 'POST',
        url: '/obras',
        payload: { ...nova, name: 'Obra Teste Sem Local', location: ' ' },
      });
      expect((semLocal.json() as { erro: string }).erro).toBe(
        'Local da obra não pode ser vazio.',
      );

      const folha = await app.inject({
        method: 'POST',
        url: '/obras',
        payload: { ...nova, name: 'Obra Teste Folha', sheetType: 'MENSAL' },
      });
      expect(folha.statusCode).toBe(400);
      expect((folha.json() as { erro: string }).erro).toMatch(
        /não é um tipo de folha/,
      );
    });
  });

  describe('o cadastro de funcionário', () => {
    const pessoa = {
      name: 'Teste Cadastro Fulano',
      admittedOn: '2026-01-05',
      role: 'Pedreiro',
      bond: 'COM_CARTEIRA',
      regime: 'PROPRIO',
      dailyWageCents: 15000,
      allowanceCents: 0,
    };

    it('cadastra numa obra, e edita só o que veio', async () => {
      const criado = await app.inject({
        method: 'POST',
        url: `/obras/${SITE}/funcionarios`,
        payload: pessoa,
      });
      expect(criado.statusCode).toBe(201);
      const created = criado.json() as { id: string; notes: string };
      expect(created.id).toBe('teste-cadastro-fulano');
      expect(created.notes).toBe('');

      // Só a função e a observação: o resto fica como estava.
      const editado = await app.inject({
        method: 'PATCH',
        url: `/funcionarios/${created.id}`,
        payload: { role: 'Mestre de obras', notes: 'Chega às 6h.' },
      });
      expect(editado.statusCode).toBe(200);

      const lista = (
        await app.inject({ method: 'GET', url: `/obras/${SITE}/funcionarios` })
      ).json() as ReadonlyArray<{
        id: string;
        role: string;
        bond: string;
        notes: string;
        dailyWage: { cents: number } | null;
      }>;
      expect(lista.find((each) => each.id === created.id)).toMatchObject({
        role: 'Mestre de obras',
        bond: 'COM_CARTEIRA',
        notes: 'Chega às 6h.',
        dailyWage: { cents: 15000 },
      });
    });

    it('recusa o mesmo nome duas vezes na mesma obra', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/obras/${SITE}/funcionarios`,
        payload: { ...pessoa, name: ' alfa FULANO ' },
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /Já existe um funcionário com o nome "Alfa Fulano"/,
      );
    });

    it('recusa cadastrar em obra inativa', async () => {
      const obra = (
        await app.inject({
          method: 'POST',
          url: '/obras',
          payload: {
            name: 'Obra Teste Parada',
            location: 'Rua Inventada, 1',
            sheetType: 'SEMANAL',
            attendanceControl: 'INTERNO_DIARIO',
          },
        })
      ).json() as { id: string };
      await app.inject({
        method: 'POST',
        url: `/obras/${obra.id}/desativacao`,
        payload: {},
      });

      const response = await app.inject({
        method: 'POST',
        url: `/obras/${obra.id}/funcionarios`,
        payload: pessoa,
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /está inativa: reative-a antes/,
      );
    });

    it('vai de obra nova a quinzena fechada e calculada, só pela API', async () => {
      // O "pronto quando" do cadastro, sem SQL e sem nada do seed no caminho:
      // obra, pessoa, fechamento, lançamento, fechamento e conta.
      const obra = (
        await app.inject({
          method: 'POST',
          url: '/obras',
          payload: {
            name: 'Obra Teste Do Caminho',
            location: 'Travessa Fictícia, 7',
            sheetType: 'DIARIA',
            attendanceControl: 'ENCARREGADO_PERIODICO',
          },
        })
      ).json() as { id: string };
      const gente = (
        await app.inject({
          method: 'POST',
          url: `/obras/${obra.id}/funcionarios`,
          payload: { ...pessoa, name: 'Teste Caminho Beltrano' },
        })
      ).json() as { id: string };
      const quinzena = (
        await app.inject({
          method: 'POST',
          url: '/periodos',
          payload: { start: '2026-06-01', end: '2026-06-12' },
        })
      ).json() as { id: string };
      await app.inject({
        method: 'POST',
        url: `/periodos/${quinzena.id}/abertura`,
        payload: {},
      });
      const falta = await app.inject({
        method: 'POST',
        url: `/periodos/${quinzena.id}/obras/${obra.id}/lancamentos`,
        payload: { workerId: gente.id, day: '2026-06-03', kind: 'ABSENCE' },
      });
      expect(falta.statusCode).toBe(201);

      const fechado = await app.inject({
        method: 'POST',
        url: `/periodos/${quinzena.id}/fechamento`,
        payload: {},
      });
      expect(fechado.statusCode).toBe(200);

      const conta = (
        await app.inject({
          method: 'GET',
          url: `/periodos/${quinzena.id}/obras/${obra.id}/calculo`,
        })
      ).json() as {
        period: { provisional: boolean };
        workers: ReadonlyArray<{
          id: string;
          breakdown: {
            wages: { formatted: string };
            bonusForfeited: boolean;
          };
        }>;
      };
      expect(conta.period.provisional).toBe(false);
      // Dez dias úteis, uma falta: nove diárias de R$ 150,00, e a gratificação
      // da quinzena perdida.
      expect(conta.workers).toHaveLength(1);
      expect(conta.workers[0]?.breakdown.wages.formatted).toBe('R$ 1.350,00');
      expect(conta.workers[0]?.breakdown.bonusForfeited).toBe(true);
    });
  });

  describe('o vínculo com datas', () => {
    const cadastrar = async (name: string, admittedOn: string) =>
      (
        await app.inject({
          method: 'POST',
          url: `/obras/${SPARE_SITE}/funcionarios`,
          payload: {
            name,
            admittedOn,
            role: 'Servente',
            regime: 'PROPRIO',
            dailyWageCents: 12000,
          },
        })
      ).json() as { id: string; employments: unknown[] };

    const grade = async (worker: string) => {
      const body = (
        await app.inject({
          method: 'GET',
          url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/apuracao`,
        })
      ).json() as {
        workers: ReadonlyArray<{
          id: string;
          tally: { days: ReadonlyArray<{ day: string; status: string }> };
        }>;
      };
      return body.workers.find((each) => each.id === worker)?.tally.days;
    };

    it('recusa cadastrar sem admissão', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/obras/${SPARE_SITE}/funcionarios`,
        payload: {
          name: 'Teste Sem Admissao',
          role: 'Servente',
          regime: 'FORA_DO_CALCULO',
        },
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /Informe a data de admissão/,
      );
    });

    it('mostra a admissão no meio da quinzena, e recusa lançar antes dela', async () => {
      const gente = await cadastrar('Teste Entra Fulano', '2026-08-19');
      const dias = await grade(gente.id);
      expect(dias?.find((each) => each.day === '2026-08-18')?.status).toBe(
        'BEFORE_ADMISSION',
      );
      expect(dias?.find((each) => each.day === '2026-08-19')?.status).toBe(
        'WORKED',
      );

      const lancamento = await app.inject({
        method: 'POST',
        url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/lancamentos`,
        payload: { workerId: gente.id, day: '2026-08-18', kind: 'SICK_NOTE' },
      });
      expect(lancamento.statusCode).toBe(400);
      expect((lancamento.json() as { erro: string }).erro).toMatch(
        /não tinha vínculo em 18\/08\/2026/,
      );
    });

    it('a lista de pessoas da empresa diz a obra e quem saiu', async () => {
      const gente = await cadastrar('Teste Saiu Sicrano', '2026-01-05');
      const saida = await app.inject({
        method: 'POST',
        url: `/funcionarios/${gente.id}/saida`,
        payload: { day: '2026-08-20' },
      });
      expect(saida.statusCode).toBe(200);

      const pessoas = (
        await app.inject({ method: 'GET', url: '/funcionarios' })
      ).json() as ReadonlyArray<{
        id: string;
        name: string;
        siteName: string;
        employed: boolean;
        leftOn: string | null;
      }>;
      expect(pessoas.find((each) => each.id === WORKER)).toMatchObject({
        name: 'Alfa Fulano',
        siteName: 'Obra Rua Inventada',
        employed: true,
        leftOn: null,
      });
      expect(pessoas.find((each) => each.id === gente.id)).toMatchObject({
        siteName: 'Obra Travessa Fictícia',
        employed: false,
        leftOn: '20/08/2026',
      });
      // Todo mundo do cadastro de cada obra está na lista da empresa.
      for (const site of [SITE, SPARE_SITE]) {
        const daObra = (
          await app.inject({
            method: 'GET',
            url: `/obras/${site}/funcionarios`,
          })
        ).json() as ReadonlyArray<{ id: string }>;
        for (const person of daObra) {
          expect(pessoas.some((each) => each.id === person.id)).toBe(true);
        }
      }
    });

    it('registra saída, readmite depois e corrige a data', async () => {
      const gente = await cadastrar('Teste Sai Beltrano', '2026-01-05');

      const saida = await app.inject({
        method: 'POST',
        url: `/funcionarios/${gente.id}/saida`,
        payload: { day: '2026-08-20' },
      });
      expect(saida.statusCode).toBe(200);
      expect(
        (await grade(gente.id))?.find((each) => each.day === '2026-08-21')
          ?.status,
      ).toBe('AFTER_DEPARTURE');

      const readmissao = await app.inject({
        method: 'POST',
        url: `/funcionarios/${gente.id}/readmissao`,
        payload: { day: '2026-08-25' },
      });
      expect(readmissao.statusCode).toBe(200);
      expect(
        (readmissao.json() as { employments: unknown[] }).employments,
      ).toEqual([
        { siteId: SPARE_SITE, start: '2026-01-05', end: '2026-08-20' },
        { siteId: SPARE_SITE, start: '2026-08-25', end: null },
      ]);

      const correcao = await app.inject({
        method: 'PUT',
        url: `/funcionarios/${gente.id}/vinculo`,
        payload: { start: '2026-08-24', end: null },
      });
      expect(correcao.statusCode).toBe(200);
      expect(
        (await grade(gente.id))?.find((each) => each.day === '2026-08-24')
          ?.status,
      ).toBe('WORKED');
    });

    it('recusa datas que deixariam um lançamento fora do vínculo', async () => {
      const gente = await cadastrar('Teste Lancado Sicrano', '2026-01-05');
      await app.inject({
        method: 'POST',
        url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/lancamentos`,
        payload: { workerId: gente.id, day: '2026-08-24', kind: 'ABSENCE' },
      });

      const saida = await app.inject({
        method: 'POST',
        url: `/funcionarios/${gente.id}/saida`,
        payload: { day: '2026-08-21' },
      });
      expect(saida.statusCode).toBe(400);
      expect((saida.json() as { erro: string }).erro).toMatch(
        /Há lançamento em 24\/08\/2026, fora do vínculo que ficaria/,
      );
      await prisma.dailyEntry.deleteMany({ where: { workerId: gente.id } });
    });

    it('recusa mover um dia de quinzena fechada', async () => {
      // A quinzena fechada congelou a base de quem já estava: mudar a saída
      // para dentro dela mudaria o que ela paga.
      const response = await app.inject({
        method: 'POST',
        url: `/funcionarios/${WORKER}/saida`,
        payload: { day: '2026-08-10' },
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /do fechamento de 01\/08\/2026 a 15\/08\/2026, que está fechado: reabra-o para corrigir/,
      );
    });
  });

  describe('a troca de obra com data', () => {
    it('lança cada dia na obra onde a pessoa estava, e paga uma vez só', async () => {
      const gente = (
        await app.inject({
          method: 'POST',
          url: `/obras/${SPARE_SITE}/funcionarios`,
          payload: {
            name: 'Teste Muda Sicrano',
            admittedOn: '2026-01-05',
            role: 'Servente',
            regime: 'PROPRIO',
            dailyWageCents: 12000,
          },
        })
      ).json() as { id: string };

      const transferencia = await app.inject({
        method: 'POST',
        url: `/funcionarios/${gente.id}/transferencia`,
        payload: { siteId: SITE, day: '2026-08-24' },
      });
      expect(transferencia.statusCode).toBe(200);

      // Na obra antiga, o dia 24 é de outra obra e não se lança por aqui.
      const naAntiga = await app.inject({
        method: 'POST',
        url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/lancamentos`,
        payload: { workerId: gente.id, day: '2026-08-24', kind: 'ABSENCE' },
      });
      expect(naAntiga.statusCode).toBe(400);
      expect((naAntiga.json() as { erro: string }).erro).toMatch(
        /estava na obra Obra Rua Inventada em 24\/08\/2026: lance por lá/,
      );
      const naNova = await app.inject({
        method: 'POST',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/lancamentos`,
        payload: { workerId: gente.id, day: '2026-08-24', kind: 'SICK_NOTE' },
      });
      expect(naNova.statusCode).toBe(201);

      const grade = (
        (
          await app.inject({
            method: 'GET',
            url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/apuracao`,
          })
        ).json() as {
          workers: ReadonlyArray<{
            id: string;
            tally: {
              days: ReadonlyArray<{ day: string; elsewhere: boolean }>;
            };
          }>;
        }
      ).workers.find((each) => each.id === gente.id)?.tally.days;
      expect(grade?.find((each) => each.day === '2026-08-21')?.elsewhere).toBe(
        false,
      );
      expect(grade?.find((each) => each.day === '2026-08-24')?.elsewhere).toBe(
        true,
      );

      const contaDe = async (site: string) =>
        (
          (
            await app.inject({
              method: 'GET',
              url: `/periodos/${OPEN_PERIOD}/obras/${site}/calculo`,
            })
          ).json() as {
            workers: ReadonlyArray<{
              id: string;
              paidAt?: string;
              breakdown: { sickNoteDays: number } | null;
            }>;
          }
        ).workers.find((each) => each.id === gente.id);

      // A antiga mostra onde ela é paga; a nova faz a conta, com o atestado
      // lançado lá e os dias da antiga juntos.
      expect(await contaDe(SPARE_SITE)).toMatchObject({
        breakdown: null,
        paidAt: 'Obra Rua Inventada',
      });
      expect((await contaDe(SITE))?.breakdown?.sickNoteDays).toBe(1);

      const recibo = await app.inject({
        method: 'GET',
        url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/funcionarios/${gente.id}/recibo`,
      });
      expect(recibo.statusCode).toBe(400);
      expect((recibo.json() as { erro: string }).erro).toMatch(
        /é paga na obra Obra Rua Inventada nesta quinzena/,
      );

      // O cadastro dela passa a ser o da obra nova.
      const cadastroNovo = (
        await app.inject({ method: 'GET', url: `/obras/${SITE}/funcionarios` })
      ).json() as ReadonlyArray<{ id: string }>;
      expect(cadastroNovo.some((each) => each.id === gente.id)).toBe(true);
      await prisma.dailyEntry.deleteMany({ where: { workerId: gente.id } });
    });

    it('recusa transferir para obra inativa', async () => {
      const obra = (
        await app.inject({
          method: 'POST',
          url: '/obras',
          payload: {
            name: 'Obra Teste Fechada Para Transferencia',
            location: 'Rua Inventada, 3',
            sheetType: 'SEMANAL',
            attendanceControl: 'INTERNO_DIARIO',
          },
        })
      ).json() as { id: string };
      await app.inject({
        method: 'POST',
        url: `/obras/${obra.id}/desativacao`,
        payload: {},
      });

      const response = await app.inject({
        method: 'POST',
        url: `/funcionarios/${WORKER}/transferencia`,
        payload: { siteId: obra.id, day: '2026-08-24' },
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /está inativa: reative-a antes de transferir/,
      );
    });
  });

  describe('o relatório de fechamento', () => {
    it('sai em PDF, e os números batem com a apuração da mesma quinzena', async () => {
      const relatorio = await app.inject({
        method: 'GET',
        url: `/periodos/${CLOSED_PERIOD}/relatorio-fechamento.pdf`,
      });
      expect(relatorio.statusCode).toBe(200);
      expect(relatorio.headers['content-type']).toBe('application/pdf');
      expect(
        (await PDFDocument.load(relatorio.rawPayload)).getPageCount(),
      ).toBeGreaterThan(0);

      const report = (
        await app.inject({
          method: 'GET',
          url: `/periodos/${CLOSED_PERIOD}/relatorio-fechamento`,
        })
      ).json() as {
        sections: ReadonlyArray<{ siteName: string }>;
        attention: ReadonlyArray<{ workerName: string; reasons: string[] }>;
      };
      expect(report.sections).toHaveLength(3);
      // O quadro de atenção sai de fato: alguém saiu no meio desta quinzena.
      expect(
        report.attention.some((each) => each.reasons.includes('SAIU_NO_MEIO')),
      ).toBe(true);
    });

    // O relatório é da empresa inteira: a soma das obras tem de bater com o que
    // cada apuração mostra, dia por dia — contando em cada obra só os dias que
    // foram dela. A quinzena aberta tem uma troca de obra no meio, e era nela
    // que a mesma pessoa e as mesmas faltas saíam duas vezes.
    it.each([
      ['fechada', CLOSED_PERIOD],
      ['aberta', OPEN_PERIOD],
    ])(
      'na quinzena %s, os números batem com a apuração, e cada pessoa conta uma vez',
      async (_label, period) => {
        const somaDasObras = { pessoas: 0, faltas: 0, atestados: 0, meias: 0 };
        const pessoas = new Set<string>();
        const obras = (
          await app.inject({ method: 'GET', url: '/obras' })
        ).json() as ReadonlyArray<{ id: string }>;
        for (const { id } of obras) {
          const body = (
            await app.inject({
              method: 'GET',
              url: `/periodos/${period}/obras/${id}/apuracao`,
            })
          ).json() as {
            workers?: ReadonlyArray<{
              id: string;
              tally: {
                days: ReadonlyArray<{ status: string; elsewhere: boolean }>;
              };
            }>;
          };
          for (const worker of body.workers ?? []) {
            pessoas.add(worker.id);
            const own = worker.tally.days.filter((day) => !day.elsewhere);
            const of = (status: string): number =>
              own.filter((day) => day.status === status).length;
            somaDasObras.faltas += of('ABSENT');
            somaDasObras.atestados += of('SICK_NOTE');
            somaDasObras.meias += of('HALF_DAY');
          }
        }
        somaDasObras.pessoas = pessoas.size;
        expect(somaDasObras.faltas).toBeGreaterThan(0);

        const report = (
          await app.inject({
            method: 'GET',
            url: `/periodos/${period}/relatorio-fechamento`,
          })
        ).json() as {
          totals: {
            people: number;
            absentDays: number;
            sickNoteDays: number;
            partialDays: number;
          };
        };
        expect({
          pessoas: report.totals.people,
          faltas: report.totals.absentDays,
          atestados: report.totals.sickNoteDays,
          meias: report.totals.partialDays,
        }).toEqual(somaDasObras);
      },
    );

    it('recusa o fechamento em que nenhuma obra tem gente', async () => {
      const criado = (
        await app.inject({
          method: 'POST',
          url: '/periodos',
          payload: { start: '2020-01-06', end: '2020-01-17' },
        })
      ).json() as { id: string };

      const response = await app.inject({
        method: 'GET',
        url: `/periodos/${criado.id}/relatorio-fechamento.pdf`,
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /não há relatório a imprimir/,
      );
    });
  });

  describe('afastado, férias e sumido', () => {
    const post = (payload: Record<string, string>) =>
      app.inject({
        method: 'POST',
        url: `/funcionarios/${WORKER}/situacoes`,
        payload,
      });
    const calculo = async () =>
      (
        (
          await app.inject({
            method: 'GET',
            url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/calculo`,
          })
        ).json() as {
          workers: ReadonlyArray<{
            id: string;
            breakdown: {
              wages: { cents: number };
              bonusForfeited: boolean;
            } | null;
          }>;
        }
      ).workers.find((each) => each.id === WORKER)?.breakdown;
    const dia = async (day: string) =>
      (
        (
          await app.inject({
            method: 'GET',
            url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/apuracao`,
          })
        ).json() as {
          workers: ReadonlyArray<{
            id: string;
            tally: { days: ReadonlyArray<{ day: string; status: string }> };
          }>;
        }
      ).workers
        .find((each) => each.id === WORKER)
        ?.tally.days.find((each) => each.day === day)?.status;

    it('sumido: os dias sem lançamento param de pagar, a gratificação zera, e aparece onde tem de aparecer', async () => {
      const antes = await calculo();

      const marcado = await post({
        kind: 'SUMIDO',
        start: '2026-08-24',
        note: 'Não aparece desde segunda.',
      });
      expect(marcado.statusCode).toBe(201);
      const { id } = marcado.json() as { id: string };

      expect(await dia('2026-08-24')).toBe('SUMIDO');
      // O que foi lançado à mão antes continua valendo.
      expect(await dia('2026-08-20')).toBe('ABSENT');
      const depois = await calculo();
      expect(depois?.bonusForfeited).toBe(true);
      expect(depois?.wages.cents ?? 0).toBeLessThan(antes?.wages.cents ?? 0);

      const relatorio = (
        await app.inject({
          method: 'GET',
          url: `/periodos/${OPEN_PERIOD}/relatorio-fechamento`,
        })
      ).json() as {
        attention: ReadonlyArray<{ workerName: string; reasons: string[] }>;
      };
      // A pessoa do teste — a demonstração já tem outro sumido, e "alguém"
      // passaria sem este período.
      expect(
        relatorio.attention.find((each) => each.workerName === 'Alfa Fulano')
          ?.reasons,
      ).toContain('SUMIDO');

      const cesta = (
        await app.inject({ method: 'GET', url: '/cesta-basica?mes=2026-08' })
      ).json() as {
        sections: ReadonlyArray<{
          notEligible: ReadonlyArray<{ name: string; reasons: string[] }>;
        }>;
      };
      expect(
        cesta.sections
          .flatMap((each) => each.notEligible)
          .find((each) => each.name === 'Alfa Fulano')?.reasons,
      ).toContain('SUMIDO');

      // Voltou na quarta: dar fim ao período devolve a presença dali em diante.
      const fim = await app.inject({
        method: 'PUT',
        url: `/funcionarios/${WORKER}/situacoes/${id}/fim`,
        payload: { end: '2026-08-25' },
      });
      expect(fim.statusCode).toBe(200);
      expect(await dia('2026-08-26')).toBe('WORKED');
      expect(await dia('2026-08-25')).toBe('SUMIDO');

      // Não se sobrepõe a outro da mesma pessoa.
      expect(
        (await post({ kind: 'FERIAS', start: '2026-08-25', end: '2026-08-28' }))
          .statusCode,
      ).toBe(400);

      expect(
        (
          await app.inject({
            method: 'DELETE',
            url: `/funcionarios/${WORKER}/situacoes/${id}`,
            payload: {},
          })
        ).statusCode,
      ).toBe(200);
      expect(await calculo()).toEqual(antes);
    });

    it('não alcança quinzena fechada, e recusa tipo que não existe', async () => {
      const fechada = await post({ kind: 'FERIAS', start: '2026-08-10' });
      expect(fechada.statusCode).toBe(400);
      expect((fechada.json() as { erro: string }).erro).toMatch(
        /que está fechada: reabra-a/,
      );
      expect(
        (await post({ kind: 'LICENCA', start: '2026-08-24' })).statusCode,
      ).toBe(400);
    });
  });

  describe('os checkpoints de encarregado', () => {
    interface Line {
      id: string;
      kind: string;
      status: string;
      summary: string;
      covers: string;
      collectedOnFormatted: string;
    }
    const listOf = async (): Promise<readonly Line[]> =>
      (
        await app.inject({
          method: 'GET',
          url: `/obras/${SPARE_SITE}/checkpoints`,
        })
      ).json() as readonly Line[];
    const post = (payload: Record<string, string>) =>
      app.inject({
        method: 'POST',
        url: `/obras/${SPARE_SITE}/checkpoints`,
        payload,
      });
    const valid = {
      collectedOn: '2026-08-28',
      kind: 'FECHAMENTO_QUINZENA',
      coversFrom: '2026-08-16',
      coversTo: '2026-08-31',
      reportedBy: 'Encarregado',
      receivedBy: 'Escritório',
      summary: 'Quinzena fechada sem novidade.',
    };

    it('registra pendente, muda de situação e apaga, sem mexer na grade', async () => {
      const grade = async (): Promise<string> =>
        JSON.stringify(
          (
            await app.inject({
              method: 'GET',
              url: `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}/apuracao`,
            })
          ).json(),
        );
      const antes = await grade();

      const criado = await post(valid);
      expect(criado.statusCode).toBe(201);
      const { id } = criado.json() as { id: string };

      // A coleta mais recente vem primeiro.
      const [primeiro] = await listOf();
      expect(primeiro).toMatchObject({
        id,
        status: 'PENDENTE',
        covers: '16/08/2026 a 31/08/2026',
        collectedOnFormatted: '28/08/2026',
      });

      const conferido = await app.inject({
        method: 'PUT',
        url: `/obras/${SPARE_SITE}/checkpoints/${id}/situacao`,
        payload: { status: 'CONFERIDO' },
      });
      expect(conferido.statusCode).toBe(200);
      expect((await listOf()).find((each) => each.id === id)?.status).toBe(
        'CONFERIDO',
      );
      // "Usado no fechamento" era da conferência por obra, que saiu.
      const usado = await app.inject({
        method: 'PUT',
        url: `/obras/${SPARE_SITE}/checkpoints/${id}/situacao`,
        payload: { status: 'USADO_NO_FECHAMENTO' },
      });
      expect(usado.statusCode).toBe(400);

      // Registro: a grade da obra fica como estava.
      expect(await grade()).toBe(antes);

      expect(
        (
          await app.inject({
            method: 'DELETE',
            url: `/obras/${SPARE_SITE}/checkpoints/${id}`,
            payload: {},
          })
        ).statusCode,
      ).toBe(200);
      expect((await listOf()).some((each) => each.id === id)).toBe(false);
    });

    it('recusa sem resumo, sem tipo e com período ao contrário', async () => {
      for (const payload of [
        { ...valid, summary: '  ' },
        { ...valid, kind: 'QUALQUER' },
        { ...valid, coversTo: '2026-08-10' },
      ]) {
        expect((await post(payload)).statusCode).toBe(400);
      }
    });
  });

  describe('a movimentação temporária', () => {
    interface Where {
      kind: string;
      id?: string;
      site: string;
      from?: string;
      formatted: string;
      reason?: string;
      source?: string;
    }
    const whereOf = async (): Promise<{
      worker: { siteId: string };
      whereabouts: readonly Where[];
    }> =>
      (
        await app.inject({
          method: 'GET',
          url: `/funcionarios/${WORKER}/onde-esteve`,
        })
      ).json() as { worker: { siteId: string }; whereabouts: readonly Where[] };
    const move = (payload: Record<string, string>) =>
      app.inject({
        method: 'POST',
        url: `/funcionarios/${WORKER}/movimentacoes`,
        payload,
      });
    const snapshot = async (): Promise<string> =>
      JSON.stringify([
        (
          await app.inject({
            method: 'GET',
            url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/apuracao`,
          })
        ).json(),
        (
          await app.inject({
            method: 'GET',
            url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/calculo`,
          })
        ).json(),
      ]);

    it('com a quinzena no endereço, traz só o que toca aquela quinzena', async () => {
      const registrada = await move({
        toSiteId: SPARE_SITE,
        start: '2026-08-18',
        end: '2026-08-19',
        reason: 'Ajudar na concretagem',
        reportedBy: 'Encarregado',
        source: 'ENCARREGADO',
      });
      expect(registrada.statusCode).toBe(201);
      const { id } = registrada.json() as { id: string };
      const of = async (period: string): Promise<readonly Where[]> =>
        (
          (
            await app.inject({
              method: 'GET',
              url: `/funcionarios/${WORKER}/onde-esteve?periodo=${period}`,
            })
          ).json() as { whereabouts: readonly Where[] }
        ).whereabouts;

      try {
        // Na quinzena aberta, o vínculo e a ida à outra obra.
        expect((await of(OPEN_PERIOD)).map((each) => each.kind)).toEqual(
          expect.arrayContaining(['VINCULO', 'TEMPORARIA']),
        );
        // Na anterior, que acabou em 15/08, a ida de 18/08 não aparece.
        expect(
          (await of(CLOSED_PERIOD)).some((each) => each.kind === 'TEMPORARIA'),
        ).toBe(false);
        const unknown = await app.inject({
          method: 'GET',
          url: `/funcionarios/${WORKER}/onde-esteve?periodo=nenhuma`,
        });
        expect(unknown.statusCode).toBeGreaterThanOrEqual(400);
      } finally {
        await app.inject({
          method: 'DELETE',
          url: `/funcionarios/${WORKER}/movimentacoes/${id}`,
          payload: {},
        });
      }
    });

    it('fica registrada em onde a pessoa esteve, e não mexe em mais nada', async () => {
      const antes = await snapshot();
      const obraAntes = (await whereOf()).worker.siteId;

      const registrada = await move({
        toSiteId: SPARE_SITE,
        start: '2026-08-18',
        end: '2026-08-19',
        reason: 'Ajudar na concretagem',
        reportedBy: 'Encarregado',
        source: 'ENCARREGADO',
      });
      expect(registrada.statusCode).toBe(201);
      const { id } = registrada.json() as { id: string };

      const onde = await whereOf();
      const temporaria = onde.whereabouts.find((each) => each.id === id);
      expect(temporaria).toMatchObject({
        kind: 'TEMPORARIA',
        formatted: '18/08/2026 a 19/08/2026',
        reason: 'Ajudar na concretagem',
        source: 'ENCARREGADO',
      });
      expect(temporaria?.from).not.toBe(temporaria?.site);
      expect(onde.whereabouts[0]?.kind).toBe('VINCULO');

      // Registro, e só registro: a obra do cadastro, a grade e a conta ficam
      // exatamente como estavam.
      expect(onde.worker.siteId).toBe(obraAntes);
      expect(await snapshot()).toBe(antes);

      // Não se sobrepõe a outra da mesma pessoa.
      const sobreposta = await move({
        toSiteId: SPARE_SITE,
        start: '2026-08-19',
        end: '2026-08-20',
      });
      expect(sobreposta.statusCode).toBe(400);

      expect(
        (
          await app.inject({
            method: 'DELETE',
            url: `/funcionarios/${WORKER}/movimentacoes/${id}`,
            payload: {},
          })
        ).statusCode,
      ).toBe(200);
      expect((await whereOf()).whereabouts.some((each) => each.id === id)).toBe(
        false,
      );
    });

    it('recusa fonte que não existe, destino igual à origem e dado faltando', async () => {
      const origem = (await whereOf()).worker.siteId;
      for (const payload of [
        {
          toSiteId: SPARE_SITE,
          start: '2026-08-18',
          end: '2026-08-19',
          source: 'PLANILHA',
        },
        { toSiteId: origem, start: '2026-08-18', end: '2026-08-19' },
        { toSiteId: SPARE_SITE, start: '2026-08-18' },
      ]) {
        expect((await move(payload)).statusCode).toBe(400);
      }
    });
  });

  describe('os apelidos e a busca', () => {
    interface Found {
      kind: string;
      id: string;
      name: string;
      matchedBy: string | null;
      siteId: string;
    }
    const find = async (q: string): Promise<readonly Found[]> =>
      (
        await app.inject({
          method: 'GET',
          url: `/busca?q=${encodeURIComponent(q)}`,
        })
      ).json() as readonly Found[];
    const nicknames = (
      kind: 'obras' | 'funcionarios',
      id: string,
      list: unknown,
    ) =>
      app.inject({
        method: 'PUT',
        url: `/${kind}/${id}/apelidos`,
        payload: { nicknames: list },
      });

    it('acha pessoa e obra pelo apelido, sem acento e sem caixa', async () => {
      const [pessoa] = await find('ALFINHA');
      expect(pessoa).toMatchObject({
        kind: 'WORKER',
        id: 'func-01',
        matchedBy: 'Alfinha',
      });
      // A pessoa leva a obra de agora, que é onde está o cadastro dela.
      expect(pessoa?.siteId).not.toBe('');

      const [obra] = await find('esquina');
      expect(obra).toMatchObject({ kind: 'SITE', id: SITE, siteId: SITE });
      expect(
        (
          (
            await app.inject({ method: 'GET', url: `/obras/${SITE}` })
          ).json() as { nicknames: string[] }
        ).nicknames,
      ).toEqual(['a da esquina']);
    });

    it('troca os apelidos de alguém, e dois cadastros não ficam com o mesmo', async () => {
      const outro = 'func-02';
      const repetido = await nicknames('funcionarios', outro, ['alfinha']);
      expect(repetido.statusCode).toBe(400);
      expect((repetido.json() as { erro: string }).erro).toMatch(
        /já é apelido de/,
      );
      // Nem o apelido de uma obra, que divide a mesma busca.
      expect(
        (await nicknames('funcionarios', outro, ['A da Esquina'])).statusCode,
      ).toBe(400);

      const trocado = await nicknames('funcionarios', outro, [
        ' Bravinho ',
        'bravinho',
      ]);
      expect(trocado.statusCode).toBe(200);
      expect(trocado.json()).toEqual({ nicknames: ['Bravinho'] });
      const [achado] = await find('bravinho');
      expect(achado?.id).toBe(outro);

      // O cadastro da obra dela mostra o apelido novo.
      const registration = (
        await app.inject({
          method: 'GET',
          url: `/obras/${achado?.siteId ?? ''}/funcionarios`,
        })
      ).json() as ReadonlyArray<{ id: string; nicknames: string[] }>;
      expect(registration.find((each) => each.id === outro)?.nicknames).toEqual(
        ['Bravinho'],
      );

      // Devolve o cadastro como o seed o tem.
      expect((await nicknames('funcionarios', outro, [])).statusCode).toBe(200);
    });

    it('recusa o que não é lista, e cadastro que não existe', async () => {
      expect(
        (await nicknames('funcionarios', 'func-01', 'Alfinha')).statusCode,
      ).toBe(400);
      expect(
        (await nicknames('obras', 'obra-que-nao-existe', [])).statusCode,
      ).toBe(400);
    });
  });

  describe('os lembretes da agenda', () => {
    interface Agenda {
      month: string;
      today: string;
      reminders: ReadonlyArray<{
        id: string;
        day: string;
        formatted: string;
        text: string;
        done: boolean;
      }>;
    }
    const agendaOf = async (query = ''): Promise<Agenda> =>
      (
        await app.inject({ method: 'GET', url: `/lembretes${query}` })
      ).json() as Agenda;

    it('sem mês, abre no mês de hoje, só com o que foi anotado nele', async () => {
      const agenda = await agendaOf();
      expect(agenda.month).toBe('2026-08');
      expect(agenda.today).toBe('2026-08-26');
      // O de setembro fica para setembro.
      expect(
        agenda.reminders.every((each) => each.day.startsWith('2026-08')),
      ).toBe(true);
      expect(agenda.reminders.length).toBeGreaterThan(0);
      expect((await agendaOf('?mes=2026-09')).reminders.length).toBeGreaterThan(
        0,
      );
    });

    it('anota, conclui sem apagar, e apaga o que foi anotado errado', async () => {
      const anotado = await app.inject({
        method: 'POST',
        url: '/lembretes',
        payload: { day: '2026-08-27', text: '  Ligar para o   fornecedor ' },
      });
      expect(anotado.statusCode).toBe(201);
      const { id } = anotado.json() as { id: string };
      const doDia = async () =>
        (await agendaOf()).reminders.find((each) => each.id === id);
      expect(await doDia()).toMatchObject({
        day: '2026-08-27',
        formatted: '27/08/2026',
        text: 'Ligar para o fornecedor',
        done: false,
      });

      const concluido = await app.inject({
        method: 'PUT',
        url: `/lembretes/${id}/concluido`,
        payload: { done: true },
      });
      expect(concluido.statusCode).toBe(200);
      // Concluir não apaga: continua na agenda, marcado.
      expect((await doDia())?.done).toBe(true);

      expect(
        (
          await app.inject({
            method: 'DELETE',
            url: `/lembretes/${id}`,
            payload: {},
          })
        ).statusCode,
      ).toBe(200);
      expect(await doDia()).toBeUndefined();
      const deNovo = await app.inject({
        method: 'DELETE',
        url: `/lembretes/${id}`,
        payload: {},
      });
      expect(deNovo.statusCode).toBe(400);
    });

    it('recusa lembrete vazio, longo demais ou sem dia', async () => {
      for (const payload of [
        { day: '2026-08-27', text: '   ' },
        { day: '2026-08-27', text: 'a'.repeat(201) },
        { text: 'Sem dia' },
      ]) {
        const response = await app.inject({
          method: 'POST',
          url: '/lembretes',
          payload,
        });
        expect(response.statusCode).toBe(400);
      }
    });
  });

  describe('o histórico de alterações', () => {
    interface Line {
      id: number;
      at: string;
      action: string;
      label: string;
      params: Record<string, string>;
      body: Record<string, unknown> | null;
    }
    const historyOf = async (query = ''): Promise<readonly Line[]> =>
      (
        await app.inject({ method: 'GET', url: `/historico${query}` })
      ).json() as readonly Line[];

    it('toda escrita que deu certo deixa uma linha, e a recusada não', async () => {
      const antes = await prisma.historyEntry.count();

      const lancou = await app.inject({
        method: 'POST',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/lancamentos`,
        payload: { workerId: WORKER, day: '2026-08-21', kind: 'SICK_NOTE' },
      });
      expect(lancou.statusCode).toBe(201);
      const apagou = await app.inject({
        method: 'DELETE',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/lancamentos/${WORKER}/2026-08-21`,
        payload: {},
      });
      expect(apagou.statusCode).toBe(200);

      // Recusada: sábado não se abona, e nada muda — nada a registrar.
      const recusada = await app.inject({
        method: 'POST',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/abono-do-dia`,
        payload: { day: '2026-08-22' },
      });
      expect(recusada.statusCode).toBe(400);

      expect(await prisma.historyEntry.count()).toBe(antes + 2);
      const [ultima, penultima] = await historyOf();
      expect(ultima).toMatchObject({
        action:
          'DELETE /periodos/:periodId/obras/:siteId/lancamentos/:workerId/:day',
        label: 'Apagou o lançamento de um dia',
        params: {
          periodId: OPEN_PERIOD,
          siteId: SITE,
          workerId: WORKER,
          day: '2026-08-21',
        },
      });
      expect(penultima).toMatchObject({
        label: 'Lançou um dia',
        body: { workerId: WORKER, day: '2026-08-21', kind: 'SICK_NOTE' },
      });
      expect(Number.isNaN(Date.parse(ultima?.at ?? ''))).toBe(false);
    });

    it('guarda o que mudou na empresa, mas não a imagem do logo', async () => {
      const empresa = (
        await app.inject({ method: 'GET', url: '/empresa' })
      ).json() as { name: string; city: string };
      const logo = await app.inject({ method: 'GET', url: '/empresa/logo' });
      const dataUrl = `data:${String(logo.headers['content-type'])};base64,${logo.rawPayload.toString('base64')}`;

      const salvou = await app.inject({
        method: 'PUT',
        url: '/empresa',
        payload: { name: empresa.name, city: empresa.city, logo: dataUrl },
      });
      expect(salvou.statusCode).toBe(200);

      const [ultima] = await historyOf();
      expect(ultima).toMatchObject({
        label: 'Alterou os dados da empresa',
        body: { name: empresa.name, city: empresa.city, logo: '[imagem]' },
      });
    });

    it('o da obra na quinzena traz só o que é dela, numa frase com o nome', async () => {
      const escreve = async (
        method: 'POST' | 'DELETE' | 'PUT',
        url: string,
        payload: Record<string, unknown> = {},
      ): Promise<void> => {
        const response = await app.inject({ method, url, payload });
        expect(response.statusCode).toBeLessThan(300);
      };
      const obra1 = `/periodos/${OPEN_PERIOD}/obras/${SITE}`;
      const obra2 = `/periodos/${OPEN_PERIOD}/obras/${SPARE_SITE}`;

      await escreve('POST', `${obra1}/lancamentos`, {
        workerId: WORKER,
        day: '2026-08-21',
        kind: 'ABSENCE',
        waived: true,
      });
      await escreve('DELETE', `${obra1}/lancamentos/${WORKER}/2026-08-21`);
      // Da outra obra: nem o lançamento, que diz a obra no endereço, nem a
      // observação, que só diz a pessoa.
      await escreve('POST', `${obra2}/lancamentos`, {
        workerId: 'func-08',
        day: '2026-08-21',
        kind: 'SICK_NOTE',
      });
      await escreve('DELETE', `${obra2}/lancamentos/func-08/2026-08-21`);
      const nota = (
        (
          await app.inject({ method: 'GET', url: `${obra2}/apuracao` })
        ).json() as { workers: ReadonlyArray<{ id: string; note: string }> }
      ).workers.find((each) => each.id === 'func-08')?.note;
      const observacao = `/periodos/${OPEN_PERIOD}/funcionarios/func-08/observacao`;
      await escreve('PUT', observacao, { text: 'conferir o atestado' });
      await escreve('PUT', observacao, { text: nota ?? '' });

      const linhas = (
        await app.inject({ method: 'GET', url: `${obra1}/historico?limite=2` })
      ).json() as ReadonlyArray<{ id: number; at: string; text: string }>;
      expect(linhas.map((linha) => linha.text)).toEqual([
        'Apagou o lançamento de um dia — Alfa Fulano, 21/08',
        'Lançou um dia — Alfa Fulano, 21/08, falta abonada',
      ]);

      const errado = await app.inject({
        method: 'GET',
        url: `${obra1}/historico?limite=51`,
      });
      expect(errado.statusCode).toBe(400);
    });

    it('sai do mais recente para o mais antigo, uma página por vez', async () => {
      const primeira = await historyOf('?limite=2');
      expect(primeira).toHaveLength(2);
      expect((primeira[0]?.id ?? 0) > (primeira[1]?.id ?? 0)).toBe(true);

      const seguinte = await historyOf(`?limite=2&antes=${primeira[1]?.id}`);
      expect(seguinte.every((line) => line.id < (primeira[1]?.id ?? 0))).toBe(
        true,
      );

      const errado = await app.inject({
        method: 'GET',
        url: '/historico?limite=0',
      });
      expect(errado.statusCode).toBe(400);
    });
  });

  describe('abonar o dia da obra inteira', () => {
    interface Cell {
      status: string;
      waived: boolean;
      forfeits: boolean;
    }
    const DAY = '2026-08-20';
    const columnOf = async (): Promise<ReadonlyMap<string, Cell>> => {
      const apuracao = (
        await app.inject({
          method: 'GET',
          url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/apuracao`,
        })
      ).json() as {
        workers: ReadonlyArray<{
          id: string;
          tally: {
            days: ReadonlyArray<Cell & { day: string; elsewhere: boolean }>;
          };
        }>;
      };
      const column = new Map<string, Cell>();
      for (const worker of apuracao.workers) {
        const cell = worker.tally.days.find((each) => each.day === DAY);
        if (
          cell !== undefined &&
          !cell.elsewhere &&
          cell.status !== 'BEFORE_ADMISSION' &&
          cell.status !== 'AFTER_DEPARTURE'
        ) {
          column.set(worker.id, {
            status: cell.status,
            waived: cell.waived,
            forfeits: cell.forfeits,
          });
        }
      }
      return column;
    };

    it('abona o dia de todo mundo num gesto, e desfaz do mesmo jeito', async () => {
      const antes = await columnOf();
      expect(antes.size).toBeGreaterThan(1);

      const abonar = await app.inject({
        method: 'POST',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/abono-do-dia`,
        payload: { day: DAY },
      });
      expect(abonar.statusCode).toBe(200);
      expect((abonar.json() as { changed: number }).changed).toBeGreaterThan(0);

      // Ninguém da coluna perde a gratificação por este dia, e quem estava
      // presente passa a ter o dia abonado.
      const abonado = await columnOf();
      for (const [id, cell] of abonado) {
        expect(cell.forfeits, id).toBe(false);
        if (antes.get(id)?.status === 'WORKED' && !antes.get(id)?.waived) {
          // Presença sem lançamento, ou trabalho lançado à mão: o segundo
          // fica como está, e o primeiro vira falta abonada.
          expect(['ABSENT', 'WORKED'], id).toContain(cell.status);
        }
      }

      const desfazer = await app.inject({
        method: 'DELETE',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/abono-do-dia/${DAY}`,
        payload: {},
      });
      expect(desfazer.statusCode).toBe(200);

      // Volta exatamente ao que era — a falta de verdade que havia no dia
      // inclusive, que um desfazer sem memória teria virado presença paga.
      expect(await columnOf()).toEqual(antes);
    });

    it('o que foi clicado à mão depois do gesto é de quem clicou, e o desfazer não toca', async () => {
      await app.inject({
        method: 'POST',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/abono-do-dia`,
        payload: { day: DAY },
      });
      // Alguém trabalhou no feriado, e isso foi lançado depois.
      await app.inject({
        method: 'POST',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/lancamentos`,
        payload: { workerId: WORKER, day: DAY, kind: 'WORKED' },
      });
      await app.inject({
        method: 'DELETE',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/abono-do-dia/${DAY}`,
        payload: {},
      });
      expect((await columnOf()).get(WORKER)?.status).toBe('WORKED');
      expect(
        await prisma.dailyEntry.count({
          where: { workerId: WORKER, onDay: new Date(`${DAY}T00:00:00.000Z`) },
        }),
      ).toBe(1);
      // Devolve o dia como o seed o tem — uma falta — para os testes seguintes.
      await app.inject({
        method: 'POST',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/lancamentos`,
        payload: { workerId: WORKER, day: DAY, kind: 'ABSENCE' },
      });
    });

    it('recusa o fim de semana e a quinzena fechada', async () => {
      const sabado = await app.inject({
        method: 'POST',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/abono-do-dia`,
        payload: { day: '2026-08-22' },
      });
      expect(sabado.statusCode).toBe(400);
      expect((sabado.json() as { erro: string }).erro).toMatch(/fim de semana/);

      const fechada = await app.inject({
        method: 'POST',
        url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/abono-do-dia`,
        payload: { day: '2026-08-05' },
      });
      expect(fechada.statusCode).toBe(400);
      expect((fechada.json() as { erro: string }).erro).toMatch(/fechado/);
    });
  });

  describe('arquivar um fechamento', () => {
    const post = (url: string) =>
      app.inject({ method: 'POST', url, payload: {} });

    it('sai da lista do dia a dia, continua consultável e continua fechado', async () => {
      const criado = await app.inject({
        method: 'POST',
        url: '/periodos',
        payload: { start: '2026-07-16', end: '2026-07-31' },
      });
      expect(criado.statusCode).toBe(201);
      const { id } = criado.json() as { id: string };
      await post(`/periodos/${id}/abertura`);

      // Aberto não se arquiva: seria uma quinzena em uso sumindo de vista.
      const cedo = await post(`/periodos/${id}/arquivamento`);
      expect(cedo.statusCode).toBe(400);

      expect((await post(`/periodos/${id}/fechamento`)).statusCode).toBe(200);
      const arquivado = await post(`/periodos/${id}/arquivamento`);
      expect(arquivado.statusCode).toBe(200);
      expect(arquivado.json()).toEqual({ id, archivedOn: '2026-08-26' });

      const naLista = async (): Promise<boolean> => {
        const obras = (
          await app.inject({ method: 'GET', url: '/obras' })
        ).json() as ReadonlyArray<{ periods: ReadonlyArray<{ id: string }> }>;
        return obras.some((obra) => obra.periods.some((p) => p.id === id));
      };
      expect(await naLista()).toBe(false);

      // Consultável: aparece entre os fechamentos da empresa, dizendo que é
      // arquivado, e a apuração dele abre pelo endereço — fechada.
      const periodos = (
        await app.inject({ method: 'GET', url: '/periodos' })
      ).json() as ReadonlyArray<{ id: string; archivedOn: string | null }>;
      expect(periodos.find((p) => p.id === id)?.archivedOn).toBe('2026-08-26');
      const apuracao = await app.inject({
        method: 'GET',
        url: `/periodos/${id}/obras/${SITE}/apuracao`,
      });
      expect(apuracao.statusCode).toBe(200);
      expect(
        (apuracao.json() as { period: { status: string; archivedOn: string } })
          .period,
      ).toMatchObject({ status: 'CLOSED', archivedOn: '2026-08-26' });

      // Fechado em tudo: o cálculo não é prévia, e o lançamento é recusado.
      const calculo = (
        await app.inject({
          method: 'GET',
          url: `/periodos/${id}/obras/${SITE}/calculo`,
        })
      ).json() as { period: { provisional: boolean } };
      expect(calculo.period.provisional).toBe(false);
      const lancamento = await app.inject({
        method: 'POST',
        url: `/periodos/${id}/obras/${SITE}/lancamentos`,
        payload: { workerId: WORKER, day: '2026-07-20', kind: 'ABSENCE' },
      });
      expect(lancamento.statusCode).toBe(400);

      // Não reabre arquivado, e não arquiva duas vezes.
      const reabrir = await post(`/periodos/${id}/reabertura`);
      expect(reabrir.statusCode).toBe(400);
      expect((reabrir.json() as { erro: string }).erro).toMatch(
        /desarquive antes de reabrir/,
      );
      expect((await post(`/periodos/${id}/arquivamento`)).statusCode).toBe(400);

      // Desarquivar traz de volta, e aí reabre.
      expect((await post(`/periodos/${id}/desarquivamento`)).statusCode).toBe(
        200,
      );
      expect(await naLista()).toBe(true);
      expect((await post(`/periodos/${id}/desarquivamento`)).statusCode).toBe(
        400,
      );
      expect((await post(`/periodos/${id}/reabertura`)).statusCode).toBe(200);
    });
  });

  describe('o fechamento mensal', () => {
    interface Totals {
      people: number;
      absentDays: number;
      waivedDays: number;
      sickNoteDays: number;
      partialDays: number;
      notes: number;
    }

    it('agosto é a soma dos dois fechamentos de agosto', async () => {
      const mensal = (
        await app.inject({
          method: 'GET',
          url: '/fechamento-mensal?mes=2026-08',
        })
      ).json() as { totals: Totals & { basketEligible: number } };

      const soma = { faltas: 0, abonos: 0, atestados: 0, meias: 0, notas: 0 };
      for (const period of [CLOSED_PERIOD, OPEN_PERIOD]) {
        const { totals } = (
          await app.inject({
            method: 'GET',
            url: `/periodos/${period}/relatorio-fechamento`,
          })
        ).json() as { totals: Totals };
        soma.faltas += totals.absentDays;
        soma.abonos += totals.waivedDays;
        soma.atestados += totals.sickNoteDays;
        soma.meias += totals.partialDays;
        soma.notas += totals.notes;
      }
      expect(soma.faltas).toBeGreaterThan(0);
      expect({
        faltas: mensal.totals.absentDays,
        abonos: mensal.totals.waivedDays,
        atestados: mensal.totals.sickNoteDays,
        meias: mensal.totals.partialDays,
        notas: mensal.totals.notes,
      }).toEqual(soma);

      // A cesta que vem dentro do mensal é a mesma do relatório da cesta.
      const cesta = (
        await app.inject({ method: 'GET', url: '/cesta-basica?mes=2026-08' })
      ).json() as { eligible: number; notEligible: number };
      expect(mensal.totals.people).toBe(cesta.eligible + cesta.notEligible);
      expect(mensal.totals.basketEligible).toBe(cesta.eligible);
    });

    it('sai em PDF, e recusa o mês escrito de outro jeito', async () => {
      const pdf = await app.inject({
        method: 'GET',
        url: '/fechamento-mensal.pdf?mes=2026-08',
      });
      expect(pdf.statusCode).toBe(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
      expect(
        (await PDFDocument.load(pdf.rawPayload)).getPageCount(),
      ).toBeGreaterThan(0);

      const errado = await app.inject({
        method: 'GET',
        url: '/fechamento-mensal?mes=agosto',
      });
      expect(errado.statusCode).toBe(400);
    });
  });

  describe('a cesta básica', () => {
    interface Line {
      name: string;
      reasons: string[];
    }
    interface Basket {
      eligible: number;
      notEligible: number;
      sections: ReadonlyArray<{
        site: string;
        eligible: readonly Line[];
        notEligible: readonly Line[];
      }>;
    }
    const basketOf = async (query: string): Promise<Basket> =>
      (
        await app.inject({ method: 'GET', url: `/cesta-basica${query}` })
      ).json() as Basket;

    it('tira a cesta de quem tem falta não abonada na apuração do mês', async () => {
      const basket = await basketOf('?mes=2026-08');
      const lines = basket.sections.flatMap((each) => [
        ...each.eligible,
        ...each.notEligible,
      ]);
      // Uma linha por pessoa, mesmo para quem trocou de obra no mês.
      expect(new Set(lines.map((each) => each.name)).size).toBe(lines.length);
      expect(basket.eligible + basket.notEligible).toBe(lines.length);
      expect(basket.eligible).toBeGreaterThan(0);

      // A falta que conta é a mesma que a apuração diz que zera a
      // gratificação: lançada, em dia útil, e não abonada.
      const faltosos = new Set<string>();
      const obras = (
        await app.inject({ method: 'GET', url: '/obras' })
      ).json() as ReadonlyArray<{ id: string }>;
      for (const period of [CLOSED_PERIOD, OPEN_PERIOD]) {
        for (const { id } of obras) {
          const apuracao = (
            await app.inject({
              method: 'GET',
              url: `/periodos/${period}/obras/${id}/apuracao`,
            })
          ).json() as {
            workers?: ReadonlyArray<{
              name: string;
              tally: {
                days: ReadonlyArray<{ status: string; forfeits: boolean }>;
              };
            }>;
          };
          for (const worker of apuracao.workers ?? []) {
            if (
              worker.tally.days.some(
                (day) => day.status === 'ABSENT' && day.forfeits,
              )
            ) {
              faltosos.add(worker.name);
            }
          }
        }
      }
      expect(faltosos.size).toBeGreaterThan(0);
      for (const name of faltosos) {
        const line = lines.find((each) => each.name === name);
        expect(line?.reasons, name).toContain('FALTA');
      }
    });

    it('diz quem saiu no mês, em vez de sumir com a pessoa', async () => {
      const basket = await basketOf('?mes=2026-08');
      const saiu = basket.sections
        .flatMap((each) => each.notEligible)
        .filter((each) => each.reasons.includes('SAIU_NO_MES'));
      expect(saiu.length).toBeGreaterThan(0);
    });

    it('sai em PDF, da empresa ou de uma obra', async () => {
      const pdf = await app.inject({
        method: 'GET',
        url: '/cesta-basica.pdf?mes=2026-08',
      });
      expect(pdf.statusCode).toBe(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
      expect(
        (await PDFDocument.load(pdf.rawPayload)).getPageCount(),
      ).toBeGreaterThan(0);

      const umaObra = await basketOf(`?mes=2026-08&obra=${SITE}`);
      expect(umaObra.sections.length).toBeLessThanOrEqual(1);
    });

    it('recusa o mês escrito de outro jeito', async () => {
      for (const mes of ['', '?mes=08/2026', '?mes=2026-13']) {
        const response = await app.inject({
          method: 'GET',
          url: `/cesta-basica${mes}`,
        });
        expect(response.statusCode).toBe(400);
      }
    });
  });

  describe('o relatório de remuneração', () => {
    interface CalculoWorker {
      name: string;
      breakdown: {
        outOfCalculation: boolean;
        toReceive: { cents: number };
      } | null;
      paidAt?: string;
    }
    interface ReportLine {
      kind: string;
      name: string;
      breakdown?: unknown;
      paidAt?: string;
    }
    interface Report {
      provisional: boolean;
      sections: ReadonlyArray<{ site: string; lines: readonly ReportLine[] }>;
      totals: { toReceive: { cents: number }; people: number };
    }

    const reportOf = async (period: string, query = ''): Promise<Report> =>
      (
        await app.inject({
          method: 'GET',
          url: `/periodos/${period}/relatorio-remuneracao${query}`,
        })
      ).json() as Report;

    it.each([
      ['fechada', CLOSED_PERIOD, false],
      ['aberta', OPEN_PERIOD, true],
    ])(
      'na quinzena %s, cada linha é a da tela, ao centavo',
      async (_label, period, provisional) => {
        const report = await reportOf(period);
        expect(report.provisional).toBe(provisional);

        // Todas as obras cadastradas, e não uma lista fixa: outro teste desta
        // suíte pode ter criado uma, e o relatório é da empresa inteira.
        const obras = (
          await app.inject({ method: 'GET', url: '/obras' })
        ).json() as ReadonlyArray<{ id: string }>;

        let totalDaTela = 0;
        let pessoas = 0;
        for (const { id: site } of obras) {
          const calculo = (
            await app.inject({
              method: 'GET',
              url: `/periodos/${period}/obras/${site}/calculo`,
            })
          ).json() as {
            period: { site: string };
            workers: readonly CalculoWorker[];
          };
          const section = report.sections.find(
            (each) => each.site === calculo.period.site,
          );
          // Obra sem ninguém na quinzena não tem seção: nada a pagar nela.
          if (calculo.workers.length === 0) continue;
          expect(section).toBeDefined();

          for (const worker of calculo.workers) {
            pessoas += 1;
            const line = section?.lines.find(
              (each) => each.name === worker.name,
            );
            if (worker.breakdown === null) {
              expect(line).toMatchObject({
                kind: 'PAID_ELSEWHERE',
                paidAt: worker.paidAt,
              });
            } else if (worker.breakdown.outOfCalculation) {
              expect(line?.kind).toBe('OUT_OF_CALCULATION');
            } else {
              // O mesmo objeto, campo a campo: o papel não tem conta própria.
              expect(line?.kind).toBe('CALCULATED');
              expect(line?.breakdown).toEqual(worker.breakdown);
              totalDaTela += worker.breakdown.toReceive.cents;
            }
          }
        }

        expect(report.totals.people).toBe(pessoas);
        expect(report.totals.toReceive.cents).toBe(totalDaTela);
      },
    );

    it('sai em PDF, da empresa inteira ou de uma obra só', async () => {
      const inteiro = await app.inject({
        method: 'GET',
        url: `/periodos/${CLOSED_PERIOD}/relatorio-remuneracao.pdf`,
      });
      expect(inteiro.statusCode).toBe(200);
      expect(inteiro.headers['content-type']).toBe('application/pdf');
      expect(
        (await PDFDocument.load(inteiro.rawPayload)).getPageCount(),
      ).toBeGreaterThan(0);

      const umaObra = await reportOf(CLOSED_PERIOD, `?obra=${SITE}`);
      expect(umaObra.sections).toHaveLength(1);

      const inexistente = await app.inject({
        method: 'GET',
        url: `/periodos/${CLOSED_PERIOD}/relatorio-remuneracao?obra=obra-que-nao-existe`,
      });
      expect(inexistente.statusCode).toBe(400);
      expect((inexistente.json() as { erro: string }).erro).toMatch(
        /não encontrada/,
      );
    });
  });

  describe('a observação do período', () => {
    const noteOf = async (worker: string): Promise<string | undefined> => {
      const body = (
        await app.inject({
          method: 'GET',
          url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/apuracao`,
        })
      ).json() as { workers: ReadonlyArray<{ id: string; note: string }> };
      return body.workers.find((each) => each.id === worker)?.note;
    };

    it('escreve o recado, e apagar o texto apaga o recado', async () => {
      const escrita = await app.inject({
        method: 'PUT',
        url: `/periodos/${OPEN_PERIOD}/funcionarios/${WORKER}/observacao`,
        payload: { text: '  Empréstimo em folha:   descontar na próxima.  ' },
      });
      expect(escrita.statusCode).toBe(200);
      // Espaços das pontas e do meio ficam arrumados: é um recado, não um
      // desenho.
      expect(await noteOf(WORKER)).toBe(
        'Empréstimo em folha: descontar na próxima.',
      );

      await app.inject({
        method: 'PUT',
        url: `/periodos/${OPEN_PERIOD}/funcionarios/${WORKER}/observacao`,
        payload: { text: '   ' },
      });
      expect(await noteOf(WORKER)).toBe('');
      expect(
        await prisma.periodNote.count({
          where: { periodId: OPEN_PERIOD, workerId: WORKER },
        }),
      ).toBe(0);
    });

    it('recusa recado longo demais', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/periodos/${OPEN_PERIOD}/funcionarios/${WORKER}/observacao`,
        payload: { text: 'x'.repeat(501) },
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /o limite é 500/,
      );
    });

    it('recusa mexer na observação de quinzena fechada', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/periodos/${CLOSED_PERIOD}/funcionarios/${WORKER}/observacao`,
        payload: { text: 'tarde demais' },
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /reabra-o para mudar a observação/,
      );
    });

    it('mostra na apuração o recado que o seed escreveu', async () => {
      const body = (
        await app.inject({
          method: 'GET',
          url: `/periodos/${OPEN_PERIOD}/obras/obra-3/apuracao`,
        })
      ).json() as { workers: ReadonlyArray<{ note: string }> };
      expect(
        body.workers.some((each) => each.note.includes('Empréstimo')),
      ).toBe(true);
    });
  });

  describe('a empresa que emite o recibo', () => {
    it('vem do cadastro, com o logo, e aparece no recibo', async () => {
      const cadastro = (
        await app.inject({ method: 'GET', url: '/empresa' })
      ).json() as { configured: boolean; name: string; hasLogo: boolean };
      expect(cadastro).toMatchObject({
        configured: true,
        name: 'Construtora Exemplo Ltda',
        hasLogo: true,
      });

      const logo = await app.inject({ method: 'GET', url: '/empresa/logo' });
      expect(logo.statusCode).toBe(200);
      expect(logo.headers['content-type']).toBe('image/png');

      const recibo = (
        await app.inject({
          method: 'GET',
          url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/funcionarios/${WORKER}/recibo`,
        })
      ).json() as { text: string; place: string };
      // Quem paga abre a frase, e a praça fecha o documento.
      expect(recibo.text).toContain('RECEBI DE CONSTRUTORA EXEMPLO LTDA');
      expect(recibo.place).toBe('CIDADE INVENTADA, 26/08/2026');
    });

    it('recusa nome ou cidade em branco', async () => {
      const semNome = await app.inject({
        method: 'PUT',
        url: '/empresa',
        payload: { name: '  ', city: 'Cidade Inventada' },
      });
      expect(semNome.statusCode).toBe(400);
      expect((semNome.json() as { erro: string }).erro).toMatch(
        /Nome da empresa não pode ser vazio/,
      );

      const semCidade = await app.inject({
        method: 'PUT',
        url: '/empresa',
        payload: { name: 'Construtora Exemplo Ltda', city: '' },
      });
      expect((semCidade.json() as { erro: string }).erro).toMatch(
        /é a praça do recibo/,
      );
    });

    it('diz o limite do logo mesmo quando o arquivo é bem maior que ele', async () => {
      // Um PNG de ~1 MB: antes, o corpo estourava o limite do servidor e a
      // pessoa recebia 413 sem frase nenhuma, em vez de saber que o teto do
      // logo é 300 KB.
      const resposta = await app.inject({
        method: 'PUT',
        url: '/empresa',
        payload: {
          name: 'Construtora Exemplo Ltda',
          city: 'Cidade Inventada',
          logo: `data:image/png;base64,${'A'.repeat(1_400_000)}`,
        },
      });
      expect(resposta.statusCode).toBe(400);
      expect((resposta.json() as { erro: string }).erro).toMatch(
        /limite é 300 KB/,
      );
    });

    it('e recusa em português o que passa até do limite do servidor', async () => {
      const resposta = await app.inject({
        method: 'PUT',
        url: '/empresa',
        payload: {
          name: 'Construtora Exemplo Ltda',
          city: 'Cidade Inventada',
          logo: `data:image/png;base64,${'A'.repeat(3_000_000)}`,
        },
      });
      expect(resposta.statusCode).toBe(413);
      expect((resposta.json() as { erro: string }).erro).toMatch(
        /grande demais/,
      );
    });

    it('recusa logo que não é imagem, e o grande demais', async () => {
      const tipo = await app.inject({
        method: 'PUT',
        url: '/empresa',
        payload: {
          name: 'Construtora Exemplo Ltda',
          city: 'Cidade Inventada',
          logo: 'data:application/pdf;base64,QQ==',
        },
      });
      expect(tipo.statusCode).toBe(400);
      expect((tipo.json() as { erro: string }).erro).toMatch(/PNG ou JPEG/);

      const grande = await app.inject({
        method: 'PUT',
        url: '/empresa',
        payload: {
          name: 'Construtora Exemplo Ltda',
          city: 'Cidade Inventada',
          logo: `data:image/png;base64,${'A'.repeat(500_000)}`,
        },
      });
      expect(grande.statusCode).toBe(400);
      expect((grande.json() as { erro: string }).erro).toMatch(
        /o limite é 300 KB/,
      );
    });

    it('sem empresa cadastrada, não há recibo a emitir', async () => {
      // O papel diria de quem a pessoa recebeu sem dizer de quem.
      const guardada = await prisma.company.findUnique({
        where: { id: 'empresa' },
      });
      await prisma.company.deleteMany();
      try {
        const response = await app.inject({
          method: 'GET',
          url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/funcionarios/${WORKER}/recibo`,
        });
        expect(response.statusCode).toBe(400);
        expect((response.json() as { erro: string }).erro).toMatch(
          /Cadastre os dados da empresa antes de emitir recibo/,
        );
      } finally {
        if (guardada !== null) await prisma.company.create({ data: guardada });
      }
    });
  });

  describe('as folhas de ponto', () => {
    // A obra 1 é de folha semanal; a 2, diária; a 3 não usa folha.
    const paginas = async (url: string): Promise<number> => {
      const response = await app.inject({ method: 'GET', url });
      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toBe('application/pdf');
      return (await PDFDocument.load(response.rawPayload)).getPageCount();
    };

    it('sai em PDF, da semana da obra semanal', async () => {
      expect(
        await paginas(`/obras/${SITE}/folha-semanal.pdf?semana=2026-08-24`),
      ).toBeGreaterThan(0);
    });

    it('sai do dia, na obra que assina por dia', async () => {
      expect(
        await paginas(`/obras/${SPARE_SITE}/folha-diaria.pdf?dia=2026-08-24`),
      ).toBe(1);
    });

    it('dá uma folha por dia útil, na semana inteira da obra diária', async () => {
      // Segunda a sábado: seis folhas, uma por dia, num maço só.
      expect(
        await paginas(
          `/obras/${SPARE_SITE}/folhas-da-semana.pdf?semana=2026-08-24`,
        ),
      ).toBe(6);
    });

    it('junta num maço as obras ativas de cada tipo', async () => {
      expect(
        await paginas('/folhas-semanais.pdf?semana=2026-08-24'),
      ).toBeGreaterThan(0);
      expect(
        await paginas('/folhas-diarias.pdf?dia=2026-08-24'),
      ).toBeGreaterThan(0);
    });

    it('recusa a folha do tipo que a obra não usa, e a da obra sem folha', async () => {
      const trocada = await app.inject({
        method: 'GET',
        url: `/obras/${SITE}/folha-diaria.pdf?dia=2026-08-24`,
      });
      expect(trocada.statusCode).toBe(400);
      expect((trocada.json() as { erro: string }).erro).toMatch(
        /é de folha semanal: imprima a folha da semana/,
      );

      const semFolha = await app.inject({
        method: 'GET',
        url: '/obras/obra-3/folha-semanal.pdf?semana=2026-08-24',
      });
      expect(semFolha.statusCode).toBe(400);
      expect((semFolha.json() as { erro: string }).erro).toMatch(
        /não usa folha de ponto/,
      );
    });

    it('recusa a folha de uma semana em que a obra não tinha ninguém', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/obras/${SITE}/folha-semanal.pdf?semana=2020-01-06`,
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /Ninguém está na obra Obra Rua Inventada na semana de 06\/01\/2020/,
      );
    });
  });

  describe('what it refuses, in Portuguese and without a stack trace', () => {
    it('hands over a receipt from an open period, marked as a preview', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/funcionarios/${WORKER}/recibo`,
      });
      expect(response.statusCode).toBe(200);
      const body = response.json() as { provisional?: string; text: string };
      expect(body.provisional).toMatch(/^PRÉVIA/);
      expect(body.text.startsWith('PRÉVIA')).toBe(true);
    });

    it('refuses a record on a closed period', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/periodos/${CLOSED_PERIOD}/obras/${SITE}/lancamentos`,
        payload: { workerId: WORKER, day: '2026-08-03' },
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /reabra-o para corrigir/,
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
        payload: {},
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { erro: string }).erro).toMatch(
        /reabra-o para corrigir/,
      );
    });

    it('hands over the PDF of an open period too, as a preview', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/periodos/${OPEN_PERIOD}/obras/${SITE}/recibos.pdf`,
      });
      expect(response.statusCode).toBe(200);
    });

    it('refuses to close what is not open', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/periodos/${CLOSED_PERIOD}/fechamento`,
        payload: {},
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
