import type { Cents, WorkDate } from '@portagentecontrole/domain';
import { Money, WorkDates } from '@portagentecontrole/domain';
import type {
  DayAmount,
  EntryKind,
  PeriodStatus,
} from '../generated/prisma/enums.js';

/**
 * Where the database types and the domain types meet.
 *
 * This is the one place allowed to hold a `Date`. The column is a Postgres
 * DATE — no time, no timezone — and the driver hands it back as a `Date` at
 * midnight UTC. Reading it with local-time accessors is how the 30th becomes
 * the 29th on a machine west of Greenwich, so every conversion here goes
 * through UTC and nothing else.
 */
export function toWorkDate(value: Date): WorkDate {
  return WorkDates.of(
    value.getUTCFullYear(),
    value.getUTCMonth() + 1,
    value.getUTCDate(),
  );
}

export function toColumnDate(day: WorkDate): Date {
  const { year, month, day: dayOfMonth } = WorkDates.partsOf(day);
  return new Date(Date.UTC(year, month - 1, dayOfMonth));
}

/** Money crosses as a whole number of cents, which is what the column holds. */
export function toCents(value: number): Cents {
  return Money.cents(value);
}

export type { DayAmount, EntryKind, PeriodStatus };
