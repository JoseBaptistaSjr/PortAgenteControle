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
}

export interface SeedEntry {
  readonly id: string;
  readonly workerId: string;
  readonly periodId: string;
  readonly day: WorkDate;
  readonly kind: 'WORKED' | 'SICK_NOTE';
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
    });
    periods.push({
      id: `${site.id}-quinzena-2`,
      siteId: site.id,
      start: OPEN_PERIOD.start,
      end: OPEN_PERIOD.end,
      status: 'OPEN',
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
        if (isSunday(day)) continue;

        // A day with nothing recorded is a real outcome, not a gap in the
        // seed: it is what the tally has to read as an absence.
        if (dice.chance(0.08)) continue;

        const sickNote = dice.chance(0.05);
        entries.push({
          id: `${period.id}-${worker.id}-${day}`,
          workerId: worker.id,
          periodId: period.id,
          day,
          kind: sickNote ? 'SICK_NOTE' : 'WORKED',
          amount: sickNote ? undefined : dice.chance(0.12) ? 'HALF' : 'FULL',
        });
      }
    }
  }

  return { sites, workers, periods, entries, bases };
}

/** Sunday, without importing a calendar library: 1970-01-01 was a Thursday. */
function isSunday(day: WorkDate): boolean {
  const { year, month, day: dayOfMonth } = WorkDates.partsOf(day);
  const asUtc = Date.UTC(year, month - 1, dayOfMonth);
  return new Date(asUtc).getUTCDay() === 0;
}
