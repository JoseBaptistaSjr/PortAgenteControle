import type {
  DailyEntry,
  Period,
  Site,
  SitePeriod,
  WageBase,
  Worker,
  WorkDate,
} from '@portagentecontrole/domain';
import {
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
  readonly base: WageBase;
  readonly advance: ReturnType<typeof Money.cents>;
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
      },
    });

    return workers.map((row) => {
      const base = row.bases[0];
      if (base === undefined) {
        throw new DomainError(
          `${row.name} não tem base de remuneração congelada neste período.`,
        );
      }
      return {
        worker: buildWorker(workerId(row.id), row.name, siteId(row.siteId)),
        entries: row.entries.map((entry) => {
          const worker = workerId(entry.workerId);
          const onDay = toWorkDate(entry.onDay);
          if (entry.kind === 'SICK_NOTE')
            return Entries.sickNote(worker, onDay);
          if (entry.kind === 'ABSENCE')
            return Entries.absence(worker, onDay, entry.waived);
          return Entries.worked(worker, onDay, entry.amount ?? 'FULL');
        }),
        base: wageBase(
          Money.cents(base.dailyWageCents),
          Money.cents(base.bonusPerDayCents),
          Money.cents(base.allowanceCents),
        ),
        advance: Money.cents(base.advanceCents),
      };
    });
  }

  async recordEntry(input: {
    readonly periodId: string;
    readonly workerId: string;
    readonly day: WorkDate;
    readonly kind: 'WORKED' | 'SICK_NOTE' | 'ABSENCE';
    readonly amount: 'FULL' | 'HALF' | undefined;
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
        amount: input.amount ?? null,
        waived: input.waived,
      },
      update: {
        kind: input.kind,
        amount: input.amount ?? null,
        waived: input.waived,
      },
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
  async conferSite(periodId: string, site: string, at: Date): Promise<void> {
    await this.prisma.conference.create({
      data: { periodId, siteId: site, conferredOn: at },
    });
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
