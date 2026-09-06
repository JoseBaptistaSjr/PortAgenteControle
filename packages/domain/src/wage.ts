import type { PeriodTally } from './attendance.js';
import { DomainError } from './errors.js';
import type { Cents } from './money.js';
import { ZERO } from './money.js';
import * as Money from './money.js';
import type { SitePeriod } from './period.js';
import type { WageBase } from './wage-base.js';
import type { HalfDays } from './worked-days.js';
import * as WorkedDays from './worked-days.js';

/**
 * The result of the calculation, opened line by line.
 *
 * Every line is shown because the receipt shows them: a total whose parts are
 * not visible cannot be checked by hand, and checking by hand is what this
 * number is for. It is gross input for a person to confirm, never a payroll
 * document — see the README.
 */
export interface WageBreakdown {
  /** Wages actually worked, in halves. */
  readonly workedHalfDays: HalfDays;
  /** Days covered by a sick note: paid, but earning no bonus. */
  readonly sickNoteDays: number;
  /** Everything the daily wage is paid for: worked plus sick notes. */
  readonly paidHalfDays: HalfDays;

  readonly wages: Cents;
  readonly bonus: Cents;
  /**
   * True when an unexcused absence wiped the bonus for the whole period.
   *
   * A zero bonus alone does not say why: a base with no bonus and a period
   * that lost it look identical from the amount. The screen and the report
   * need to tell one from the other, so the reason travels with the number.
   */
  readonly bonusForfeited: boolean;
  readonly allowance: Cents;
  /** Wages plus bonus plus allowance, before the advance comes off. */
  readonly gross: Cents;
  readonly advance: Cents;
  /** What is left to hand over. Negative means the advance was larger. */
  readonly toReceive: Cents;
}

/**
 * Daily wage × days tallied, plus bonus and allowance, minus the advance.
 *
 * A sick note pays the daily wage and earns no bonus. The two totals stay
 * apart all the way here because that is the only place both rules can be
 * applied to the same day without one quietly swallowing the other.
 *
 * **One absence wipes the bonus for the whole period** — not for the day it
 * fell on. The bonus rewards showing up for the entire fortnight, so it is
 * all or nothing; see ADR 0004. Only a *recorded* absence does it: a pending
 * day, a weekend and a plain checked day all cost nothing.
 *
 * And only an **unexcused** one. An abono — a holiday, most of the time —
 * takes that single effect away and nothing else: the day stays an absence,
 * pays no daily wage and adds no bonus of its own. See ADR 0007.
 */
export function calculate(
  site: SitePeriod,
  base: WageBase,
  tally: PeriodTally,
  advance: Cents = ZERO,
): WageBreakdown {
  // Checking is what freezes the base and what gives the empty days their
  // meaning. Calculating before it would price a grid nobody has read.
  if (!site.conferred) {
    throw new DomainError(
      'A obra ainda não foi conferida neste período: sem a conferência a base de remuneração não está congelada, e os dias vazios ainda não significam nada.',
    );
  }
  if (Money.isNegative(advance)) {
    throw new DomainError(
      `O adiantamento não pode ser negativo; recebido ${Money.format(advance)}.`,
    );
  }

  const paidHalfDays = WorkedDays.add(
    tally.workedHalfDays,
    WorkedDays.halfDays(tally.sickNoteDays * 2),
  );

  const wages = Money.scale(base.dailyWage, paidHalfDays, 2);

  // Uma falta abonada continua sendo falta: ela só deixa de zerar o período.
  const bonusForfeited = tally.absentDays > tally.waivedDays;
  const bonus = bonusForfeited
    ? ZERO
    : Money.scale(base.bonusPerDay, tally.workedHalfDays, 2);

  const gross = Money.sum([wages, bonus, base.allowance]);

  return {
    workedHalfDays: tally.workedHalfDays,
    sickNoteDays: tally.sickNoteDays,
    paidHalfDays,
    wages,
    bonus,
    bonusForfeited,
    allowance: base.allowance,
    gross,
    advance,
    toReceive: Money.subtract(gross, advance),
  };
}
