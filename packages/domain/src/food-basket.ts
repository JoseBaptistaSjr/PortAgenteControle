import type { DayTally } from './attendance.js';
import type { EmploymentHistory } from './employment.js';
import * as Employments from './employment.js';
import { DomainError } from './errors.js';
import type { Period } from './period.js';
import * as Periods from './period.js';
import type { Bond } from './worker.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';

/**
 * Who gets the food basket at the end of a month — `dominio.md` §7.
 *
 * The rule punishes **what was recorded**, never silence: a person with no
 * entry at all in the month is eligible. Every disqualified person is listed
 * with every reason, because this is the list someone will be asked about.
 */

/** The admission cut-off: admitted after this day of the month, no basket. */
export const ADMISSION_CUTOFF_DAY = 10;

/**
 * Why somebody does not get the basket.
 *
 * `VINCULO`          — only `COM_CARTEIRA` is eligible.
 * `ADMISSAO_RECENTE` — admitted, or readmitted, after the 10th of the month.
 * `SAIU_NO_MES`      — left before the month ended: the basket is handed out
 *                      at the end of it, to whoever is still there.
 * `FALTA`            — an unexcused absence on a workday.
 * `MEIA_DIARIA`      — an unexcused half day on a workday. It did not count in
 *                      the original system; it does here, because it costs the
 *                      bonus exactly like an absence (ADR 0017).
 * `ATESTADO`         — any sick note.
 * `AFASTADO`         — a day of the month inside a period away (leave.ts).
 * `SUMIDO`           — a day of the month missing, without information.
 *                      Vacation does not take the basket — the product
 *                      owner's decision, 2026-09-19.
 *
 * An **excused** absence or half day does not disqualify: the abono is most
 * often a holiday, and a holiday cannot take everybody's basket (ADR 0017).
 * The shortfalls counted here are exactly the ones that wipe the bonus.
 */
export type BasketReason =
  | 'VINCULO'
  | 'ADMISSAO_RECENTE'
  | 'SAIU_NO_MES'
  | 'FALTA'
  | 'MEIA_DIARIA'
  | 'ATESTADO'
  | 'AFASTADO'
  | 'SUMIDO';

export interface Month {
  readonly year: number;
  /** 1 is January. */
  readonly month: number;
}

export interface BasketPerson {
  readonly name: string;
  readonly bond: Bond;
  readonly history: EmploymentHistory;
  /**
   * Every day the system tallied for this person, from each fortnight that
   * touches the month — days outside the month are ignored here. A day no
   * fortnight covered simply is not in the list, and costs nothing.
   */
  readonly days: readonly DayTally[];
}

export interface BasketLine {
  readonly workerName: string;
  readonly reasons: readonly BasketReason[];
  /** The days behind the attendance reasons, so a question has an answer. */
  readonly absences: readonly WorkDate[];
  readonly halfDays: readonly WorkDate[];
  readonly sickNotes: readonly WorkDate[];
  readonly away: readonly WorkDate[];
  readonly missing: readonly WorkDate[];
  /** The admission of the tie current in the month. */
  readonly admission: WorkDate;
  /** The departure, when it fell before the month ended. */
  readonly departure: WorkDate | undefined;
}

export interface BasketSection {
  readonly siteName: string;
  readonly eligible: readonly BasketLine[];
  readonly notEligible: readonly BasketLine[];
}

export interface BasketReport {
  readonly month: Month;
  readonly period: Period;
  readonly sections: readonly BasketSection[];
  readonly eligible: number;
  readonly notEligible: number;
}

/**
 * A site of the report. Each person is listed under the site where they
 * **ended the month** — or, having left, where they were last — so someone
 * transferred mid-month is listed once.
 */
export interface BasketSite {
  readonly siteId: string;
  readonly siteName: string;
}

export function month(year: number, number: number): Month {
  // Building the first day validates both numbers with the calendar's own
  // messages.
  WorkDates.of(year, number, 1);
  return { year, month: number };
}

/** The whole calendar month, as a period: the basket looks at all of it. */
export function periodOf(subject: Month): Period {
  return Periods.period(
    WorkDates.of(subject.year, subject.month, 1),
    WorkDates.of(
      subject.year,
      subject.month,
      WorkDates.daysInMonth(subject.year, subject.month),
    ),
    'OPEN',
  );
}

export function basketReport(
  subject: Month,
  sites: readonly BasketSite[],
  people: readonly BasketPerson[],
): BasketReport {
  const period = periodOf(subject);
  const inMonth = people.filter((person) =>
    Employments.overlaps(person.history, period),
  );

  const sections = sites
    .map((site) => {
      const lines = inMonth
        .filter((person) => placeOf(person.history, period) === site.siteId)
        .map((person) => evaluate(person, period));
      return {
        siteName: site.siteName,
        eligible: lines.filter((each) => each.reasons.length === 0),
        notEligible: lines.filter((each) => each.reasons.length > 0),
      };
    })
    .filter(
      (section) => section.eligible.length + section.notEligible.length > 0,
    );

  return {
    month: subject,
    period,
    sections,
    eligible: sections.reduce((all, each) => all + each.eligible.length, 0),
    notEligible: sections.reduce(
      (all, each) => all + each.notEligible.length,
      0,
    ),
  };
}

/** One person's basket, over the month given as a period. */
export function evaluate(person: BasketPerson, period: Period): BasketLine {
  const days = person.days.filter((day) => Periods.covers(period, day.date));
  const absences = datesOf(days, 'ABSENT');
  const halfDays = datesOf(days, 'HALF_DAY');
  const sickNotes = days
    .filter((day) => day.status === 'SICK_NOTE')
    .map((day) => day.date);
  const away = days
    .filter((day) => day.status === 'AFASTADO')
    .map((day) => day.date);
  const missing = days
    .filter((day) => day.status === 'SUMIDO')
    .map((day) => day.date);

  const tie = currentTie(person.history, period);
  const cutoff = WorkDates.of(
    WorkDates.partsOf(period.start).year,
    WorkDates.partsOf(period.start).month,
    ADMISSION_CUTOFF_DAY,
  );
  const departure =
    tie.end !== undefined && WorkDates.isBefore(tie.end, period.end)
      ? tie.end
      : undefined;

  const reasons: BasketReason[] = [];
  if (person.bond !== 'COM_CARTEIRA') reasons.push('VINCULO');
  if (WorkDates.isAfter(tie.start, cutoff)) reasons.push('ADMISSAO_RECENTE');
  if (departure !== undefined) reasons.push('SAIU_NO_MES');
  if (absences.length > 0) reasons.push('FALTA');
  if (halfDays.length > 0) reasons.push('MEIA_DIARIA');
  if (sickNotes.length > 0) reasons.push('ATESTADO');
  if (away.length > 0) reasons.push('AFASTADO');
  if (missing.length > 0) reasons.push('SUMIDO');

  return {
    workerName: person.name,
    reasons,
    absences,
    halfDays,
    sickNotes,
    away,
    missing,
    admission: tie.start,
    departure,
  };
}

/** The unexcused shortfalls of one kind: the ones that also cost the bonus. */
function datesOf(
  days: readonly DayTally[],
  status: 'ABSENT' | 'HALF_DAY',
): readonly WorkDate[] {
  return days
    .filter((day) => day.status === status && day.forfeits)
    .map((day) => day.date);
}

/**
 * The tie that counts in the month: the last run of stretches overlapping it.
 *
 * A transfer ends one stretch the day before the next begins, and is not an
 * admission — so contiguous stretches are one tie. A readmission, after a gap,
 * starts a new one, and it is the new admission that meets the cut-off.
 */
function currentTie(
  history: EmploymentHistory,
  period: Period,
): { readonly start: WorkDate; readonly end: WorkDate | undefined } {
  const ties: { start: WorkDate; end: WorkDate | undefined }[] = [];
  for (const stretch of history) {
    const last = ties[ties.length - 1];
    if (
      last !== undefined &&
      last.end !== undefined &&
      WorkDates.nextDay(last.end) === stretch.start
    ) {
      last.end = stretch.end;
    } else {
      ties.push({ start: stretch.start, end: stretch.end });
    }
  }

  const overlapping = ties.filter(
    (tie) =>
      !WorkDates.isAfter(tie.start, period.end) &&
      (tie.end === undefined || !WorkDates.isBefore(tie.end, period.start)),
  );
  const tie = overlapping[overlapping.length - 1];
  /* c8 ignore next 3 -- the report only reaches people employed in the month */
  if (tie === undefined) {
    throw new DomainError('Esta pessoa não teve vínculo no mês.');
  }
  return tie;
}

/**
 * Where the person ended the month — or where they were last in it.
 *
 * Every report of a month places people here, so that someone transferred
 * mid-month is listed once, and on the same site in all of them.
 */
export function placeOf(
  history: EmploymentHistory,
  period: Period,
): string | undefined {
  let last: string | undefined;
  for (const stretch of history) {
    if (WorkDates.isAfter(stretch.start, period.end)) break;
    if (
      stretch.end === undefined ||
      !WorkDates.isBefore(stretch.end, period.start)
    ) {
      last = stretch.siteId;
    }
  }
  return last;
}
