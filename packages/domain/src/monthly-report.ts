import type { DayTally } from './attendance.js';
import type {
  BasketLine,
  BasketPerson,
  BasketSite,
  Month,
} from './food-basket.js';
import * as FoodBaskets from './food-basket.js';
import * as Employments from './employment.js';
import type { WorkerId } from './ids.js';
import type { Period } from './period.js';
import * as Periods from './period.js';
import * as WorkDates from './work-date.js';
import * as WorkedDays from './worked-days.js';

/**
 * The monthly closing: what the fortnights recorded, gathered over a calendar
 * month — `dominio.md` §1 and §8.
 *
 * It takes no entries of its own. Every figure is read from the same days the
 * fortnights tallied, restricted to the month: when the fortnights fit inside
 * it, the month is exactly the sum of their closing reports; when one crosses
 * the turn of the month, only its days inside the month count here.
 *
 * Each person is listed once, on the site where they ended the month — the
 * same place the food basket puts them — with the whole month, whatever site
 * each day was spent on. And the basket comes along, because this is the
 * paper the office reads at the end of the month.
 */
export interface MonthlyReport {
  readonly month: Month;
  readonly period: Period;
  readonly sections: readonly MonthlySection[];
  readonly totals: MonthlyTotals;
}

export interface MonthlySection {
  readonly siteName: string;
  readonly lines: readonly MonthlyLine[];
  readonly totals: MonthlyTotals;
}

export interface MonthlyLine {
  readonly workerName: string;
  /** Days worked in the month, in the system's format: `20`, `19,5`. */
  readonly workedDays: string;
  readonly absentDays: number;
  readonly waivedDays: number;
  readonly sickNoteDays: number;
  readonly partialDays: number;
  /** The fortnight notes about this person, from every fortnight of the month. */
  readonly notes: readonly MonthlyNote[];
  readonly basket: BasketLine;
}

export interface MonthlyNote {
  /** The fortnight the note was written in. */
  readonly period: Period;
  readonly text: string;
}

export interface MonthlyTotals {
  readonly people: number;
  readonly absentDays: number;
  readonly waivedDays: number;
  readonly sickNoteDays: number;
  readonly partialDays: number;
  readonly notes: number;
  readonly basketEligible: number;
}

export interface MonthlyPerson extends BasketPerson {
  readonly workerId: WorkerId;
  readonly notes: readonly MonthlyNote[];
}

export function monthlyReport(
  subject: Month,
  sites: readonly BasketSite[],
  people: readonly MonthlyPerson[],
): MonthlyReport {
  const period = FoodBaskets.periodOf(subject);
  const inMonth = people.filter((person) =>
    Employments.overlaps(person.history, period),
  );

  const sections = sites
    .map((site) => {
      const lines = inMonth
        .filter(
          (person) =>
            FoodBaskets.placeOf(person.history, period) === site.siteId,
        )
        .map((person) => line(person, period));
      return { siteName: site.siteName, lines, totals: totalsOf(lines) };
    })
    .filter((section) => section.lines.length > 0);

  return {
    month: subject,
    period,
    sections,
    totals: totalsOf(sections.flatMap((section) => section.lines)),
  };
}

function line(person: MonthlyPerson, period: Period): MonthlyLine {
  const days = person.days.filter((day) => Periods.covers(period, day.date));
  const count = (matches: (day: DayTally) => boolean): number =>
    days.filter(matches).length;

  return {
    workerName: person.name,
    workedDays: WorkedDays.format(
      WorkedDays.sum(days.map((day) => day.halfDays)),
    ),
    absentDays: count((day) => day.status === 'ABSENT'),
    waivedDays: count((day) => day.waived),
    sickNoteDays: count((day) => day.status === 'SICK_NOTE'),
    partialDays: count((day) => day.status === 'HALF_DAY'),
    notes: person.notes.filter(
      (note) =>
        note.text !== '' &&
        !WorkDates.isAfter(note.period.start, period.end) &&
        !WorkDates.isBefore(note.period.end, period.start),
    ),
    basket: FoodBaskets.evaluate(person, period),
  };
}

function totalsOf(lines: readonly MonthlyLine[]): MonthlyTotals {
  const sum = (of: (line: MonthlyLine) => number): number =>
    lines.reduce((all, line) => all + of(line), 0);
  return {
    people: lines.length,
    absentDays: sum((line) => line.absentDays),
    waivedDays: sum((line) => line.waivedDays),
    sickNoteDays: sum((line) => line.sickNoteDays),
    partialDays: sum((line) => line.partialDays),
    notes: sum((line) => line.notes.length),
    basketEligible: lines.filter((line) => line.basket.reasons.length === 0)
      .length,
  };
}
