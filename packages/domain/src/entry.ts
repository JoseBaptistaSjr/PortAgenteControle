import type { WorkerId } from './ids.js';
import type { WorkDate } from './work-date.js';

/**
 * What was recorded for one person on one day — and **only the exception is
 * recorded**.
 *
 * A workday of a site already checked carries no entry at all: presence is the
 * default, derived, never stored. What gets written down is what departs from
 * it — an absence, a sick note, half a day. Storing presence would mean
 * writing one row per person per day to say that the ordinary happened, and
 * the row that is missing would then be indistinguishable from the day nobody
 * looked at.
 *
 * A sick note is its own kind, not a worked day with a flag: it pays the daily
 * wage but earns no bonus, so the two have to stay apart all the way to the
 * calculation.
 */
export type DailyEntry =
  | {
      readonly kind: 'WORKED';
      readonly workerId: WorkerId;
      readonly date: WorkDate;
    }
  | {
      readonly kind: 'HALF_DAY';
      readonly workerId: WorkerId;
      readonly date: WorkDate;
      readonly waived: boolean;
    }
  | {
      readonly kind: 'SICK_NOTE';
      readonly workerId: WorkerId;
      readonly date: WorkDate;
    }
  | {
      readonly kind: 'ABSENCE';
      readonly workerId: WorkerId;
      readonly date: WorkDate;
      /**
       * Whether the absence was excused — typically a holiday.
       *
       * It does exactly one thing: stop this day from wiping the bonus of the
       * period. It does **not** make the day worked, does not add a daily
       * wage and does not change any other figure. An abono that did more
       * than this would be the obvious way to get it wrong.
       */
      readonly waived: boolean;
    };

/**
 * A day that was worked in full.
 *
 * On a workday of a checked site this carries no information — presence is
 * already the default, and nobody writes it down. It exists for the day where
 * presence is *not* the default: a Saturday shift, which is a real thing on a
 * building site and has to be said out loud to count.
 */
export function worked(workerId: WorkerId, date: WorkDate): DailyEntry {
  return { kind: 'WORKED', workerId, date };
}

/**
 * Half a day worked, which is a shortfall and not a lesser presence.
 *
 * It pays half the daily wage, earns no bonus of its own, and wipes the bonus
 * of the whole period exactly like an absence — the bonus rewards showing up
 * for the fortnight, and half a day is not showing up. Like an absence, it
 * can be excused. See ADR 0008.
 */
export function halfDay(
  workerId: WorkerId,
  date: WorkDate,
  waived = false,
): DailyEntry {
  return { kind: 'HALF_DAY', workerId, date, waived };
}

export function sickNote(workerId: WorkerId, date: WorkDate): DailyEntry {
  return { kind: 'SICK_NOTE', workerId, date };
}

/**
 * Somebody was expected and did not come.
 *
 * An absence is recorded, never inferred. Reading it out of a day with no
 * entry would make every day nobody got around to look at into an absence,
 * and an absence costs the bonus of the whole period — see ADR 0005.
 */
export function absence(
  workerId: WorkerId,
  date: WorkDate,
  waived = false,
): DailyEntry {
  return { kind: 'ABSENCE', workerId, date, waived };
}
