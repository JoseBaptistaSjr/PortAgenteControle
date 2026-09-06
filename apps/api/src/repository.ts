import type {
  DailyEntry,
  Period,
  Site,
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

export interface PeriodRecord {
  readonly id: string;
  readonly period: Period;
  readonly siteName: string;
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

  async periodsOfSite(id: string): Promise<readonly PeriodRecord[]> {
    const rows = await this.prisma.period.findMany({
      where: { siteId: id },
      orderBy: { startsOn: 'asc' },
      include: { site: true },
    });
    return rows.map((row) => this.toPeriodRecord(row));
  }

  async period(id: string): Promise<PeriodRecord> {
    const row = await this.prisma.period.findUnique({
      where: { id },
      include: { site: true },
    });
    if (row === null) {
      throw new DomainError(`Período ${id} não encontrado.`);
    }
    return this.toPeriodRecord(row);
  }

  /** Everyone on the site, with what was recorded for them in this period. */
  async tallyInputs(
    record: PeriodRecord,
  ): Promise<readonly WorkerTallyInput[]> {
    const workers = await this.prisma.worker.findMany({
      where: { siteId: record.period.siteId },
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
        entries: row.entries.map((entry) =>
          entry.kind === 'SICK_NOTE'
            ? Entries.sickNote(
                workerId(entry.workerId),
                toWorkDate(entry.onDay),
              )
            : Entries.worked(
                workerId(entry.workerId),
                toWorkDate(entry.onDay),
                entry.amount ?? 'FULL',
              ),
        ),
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
    readonly kind: 'WORKED' | 'SICK_NOTE';
    readonly amount: 'FULL' | 'HALF' | undefined;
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
      },
      update: { kind: input.kind, amount: input.amount ?? null },
    });
  }

  /** Apagar um lançamento é desfazer, não esconder: o dia volta a não ter nada
   * registrado, que é um estado com significado próprio. */
  async removeEntry(worker: string, day: WorkDate): Promise<void> {
    await this.prisma.dailyEntry.deleteMany({
      where: { workerId: worker, onDay: toColumnDate(day) },
    });
  }

  async closePeriod(id: string): Promise<void> {
    await this.prisma.period.update({
      where: { id },
      data: { status: 'CLOSED' },
    });
  }

  private toPeriodRecord(row: {
    id: string;
    siteId: string;
    startsOn: Date;
    endsOn: Date;
    status: 'NOT_OPENED' | 'OPEN' | 'CLOSED';
    site: { name: string };
  }): PeriodRecord {
    return {
      id: row.id,
      siteName: row.site.name,
      period: Periods.period(
        siteId(row.siteId),
        toWorkDate(row.startsOn),
        toWorkDate(row.endsOn),
        row.status,
      ),
    };
  }
}
