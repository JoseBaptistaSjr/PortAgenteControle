import { DomainError } from './errors.js';
import type { Cents } from './money.js';
import { ZERO } from './money.js';
import * as Money from './money.js';

/**
 * What one person is paid by, for one period.
 *
 * Frozen when the period is opened, and read from there afterwards — never
 * from today's registration. Someone who got a raise cannot see last
 * fortnight change value, and a receipt already signed has to keep adding up.
 */
export interface WageBase {
  /** The daily wage. */
  readonly dailyWage: Cents;
  /**
   * Bonus earned per **full day worked**. A sick note pays the wage and earns
   * none of this, and half a day earns none either — that is the rule the two
   * fields exist to keep apart.
   *
   * The amount is not a registration field: the project pays one figure to
   * everybody, and it is `BONUS_PER_DAY` below. What is stored here is the
   * **frozen copy** of that figure, taken when the site was checked — so that
   * changing the project figure tomorrow leaves every fortnight already
   * settled adding up to what its receipt says.
   */
  readonly bonusPerDay: Cents;
  /** A fixed amount for the period, independent of days worked. */
  readonly allowance: Cents;
}

/**
 * What the project pays per full day worked, for everybody.
 *
 * It is not a field anybody fills in: it does not vary by person, by site or
 * by trade, and a registration field for it would be a generality nobody asked
 * for and one more thing to get wrong. See ADR 0009.
 *
 * It is a constant *and* it is frozen: the value is copied into each period's
 * wage base when the site is checked, and the calculation reads the copy. A
 * constant read live would rewrite history the day it changed — and a receipt
 * already signed has to keep adding up.
 */
export const BONUS_PER_DAY: Cents = Money.brl(30);

export function wageBase(
  dailyWage: Cents,
  bonusPerDay: Cents = ZERO,
  allowance: Cents = ZERO,
): WageBase {
  refuseNegative(dailyWage, 'A diária');
  refuseNegative(bonusPerDay, 'A gratificação por diária');
  refuseNegative(allowance, 'O auxílio');
  return { dailyWage, bonusPerDay, allowance };
}

function refuseNegative(value: Cents, subject: string): void {
  if (Money.isNegative(value)) {
    throw new DomainError(
      `${subject} não pode ser negativa; recebido ${Money.format(value)}.`,
    );
  }
}
