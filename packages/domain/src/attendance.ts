import type { Clock } from './clock.js';
import type { EmploymentHistory, Standing } from './employment.js';
import * as Employments from './employment.js';
import type { DailyEntry } from './entry.js';
import { DomainError } from './errors.js';
import type { WorkerId } from './ids.js';
import type { Leave, LeaveKind } from './leave.js';
import * as Leaves from './leave.js';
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
 * apart is the whole point of this module: the day has not come yet
 * (`PENDING`), nothing was expected (`WEEKEND`), or the ordinary happened
 * (`WORKED`). None of them is an absence.
 *
 * `ABSENT` is never inferred. It arrives as a recorded entry, because an
 * absence costs the bonus of the entire period — and a cost that expensive
 * may not be produced by nobody having got around to typing.
 *
 * Two more come from the tie with the company, and they come before anything
 * else: `BEFORE_ADMISSION` and `AFTER_DEPARTURE`. Neither pays. Only the
 * second costs the bonus, on a workday — whoever leaves partway did not show
 * up for the whole fortnight, and whoever arrives partway did not fail to
 * (ADR 0015).
 *
 * And three come from a period the person was away — `AFASTADO`, `FERIAS`,
 * `SUMIDO` (see `leave.ts`). They fill only the days with no entry: what was
 * recorded by hand on a day still counts. None pays; only `SUMIDO` costs the
 * bonus, on a workday, like an absence.
 */
export type DayStatus =
  | 'WORKED'
  | 'HALF_DAY'
  | 'SICK_NOTE'
  | 'ABSENT'
  | 'PENDING'
  | 'WEEKEND'
  | 'BEFORE_ADMISSION'
  | 'AFTER_DEPARTURE'
  | LeaveKind;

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
  /**
   * Whether the person spent this day on another site.
   *
   * The day still counts for them — the fortnight is one per person, and it is
   * paid once — but it is recorded on the site where they were, and this site
   * shows it without letting anyone record it (ADR 0016).
   */
  readonly elsewhere: boolean;
}

/** O dia que custou a gratificação da quinzena, e o que houve nele. */
export interface ForfeitedOn {
  readonly day: WorkDate;
  readonly status: 'ABSENT' | 'HALF_DAY' | 'SUMIDO';
}

/**
 * O primeiro dia que zera a gratificação — o que a custou, porque um só
 * basta (ADR 0004). Indefinido quando nenhum dia zera.
 */
export function forfeitedOn(
  days: readonly DayTally[],
): ForfeitedOn | undefined {
  const first = days.find((day) => day.forfeits);
  return first !== undefined &&
    (first.status === 'ABSENT' ||
      first.status === 'HALF_DAY' ||
      first.status === 'SUMIDO')
    ? { day: first.date, status: first.status }
    : undefined;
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
  /** Days the person did not belong: before the admission, or after leaving. */
  readonly outsideDays: number;
  /** Days inside a period away, by kind. None of them pays. */
  readonly awayDays: number;
  readonly vacationDays: number;
  readonly missingDays: number;
}

/**
 * The rule the whole project turns on: a workday with nothing recorded is
 * presence.
 *
 * What is not written down did not happen — no absence, no sick note, nothing
 * out of the ordinary. It is why only the exception is ever written down.
 * While the period is open that presence is a preview, and it stays one until
 * closing, which is the review that makes it final (ADR 0014).
 *
 * Two cases come before it: a day that has an entry is what the entry says,
 * and a weekend is a weekend. Nothing is expected on a Saturday or a Sunday,
 * so an empty one says nothing at all — while work *recorded* on one still
 * counts, because a Saturday shift is a real thing on a building site.
 *
 * And no day beyond today is ever decided: nobody looks at tomorrow, which is
 * why the tally needs a clock.
 */
export function tallyDay(
  day: WorkDate,
  entry: DailyEntry | undefined,
  clock: Clock,
  standing: Standing,
  elsewhere = false,
  leave?: LeaveKind,
): DayTally {
  return { ...decideDay(day, entry, clock, standing, leave), elsewhere };
}

function decideDay(
  day: WorkDate,
  entry: DailyEntry | undefined,
  clock: Clock,
  standing: Standing,
  leave: LeaveKind | undefined,
): Omit<DayTally, 'elsewhere'> {
  const workday = !WorkDates.isWeekend(day);

  // Fora do vínculo vem antes de tudo, inclusive de um lançamento: um dia que
  // não era da pessoa não paga, diga o que disser. As datas recusam deixar
  // lançamento de fora, então isto só protege.
  if (standing !== 'EMPLOYED') {
    return {
      date: day,
      status: standing === 'LEFT' ? 'AFTER_DEPARTURE' : 'BEFORE_ADMISSION',
      waived: false,
      forfeits: standing === 'LEFT' && workday,
      halfDays: WorkedDays.NONE,
    };
  }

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

  // O período fora do trabalho preenche o dia sem lançamento — inclusive o
  // que ainda não chegou, porque férias marcadas já se sabem. Nenhum paga; só
  // o sumiço custa a gratificação, e só em dia útil, como a falta.
  if (leave !== undefined) {
    return {
      date: day,
      status: leave,
      waived: false,
      forfeits: leave === 'SUMIDO' && workday,
      halfDays: WorkedDays.NONE,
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
  history: EmploymentHistory,
  leaves: readonly Leave[] = [],
): PeriodTally {
  const byDay = indexByDay(site.period, workerId, entries);
  const days = Periods.daysOf(site.period).map((day) => {
    const where = Employments.siteOn(history, day);
    return tallyDay(
      day,
      byDay.get(day),
      clock,
      Employments.standingOn(history, day),
      where !== undefined && where !== site.siteId,
      Leaves.leaveOn(leaves, day),
    );
  });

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
    outsideDays:
      countOf(days, 'BEFORE_ADMISSION') + countOf(days, 'AFTER_DEPARTURE'),
    awayDays: countOf(days, 'AFASTADO'),
    vacationDays: countOf(days, 'FERIAS'),
    missingDays: countOf(days, 'SUMIDO'),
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
