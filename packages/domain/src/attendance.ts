import type { Clock } from './clock.js';
import type { DailyEntry } from './entry.js';
import { DomainError } from './errors.js';
import type { WorkerId } from './ids.js';
import type { Period } from './period.js';
import * as Periods from './period.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';
import type { HalfDays } from './worked-days.js';
import * as WorkedDays from './worked-days.js';

/**
 * What one day amounts to once tallied.
 *
 * `PENDING`, `WEEKEND` and `ABSENT` are all "no entry was recorded", and
 * telling them apart is the whole point of this module. Collapsing them into
 * one status invents absences that never happened — and an invented absence is
 * money not paid to someone who worked.
 *
 * The three differ in *why* nothing is there: nobody has looked yet
 * (`PENDING`), nothing was expected (`WEEKEND`), or something was expected and
 * did not happen (`ABSENT`). Only the last one costs anything.
 */
export type DayStatus =
  'WORKED' | 'SICK_NOTE' | 'ABSENT' | 'PENDING' | 'WEEKEND';

export interface DayTally {
  readonly date: WorkDate;
  readonly status: DayStatus;
  /** Only a worked day yields wages; a sick note is paid by the calculation,
   * under its own rule. */
  readonly halfDays: HalfDays;
}

export interface PeriodTally {
  readonly days: readonly DayTally[];
  readonly workedHalfDays: HalfDays;
  readonly sickNoteDays: number;
  /** Workdays where something was expected and nothing was recorded. */
  readonly absentDays: number;
  readonly pendingDays: number;
  /** Saturdays and Sundays nobody worked. Never absences. */
  readonly weekendDays: number;
}

/**
 * The rule the whole project turns on: a day with nothing recorded means two
 * opposite things.
 *
 * Before the period is opened, nobody has looked yet — the day is unknown.
 * Once it is open, an entry was expected, so its absence says the day was
 * looked at and nothing happened. Except for a day that has not arrived: no
 * one could have looked at tomorrow, which is why the tally needs a clock.
 *
 * A weekend is the fourth case, and it comes before all of them: nothing was
 * expected on a Saturday or a Sunday, so an empty one says nothing at all.
 * Work recorded on a weekend still counts as worked — a Saturday shift is a
 * real thing on a building site, and the entry above is what says so.
 */
export function tallyDay(
  day: WorkDate,
  entry: DailyEntry | undefined,
  period: Period,
  clock: Clock,
): DayTally {
  if (entry !== undefined) {
    if (entry.kind === 'SICK_NOTE') {
      return { date: day, status: 'SICK_NOTE', halfDays: WorkedDays.NONE };
    }
    return {
      date: day,
      status: 'WORKED',
      halfDays: WorkedDays.ofAmount(entry.amount),
    };
  }

  if (WorkDates.isWeekend(day)) {
    return { date: day, status: 'WEEKEND', halfDays: WorkedDays.NONE };
  }

  if (period.status === 'NOT_OPENED') {
    return { date: day, status: 'PENDING', halfDays: WorkedDays.NONE };
  }

  if (period.status === 'OPEN' && WorkDates.isAfter(day, clock.today())) {
    return { date: day, status: 'PENDING', halfDays: WorkedDays.NONE };
  }

  return { date: day, status: 'ABSENT', halfDays: WorkedDays.NONE };
}

/** Tallies every day of the period for one worker. */
export function tallyPeriod(
  period: Period,
  workerId: WorkerId,
  entries: readonly DailyEntry[],
  clock: Clock,
): PeriodTally {
  const byDay = indexByDay(period, workerId, entries);
  const days = Periods.daysOf(period).map((day) =>
    tallyDay(day, byDay.get(day), period, clock),
  );

  return {
    days,
    workedHalfDays: WorkedDays.sum(days.map((day) => day.halfDays)),
    sickNoteDays: countOf(days, 'SICK_NOTE'),
    absentDays: countOf(days, 'ABSENT'),
    pendingDays: countOf(days, 'PENDING'),
    weekendDays: countOf(days, 'WEEKEND'),
  };
}

function countOf(days: readonly DayTally[], status: DayStatus): number {
  return days.filter((day) => day.status === status).length;
}

function indexByDay(
  period: Period,
  workerId: WorkerId,
  entries: readonly DailyEntry[],
): ReadonlyMap<WorkDate, DailyEntry> {
  const byDay = new Map<WorkDate, DailyEntry>();

  for (const entry of entries) {
    if (entry.workerId !== workerId) {
      throw new DomainError(
        `Lançamento de ${WorkDates.format(entry.date)} é de outro funcionário.`,
      );
    }
    if (!Periods.covers(period, entry.date)) {
      throw new DomainError(
        `Lançamento de ${WorkDates.format(entry.date)} está fora do período, que vai de ${WorkDates.format(period.start)} a ${WorkDates.format(period.end)}.`,
      );
    }
    if (byDay.has(entry.date)) {
      throw new DomainError(
        `Há mais de um lançamento para ${WorkDates.format(entry.date)}.`,
      );
    }
    byDay.set(entry.date, entry);
  }

  return byDay;
}
