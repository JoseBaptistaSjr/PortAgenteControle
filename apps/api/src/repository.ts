import type {
  AdvanceCharge,
  DailyEntry,
  Period,
  Site,
  SitePeriod,
  WageBase,
  Worker,
  WorkDate,
} from '@portagentecontrole/domain';
import {
  Advances,
  BONUS_PER_DAY,
  DomainError,
  Entries,
  Money,
  Periods,
  site as buildSite,
  siteId,
  wageBase,
  worker as buildWorker,
  workerId,
} from '@portagentecontrole/domain';
import type { PrismaClient } from './generated/prisma/client.js';
import { toColumnDate, toWorkDate } from './db/mapping.js';

/**
 * Everything that reads and writes. The domain receives data already loaded and
 * gives back a result; fetching and storing is this file's job, and only this
 * file's.
 */

/** The company's period, as it is stored. */
export interface PeriodRecord {
  readonly id: string;
  readonly period: Period;
}

/**
 * That period seen from one site, which is what everything else works with:
 * the dates alone do not say what an empty day means.
 */
export interface SitePeriodRecord {
  readonly id: string;
  readonly siteName: string;
  readonly sitePeriod: SitePeriod;
}

export interface WorkerTallyInput {
  readonly worker: Worker;
  readonly entries: readonly DailyEntry[];
  /**
   * The wage base frozen for this period — **absent until the site is
   * checked**, because the checking is what freezes it.
   *
   * Absent is the ordinary state of a period that has just been opened, and
   * the tally does not need a base at all: people are recorded first and
   * checked at the end. Only pricing needs it, and pricing refuses an
   * unchecked site before it gets here.
   */
  readonly base: WageBase | undefined;
  readonly advance: AdvanceCharge;
}

export class Repository {
  constructor(private readonly prisma: PrismaClient) {}

  async sites(): Promise<readonly Site[]> {
    const rows = await this.prisma.site.findMany({ orderBy: { name: 'asc' } });
    return rows.map((row) => buildSite(siteId(row.id), row.name));
  }

  /** Every period of the company, oldest first. They are the same for all
   * sites — what differs site by site is the checking. */
  async periods(): Promise<readonly PeriodRecord[]> {
    const rows = await this.prisma.period.findMany({
      orderBy: { startsOn: 'asc' },
    });
    return rows.map((row) => this.toPeriodRecord(row));
  }

  async period(id: string): Promise<PeriodRecord> {
    const row = await this.prisma.period.findUnique({ where: { id } });
    if (row === null) {
      throw new DomainError(`Período ${id} não encontrado.`);
    }
    return this.toPeriodRecord(row);
  }

  /** Which sites have been checked in this period. */
  async conferredSitesOf(periodId: string): Promise<ReadonlySet<string>> {
    const rows = await this.prisma.conference.findMany({
      where: { periodId },
      select: { siteId: true },
    });
    return new Set(rows.map((row) => row.siteId));
  }

  async sitePeriod(periodId: string, site: string): Promise<SitePeriodRecord> {
    const record = await this.period(periodId);
    const row = await this.prisma.site.findUnique({ where: { id: site } });
    if (row === null) {
      throw new DomainError(`Obra ${site} não encontrada.`);
    }
    const conference = await this.prisma.conference.findUnique({
      where: { periodId_siteId: { periodId, siteId: site } },
    });

    return {
      id: record.id,
      siteName: row.name,
      sitePeriod: Periods.sitePeriod(
        record.period,
        siteId(site),
        conference !== null,
      ),
    };
  }

  /** Everyone on the site, with what was recorded for them in this period. */
  async tallyInputs(
    record: SitePeriodRecord,
  ): Promise<readonly WorkerTallyInput[]> {
    const workers = await this.prisma.worker.findMany({
      where: { siteId: record.sitePeriod.siteId },
      orderBy: { name: 'asc' },
      include: {
        entries: { where: { periodId: record.id }, orderBy: { onDay: 'asc' } },
        bases: { where: { periodId: record.id } },
        // O adiantamento inteiro, com todas as parcelas: o saldo é derivado
        // aqui e agora, e não existe coluna para ele em lugar nenhum.
        advances: { include: { instalments: { include: { period: true } } } },
      },
    });

    const startsOn = toColumnDate(record.sitePeriod.period.start);

    return workers.map((row) => {
      const base = row.bases[0];
      return {
        worker: buildWorker(workerId(row.id), row.name, siteId(row.siteId)),
        entries: row.entries.map((entry) => {
          const worker = workerId(entry.workerId);
          const onDay = toWorkDate(entry.onDay);
          if (entry.kind === 'SICK_NOTE')
            return Entries.sickNote(worker, onDay);
          if (entry.kind === 'ABSENCE')
            return Entries.absence(worker, onDay, entry.waived);
          if (entry.kind === 'HALF_DAY')
            return Entries.halfDay(worker, onDay, entry.waived);
          return Entries.worked(worker, onDay);
        }),
        base:
          base === undefined
            ? undefined
            : wageBase(
                base.dailyWageCents === null
                  ? undefined
                  : Money.cents(base.dailyWageCents),
                Money.cents(base.bonusPerDayCents),
                Money.cents(base.allowanceCents),
                base.regime,
              ),
        advance: chargeOf(row.advances, record.id, startsOn),
      };
    });
  }

  async recordEntry(input: {
    readonly periodId: string;
    readonly workerId: string;
    readonly day: WorkDate;
    readonly kind: 'WORKED' | 'HALF_DAY' | 'SICK_NOTE' | 'ABSENCE';
    readonly waived: boolean;
  }): Promise<void> {
    await this.prisma.dailyEntry.upsert({
      where: {
        workerId_onDay: {
          workerId: input.workerId,
          onDay: toColumnDate(input.day),
        },
      },
      create: {
        id: `${input.periodId}-${input.workerId}-${input.day}`,
        periodId: input.periodId,
        workerId: input.workerId,
        onDay: toColumnDate(input.day),
        kind: input.kind,
        waived: input.waived,
      },
      update: { kind: input.kind, waived: input.waived },
    });
  }

  /** Apagar um lançamento é desfazer, não esconder: o dia volta a não ter nada
   * registrado, que é um estado com significado próprio. */
  async removeEntry(worker: string, day: WorkDate): Promise<void> {
    await this.prisma.dailyEntry.deleteMany({
      where: { workerId: worker, onDay: toColumnDate(day) },
    });
  }

  /**
   * Checking the site for this period.
   *
   * It is the act the whole tally turns on: from here a workday with nothing
   * recorded stops meaning "nobody looked" and starts meaning "the ordinary
   * happened". Recorded once — checking again would move the instant and say
   * something happened that did not.
   */
  /**
   * Conferir a obra, e **congelar a base de quem ainda não tem uma**.
   *
   * É aqui que os valores vigentes do cadastro viram cópia daquele período —
   * inclusive a diária ausente, que é copiada como ausente e não como zero.
   * Depois disto o cadastro pode mudar à vontade: a quinzena já não muda com
   * ele.
   *
   * A cópia é de quem ainda não tem base, e não de todo mundo: conferir de
   * novo não pode reescrever o que já foi congelado.
   */
  async conferSite(periodId: string, site: string, at: Date): Promise<void> {
    const workers = await this.prisma.worker.findMany({
      where: { siteId: site },
      include: { bases: { where: { periodId } } },
    });

    await this.prisma.$transaction([
      this.prisma.periodWageBase.createMany({
        data: workers
          .filter((worker) => worker.bases.length === 0)
          .map((worker) => ({
            periodId,
            workerId: worker.id,
            regime: worker.regime,
            dailyWageCents: worker.dailyWageCents,
            bonusPerDayCents: BONUS_PER_DAY,
            allowanceCents: worker.allowanceCents,
          })),
      }),
      this.prisma.conference.create({
        data: { periodId, siteId: site, conferredOn: at },
      }),
    ]);
  }

  /** O cadastro de remuneração de quem trabalha numa obra. */
  async registrationOfSite(site: string): Promise<
    ReadonlyArray<{
      readonly id: string;
      readonly name: string;
      readonly regime: 'PROPRIO' | 'SEM_GRATIFICACAO' | 'FORA_DO_CALCULO';
      readonly dailyWageCents: number | null;
      readonly allowanceCents: number;
    }>
  > {
    const rows = await this.prisma.worker.findMany({
      where: { siteId: site },
      orderBy: { name: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      regime: row.regime,
      dailyWageCents: row.dailyWageCents,
      allowanceCents: row.allowanceCents,
    }));
  }

  /**
   * Mudar o cadastro de alguém.
   *
   * Vale **dali para a frente**: as quinzenas já conferidas guardam a cópia
   * que congelaram, e nada aqui as alcança. É o motivo inteiro de a cópia
   * existir.
   */
  async updateRegistration(
    id: string,
    values: {
      readonly regime: 'PROPRIO' | 'SEM_GRATIFICACAO' | 'FORA_DO_CALCULO';
      readonly dailyWageCents: number | null;
      readonly allowanceCents: number;
    },
  ): Promise<void> {
    const found = await this.prisma.worker.findUnique({ where: { id } });
    if (found === null) {
      throw new DomainError(`Funcionário ${id} não encontrado.`);
    }
    await this.prisma.worker.update({ where: { id }, data: values });
  }

  /** Os adiantamentos de uma obra, com o que cada fechamento já cobrou. */
  async advancesOfSite(site: string): Promise<
    ReadonlyArray<{
      readonly id: string;
      readonly workerId: string;
      readonly workerName: string;
      readonly totalCents: number;
      readonly instalments: ReadonlyArray<{
        readonly periodId: string;
        readonly amountCents: number;
      }>;
    }>
  > {
    const rows = await this.prisma.advance.findMany({
      where: { worker: { siteId: site } },
      include: { worker: true, instalments: true },
      orderBy: { id: 'asc' },
    });

    return rows.map((row) => ({
      id: row.id,
      workerId: row.workerId,
      workerName: row.worker.name,
      totalCents: row.totalCents,
      instalments: row.instalments.map((each) => ({
        periodId: each.periodId,
        amountCents: each.amountCents,
      })),
    }));
  }

  async advance(id: string): Promise<{
    readonly id: string;
    readonly workerId: string;
    readonly totalCents: number;
    readonly instalments: ReadonlyArray<{
      readonly periodId: string;
      readonly amountCents: number;
    }>;
  }> {
    const row = await this.prisma.advance.findUnique({
      where: { id },
      include: { instalments: true },
    });
    if (row === null) {
      throw new DomainError(`Adiantamento ${id} não encontrado.`);
    }
    return {
      id: row.id,
      workerId: row.workerId,
      totalCents: row.totalCents,
      instalments: row.instalments.map((each) => ({
        periodId: each.periodId,
        amountCents: each.amountCents,
      })),
    };
  }

  async recordAdvance(input: {
    readonly id: string;
    readonly workerId: string;
    readonly totalCents: number;
  }): Promise<void> {
    await this.prisma.advance.create({ data: input });
  }

  /**
   * Cobrar uma parcela neste fechamento — ou trocar a que já estava cobrada.
   *
   * `upsert` porque a decisão é do operador e ele pode mudá-la: uma parcela
   * por adiantamento e fechamento, e mexer nela é mexer na mesma linha.
   */
  async chargeInstalment(input: {
    readonly advanceId: string;
    readonly periodId: string;
    readonly amountCents: number;
  }): Promise<void> {
    await this.prisma.advanceInstalment.upsert({
      where: {
        advanceId_periodId: {
          advanceId: input.advanceId,
          periodId: input.periodId,
        },
      },
      create: {
        id: `${input.advanceId}-${input.periodId}`,
        advanceId: input.advanceId,
        periodId: input.periodId,
        amountCents: input.amountCents,
      },
      update: { amountCents: input.amountCents },
    });
  }

  /** Descobrar: o fechamento volta a não descontar nada deste adiantamento. */
  async dropInstalment(advanceId: string, periodId: string): Promise<void> {
    await this.prisma.advanceInstalment.deleteMany({
      where: { advanceId, periodId },
    });
  }

  /** Um fechamento novo, com as datas que o operador escolheu. */
  async createPeriod(input: {
    readonly id: string;
    readonly start: WorkDate;
    readonly end: WorkDate;
  }): Promise<void> {
    await this.prisma.period.create({
      data: {
        id: input.id,
        startsOn: toColumnDate(input.start),
        endsOn: toColumnDate(input.end),
        status: 'NOT_OPENED',
      },
    });
  }

  async openPeriod(id: string): Promise<void> {
    await this.prisma.period.update({
      where: { id },
      data: { status: 'OPEN' },
    });
  }

  /** Os fechamentos que se sobrepõem a este intervalo. */
  async periodsOverlapping(
    start: WorkDate,
    end: WorkDate,
  ): Promise<readonly PeriodRecord[]> {
    const rows = await this.prisma.period.findMany({
      where: {
        startsOn: { lte: toColumnDate(end) },
        endsOn: { gte: toColumnDate(start) },
      },
      orderBy: { startsOn: 'asc' },
    });
    return rows.map((row) => this.toPeriodRecord(row));
  }

  /** The sites that still have no checking in this period. Closing the period
   * with any of them left would settle a grid nobody read. */
  async sitesAwaitingChecking(periodId: string): Promise<readonly string[]> {
    const [sites, conferred] = await Promise.all([
      this.prisma.site.findMany({ orderBy: { name: 'asc' } }),
      this.conferredSitesOf(periodId),
    ]);
    return sites
      .filter((site) => !conferred.has(site.id))
      .map((site) => site.name);
  }

  async closePeriod(id: string): Promise<void> {
    await this.prisma.period.update({
      where: { id },
      data: { status: 'CLOSED' },
    });
  }

  private toPeriodRecord(row: {
    id: string;
    startsOn: Date;
    endsOn: Date;
    status: 'NOT_OPENED' | 'OPEN' | 'CLOSED';
  }): PeriodRecord {
    return {
      id: row.id,
      period: Periods.period(
        toWorkDate(row.startsOn),
        toWorkDate(row.endsOn),
        row.status,
      ),
    };
  }
}

/**
 * O adiantamento desta pessoa, visto deste fechamento.
 *
 * Uma pessoa pode ter mais de um adiantamento em aberto, e o que interessa ao
 * cálculo é a soma: quanto foi adiantado ao todo, quanto os fechamentos
 * anteriores já cobraram, e quanto este cobra. O "anterior" é decidido pela
 * data de início do período, e não pela ordem em que as linhas foram escritas.
 */
function chargeOf(
  advances: ReadonlyArray<{
    totalCents: number;
    instalments: ReadonlyArray<{
      periodId: string;
      amountCents: number;
      period: { startsOn: Date };
    }>;
  }>,
  periodId: string,
  startsOn: Date,
): AdvanceCharge {
  let total = 0;
  let before = 0;
  let now = 0;

  for (const advance of advances) {
    total += advance.totalCents;
    for (const instalment of advance.instalments) {
      if (instalment.periodId === periodId) {
        now += instalment.amountCents;
      } else if (instalment.period.startsOn < startsOn) {
        before += instalment.amountCents;
      }
    }
  }

  return Advances.advanceCharge(
    Money.cents(total),
    Money.cents(before),
    Money.cents(now),
  );
}
