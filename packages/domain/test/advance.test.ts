import { describe, expect, it } from 'vitest';
import * as Advances from '../src/advance.js';
import { DomainError } from '../src/errors.js';
import * as Money from '../src/money.js';

describe('o saldo do adiantamento, que é derivado e nunca guardado', () => {
  it('é o que sobra depois do que já foi cobrado e do que se cobra agora', () => {
    const charge = Advances.advanceCharge(
      Money.brl(600),
      Money.brl(200),
      Money.brl(200),
    );

    expect(Money.format(Advances.balance(charge))).toBe('R$ 200,00');
    expect(Advances.isSettled(charge)).toBe(false);
  });

  it('chega a zero exatamente quando a última parcela entra', () => {
    const charge = Advances.advanceCharge(
      Money.brl(600),
      Money.brl(400),
      Money.brl(200),
    );

    expect(Money.isZero(Advances.balance(charge))).toBe(true);
    expect(Advances.isSettled(charge)).toBe(true);
  });

  it('não muda quando o período não cobra parcela nenhuma', () => {
    // A cobrança nunca é automática: um fechamento sem parcela decidida não
    // desconta nada, e o saldo atravessa inteiro.
    const charge = Advances.advanceCharge(Money.brl(600), Money.brl(200));

    expect(Money.isZero(charge.now)).toBe(true);
    expect(Money.format(Advances.balance(charge))).toBe('R$ 400,00');
  });

  it('recusa cobrar mais do que foi adiantado', () => {
    // Sem isto, a soma das parcelas passaria do total sem ninguém notar — e o
    // saldo, sendo derivado, ficaria negativo em vez de errado em voz alta.
    expect(() =>
      Advances.advanceCharge(Money.brl(600), Money.brl(500), Money.brl(200)),
    ).toThrow(/não se cobra mais do que foi adiantado/);
  });

  it('recusa valores negativos, um a um', () => {
    expect(() => Advances.advanceCharge(Money.brl(-1))).toThrow(DomainError);
    expect(() => Advances.advanceCharge(Money.brl(100), Money.brl(-1))).toThrow(
      /já foi cobrado/,
    );
    expect(() =>
      Advances.advanceCharge(Money.brl(100), Money.brl(0), Money.brl(-1)),
    ).toThrow(/parcela cobrada neste período/);
  });

  it('não tem adiantamento nenhum como estado normal', () => {
    expect(Money.isZero(Advances.balance(Advances.NO_ADVANCE))).toBe(true);
    expect(Advances.isSettled(Advances.NO_ADVANCE)).toBe(true);
  });
});
