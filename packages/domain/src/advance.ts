import { DomainError } from './errors.js';
import type { Cents } from './money.js';
import { ZERO } from './money.js';
import * as Money from './money.js';

/**
 * An advance, seen from one closing period.
 *
 * The whole point of this type is the last field being **absent**: there is no
 * stored balance. An advance knows what it was worth and what has been taken
 * off it, and the balance is the subtraction — computed every time, never
 * written down.
 *
 * A stored balance is a balance that drifts: the day somebody corrects an
 * instalment and forgets to correct the balance, the two disagree and there is
 * no way to tell which one is lying.
 */
export interface AdvanceCharge {
  /** What the advance was worth when it was handed over. */
  readonly total: Cents;
  /** What earlier periods already took off it. */
  readonly before: Cents;
  /**
   * What **this** period takes off it.
   *
   * Never automatic: it is the instalment somebody decided to charge here. A
   * period with nothing charged takes nothing, and that is a normal month.
   */
  readonly now: Cents;
}

/** Nothing owed, nothing charged. */
export const NO_ADVANCE: AdvanceCharge = {
  total: ZERO,
  before: ZERO,
  now: ZERO,
};

export function advanceCharge(
  total: Cents,
  before: Cents = ZERO,
  now: Cents = ZERO,
): AdvanceCharge {
  refuseNegative(total, 'O adiantamento');
  refuseNegative(before, 'O que já foi cobrado do adiantamento');
  refuseNegative(now, 'A parcela cobrada neste período');

  const taken = Money.sum([before, now]);
  if (Money.isNegative(Money.subtract(total, taken))) {
    throw new DomainError(
      `As parcelas cobradas somam ${Money.format(taken)} e o adiantamento é de ${Money.format(total)}: não se cobra mais do que foi adiantado.`,
    );
  }

  return { total, before, now };
}

/** Um adiantamento cobrado de uma vez só, neste período. */
export function paidInFull(amount: Cents): AdvanceCharge {
  return advanceCharge(amount, ZERO, amount);
}

/**
 * What is still owed after this period — derived, always.
 *
 * It is the number the office asks for out loud ("quanto ainda falta?"), and
 * the one that must never be stored to be able to answer.
 */
export function balance(subject: AdvanceCharge): Cents {
  return Money.subtract(
    subject.total,
    Money.sum([subject.before, subject.now]),
  );
}

export function isSettled(subject: AdvanceCharge): boolean {
  return Money.isZero(balance(subject));
}

function refuseNegative(value: Cents, subject: string): void {
  if (Money.isNegative(value)) {
    throw new DomainError(
      `${subject} não pode ser negativo; recebido ${Money.format(value)}.`,
    );
  }
}
