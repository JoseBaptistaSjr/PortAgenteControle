import type { DailyEntry } from './entry.js';
import * as Entries from './entry.js';
import { DomainError } from './errors.js';
import type { WorkerId } from './ids.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';

/**
 * Waiving a whole day on one site at once — a holiday, most of the time.
 *
 * Every change it makes is an ordinary entry somebody could have clicked in by
 * hand. What it adds is a mark saying **what the gesture did**, because undoing
 * has to give back exactly what was there: without it, an absence that was
 * real before the holiday and one the gesture made up look the same, and
 * undoing would turn a real absence into a paid day. See ADR 0007, revised.
 *
 * `CREATED` — the day was empty, and the gesture wrote an excused absence.
 * `WAIVED`  — an absence or half day was there, and the gesture excused it.
 */
export type ColumnMark = 'CREATED' | 'WAIVED';

/** One person of the column, with what is recorded for them that day. */
export interface ColumnCell {
  readonly workerId: WorkerId;
  readonly entry: DailyEntry | undefined;
  /** Set only when the entry is the gesture's; a click by hand clears it. */
  readonly mark: ColumnMark | undefined;
}

/** What to write for one person: an entry with its mark, or nothing at all. */
export type ColumnChange =
  | {
      readonly workerId: WorkerId;
      readonly record: DailyEntry;
      readonly mark: ColumnMark | undefined;
    }
  | { readonly workerId: WorkerId; readonly remove: true };

/**
 * Waives the day for everybody in the column.
 *
 * A day with nothing on it — presence — becomes an excused absence: nobody
 * works on a holiday, and nobody loses the bonus for it. An absence or a half
 * day is excused as it stands. A sick note, a worked day recorded by hand and
 * anything already excused are left alone: the first two are not shortfalls,
 * somebody who did work on the holiday worked, and what was excused by hand
 * stays the clicker's.
 */
export function waiveColumn(
  day: WorkDate,
  cells: readonly ColumnCell[],
): readonly ColumnChange[] {
  refuseWeekend(day);
  return cells.flatMap((cell): ColumnChange[] => {
    const { workerId, entry } = cell;
    if (entry === undefined) {
      const record = Entries.absence(workerId, day, true);
      return [{ workerId, record, mark: 'CREATED' }];
    }
    if (entry.kind === 'ABSENCE' && !entry.waived) {
      const record = Entries.absence(workerId, day, true);
      return [{ workerId, record, mark: 'WAIVED' }];
    }
    if (entry.kind === 'HALF_DAY' && !entry.waived) {
      const record = Entries.halfDay(workerId, day, true);
      return [{ workerId, record, mark: 'WAIVED' }];
    }
    return [];
  });
}

/**
 * Undoes the waiver of the day, exactly: what the gesture created goes away,
 * and what it excused goes back to unexcused. Nothing without its mark is
 * touched — an entry clicked by hand, before or after, is somebody's decision.
 */
export function unwaiveColumn(
  day: WorkDate,
  cells: readonly ColumnCell[],
): readonly ColumnChange[] {
  refuseWeekend(day);
  return cells.flatMap((cell): ColumnChange[] => {
    const { workerId, entry, mark } = cell;
    if (mark === 'CREATED') return [{ workerId, remove: true }];
    if (mark === 'WAIVED' && entry?.kind === 'ABSENCE') {
      const record = Entries.absence(workerId, day, false);
      return [{ workerId, record, mark: undefined }];
    }
    if (mark === 'WAIVED' && entry?.kind === 'HALF_DAY') {
      const record = Entries.halfDay(workerId, day, false);
      return [{ workerId, record, mark: undefined }];
    }
    return [];
  });
}

function refuseWeekend(day: WorkDate): void {
  if (WorkDates.isWeekend(day)) {
    throw new DomainError(
      `${WorkDates.format(day)} é fim de semana: nada era esperado ali, então não há o que abonar.`,
    );
  }
}
