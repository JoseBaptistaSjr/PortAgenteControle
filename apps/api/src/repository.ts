import type {
  AdvanceCharge,
  DailyEntry,
  EmploymentHistory,
  Period,
  Site,
  SiteDetails,
  SitePeriod,
  WageBase,
  Worker,
  WorkerRegistration,
  WorkDate,
} from '@portagentecontrole/domain';
import {
  Advances,
  BONUS_PER_DAY,
  DomainError,
  Employments,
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

/** That period seen from one site: the grid and the receipts are a site's. */
export interface SitePeriodRecord {
  readonly id: string;
  readonly siteName: string;
  readonly sitePeriod: SitePeriod;
}

/** O cadastro de uma pessoa, como está guardado. */
export interface RegistrationRecord extends WorkerRegistration {
  readonly id: string;
  readonly siteId: string;
  /** O vínculo, do mais antigo ao mais recente. */
  readonly history: EmploymentHistory;
}

export interface WorkerTallyInput {
  readonly worker: Worker;
  readonly entries: readonly DailyEntry[];
  /** Os dias em que a pessoa pertencia — antes e depois disso ninguém a paga. */
  readonly history: EmploymentHistory;
  /**
   * What this person is priced by in this period.
   *
   * The copy frozen at closing, when there is one — a closed period, or one
   * reopened to be corrected, keeps the wage of its time. Otherwise the
   * registration as it is right now: while the period is open everything can
   * still change, and the price is a preview that follows it (ADR 0014).
   */
  readonly base: WageBase;
  readonly advance: AdvanceCharge;
}

export class Repository {
  constructor(private readonly prisma: PrismaClient) {}

  /** Every site, active or not, by name. */
  async sites(): Promise<readonly Site[]> {
    const rows = await this.prisma.site.findMany({ orderBy: { name: 'asc' } });
    return rows.map((row) => toSite(row));
  }

  async site(id: string): Promise<Site> {
    const row = await this.prisma.site.findUnique({ where: { id } });
    if (row === null) {
      throw new DomainError(`Obra ${id} não encontrada.`);
    }
    return toSite(row);
  }

  async createSite(subject: Site): Promise<void> {
    await this.prisma.site.create({ data: { ...subject } });
  }

  /** Muda o que a obra é. O identificador fica: endereço que muda quebra link. */
  async updateSite(id: string, details: SiteDetails): Promise<void> {
    await this.prisma.site.update({ where: { id }, data: { ...details } });
  }

  async setSiteActive(id: string, active: boolean): Promise<void> {
    await this.prisma.site.update({ where: { id }, data: { active } });
  }

  /** Quantas pessoas estão cadastradas na obra. */
  async workersOnSite(id: string): Promise<number> {
    return this.prisma.worker.count({ where: { siteId: id } });
  }

  /** Every period of the company, oldest first. They are the same for all
   * sites, and so is their status. */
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

  async sitePeriod(periodId: string, site: string): Promise<SitePeriodRecord> {
    const record = await this.period(periodId);
    const row = await this.prisma.site.findUnique({ where: { id: site } });
    if (row === null) {
      throw new DomainError(`Obra ${site} não encontrada.`);
    }
    return {
      id: record.id,
      siteName: row.name,
      sitePeriod: Periods.sitePeriod(record.period, siteId(site)),
    };
  }

  /**
   * Everyone on the site, with what was recorded for them in this period.
   *
   * A closed period holds the people it was closed with — the ones whose base
   * it froze. Somebody registered afterwards was not there to be settled, and
   * does not show up in a fortnight that was already reviewed.
   *
   * An open one holds whoever belonged on any of its days: somebody admitted
   * after it, or gone before it, is not in it at all.
   */
  async tallyInputs(
    record: SitePeriodRecord,
  ): Promise<readonly WorkerTallyInput[]> {
    const period = record.sitePeriod.period;
    const closed = period.status === 'CLOSED';
    const rows = await this.prisma.worker.findMany({
      where: {
        siteId: record.sitePeriod.siteId,
        ...(closed ? { bases: { some: { periodId: record.id } } } : {}),
      },
      orderBy: { name: 'asc' },
      include: {
        employments: { orderBy: { startsOn: 'asc' } },
        entries: { where: { periodId: record.id }, orderBy: { onDay: 'asc' } },
        bases: { where: { periodId: record.id } },
        // O adiantamento inteiro, com todas as parcelas: o saldo é derivado
        // aqui e agora, e não existe coluna para ele em lugar nenhum.
        advances: { include: { instalments: { include: { period: true } } } },
      },
    });

    const startsOn = toColumnDate(period.start);
    const workers = rows.filter(
      (row) =>
        closed || Employments.overlaps(historyOf(row.employments), period),
    );

    return workers.map((row) => {
      const frozen = row.bases[0];
      const source = frozen ?? {
        regime: row.regime,
        dailyWageCents: row.dailyWageCents,
        bonusPerDayCents: BONUS_PER_DAY,
        allowanceCents: row.allowanceCents,
      };
      return {
        worker: buildWorker(workerId(row.id), row.name, siteId(row.siteId)),
        history: historyOf(row.employments),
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
        base: wageBase(
          source.dailyWageCents === null
            ? undefined
            : Money.cents(source.dailyWageCents),
          Money.cents(source.bonusPerDayCents),
          Money.cents(source.allowanceCents),
          source.regime,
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

  /** O cadastro de quem trabalha numa obra, por nome. */
  async registrationOfSite(
    site: string,
  ): Promise<ReadonlyArray<RegistrationRecord>> {
    const rows = await this.prisma.worker.findMany({
      where: { siteId: site },
      orderBy: { name: 'asc' },
      include: { employments: { orderBy: { startsOn: 'asc' } } },
    });
    return rows.map((row) => toRegistrationRecord(row));
  }

  async registrationOf(id: string): Promise<RegistrationRecord> {
    const row = await this.prisma.worker.findUnique({
      where: { id },
      include: { employments: { orderBy: { startsOn: 'asc' } } },
    });
    if (row === null) {
      throw new DomainError(`Funcionário ${id} não encontrado.`);
    }
    return toRegistrationRecord(row);
  }

  /** Todo identificador de funcionário já usado, para o novo não repetir. */
  async workerIds(): Promise<ReadonlySet<string>> {
    const rows = await this.prisma.worker.findMany({ select: { id: true } });
    return new Set(rows.map((row) => row.id));
  }

  async createWorker(
    id: string,
    site: string,
    values: WorkerRegistration,
    history: EmploymentHistory,
  ): Promise<void> {
    await this.prisma.worker.create({
      data: {
        id,
        siteId: site,
        ...toColumns(values),
        employments: { create: employmentRows(id, history) },
      },
    });
  }

  /**
   * Trocar o histórico de vínculo inteiro de uma vez.
   *
   * Apagar e escrever de novo, numa transação: o histórico é pequeno, e quem
   * decide se a troca é válida — datas em ordem, quinzena fechada intocada — é
   * o domínio, antes de chegar aqui.
   */
  async replaceHistory(
    worker: string,
    history: EmploymentHistory,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.employment.deleteMany({ where: { workerId: worker } }),
      this.prisma.employment.createMany({
        data: employmentRows(worker, history).map((row) => ({
          ...row,
          workerId: worker,
        })),
      }),
    ]);
  }

  /** Os dias em que há algo lançado para a pessoa, em qualquer fechamento. */
  async recordedDaysOf(worker: string): Promise<readonly WorkDate[]> {
    const rows = await this.prisma.dailyEntry.findMany({
      where: { workerId: worker },
      select: { onDay: true },
    });
    return rows.map((row) => toWorkDate(row.onDay));
  }

  /** Os fechamentos fechados que congelaram a base desta pessoa. */
  async closedPeriodsOf(worker: string): Promise<readonly Period[]> {
    const rows = await this.prisma.period.findMany({
      where: { status: 'CLOSED', bases: { some: { workerId: worker } } },
    });
    return rows.map((row) => this.toPeriodRecord(row).period);
  }

  /**
   * Mudar o cadastro de alguém.
   *
   * Vale para a quinzena aberta e **dali para a frente**: as quinzenas já
   * fechadas guardam a cópia que congelaram, e nada aqui as alcança. É o
   * motivo inteiro de a cópia existir.
   */
  async updateRegistration(
    id: string,
    values: WorkerRegistration,
  ): Promise<void> {
    await this.prisma.worker.update({
      where: { id },
      data: toColumns(values),
    });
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

  /**
   * Fechar a quinzena: é a revisão da empresa inteira, e **é aqui que a base
   * congela**.
   *
   * Os valores vigentes do cadastro viram cópia daquele período — inclusive a
   * diária ausente, que é copiada como ausente e não como zero. Depois disto o
   * cadastro pode mudar à vontade: a quinzena fechada já não muda com ele.
   *
   * A cópia é de quem ainda não tem base, e não de todo mundo: uma quinzena
   * reaberta para correção e fechada de novo mantém a diária da época dela, e
   * um aumento dado depois não entra numa quinzena antiga.
   */
  async closePeriod(id: string): Promise<void> {
    const { period } = await this.period(id);
    // Só quem pertencia em algum dia da quinzena: quem saiu antes dela, ou
    // entrou depois, não tem o que congelar ali.
    const workers = (
      await this.prisma.worker.findMany({
        where: { bases: { none: { periodId: id } } },
        include: { employments: { orderBy: { startsOn: 'asc' } } },
      })
    ).filter((worker) =>
      Employments.overlaps(historyOf(worker.employments), period),
    );

    await this.prisma.$transaction([
      this.prisma.periodWageBase.createMany({
        data: workers.map((worker) => ({
          periodId: id,
          workerId: worker.id,
          regime: worker.regime,
          dailyWageCents: worker.dailyWageCents,
          bonusPerDayCents: BONUS_PER_DAY,
          allowanceCents: worker.allowanceCents,
        })),
      }),
      this.prisma.period.update({
        where: { id },
        data: { status: 'CLOSED' },
      }),
    ]);
  }

  /**
   * Reabrir para corrigir. A base congelada fica: reabrir é para mexer na
   * grade e nas parcelas, não para trocar a diária de uma quinzena antiga.
   */
  async reopenPeriod(id: string): Promise<void> {
    await this.prisma.period.update({
      where: { id },
      data: { status: 'OPEN' },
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

function historyOf(
  rows: ReadonlyArray<{ startsOn: Date; endsOn: Date | null }>,
): EmploymentHistory {
  return rows.map((row) => ({
    start: toWorkDate(row.startsOn),
    end: row.endsOn === null ? undefined : toWorkDate(row.endsOn),
  }));
}

function employmentRows(
  worker: string,
  history: EmploymentHistory,
): Array<{ id: string; startsOn: Date; endsOn: Date | null }> {
  return history.map((stretch, index) => ({
    id: `${worker}-vinculo-${index + 1}`,
    startsOn: toColumnDate(stretch.start),
    endsOn: stretch.end === undefined ? null : toColumnDate(stretch.end),
  }));
}

function toRegistrationRecord(row: {
  id: string;
  siteId: string;
  employments: ReadonlyArray<{ startsOn: Date; endsOn: Date | null }>;
  name: string;
  role: string;
  bond: WorkerRegistration['bond'];
  notes: string;
  regime: WorkerRegistration['regime'];
  dailyWageCents: number | null;
  allowanceCents: number;
}): RegistrationRecord {
  return {
    id: row.id,
    siteId: row.siteId,
    history: historyOf(row.employments),
    name: row.name,
    role: row.role,
    bond: row.bond,
    notes: row.notes,
    regime: row.regime,
    // Ausente atravessa como ausente, e não como zero.
    dailyWage:
      row.dailyWageCents === null ? undefined : Money.cents(row.dailyWageCents),
    allowance: Money.cents(row.allowanceCents),
  };
}

function toColumns(values: WorkerRegistration): {
  name: string;
  role: string;
  bond: WorkerRegistration['bond'];
  notes: string;
  regime: WorkerRegistration['regime'];
  dailyWageCents: number | null;
  allowanceCents: number;
} {
  return {
    name: values.name,
    role: values.role,
    bond: values.bond,
    notes: values.notes,
    regime: values.regime,
    dailyWageCents: values.dailyWage ?? null,
    allowanceCents: values.allowance,
  };
}

function toSite(row: {
  id: string;
  name: string;
  location: string;
  sheetType: 'SEMANAL' | 'DIARIA' | 'NENHUMA';
  attendanceControl: 'INTERNO_DIARIO' | 'ENCARREGADO_PERIODICO';
  active: boolean;
}): Site {
  return buildSite(
    siteId(row.id),
    {
      name: row.name,
      location: row.location,
      sheetType: row.sheetType,
      attendanceControl: row.attendanceControl,
    },
    row.active,
  );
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
