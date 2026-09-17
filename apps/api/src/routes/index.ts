import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import type { Receipt, WageBase } from '@portagentecontrole/domain';
import type { Cents } from '@portagentecontrole/domain';
import {
  Advances,
  Attendance,
  DomainError,
  Money,
  Periods,
  Receipts,
  Wages,
  WorkDates,
} from '@portagentecontrole/domain';
import type {
  Repository,
  SitePeriodRecord,
  WorkerTallyInput,
} from '../repository.js';
import * as present from '../presenter.js';
import { receiptsPdf } from '../pdf/receipt-pdf.js';

/**
 * The vertical slice, over HTTP.
 *
 * The address says what the work is about: the **period** belongs to the
 * company, and everything that reads or prices a grid happens inside one
 * **site** of it — `/periodos/:periodId/obras/:siteId/...`. Closing is the one
 * thing that is the company's, and it has no site in its address.
 *
 * No rule is decided here. Every route loads data, hands it to the domain and
 * renders what comes back — a route that starts deciding is a rule that stopped
 * being testable without a server.
 */
export function registerRoutes(
  app: FastifyInstance,
  repository: Repository,
  clock: Clock,
): void {
  app.get('/saude', async () => ({ status: 'ok', hoje: clock.today() }));

  /** The company's periods, with no site in sight. */
  app.get('/periodos', async () => {
    const periods = await repository.periods();
    return Promise.all(
      periods.map(async (record) => ({
        id: record.id,
        ...present.period(record.period),
        conferredSites: [...(await repository.conferredSitesOf(record.id))],
      })),
    );
  });

  /**
   * The sites, each carrying the same company periods — and, per period, the
   * one thing that is the site's own: whether it has been checked.
   */
  app.get('/obras', async () => {
    const [sites, periods] = await Promise.all([
      repository.sites(),
      repository.periods(),
    ]);
    const conferred = new Map(
      await Promise.all(
        periods.map(
          async (record) =>
            [record.id, await repository.conferredSitesOf(record.id)] as const,
        ),
      ),
    );

    return sites.map((site) => ({
      id: site.id,
      name: site.name,
      periods: periods.map((record) => ({
        id: record.id,
        ...present.period(record.period),
        conferred: conferred.get(record.id)?.has(site.id) ?? false,
      })),
    }));
  });

  /**
   * Criar um fechamento, com as datas que o operador escolheu.
   *
   * Ele nasce `NOT_OPENED`: existe, e ainda não recebe lançamento. É o estado
   * que o enum sempre teve e que nada alcançava.
   */
  app.post<{ Body: { id?: string; start?: string; end?: string } }>(
    '/periodos',
    async (request, reply) => {
      const body = request.body;
      if (body.start === undefined || body.end === undefined) {
        throw new DomainError(
          'Informe a data inicial e a final do fechamento.',
        );
      }

      const start = WorkDates.workDate(body.start);
      const end = WorkDates.workDate(body.end);
      // Constrói o período para o domínio recusar o intervalo invertido antes
      // de qualquer coisa tocar o banco.
      Periods.period(start, end, 'NOT_OPENED');

      // Dois fechamentos sobre o mesmo dia fariam o dia ser apurado duas
      // vezes, e pago duas vezes: o lançamento é único por pessoa e dia, então
      // o segundo período leria o dia como vazio — presença — e pagaria.
      const overlapping = await repository.periodsOverlapping(start, end);
      if (overlapping.length > 0) {
        const conflito = overlapping
          .map(
            (each) =>
              `${WorkDates.format(each.period.start)} a ${WorkDates.format(each.period.end)}`,
          )
          .join(', ');
        throw new DomainError(
          `Já existe fechamento cobrindo esses dias (${conflito}): um dia pertence a um fechamento só, senão seria apurado duas vezes.`,
        );
      }

      const id = body.id ?? `fechamento-${body.start}-${body.end}`;
      await repository.createPeriod({ id, start, end });

      reply.code(201);
      return {
        id,
        ...present.period(Periods.period(start, end, 'NOT_OPENED')),
      };
    },
  );

  /** Abrir o fechamento: daqui em diante ele recebe lançamento. */
  app.post<{ Params: { periodId: string } }>(
    '/periodos/:periodId/abertura',
    async (request) => {
      const record = await repository.period(request.params.periodId);
      if (record.period.status !== 'NOT_OPENED') {
        throw new DomainError(
          'Só se abre fechamento que ainda não foi aberto: este já passou desse ponto.',
        );
      }
      await repository.openPeriod(record.id);
      return { id: record.id, status: 'OPEN' };
    },
  );

  app.get<{ Params: { periodId: string; siteId: string } }>(
    '/periodos/:periodId/obras/:siteId/apuracao',
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const inputs = await repository.tallyInputs(record);

      return {
        period: {
          id: record.id,
          site: record.siteName,
          siteId: record.sitePeriod.siteId,
          ...present.period(record.sitePeriod.period),
          conferred: record.sitePeriod.conferred,
        },
        today: clock.today(),
        workers: inputs.map((input) => ({
          id: input.worker.id,
          name: input.worker.name,
          tally: present.tally(
            Attendance.tallyPeriod(
              record.sitePeriod,
              input.worker.id,
              input.entries,
              clock,
            ),
          ),
        })),
      };
    },
  );

  app.get<{ Params: { periodId: string; siteId: string } }>(
    '/periodos/:periodId/obras/:siteId/calculo',
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const inputs = await repository.tallyInputs(record);

      return {
        period: { id: record.id, site: record.siteName },
        workers: inputs.map((input) => {
          const base = frozenBase(record, input);
          return {
            id: input.worker.id,
            name: input.worker.name,
            regime: base.regime,
            dailyWage:
              base.dailyWage === undefined
                ? null
                : present.amount(base.dailyWage),
            breakdown: present.breakdown(
              Wages.calculate(
                record.sitePeriod,
                base,
                Attendance.tallyPeriod(
                  record.sitePeriod,
                  input.worker.id,
                  input.entries,
                  clock,
                ),
                input.advance,
              ),
            ),
          };
        }),
      };
    },
  );

  /** O recibo de uma pessoa, ou de todas: a montagem é a mesma, e uma cópia a
   * mais seria uma chance a mais de as duas divergirem. */
  const receiptsOf = async (
    record: SitePeriodRecord,
    workerId?: string,
  ): Promise<readonly Receipt[]> => {
    const inputs = await repository.tallyInputs(record);
    const chosen =
      workerId === undefined
        ? // O maço é o que vai para a impressora: quem está fora do cálculo
          // não tem recibo a assinar, então não entra nele. Ele continua
          // aparecendo na apuração, que é onde o sistema não esquece ninguém.
          inputs.filter(
            (each) => frozenBase(record, each).regime !== 'FORA_DO_CALCULO',
          )
        : inputs.filter((each) => each.worker.id === workerId);

    if (chosen.length === 0) {
      throw new DomainError(
        workerId === undefined
          ? `Nenhuma pessoa da obra ${record.siteName} tem recibo a emitir neste período.`
          : `Funcionário ${workerId} não trabalha na obra ${record.siteName}.`,
      );
    }

    const sites = await repository.sites();
    const site = sites.find((each) => each.id === record.sitePeriod.siteId);
    /* c8 ignore next 3 -- a obra veio do banco junto com o período */
    if (site === undefined) {
      throw new DomainError('Obra do período não encontrada.');
    }

    return chosen.map((input) =>
      Receipts.receipt({
        worker: input.worker,
        site,
        period: record.sitePeriod,
        base: frozenBase(record, input),
        breakdown: Wages.calculate(
          record.sitePeriod,
          frozenBase(record, input),
          Attendance.tallyPeriod(
            record.sitePeriod,
            input.worker.id,
            input.entries,
            clock,
          ),
          input.advance,
        ),
      }),
    );
  };

  app.get<{
    Params: { periodId: string; siteId: string; workerId: string };
  }>(
    '/periodos/:periodId/obras/:siteId/funcionarios/:workerId/recibo',
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const [receipt] = await receiptsOf(record, request.params.workerId);
      /* c8 ignore next -- receiptsOf recusa lista vazia antes de chegar aqui */
      if (receipt === undefined)
        throw new DomainError('Recibo não encontrado.');
      return { ...present.receipt(receipt), text: Receipts.render(receipt) };
    },
  );

  /**
   * Um PDF por obra, com os recibos em sequência — é assim que eles são
   * impressos e assinados, um maço por obra, não um arquivo por pessoa.
   */
  app.get<{ Params: { periodId: string; siteId: string } }>(
    '/periodos/:periodId/obras/:siteId/recibos.pdf',
    async (request, reply) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const receipts = await receiptsOf(record);
      return sendPdf(
        reply,
        `recibos-${request.params.siteId}-${request.params.periodId}.pdf`,
        receipts,
      );
    },
  );

  app.get<{
    Params: { periodId: string; siteId: string; workerId: string };
  }>(
    '/periodos/:periodId/obras/:siteId/funcionarios/:workerId/recibo.pdf',
    async (request, reply) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const receipts = await receiptsOf(record, request.params.workerId);
      return sendPdf(reply, `recibo-${request.params.workerId}.pdf`, receipts);
    },
  );

  app.post<{
    Params: { periodId: string; siteId: string };
    Body: {
      workerId?: string;
      day?: string;
      kind?: string;
      waived?: boolean;
    };
  }>(
    '/periodos/:periodId/obras/:siteId/lancamentos',
    async (request, reply) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      if (record.sitePeriod.period.status !== 'OPEN') {
        throw new DomainError(
          record.sitePeriod.period.status === 'CLOSED'
            ? 'O período está fechado: não se lança em quinzena já apurada.'
            : 'O fechamento ainda não foi aberto: abra-o antes de lançar.',
        );
      }

      const body = request.body;
      if (body.workerId === undefined || body.day === undefined) {
        throw new DomainError('Informe o funcionário e o dia do lançamento.');
      }
      const day = WorkDates.workDate(body.day);
      if (!Periods.covers(record.sitePeriod.period, day)) {
        throw new DomainError(
          `O dia ${WorkDates.format(day)} está fora do período.`,
        );
      }

      const kind = kindOf(body.kind);
      // Só se abona o que zera a gratificação. Marcar qualquer outra coisa
      // seria guardar um estado que o domínio nunca vai ler.
      if (body.waived === true && kind !== 'ABSENCE' && kind !== 'HALF_DAY') {
        throw new DomainError(
          'Só se abona falta ou meia diária: atestado e dia trabalhado não zeram a gratificação, então não há o que abonar.',
        );
      }

      await repository.recordEntry({
        periodId: record.id,
        workerId: body.workerId,
        day,
        kind,
        waived: body.waived === true,
      });

      reply.code(201);
      return { ok: true };
    },
  );

  app.delete<{
    Params: {
      periodId: string;
      siteId: string;
      workerId: string;
      day: string;
    };
  }>(
    '/periodos/:periodId/obras/:siteId/lancamentos/:workerId/:day',
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      if (record.sitePeriod.period.status === 'CLOSED') {
        throw new DomainError(
          'O período está fechado: não se apaga lançamento de quinzena já apurada.',
        );
      }
      await repository.removeEntry(
        request.params.workerId,
        WorkDates.workDate(request.params.day),
      );
      return { ok: true };
    },
  );

  /**
   * Conferir a obra neste fechamento.
   *
   * É o ato que muda o significado do dia vazio, e é da obra: conferir uma não
   * confere as outras, e duas obras do mesmo fechamento ficam rotineiramente
   * em estados opostos.
   */
  app.post<{ Params: { periodId: string; siteId: string } }>(
    '/periodos/:periodId/obras/:siteId/conferencia',
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      if (record.sitePeriod.conferred) {
        throw new DomainError('Esta obra já foi conferida neste período.');
      }
      if (record.sitePeriod.period.status !== 'OPEN') {
        throw new DomainError(
          'Só se confere período aberto: este não está em apuração.',
        );
      }
      await repository.conferSite(record.id, request.params.siteId, new Date());
      return { id: record.id, siteId: request.params.siteId, conferred: true };
    },
  );

  /**
   * Os adiantamentos de uma obra, vistos deste fechamento.
   *
   * Cada um diz o total, o que já foi cobrado antes, o que este fechamento
   * cobra e o que ainda falta — e o que falta é derivado aqui, como em todo
   * lugar. Não há coluna de saldo para ler.
   */
  app.get<{ Params: { periodId: string; siteId: string } }>(
    '/periodos/:periodId/obras/:siteId/adiantamentos',
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const advances = await repository.advancesOfSite(request.params.siteId);
      const periods = await repository.periods();
      const startsOn = new Map(
        periods.map((each) => [each.id, each.period.start] as const),
      );

      return advances.map((advance) => {
        const charge = chargeOf(advance, record.id, startsOn);
        return {
          id: advance.id,
          workerId: advance.workerId,
          worker: advance.workerName,
          total: present.amount(charge.total),
          before: present.amount(charge.before),
          now: present.amount(charge.now),
          balance: present.amount(Advances.balance(charge)),
        };
      });
    },
  );

  /** O cadastro de remuneração de quem trabalha numa obra. */
  app.get<{ Params: { siteId: string } }>(
    '/obras/:siteId/funcionarios',
    async (request) => {
      const people = await repository.registrationOfSite(request.params.siteId);
      return people.map((person) => ({
        id: person.id,
        name: person.name,
        regime: person.regime,
        // Ausente atravessa como ausente. Zero aqui seria o sistema afirmando
        // que a pessoa ganha nada por dia, que é outra coisa.
        dailyWage:
          person.dailyWageCents === null
            ? null
            : present.amount(Money.cents(person.dailyWageCents)),
        allowance: present.amount(Money.cents(person.allowanceCents)),
      }));
    },
  );

  /**
   * Mudar o cadastro de alguém.
   *
   * Vale dali para a frente: as quinzenas já conferidas guardam a cópia que
   * congelaram. Mudar aqui não reescreve recibo assinado.
   */
  app.patch<{
    Params: { workerId: string };
    Body: {
      regime?: string;
      dailyWageCents?: number | null;
      allowanceCents?: number;
    };
  }>('/funcionarios/:workerId', async (request) => {
    const body = request.body;
    const regime = regimeOf(body.regime);

    const dailyWage =
      body.dailyWageCents === null || body.dailyWageCents === undefined
        ? null
        : centsOf(body.dailyWageCents, 'A diária');

    // Quem é calculado precisa de diária: sem ela o cálculo recusaria a
    // quinzena inteira, e é melhor recusar aqui, onde dá para corrigir.
    if (dailyWage === null && regime !== 'FORA_DO_CALCULO') {
      throw new DomainError(
        'Quem entra no cálculo precisa de valor de diária: sem ele a quinzena não fecha. Deixe sem diária só quem está fora do cálculo.',
      );
    }

    await repository.updateRegistration(request.params.workerId, {
      regime,
      dailyWageCents: dailyWage,
      allowanceCents: centsOf(body.allowanceCents ?? 0, 'O auxílio'),
    });

    return { ok: true };
  });

  /** Registrar um adiantamento pelo valor cheio. As parcelas vêm depois. */
  app.post<{
    Params: { workerId: string };
    Body: { id?: string; totalCents?: number };
  }>('/funcionarios/:workerId/adiantamentos', async (request, reply) => {
    const total = centsOf(request.body.totalCents, 'O adiantamento');
    if (Money.isZero(total)) {
      throw new DomainError('Um adiantamento de R$ 0,00 não é adiantamento.');
    }

    const id = request.body.id ?? `adiantamento-${Date.now()}`;
    await repository.recordAdvance({
      id,
      workerId: request.params.workerId,
      totalCents: total,
    });

    reply.code(201);
    return { id, total: present.amount(total) };
  });

  /**
   * Cobrar uma parcela neste fechamento, ou trocar a que estava cobrada.
   *
   * A cobrança nunca é automática: ela existe porque alguém decidiu aqui.
   */
  app.post<{
    Params: { periodId: string; advanceId: string };
    Body: { amountCents?: number };
  }>(
    '/periodos/:periodId/adiantamentos/:advanceId/parcela',
    async (request) => {
      const record = await repository.period(request.params.periodId);
      if (record.period.status === 'CLOSED') {
        throw new DomainError(
          'O período está fechado: não se muda cobrança de quinzena já apurada.',
        );
      }

      const advance = await repository.advance(request.params.advanceId);
      const amount = centsOf(request.body.amountCents, 'A parcela');
      const periods = await repository.periods();
      const startsOn = new Map(
        periods.map((each) => [each.id, each.period.start] as const),
      );

      // O domínio é quem recusa cobrar mais do que foi adiantado, e ele recusa
      // sobre o quadro inteiro — não sobre esta parcela isolada.
      Advances.advanceCharge(
        Money.cents(advance.totalCents),
        chargeOf(advance, record.id, startsOn).before,
        amount,
      );

      await repository.chargeInstalment({
        advanceId: advance.id,
        periodId: record.id,
        amountCents: amount,
      });

      return { ok: true };
    },
  );

  /** Descobrar: o fechamento volta a não descontar nada deste adiantamento. */
  app.delete<{ Params: { periodId: string; advanceId: string } }>(
    '/periodos/:periodId/adiantamentos/:advanceId/parcela',
    async (request) => {
      const record = await repository.period(request.params.periodId);
      if (record.period.status === 'CLOSED') {
        throw new DomainError(
          'O período está fechado: não se muda cobrança de quinzena já apurada.',
        );
      }
      await repository.dropInstalment(
        request.params.advanceId,
        request.params.periodId,
      );
      return { ok: true };
    },
  );

  /** Fechar é da empresa, e por isso não leva obra no endereço. */
  app.post<{ Params: { periodId: string } }>(
    '/periodos/:periodId/fechamento',
    async (request) => {
      const record = await repository.period(request.params.periodId);
      if (record.period.status !== 'OPEN') {
        throw new DomainError(
          'Só se fecha período aberto: este não está em apuração.',
        );
      }
      // Conferir vem antes de fechar, sempre — e agora para todas as obras:
      // fechar com uma por conferir apuraria uma grade que ninguém leu.
      const awaiting = await repository.sitesAwaitingChecking(record.id);
      if (awaiting.length > 0) {
        throw new DomainError(
          `Confira todas as obras antes de fechar. Falta: ${awaiting.join(', ')}.`,
        );
      }
      await repository.closePeriod(record.id);
      return { id: record.id, status: 'CLOSED' };
    },
  );
}

/**
 * A base congelada de uma pessoa, que só o preço precisa.
 *
 * Antes da conferência ela não existe, e isso é o estado normal de um
 * fechamento recém-aberto — por isso a recusa que vale ali é a da conferência,
 * e ela vem primeiro. Depois da conferência, faltar base é defeito, e a recusa
 * diz de quem.
 */
function frozenBase(
  record: SitePeriodRecord,
  input: WorkerTallyInput,
): WageBase {
  Wages.requireConferred(record.sitePeriod);
  if (input.base === undefined) {
    throw new DomainError(
      `${input.worker.name} não tem base de remuneração congelada neste período.`,
    );
  }
  return input.base;
}

/**
 * O adiantamento visto de um fechamento.
 *
 * O "antes" é decidido pela data de início do período, e não pela ordem em que
 * as linhas foram escritas: o operador pode cobrar numa quinzena antiga depois
 * de ter cobrado numa recente.
 */
function chargeOf(
  advance: {
    readonly totalCents: number;
    readonly instalments: ReadonlyArray<{
      readonly periodId: string;
      readonly amountCents: number;
    }>;
  },
  periodId: string,
  startsOn: ReadonlyMap<string, ReturnType<typeof WorkDates.workDate>>,
): ReturnType<typeof Advances.advanceCharge> {
  const here = startsOn.get(periodId);
  let before = 0;
  let now = 0;

  for (const instalment of advance.instalments) {
    if (instalment.periodId === periodId) {
      now += instalment.amountCents;
      continue;
    }
    const when = startsOn.get(instalment.periodId);
    if (
      here !== undefined &&
      when !== undefined &&
      WorkDates.isBefore(when, here)
    ) {
      before += instalment.amountCents;
    }
  }

  return Advances.advanceCharge(
    Money.cents(advance.totalCents),
    Money.cents(before),
    Money.cents(now),
  );
}

function regimeOf(
  value: string | undefined,
): 'PROPRIO' | 'SEM_GRATIFICACAO' | 'FORA_DO_CALCULO' {
  if (value === 'SEM_GRATIFICACAO') return 'SEM_GRATIFICACAO';
  if (value === 'FORA_DO_CALCULO') return 'FORA_DO_CALCULO';
  if (value === undefined || value === 'PROPRIO') return 'PROPRIO';
  throw new DomainError(
    `"${value}" não é um regime: são próprio, sem gratificação ou fora do cálculo.`,
  );
}

function centsOf(value: number | undefined, subject: string): Cents {
  if (value === undefined || !Number.isInteger(value) || value < 0) {
    throw new DomainError(
      `${subject} precisa ser um valor em centavos, inteiro e não negativo.`,
    );
  }
  return Money.cents(value);
}

function kindOf(
  value: string | undefined,
): 'WORKED' | 'HALF_DAY' | 'SICK_NOTE' | 'ABSENCE' {
  if (value === 'SICK_NOTE') return 'SICK_NOTE';
  if (value === 'ABSENCE') return 'ABSENCE';
  if (value === 'HALF_DAY') return 'HALF_DAY';
  if (value === undefined || value === 'WORKED') return 'WORKED';
  throw new DomainError(
    `"${value}" não é um lançamento: são falta, meia diária, atestado ou dia trabalhado.`,
  );
}

/** `inline` e não `attachment`: quem confere quer ver antes de salvar. */
async function sendPdf(
  reply: FastifyReply,
  filename: string,
  receipts: readonly Receipt[],
): Promise<Buffer> {
  const bytes = await receiptsPdf(receipts);
  void reply
    .type('application/pdf')
    .header('Content-Disposition', `inline; filename="${filename}"`);
  return Buffer.from(bytes);
}
