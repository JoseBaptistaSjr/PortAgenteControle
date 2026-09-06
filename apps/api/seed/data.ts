import type { WorkDate } from '@portagentecontrole/domain';
import { WorkDates } from '@portagentecontrole/domain';
import { random } from './random.js';
import { SITE_NAMES, workerNames } from './names.js';

/**
 * The demonstration data, built by code and never read from a file.
 *
 * Pure on purpose: it decides what the database will hold without touching
 * the database, so its determinism can be tested without Postgres running.
 */

/** Fixed seed. Changing it changes every generated value, so it does not
 * change. */
export const SEED = 20260901;

/**
 * The demo calendar is fixed, not relative to today.
 *
 * A seed anchored on the real date would build a different database every
 * day, and then no test could say what anyone worked. The clock the API uses
 * is injectable for the same reason.
 */
export const CLOSED_PERIOD = {
  start: WorkDates.workDate('2026-08-01'),
  end: WorkDates.workDate('2026-08-15'),
} as const;

export const OPEN_PERIOD = {
  start: WorkDates.workDate('2026-08-16'),
  end: WorkDates.workDate('2026-08-31'),
} as const;

/** How far the open fortnight has been tallied. Past it, nobody has looked. */
export const TALLIED_UNTIL = WorkDates.workDate('2026-08-25');

export interface SeedSite {
  readonly id: string;
  readonly name: string;
}

export interface SeedWorker {
  readonly id: string;
  readonly name: string;
  readonly siteId: string;
}

export interface SeedPeriod {
  readonly id: string;
  readonly siteId: string;
  readonly start: WorkDate;
  readonly end: WorkDate;
  readonly status: 'OPEN' | 'CLOSED';
  /** Whether the site was checked in this period. The closed fortnight was;
   * the open one was not, which is what the demonstration is for. */
  readonly conferred: boolean;
}

export interface SeedEntry {
  readonly id: string;
  readonly workerId: string;
  readonly periodId: string;
  readonly day: WorkDate;
  readonly kind: 'WORKED' | 'SICK_NOTE' | 'ABSENCE';
  readonly amount: 'FULL' | 'HALF' | undefined;
}

export interface SeedWageBase {
  readonly periodId: string;
  readonly workerId: string;
  readonly dailyWageCents: number;
  readonly bonusPerDayCents: number;
  readonly allowanceCents: number;
  readonly advanceCents: number;
}

export interface SeedData {
  readonly sites: readonly SeedSite[];
  readonly workers: readonly SeedWorker[];
  readonly periods: readonly SeedPeriod[];
  readonly entries: readonly SeedEntry[];
  readonly bases: readonly SeedWageBase[];
}

export function buildSeedData(): SeedData {
  const dice = random(SEED);

  const sites = SITE_NAMES.map((name, index) => ({
    id: `obra-${index + 1}`,
    name,
  }));

  const workers = workerNames().map((name, index) => ({
    id: `func-${String(index + 1).padStart(2, '0')}`,
    name,
    siteId: sites[index % sites.length]?.id ?? '',
  }));

  const periods: SeedPeriod[] = [];
  for (const site of sites) {
    periods.push({
      id: `${site.id}-quinzena-1`,
      siteId: site.id,
      start: CLOSED_PERIOD.start,
      end: CLOSED_PERIOD.end,
      status: 'CLOSED',
      conferred: true,
    });
    // The open fortnight is deliberately **not** checked. It is what the
    // demonstration exists to show: the grid reads "nobody looked" until
    // somebody checks the site, and only then does an empty day mean present.
    periods.push({
      id: `${site.id}-quinzena-2`,
      siteId: site.id,
      start: OPEN_PERIOD.start,
      end: OPEN_PERIOD.end,
      status: 'OPEN',
      conferred: false,
    });
  }

  const entries: SeedEntry[] = [];
  const bases: SeedWageBase[] = [];

  for (const period of periods) {
    const days = WorkDates.range(period.start, period.end);

    for (const worker of workers.filter(
      (each) => each.siteId === period.siteId,
    )) {
      // Odd cents on purpose: it is what makes half a wage land on half a
      // cent and exercise the rounding of ADR 0002.
      const dailyWage = dice.between(2400, 3600) * 5 + 5;
      // Someone who got a raise between the fortnights: the closed period has
      // to keep its own value, which is the whole point of freezing the base.
      const raised = period.status === 'OPEN' && dice.chance(0.25);

      bases.push({
        periodId: period.id,
        workerId: worker.id,
        dailyWageCents: raised ? dailyWage + 1500 : dailyWage,
        bonusPerDayCents: dice.chance(0.5) ? dice.between(5, 20) * 100 : 0,
        allowanceCents: dice.chance(0.4) ? dice.between(20, 90) * 100 : 0,
        advanceCents: dice.chance(0.35) ? dice.between(5, 40) * 1000 : 0,
      });

      for (const day of days) {
        if (period.status === 'OPEN' && WorkDates.isAfter(day, TALLIED_UNTIL)) {
          continue;
        }
        if (WorkDates.isWeekend(day)) continue;

        // Only the exception is written down. The overwhelming majority of
        // days produce no row at all, and that silence is what the tally
        // reads as presence once the site has been checked.
        const exception = exceptionOf(dice);
        if (exception === undefined) continue;

        entries.push({
          id: `${period.id}-${worker.id}-${day}`,
          workerId: worker.id,
          periodId: period.id,
          day,
          kind: exception.kind,
          amount: exception.amount,
        });
      }
    }
  }

  return { sites, workers, periods, entries, bases };
}

/**
 * What departed from the ordinary on one day, if anything.
 *
 * `undefined` is the common case by a wide margin — the person came, worked
 * the day, and nobody had to write anything down.
 */
function exceptionOf(
  dice: ReturnType<typeof random>,
):
  | { kind: 'WORKED' | 'SICK_NOTE' | 'ABSENCE'; amount: 'HALF' | undefined }
  | undefined {
  if (dice.chance(0.06)) return { kind: 'ABSENCE', amount: undefined };
  if (dice.chance(0.04)) return { kind: 'SICK_NOTE', amount: undefined };
  if (dice.chance(0.05)) return { kind: 'WORKED', amount: 'HALF' };
  return undefined;
}
