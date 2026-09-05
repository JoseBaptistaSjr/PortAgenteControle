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
  /** Bonus earned per daily wage actually worked. A sick note pays the wage
   * but earns none of this — that is the rule the two fields exist to keep
   * apart. */
  readonly bonusPerDay: Cents;
  /** A fixed amount for the period, independent of days worked. */
  readonly allowance: Cents;
}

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
