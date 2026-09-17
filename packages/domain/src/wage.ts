import type { PeriodTally } from './attendance.js';
import { DomainError } from './errors.js';
import type { Cents } from './money.js';
import { ZERO } from './money.js';
import * as Money from './money.js';
import type { AdvanceCharge } from './advance.js';
import * as Advances from './advance.js';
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

  /**
   * True when this person is outside the calculation.
   *
   * Every figure below is zero, and none of them means "earned nothing" — they
   * mean **nobody worked this out**. The distinction has to survive all the
   * way to the screen, because the person still appears there: dropping them
   * would be the system forgetting somebody.
   */
  readonly outOfCalculation: boolean;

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
  /** The instalment charged in this period. */
  readonly advance: Cents;
  /**
   * What is still owed on the advance after this period.
   *
   * Derived from the total and what has been charged, never stored — a stored
   * balance is a balance that drifts.
   */
  readonly advanceBalance: Cents;
  /** What is left to hand over. Negative means the advance was larger. */
  readonly toReceive: Cents;
}

/**
 * Daily wage × days tallied, plus bonus and allowance, minus the instalment of
 * the advance charged **in this period**.
 *
 * Charging is never automatic: what comes off here is the instalment somebody
 * decided to charge, and a period with nothing charged takes nothing off. What
 * is still owed is derived and travels along, never stored.
 *
 * A sick note pays the daily wage and earns no bonus. The two totals stay
 * apart all the way here because that is the only place both rules can be
 * applied to the same day without one quietly swallowing the other.
 *
 * **One shortfall wipes the bonus for the whole period** — not for the day it
 * fell on. The bonus rewards showing up for the entire fortnight, so it is
 * all or nothing; see ADR 0004. An absence does it, and so does half a day:
 * half a day is not showing up (ADR 0008). A pending day, a weekend and a
 * plain checked day all cost nothing.
 *
 * And only an **unexcused** shortfall. An abono — a holiday, most of the
 * time — takes that single effect away and nothing else: the day stays what
 * it was, pays what it paid and adds no bonus of its own. See ADR 0007.
 *
 * The bonus itself is earned by **full days worked**. A sick note pays the
 * daily wage and earns none; half a day pays half the wage and earns none
 * either.
 */
export function calculate(
  site: SitePeriod,
  base: WageBase,
  tally: PeriodTally,
  advance: AdvanceCharge = Advances.NO_ADVANCE,
): WageBreakdown {
  requireConferred(site);
  if (Money.isNegative(advance.now)) {
    throw new DomainError(
      `O adiantamento não pode ser negativo; recebido ${Money.format(advance.now)}.`,
    );
  }

  const paidHalfDays = WorkedDays.add(
    tally.workedHalfDays,
    WorkedDays.halfDays(tally.sickNoteDays * 2),
  );

  // Fora do cálculo não é "ganhou zero": é ninguém ter feito a conta. A
  // presença continua apurada, e a pessoa continua aparecendo — marcada.
  if (base.regime === 'FORA_DO_CALCULO') {
    return {
      outOfCalculation: true,
      workedHalfDays: tally.workedHalfDays,
      sickNoteDays: tally.sickNoteDays,
      paidHalfDays,
      wages: ZERO,
      bonus: ZERO,
      bonusForfeited: false,
      allowance: ZERO,
      gross: ZERO,
      advance: ZERO,
      advanceBalance: Advances.balance(advance),
      toReceive: ZERO,
    };
  }

  // Diária ausente não é diária zero: zero seria uma resposta, e ausente é uma
  // pergunta. Estimar aqui produziria um recibo assinado sobre um palpite.
  if (base.dailyWage === undefined) {
    throw new DomainError(
      'Não há valor de diária congelado para esta pessoa neste período: o cadastro estava sem o valor quando a obra foi conferida, e o cálculo não estima.',
    );
  }

  const wages = Money.scale(base.dailyWage, paidHalfDays, 2);

  // Quem decide o que zera é a apuração, que sabe o que é dia útil e o que
  // foi abonado. Aqui só se lê a contagem.
  //
  // Sem gratificação no regime é diferente de gratificação perdida: uma nunca
  // existiu, a outra foi custada por uma falta. Por isso `bonusForfeited`
  // continua falso aqui — não há o que ter sido perdido.
  const bonusForfeited =
    base.regime !== 'SEM_GRATIFICACAO' && tally.forfeitingDays > 0;
  const bonus =
    base.regime === 'SEM_GRATIFICACAO' || bonusForfeited
      ? ZERO
      : Money.scale(base.bonusPerDay, tally.fullWorkedDays, 1);

  const gross = Money.sum([wages, bonus, base.allowance]);

  return {
    outOfCalculation: false,
    workedHalfDays: tally.workedHalfDays,
    sickNoteDays: tally.sickNoteDays,
    paidHalfDays,
    wages,
    bonus,
    bonusForfeited,
    allowance: base.allowance,
    gross,
    advance: advance.now,
    advanceBalance: Advances.balance(advance),
    toReceive: Money.subtract(gross, advance.now),
  };
}

/**
 * Refuses to price a site nobody has checked.
 *
 * Checking is what freezes the base and what gives the empty days their
 * meaning. Calculating before it would price a grid nobody has read.
 *
 * Exported for whoever holds a site's people before asking for their frozen
 * bases: until the checking, a missing base is the ordinary state and not a
 * fault, and the refusal the person needs to read is this one.
 */
export function requireConferred(site: SitePeriod): void {
  if (!site.conferred) {
    throw new DomainError(
      'A obra ainda não foi conferida neste período: sem a conferência a base de remuneração não está congelada, e os dias vazios ainda não significam nada.',
    );
  }
}
