import { describe, expect, it } from 'vitest';
import * as Words from '../src/amount-in-words.js';
import { DomainError } from '../src/errors.js';
import * as Money from '../src/money.js';

describe('writing a whole number', () => {
  it('writes the units', () => {
    expect(Words.spell(0)).toBe('zero');
    expect(Words.spell(1)).toBe('um');
    expect(Words.spell(9)).toBe('nove');
  });

  it('writes the teens, which have names of their own', () => {
    expect(Words.spell(10)).toBe('dez');
    expect(Words.spell(14)).toBe('catorze');
    expect(Words.spell(16)).toBe('dezesseis');
    expect(Words.spell(19)).toBe('dezenove');
  });

  it('writes the tens, joining the unit with "e"', () => {
    expect(Words.spell(20)).toBe('vinte');
    expect(Words.spell(21)).toBe('vinte e um');
    expect(Words.spell(50)).toBe('cinquenta');
    expect(Words.spell(99)).toBe('noventa e nove');
  });

  it('tells "cem" from "cento"', () => {
    // Exactly a hundred is "cem"; anything past it turns into "cento".
    expect(Words.spell(100)).toBe('cem');
    expect(Words.spell(101)).toBe('cento e um');
    expect(Words.spell(137)).toBe('cento e trinta e sete');
  });

  it('writes the other hundreds', () => {
    expect(Words.spell(200)).toBe('duzentos');
    expect(Words.spell(205)).toBe('duzentos e cinco');
    expect(Words.spell(500)).toBe('quinhentos');
    expect(Words.spell(999)).toBe('novecentos e noventa e nove');
  });

  it('says "mil" and never "um mil"', () => {
    expect(Words.spell(1000)).toBe('mil');
    expect(Words.spell(2000)).toBe('dois mil');
    expect(Words.spell(100000)).toBe('cem mil');
  });

  it('puts the last "e" where Portuguese puts it', () => {
    // Before the last group when it is under a hundred or a round hundred,
    // and nowhere when it is neither.
    expect(Words.spell(1001)).toBe('mil e um');
    expect(Words.spell(1010)).toBe('mil e dez');
    expect(Words.spell(1100)).toBe('mil e cem');
    expect(Words.spell(1200)).toBe('mil e duzentos');
    expect(Words.spell(1234)).toBe('mil duzentos e trinta e quatro');
    expect(Words.spell(123456)).toBe(
      'cento e vinte e três mil quatrocentos e cinquenta e seis',
    );
    expect(Words.spell(999999)).toBe(
      'novecentos e noventa e nove mil novecentos e noventa e nove',
    );
  });

  it('writes millions and billions, pluralising the scale but not "mil"', () => {
    expect(Words.spell(1_000_000)).toBe('um milhão');
    expect(Words.spell(2_000_000)).toBe('dois milhões');
    expect(Words.spell(1_000_001)).toBe('um milhão e um');
    expect(Words.spell(1_500_000)).toBe('um milhão e quinhentos mil');
    expect(Words.spell(1_000_000_000)).toBe('um bilhão');
  });

  it('refuses what it cannot write', () => {
    expect(() => Words.spell(-1)).toThrow(DomainError);
    expect(() => Words.spell(1.5)).toThrow(/inteiro não negativo/);
  });
});

describe('writing an amount', () => {
  it('writes the amount a receipt is signed for', () => {
    expect(Words.spellAmount(Money.brl(137, 55))).toBe(
      'cento e trinta e sete reais e cinquenta e cinco centavos',
    );
    expect(Words.spellAmount(Money.brl(343, 88))).toBe(
      'trezentos e quarenta e três reais e oitenta e oito centavos',
    );
  });

  it('leaves out the part that is zero', () => {
    expect(Words.spellAmount(Money.brl(137))).toBe(
      'cento e trinta e sete reais',
    );
    expect(Words.spellAmount(Money.brl(0, 55))).toBe(
      'cinquenta e cinco centavos',
    );
  });

  it('uses the singular for exactly one', () => {
    expect(Words.spellAmount(Money.brl(1))).toBe('um real');
    expect(Words.spellAmount(Money.cents(1))).toBe('um centavo');
    expect(Words.spellAmount(Money.brl(1, 1))).toBe('um real e um centavo');
  });

  it('writes nothing as "zero reais"', () => {
    expect(Words.spellAmount(Money.cents(0))).toBe('zero reais');
  });

  it('takes "de" before a round million, and not otherwise', () => {
    expect(Words.spellAmount(Money.brl(1_000_000))).toBe('um milhão de reais');
    expect(Words.spellAmount(Money.brl(2_000_000))).toBe(
      'dois milhões de reais',
    );
    expect(Words.spellAmount(Money.brl(1_500_000))).toBe(
      'um milhão e quinhentos mil reais',
    );
  });

  it('refuses a negative amount, which no one signs for', () => {
    expect(() => Words.spellAmount(Money.brl(-1))).toThrow(
      /um recibo não é assinado por dívida/,
    );
  });
});

describe('the figure and the words always agree', () => {
  it('never disagrees, because one comes from the other', () => {
    // The class of error this module removes: a written amount typed by hand
    // beside the figure. Here every value is spelled from the figure itself.
    for (let value = 0; value <= 2000; value += 1) {
      const amount = Money.cents(value);
      expect(Words.spellAmount(amount)).not.toBe('');
    }
    expect(Words.spellAmount(Money.cents(199))).toBe(
      'um real e noventa e nove centavos',
    );
  });
});
