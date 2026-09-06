import type { Clock } from './clock.js';
import type { DailyEntry } from './entry.js';
import { DomainError } from './errors.js';
import type { WorkerId } from './ids.js';
import type { Period, SitePeriod } from './period.js';
import * as Periods from './period.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';
import type { HalfDays } from './worked-days.js';
import * as WorkedDays from './worked-days.js';

/**
 * What one day amounts to once tallied.
 *
 * Three of these come from a day with **no entry at all**, and telling them
 * apart is the whole point of this module: nobody has looked yet (`PENDING`),
 * nothing was expected (`WEEKEND`), or the site was checked and the ordinary
 * happened (`WORKED`). None of them is an absence.
 *
 * `ABSENT` is never inferred. It arrives as a recorded entry, because an
 * absence costs the bonus of the entire period — and a cost that expensive
 * may not be produced by nobody having got around to typing.
 */
export type DayStatus =
  'WORKED' | 'HALF_DAY' | 'SICK_NOTE' | 'ABSENT' | 'PENDING' | 'WEEKEND';

export interface DayTally {
  readonly date: WorkDate;
  readonly status: DayStatus;
  /**
   * Whether a shortfall on this day was excused.
   *
   * It is not a status of its own: an excused absence is still an absence,
   * and still shows as one. What it changes is a single thing, and it is the
   * line below.
   */
  readonly waived: boolean;
  /**
   * Whether this day wipes the bonus of the whole period.
   *
   * An absence and half a day both do it, on a workday, unless excused.
   * Nothing else does — and nothing on a weekend does, because nothing was
   * expected there in the first place.
   */
  readonly forfeits: boolean;
  /** Only a worked day yields wages; a sick note is paid by the calculation,
   * under its own rule. */
  readonly halfDays: HalfDays;
}

export interface PeriodTally {
  readonly days: readonly DayTally[];
  readonly workedHalfDays: HalfDays;
  readonly sickNoteDays: number;
  /** Days worked in full. They are the ones that earn the bonus. */
  readonly fullWorkedDays: number;
  /** Workdays with a recorded absence. Never inferred from silence. */
  readonly absentDays: number;
  /** Workdays where only half a day was worked. */
  readonly partialDays: number;
  /** How many of those shortfalls — absence or half day — were excused. */
  readonly waivedDays: number;
  /** How many of them still wipe the bonus. One is enough. */
  readonly forfeitingDays: number;
  readonly pendingDays: number;
  /** Saturdays and Sundays nobody worked. Never absences. */
  readonly weekendDays: number;
}

/**
 * The rule the whole project turns on: a day with nothing recorded means two
 * opposite things, and one act decides which.
 *
 * Before the site is checked, nobody has looked — the day is unknown, and
 * saying anything else would invent it. After it is checked, the person who
 * checked is saying that what is not written down did not happen: no absence,
 * no sick note, nothing out of the ordinary. That is presence, and it is why
 * only the exception is ever written down.
 *
 * Two cases come before both: a day that has an entry is what the entry says,
 * and a weekend is a weekend. Nothing is expected on a Saturday or a Sunday,
 * so an empty one says nothing at all — while work *recorded* on one still
 * counts, because a Saturday shift is a real thing on a building site.
 *
 * And no day beyond today is ever decided, checked or not: nobody looks at
 * tomorrow, which is why the tally needs a clock.
 */
export function tallyDay(
  day: WorkDate,
  entry: DailyEntry | undefined,
  site: SitePeriod,
  clock: Clock,
): DayTally {
  const workday = !WorkDates.isWeekend(day);

  if (entry !== undefined) {
    if (entry.kind === 'SICK_NOTE') {
      return {
        date: day,
        status: 'SICK_NOTE',
        waived: false,
        forfeits: false,
        halfDays: WorkedDays.NONE,
      };
    }
    if (entry.kind === 'ABSENCE') {
      return {
        date: day,
        status: 'ABSENT',
        waived: entry.waived,
        forfeits: workday && !entry.waived,
        halfDays: WorkedDays.NONE,
      };
    }
    if (entry.kind === 'HALF_DAY') {
      return {
        date: day,
        status: 'HALF_DAY',
        waived: entry.waived,
        // Meio dia num sábado não é falha nenhuma: nada era esperado ali, e
        // quem trabalhou metade dele trabalhou a mais, não a menos.
        forfeits: workday && !entry.waived,
        halfDays: WorkedDays.ofAmount('HALF'),
      };
    }
    return {
      date: day,
      status: 'WORKED',
      waived: false,
      forfeits: false,
      halfDays: WorkedDays.ofAmount('FULL'),
    };
  }

  if (!workday) {
    return {
      date: day,
      status: 'WEEKEND',
      waived: false,
      forfeits: false,
      halfDays: WorkedDays.NONE,
    };
  }

  if (!site.conferred) {
    return {
      date: day,
      status: 'PENDING',
      waived: false,
      forfeits: false,
      halfDays: WorkedDays.NONE,
    };
  }

  if (WorkDates.isAfter(day, clock.today())) {
    return {
      date: day,
      status: 'PENDING',
      waived: false,
      forfeits: false,
      halfDays: WorkedDays.NONE,
    };
  }

  return {
    date: day,
    status: 'WORKED',
    waived: false,
    forfeits: false,
    halfDays: WorkedDays.ofAmount('FULL'),
  };
}

export function tallyPeriod(
  site: SitePeriod,
  workerId: WorkerId,
  entries: readonly DailyEntry[],
  clock: Clock,
): PeriodTally {
  const byDay = indexByDay(site.period, workerId, entries);
  const days = Periods.daysOf(site.period).map((day) =>
    tallyDay(day, byDay.get(day), site, clock),
  );

  return {
    days,
    workedHalfDays: WorkedDays.sum(days.map((day) => day.halfDays)),
    fullWorkedDays: days.filter(
      (day) => day.status === 'WORKED' && day.halfDays === 2,
    ).length,
    sickNoteDays: countOf(days, 'SICK_NOTE'),
    absentDays: countOf(days, 'ABSENT'),
    partialDays: countOf(days, 'HALF_DAY'),
    waivedDays: days.filter((day) => day.waived).length,
    forfeitingDays: days.filter((day) => day.forfeits).length,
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
