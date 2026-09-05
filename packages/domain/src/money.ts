import { DomainError } from './errors.js';

declare const centsBrand: unique symbol;

/**
 * An amount of money, in whole cents.
 *
 * Never a decimal `number`: `0.1 + 0.2` is not `0.3`, and here the sums have to
 * close exactly — a settled advance has to be zero, not `0.0000000001`.
 * The brand keeps a raw number from being passed where an amount is expected.
 */
export type Cents = number & { readonly [centsBrand]: 'Cents' };

export const ZERO: Cents = 0 as Cents;

/** Builds an amount from a whole number of cents. Negative is allowed: a
 * balance can be owed. */
export function cents(value: number): Cents {
  if (!Number.isInteger(value)) {
    throw new DomainError(
      `Valor em centavos precisa ser um número inteiro; recebido ${value}.`,
    );
  }
  if (!Number.isSafeInteger(value)) {
    throw new DomainError(
      `Valor em centavos fora da faixa que pode ser somada sem perda: ${value}.`,
    );
  }
  return value as Cents;
}

/** Builds an amount from whole units and cents, as a person would say it. */
export function brl(units: number, hundredths = 0): Cents {
  if (!Number.isInteger(units) || !Number.isInteger(hundredths)) {
    throw new DomainError(
      `Reais e centavos precisam ser números inteiros; recebido ${units} e ${hundredths}.`,
    );
  }
  if (hundredths < 0 || hundredths > 99) {
    throw new DomainError(
      `A parte de centavos precisa estar entre 0 e 99; recebido ${hundredths}.`,
    );
  }
  const signal = units < 0 ? -1 : 1;
  return cents(units * 100 + signal * hundredths);
}

export function add(a: Cents, b: Cents): Cents {
  return cents(a + b);
}

export function subtract(a: Cents, b: Cents): Cents {
  return cents(a - b);
}

export function sum(values: readonly Cents[]): Cents {
  return values.reduce<Cents>(add, ZERO);
}

export function isZero(value: Cents): boolean {
  return value === 0;
}

export function isNegative(value: Cents): boolean {
  return value < 0;
}

export function compare(a: Cents, b: Cents): -1 | 0 | 1 {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Multiplies an amount by the fraction `numerator / denominator`, rounding half
 * up — half a cent goes to the larger value, and for a negative amount "larger"
 * still means closer to zero.
 *
 * This is the only place in the domain where money is divided, because the
 * rounding rule has to exist in exactly one place: it decides the number a
 * person signs for. See ADR 0002.
 */
export function scale(
  value: Cents,
  numerator: number,
  denominator: number,
): Cents {
  if (!Number.isInteger(numerator) || !Number.isInteger(denominator)) {
    throw new DomainError(
      `Fator de multiplicação precisa ser razão de inteiros; recebido ${numerator}/${denominator}.`,
    );
  }
  if (denominator <= 0) {
    throw new DomainError(
      `Divisor precisa ser positivo; recebido ${denominator}.`,
    );
  }

  const product = value * numerator;
  // Half up, kept in whole numbers: floor((2·product + denominator) / 2·denominator).
  const doubled = 2 * product + denominator;
  if (!Number.isSafeInteger(product) || !Number.isSafeInteger(doubled)) {
    throw new DomainError(
      `Multiplicação de ${format(value)} por ${numerator}/${denominator} passa da faixa que fecha em centavo exato.`,
    );
  }
  return cents(Math.floor(doubled / (2 * denominator)));
}

/**
 * Renders the amount the way a receipt shows it: `R$ 1.234,56`.
 *
 * Written by hand instead of through `Intl.NumberFormat` on purpose. Intl
 * output depends on the runtime's locale data — it has shipped a regular space
 * in some versions and a non-breaking one in others — and a receipt that reads
 * differently on another machine is the failure this project exists to avoid.
 */
export function format(value: Cents): string {
  const absolute = Math.abs(value);
  const whole = Math.trunc(absolute / 100);
  const fraction = absolute % 100;
  const sign = value < 0 ? '-' : '';
  return `${sign}R$ ${groupThousands(whole)},${String(fraction).padStart(2, '0')}`;
}

function groupThousands(whole: number): string {
  const digits = String(whole);
  let grouped = '';
  for (let index = 0; index < digits.length; index += 1) {
    const fromEnd = digits.length - index;
    if (index > 0 && fromEnd % 3 === 0) grouped += '.';
    grouped += digits[index];
  }
  return grouped;
}
