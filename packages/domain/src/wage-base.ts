import { DomainError } from './errors.js';
import type { Cents } from './money.js';
import { ZERO } from './money.js';
import * as Money from './money.js';
import type { Bond } from './worker.js';

/**
 * How one person is paid — and it is an axis of its own.
 *
 * It says nothing about the tie the person has with the company: a
 * subcontractor can be outside the calculation, and so can somebody on the
 * books. Folding the two together is the classic mistake here, and the reason
 * this is a separate field.
 *
 * `PROPRIO`          — daily wage plus bonus. The ordinary case.
 * `SEM_GRATIFICACAO` — daily wage only. Never earns the bonus, not even in a
 *                      fortnight with nothing against it.
 * `FORA_DO_CALCULO`  — presence is recorded, pay is **not calculated**. It is
 *                      a deliberate marking, never a gap in the registration,
 *                      and whoever is in it shows up in the report **marked**
 *                      and never omitted. Dropping somebody would be the
 *                      system forgetting a person.
 */
export type WageRegime = 'PROPRIO' | 'SEM_GRATIFICACAO' | 'FORA_DO_CALCULO';

/**
 * What one person is paid by, for one period.
 *
 * Frozen when the period is opened, and read from there afterwards — never
 * from today's registration. Someone who got a raise cannot see last
 * fortnight change value, and a receipt already signed has to keep adding up.
 */
export interface WageBase {
  /** How this person is paid, frozen with the rest. */
  readonly regime: WageRegime;
  /**
   * The daily wage — **or nothing at all**.
   *
   * Absent is a real state, and it is not zero. Zero would say the person
   * earns nothing per day, which is an answer; absent says the registration
   * never had the figure, which is a question. The calculation refuses on it
   * instead of estimating, because a fortnight priced on a guess is a receipt
   * somebody signs.
   *
   * It is the ordinary state of `FORA_DO_CALCULO`, where no wage was ever
   * meant to exist.
   */
  readonly dailyWage: Cents | undefined;
  /**
   * Bonus earned per **full day worked**. A sick note pays the wage and earns
   * none of this, and half a day earns none either — that is the rule the two
   * fields exist to keep apart.
   *
   * The amount is not a registration field: the project pays one figure to
   * everybody, and it is `BONUS_PER_DAY` below. What is stored here is the
   * **frozen copy** of that figure, taken when the period was closed — so that
   * changing the project figure tomorrow leaves every fortnight already
   * settled adding up to what its receipt says.
   */
  readonly bonusPerDay: Cents;
  /** A fixed amount for the period, independent of days worked. */
  readonly allowance: Cents;
  /**
   * The tie with the company, frozen with the rest — because it changes money:
   * only `PROPRIO` with `COM_CARTEIRA` is paid for an excused day (ADR 0007,
   * revised). Read live, changing someone's tie tomorrow would change a
   * fortnight already settled.
   */
  readonly bond: Bond;
}

/**
 * What the project pays per full day worked, for everybody.
 *
 * It is not a field anybody fills in: it does not vary by person, by site or
 * by trade, and a registration field for it would be a generality nobody asked
 * for and one more thing to get wrong. See ADR 0009.
 *
 * It is a constant *and* it is frozen: the value is copied into each period's
 * wage base when the period is closed, and the calculation reads the copy. A
 * constant read live would rewrite history the day it changed — and a receipt
 * already signed has to keep adding up.
 */
export const BONUS_PER_DAY: Cents = Money.brl(30);

/**
 * A base for one period.
 *
 * The tie defaults to `NAO_INFORMADO`, the cautious reading: whoever it is not
 * said to be on the books is not paid for an excused day.
 */
export function wageBase(
  dailyWage: Cents | undefined,
  bonusPerDay: Cents = ZERO,
  allowance: Cents = ZERO,
  regime: WageRegime = 'PROPRIO',
  bond: Bond = 'NAO_INFORMADO',
): WageBase {
  if (dailyWage !== undefined) refuseNegative(dailyWage, 'A diária');
  refuseNegative(bonusPerDay, 'A gratificação por diária');
  refuseNegative(allowance, 'O auxílio');
  return { regime, dailyWage, bonusPerDay, allowance, bond };
}

/**
 * Whether an excused day is paid — the product owner's rule (ADR 0007,
 * revised on 2026-09-19).
 *
 * Only the ordinary regime **on the books** is: an excused absence pays the
 * whole daily wage, and an excused half day is completed to a whole one —
 * without the bonus of that day, which rewards a day worked. Everybody else —
 * without bonus, outsourced, off the books, day labourers — loses the day,
 * and keeps the bonus of the fortnight, which is what the abono is for.
 */
export function waiverPays(base: WageBase): boolean {
  return base.regime === 'PROPRIO' && base.bond === 'COM_CARTEIRA';
}

function refuseNegative(value: Cents, subject: string): void {
  if (Money.isNegative(value)) {
    throw new DomainError(
      `${subject} não pode ser negativa; recebido ${Money.format(value)}.`,
    );
  }
}
