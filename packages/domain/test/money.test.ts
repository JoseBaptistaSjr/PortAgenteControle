import { describe, expect, it } from 'vitest';
import { DomainError } from '../src/errors.js';
import * as Money from '../src/money.js';

describe('building an amount', () => {
  it('accepts whole cents, including zero and negative balances', () => {
    expect(Money.cents(0)).toBe(0);
    expect(Money.cents(13755)).toBe(13755);
    expect(Money.cents(-500)).toBe(-500);
  });

  it('refuses a fraction of a cent, which is what a float would produce', () => {
    expect(() => Money.cents(137.55)).toThrow(DomainError);
    expect(() => Money.cents(0.5)).toThrow(
      'Valor em centavos precisa ser um número inteiro; recebido 0.5.',
    );
  });

  it('refuses what is not a number at all', () => {
    expect(() => Money.cents(Number.NaN)).toThrow(DomainError);
    expect(() => Money.cents(Number.POSITIVE_INFINITY)).toThrow(DomainError);
  });

  it('refuses amounts too large to add without losing a cent', () => {
    expect(() => Money.cents(Number.MAX_SAFE_INTEGER + 2)).toThrow(
      /fora da faixa/,
    );
  });

  it('reads an amount the way a person says it', () => {
    expect(Money.brl(137, 55)).toBe(13755);
    expect(Money.brl(137)).toBe(13700);
    expect(Money.brl(0, 5)).toBe(5);
  });

  it('keeps the cents on the same side of zero as the units', () => {
    expect(Money.brl(-137, 55)).toBe(-13755);
  });

  it('refuses a cents part that is not a cents part', () => {
    expect(() => Money.brl(137, 100)).toThrow(/entre 0 e 99/);
    expect(() => Money.brl(137, -1)).toThrow(/entre 0 e 99/);
    expect(() => Money.brl(137, 5.5)).toThrow(DomainError);
  });
});

describe('arithmetic', () => {
  it('adds and subtracts exactly, where a float would drift', () => {
    // 0.1 + 0.2 !== 0.3 in floating point. In cents it is just 10 + 20.
    expect(Money.add(Money.cents(10), Money.cents(20))).toBe(30);
    expect(Money.subtract(Money.cents(30), Money.cents(10))).toBe(20);
  });

  it('settles an advance to exactly zero', () => {
    const wage = Money.brl(1375, 50);
    const advance = Money.brl(1375, 50);
    expect(Money.isZero(Money.subtract(wage, advance))).toBe(true);
  });

  it('sums a list, and an empty list is zero', () => {
    expect(Money.sum([Money.brl(10), Money.brl(20, 50)])).toBe(3050);
    expect(Money.sum([])).toBe(0);
  });

  it('reports a debt as negative', () => {
    expect(Money.isNegative(Money.subtract(Money.brl(10), Money.brl(30)))).toBe(
      true,
    );
  });

  it('orders amounts', () => {
    expect(Money.compare(Money.brl(10), Money.brl(20))).toBe(-1);
    expect(Money.compare(Money.brl(20), Money.brl(10))).toBe(1);
    expect(Money.compare(Money.brl(10), Money.brl(10))).toBe(0);
  });
});

describe('rendering', () => {
  it('writes what a receipt shows', () => {
    expect(Money.format(Money.brl(137, 55))).toBe('R$ 137,55');
  });

  it('keeps both cent digits', () => {
    expect(Money.format(Money.brl(137, 5))).toBe('R$ 137,05');
    expect(Money.format(Money.brl(137, 0))).toBe('R$ 137,00');
    expect(Money.format(Money.cents(0))).toBe('R$ 0,00');
    expect(Money.format(Money.cents(5))).toBe('R$ 0,05');
  });

  it('groups thousands with a dot', () => {
    expect(Money.format(Money.brl(1234, 56))).toBe('R$ 1.234,56');
    expect(Money.format(Money.brl(1234567, 89))).toBe('R$ 1.234.567,89');
    expect(Money.format(Money.brl(1000))).toBe('R$ 1.000,00');
  });

  it('puts the sign before the currency, not inside the number', () => {
    expect(Money.format(Money.brl(-1234, 56))).toBe('-R$ 1.234,56');
  });

  it('uses a plain space, so the text is the same on every machine', () => {
    // Intl.NumberFormat has shipped a non-breaking space here in some runtimes.
    expect(Money.format(Money.brl(1))).toBe('R$ 1,00');
    expect(Money.format(Money.brl(1)).charCodeAt(2)).toBe(32);
  });
});
