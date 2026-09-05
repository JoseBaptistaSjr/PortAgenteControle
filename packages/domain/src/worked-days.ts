import { DomainError } from './errors.js';

declare const halfDaysBrand: unique symbol;

/**
 * A number of daily wages, counted in halves.
 *
 * Half a wage exists, and nothing smaller does. Counting halves keeps the
 * quantity a whole number all the way through — the same reason money is kept
 * in cents — so a total never arrives as `9.499999999999998`.
 */
export type HalfDays = number & { readonly [halfDaysBrand]: 'HalfDays' };

/** What a single day of work can be worth. There is no third option: a day
 * yields one wage or half of one, so the type makes `2,5` in one day
 * unrepresentable rather than merely rejected. */
export type DayAmount = 'FULL' | 'HALF';

export const NONE: HalfDays = 0 as HalfDays;

export function halfDays(count: number): HalfDays {
  if (!Number.isInteger(count) || count < 0) {
    throw new DomainError(
      `Quantidade de meias diárias precisa ser um inteiro não negativo; recebido ${count}.`,
    );
  }
  return count as HalfDays;
}

export function ofAmount(amount: DayAmount): HalfDays {
  return amount === 'FULL' ? (2 as HalfDays) : (1 as HalfDays);
}

export function add(a: HalfDays, b: HalfDays): HalfDays {
  return halfDays(a + b);
}

export function sum(values: readonly HalfDays[]): HalfDays {
  return values.reduce<HalfDays>(add, NONE);
}

/** The quantity as a person says it: 5 halves are 2.5 wages. */
export function inWages(value: HalfDays): number {
  return value / 2;
}

/** Renders the quantity the way a tally sheet shows it: `2,5` or `2`. */
export function format(value: HalfDays): string {
  const whole = Math.trunc(value / 2);
  return value % 2 === 0 ? String(whole) : `${whole},5`;
}
