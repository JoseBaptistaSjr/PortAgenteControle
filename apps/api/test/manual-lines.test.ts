import { describe, expect, it } from 'vitest';
import { Money } from '@portagentecontrole/domain';
import { manualLinesOf } from '../src/routes/parsing.js';

describe('as linhas do recibo manual, como vêm no endereço', () => {
  it('lê a pessoa, o salário e a gratificação, em centavos e na ordem da tabela', () => {
    expect(manualLinesOf('func-01:120000:30000,func-02:90000')).toEqual([
      { workerId: 'func-01', amount: Money.brl(1200), bonus: Money.brl(300) },
      { workerId: 'func-02', amount: Money.brl(900), bonus: undefined },
    ]);
  });

  it('salário vazio pede só a gratificação', () => {
    expect(manualLinesOf('func-01::30000')).toEqual([
      { workerId: 'func-01', amount: undefined, bonus: Money.brl(300) },
    ]);
  });

  it('sem linhas, não há nada — quem recusa a tabela vazia é o domínio', () => {
    expect(manualLinesOf(undefined)).toEqual([]);
    expect(manualLinesOf('')).toEqual([]);
  });

  it('recusa valor que não é centavo inteiro', () => {
    expect(() => manualLinesOf('func-01:12.50')).toThrow(
      /precisa ser em centavos/,
    );
    expect(() => manualLinesOf('func-01:-100')).toThrow(
      /precisa ser em centavos/,
    );
  });

  it('recusa linha sem pessoa, com campo a mais ou repetida', () => {
    expect(() => manualLinesOf(':120000')).toThrow(/não é uma linha de recibo/);
    expect(() => manualLinesOf('func-01:1:2:3')).toThrow(
      /não é uma linha de recibo/,
    );
    expect(() => manualLinesOf('func-01:100,func-01:200')).toThrow(
      /aparece duas vezes/,
    );
  });
});
