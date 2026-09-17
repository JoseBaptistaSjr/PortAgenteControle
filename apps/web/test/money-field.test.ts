import { describe, expect, it } from 'vitest';
import { toCents, toField } from '../src/money-field.js';

describe('o que foi digitado, em centavos', () => {
  it('entende o valor como o sistema o escreve', () => {
    expect(toCents('163,50', 'A diária')).toBe(16350);
    expect(toCents('150', 'A diária')).toBe(15000);
    expect(toCents('12,5', 'A diária')).toBe(1250);
    expect(toCents(' R$ 99,90 ', 'A diária')).toBe(9990);
  });

  it('entende o separador de milhar, em vez de perder o valor', () => {
    // "1.200,00" virava NaN, e NaN virava ausente — ou zero, no auxílio. O
    // valor digitado sumia sem ninguém ver.
    expect(toCents('1.200,00', 'O auxílio')).toBe(120000);
    expect(toCents('1200,00', 'O auxílio')).toBe(120000);
  });

  it('lê o campo vazio como ausente, e não como zero', () => {
    expect(toCents('  ', 'A diária')).toBeNull();
  });

  it('recusa o que não é valor em reais, dizendo qual campo', () => {
    expect(() => toCents('abc', 'O auxílio')).toThrow(
      'O auxílio: "abc" não é um valor em reais. Escreva como 1.234,56.',
    );
    expect(() => toCents('163.50', 'A diária')).toThrow(/não é um valor/);
    expect(() => toCents('-10', 'A diária')).toThrow(/não é um valor/);
  });
});

describe('o valor no campo de edição', () => {
  it('é o texto que a API formatou, sem o símbolo', () => {
    expect(toField({ formatted: 'R$ 1.234,56' })).toBe('1.234,56');
  });
});
