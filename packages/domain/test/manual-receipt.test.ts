import { describe, expect, it } from 'vitest';
import { company } from '../src/company.js';
import { DomainError } from '../src/errors.js';
import * as Money from '../src/money.js';
import { manualReceipts } from '../src/manual-receipt.js';
import type { ManualReceiptLine } from '../src/manual-receipt.js';
import * as WorkDates from '../src/work-date.js';

const COMPANY = company('Construtora Exemplo Ltda', 'Cidade Inventada');

const build = (lines: readonly ManualReceiptLine[]) =>
  manualReceipts({
    company: COMPANY,
    receivedOn: WorkDates.workDate('2026-10-09'),
    lines,
  });

describe('o recibo manual', () => {
  it('diz só o valor, com o extenso, e fecha com a cidade e o dia do recebimento', () => {
    const [receipt] = build([
      {
        workerName: 'Fulano de Tal',
        regime: 'PROPRIO',
        amount: Money.brl(1200),
      },
    ]);

    expect(receipt).toEqual({
      workerName: 'Fulano de Tal',
      total: Money.brl(1200),
      totalInWords: 'mil e duzentos reais',
      statement: 'RECEBI O VALOR DE R$ 1.200,00 (MIL E DUZENTOS REAIS).',
      place: 'CIDADE INVENTADA, 09/10/2026.',
    });
  });

  it('tira o extenso do número, centavos inclusive', () => {
    const [receipt] = build([
      {
        workerName: 'Fulano de Tal',
        regime: 'SEM_GRATIFICACAO',
        amount: Money.brl(1444, 28),
      },
    ]);

    expect(receipt?.statement).toBe(
      'RECEBI O VALOR DE R$ 1.444,28 (MIL QUATROCENTOS E QUARENTA E QUATRO REAIS E VINTE E OITO CENTAVOS).',
    );
  });

  it('põe a gratificação em recibo próprio, logo depois do salário da mesma pessoa', () => {
    const receipts = build([
      {
        workerName: 'Fulano de Tal',
        regime: 'PROPRIO',
        amount: Money.brl(1200),
        bonus: Money.brl(300),
      },
      {
        workerName: 'Beltrano Silva',
        regime: 'SEM_GRATIFICACAO',
        amount: Money.brl(900),
      },
    ]);

    expect(
      receipts.map((each) => [each.workerName, Money.format(each.total)]),
    ).toEqual([
      ['Fulano de Tal', 'R$ 1.200,00'],
      ['Fulano de Tal', 'R$ 300,00'],
      ['Beltrano Silva', 'R$ 900,00'],
    ]);
  });

  it('sai só a gratificação, quando o salário não foi informado', () => {
    const receipts = build([
      { workerName: 'Fulano de Tal', regime: 'PROPRIO', bonus: Money.brl(300) },
    ]);

    expect(receipts.map((each) => each.total)).toEqual([Money.brl(300)]);
  });

  it('recusa gratificação para quem não é do regime próprio', () => {
    expect(() =>
      build([
        {
          workerName: 'Beltrano Silva',
          regime: 'SEM_GRATIFICACAO',
          amount: Money.brl(900),
          bonus: Money.brl(300),
        },
      ]),
    ).toThrow(/Beltrano Silva não é do regime próprio/);
  });

  it('recusa valor zero ou negativo, dizendo de quem é', () => {
    expect(() =>
      build([
        {
          workerName: 'Fulano de Tal',
          regime: 'PROPRIO',
          amount: Money.brl(0),
        },
      ]),
    ).toThrow(/recibo de Fulano de Tal precisa ser maior que zero/);
    expect(() =>
      build([
        {
          workerName: 'Fulano de Tal',
          regime: 'PROPRIO',
          amount: Money.brl(100),
          bonus: Money.cents(-1),
        },
      ]),
    ).toThrow(/gratificação de Fulano de Tal precisa ser maior que zero/);
  });

  it('recusa a pessoa sem valor nenhum, e a tabela sem recibo nenhum', () => {
    expect(() =>
      build([{ workerName: 'Fulano de Tal', regime: 'PROPRIO' }]),
    ).toThrow(/Informe o valor do recibo de Fulano de Tal/);
    expect(() => build([])).toThrow(DomainError);
    expect(() => build([])).toThrow(/Nenhum recibo a gerar/);
  });
});
