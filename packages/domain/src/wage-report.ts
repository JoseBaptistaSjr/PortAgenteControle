import type { AdvanceCharge } from './advance.js';
import type { PeriodTally } from './attendance.js';
import type { Cents } from './money.js';
import * as Money from './money.js';
import type { Period } from './period.js';
import type { WageBase, WageRegime } from './wage-base.js';
import type { WageBreakdown } from './wage.js';
import * as Wages from './wage.js';

/**
 * The wage report: the formula of `dominio.md` §5, person by person, for a
 * whole fortnight.
 *
 * Nothing here calculates anything of its own. Every figure comes from
 * `Wages.calculate`, the same call behind the screen and the receipt — a
 * second way of adding the same numbers would be a second answer, and sooner
 * or later the two would disagree about the same person.
 *
 * What the report adds is **who was not calculated, and why**. A report that
 * leaves those people out is shorter and less true, so they are listed by name
 * and never folded into a zero.
 */
export interface WageReport {
  readonly period: Period;
  /** Open fortnight: the figures are a preview, and the paper has to say so. */
  readonly provisional: boolean;
  readonly sections: readonly WageReportSection[];
  readonly totals: WageReportTotals;
}

export interface WageReportSection {
  readonly siteName: string;
  readonly lines: readonly WageReportLine[];
  readonly totals: WageReportTotals;
}

/**
 * One person on one site.
 *
 * Out of the calculation is a **decision** — presence is recorded, pay is
 * not. A missing daily wage is a **gap** — pay should be calculated, and a
 * figure is missing. They are different kinds on purpose: mixing them tells
 * the office to fix a registration that was never wrong, or hides one that is.
 */
export type WageReportLine =
  | {
      readonly kind: 'CALCULATED';
      readonly workerName: string;
      /**
       * Travels with the line because a zero bonus has two readings: lost to
       * an absence, or never part of the regime. The paper has to say which.
       */
      readonly regime: WageRegime;
      readonly dailyWage: Cents;
      readonly tally: PeriodTally;
      readonly breakdown: WageBreakdown;
    }
  | { readonly kind: 'OUT_OF_CALCULATION'; readonly workerName: string }
  | { readonly kind: 'MISSING_WAGE'; readonly workerName: string }
  | {
      readonly kind: 'PAID_ELSEWHERE';
      readonly workerName: string;
      /** The site where the fortnight ended, and where it is paid once. */
      readonly paidAt: string;
    };

export interface WageReportTotals {
  readonly people: number;
  readonly calculated: number;
  readonly outOfCalculation: number;
  readonly missingWage: number;
  readonly paidElsewhere: number;
  readonly wages: Cents;
  readonly bonus: Cents;
  readonly allowance: Cents;
  readonly gross: Cents;
  readonly advance: Cents;
  readonly toReceive: Cents;
}

/** One person, as the report needs to know them. */
export interface WagePerson {
  readonly name: string;
  readonly base: WageBase;
  readonly tally: PeriodTally;
  readonly advance: AdvanceCharge;
  /**
   * Where the fortnight is paid, when it is not on this site.
   *
   * Someone transferred mid-fortnight is paid once, where it ended (ADR 0016).
   * On the site they left they still appear — saying where — and add nothing
   * to its totals, so the company total counts them exactly once.
   */
  readonly paidAt?: string;
}

export interface WageSite {
  readonly siteName: string;
  readonly people: readonly WagePerson[];
}

export function wageReport(
  period: Period,
  sites: readonly WageSite[],
): WageReport {
  const sections = sites.map(section);
  return {
    period,
    provisional: period.status !== 'CLOSED',
    sections,
    totals: sum(sections.map((each) => each.totals)),
  };
}

function section(site: WageSite): WageReportSection {
  const lines = site.people.map(line);
  return { siteName: site.siteName, lines, totals: totalsOf(lines) };
}

function line(person: WagePerson): WageReportLine {
  const workerName = person.name;
  if (person.paidAt !== undefined) {
    return { kind: 'PAID_ELSEWHERE', workerName, paidAt: person.paidAt };
  }
  if (person.base.regime === 'FORA_DO_CALCULO') {
    return { kind: 'OUT_OF_CALCULATION', workerName };
  }
  // The calculation refuses a missing wage instead of estimating, and the
  // report must not stop at the first person without one: it is exactly the
  // list the office needs to see whole.
  if (person.base.dailyWage === undefined) {
    return { kind: 'MISSING_WAGE', workerName };
  }
  return {
    kind: 'CALCULATED',
    workerName,
    regime: person.base.regime,
    dailyWage: person.base.dailyWage,
    tally: person.tally,
    breakdown: Wages.calculate(person.base, person.tally, person.advance),
  };
}

function totalsOf(lines: readonly WageReportLine[]): WageReportTotals {
  const calculated = lines.flatMap((each) =>
    each.kind === 'CALCULATED' ? [each.breakdown] : [],
  );
  const money = (of: (breakdown: WageBreakdown) => Cents): Cents =>
    Money.sum(calculated.map(of));
  const kind = (wanted: WageReportLine['kind']): number =>
    lines.filter((each) => each.kind === wanted).length;

  return {
    people: lines.length,
    calculated: calculated.length,
    outOfCalculation: kind('OUT_OF_CALCULATION'),
    missingWage: kind('MISSING_WAGE'),
    paidElsewhere: kind('PAID_ELSEWHERE'),
    wages: money((each) => each.wages),
    bonus: money((each) => each.bonus),
    allowance: money((each) => each.allowance),
    gross: money((each) => each.gross),
    advance: money((each) => each.advance),
    toReceive: money((each) => each.toReceive),
  };
}

function sum(totals: readonly WageReportTotals[]): WageReportTotals {
  const count = (of: (each: WageReportTotals) => number): number =>
    totals.reduce((all, each) => all + of(each), 0);
  const money = (of: (each: WageReportTotals) => Cents): Cents =>
    Money.sum(totals.map(of));

  return {
    people: count((each) => each.people),
    calculated: count((each) => each.calculated),
    outOfCalculation: count((each) => each.outOfCalculation),
    missingWage: count((each) => each.missingWage),
    paidElsewhere: count((each) => each.paidElsewhere),
    wages: money((each) => each.wages),
    bonus: money((each) => each.bonus),
    allowance: money((each) => each.allowance),
    gross: money((each) => each.gross),
    advance: money((each) => each.advance),
    toReceive: money((each) => each.toReceive),
  };
}
