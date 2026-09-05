import type { WorkerId } from './ids.js';
import type { WorkDate } from './work-date.js';
import type { DayAmount } from './worked-days.js';

/**
 * What was recorded for one person on one day.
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
      readonly amount: DayAmount;
    }
  | {
      readonly kind: 'SICK_NOTE';
      readonly workerId: WorkerId;
      readonly date: WorkDate;
    };

export function worked(
  workerId: WorkerId,
  date: WorkDate,
  amount: DayAmount = 'FULL',
): DailyEntry {
  return { kind: 'WORKED', workerId, date, amount };
}

export function sickNote(workerId: WorkerId, date: WorkDate): DailyEntry {
  return { kind: 'SICK_NOTE', workerId, date };
}
