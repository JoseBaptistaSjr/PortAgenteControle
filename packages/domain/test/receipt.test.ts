import { describe, expect, it } from 'vitest';
import type { Bond } from '../src/worker.js';
import * as Advances from '../src/advance.js';
import * as Attendance from '../src/attendance.js';
import { fixedClock } from '../src/clock.js';
import * as Entries from '../src/entry.js';
import { DomainError } from '../src/errors.js';
import { siteId, workerId } from '../src/ids.js';
import * as Money from '../src/money.js';
import * as Periods from '../src/period.js';
import type { PeriodStatus } from '../src/period.js';
import * as Receipts from '../src/receipt.js';
import { company } from '../src/company.js';
import { site } from '../src/site.js';
import * as WorkDates from '../src/work-date.js';
import { wageBase } from '../src/wage-base.js';
import type { WageRegime } from '../src/wage-base.js';
import * as Wages from '../src/wage.js';
import { worker } from '../src/worker.js';
import * as Employments from '../src/employment.js';

/** Vinculado desde muito antes de qualquer período daqui. */
const ALWAYS = Employments.hire(
  WorkDates.workDate('2000-01-01'),
  siteId('obra-1'),
);

const SITE_ID = siteId('obra-1');
const WORKER_ID = workerId('func-1');

const siteNamed = (id: ReturnType<typeof siteId>, name: string) =>
  site(id, {
    name,
    location: 'Rua Inventada, 120',
    sheetType: 'SEMANAL',
    attendanceControl: 'ENCARREGADO_PERIODICO',
    footer: '',
  });

const SITE = siteNamed(SITE_ID, 'Obra Rua Inventada');
const COMPANY = company('Construtora Exemplo Ltda', 'Cidade Inventada');
const WORKER = worker(WORKER_ID, 'Fulano de Tal', SITE_ID);

const day = (text: string) => WorkDates.workDate(text);
const clock = fixedClock(day('2026-08-20'));

const fortnight = (status: PeriodStatus = 'CLOSED') =>
  Periods.sitePeriod(
    Periods.period(day('2026-08-01'), day('2026-08-15'), status),
    SITE_ID,
  );

const build = (options: {
  readonly entries?: readonly Entries.DailyEntry[];
  readonly bonusPerDay?: ReturnType<typeof Money.brl>;
  readonly allowance?: ReturnType<typeof Money.brl>;
  readonly advance?: ReturnType<typeof Money.brl>;
  readonly status?: PeriodStatus;
  /** Narrows the period to the days a test is about. Presence is the default
   * now, so a receipt for one day asks for a one-day period. */
  readonly from?: string;
  readonly to?: string;
  readonly bond?: Bond;
  readonly regime?: WageRegime;
}) => {
  const status = options.status ?? 'CLOSED';
  const period =
    options.from === undefined
      ? fortnight(status)
      : Periods.sitePeriod(
          Periods.period(
            day(options.from),
            day(options.to ?? options.from),
            status,
          ),
          SITE_ID,
        );
  const base = wageBase(
    Money.brl(137, 55),
    options.bonusPerDay ?? Money.brl(0),
    options.allowance ?? Money.brl(0),
    options.regime ?? 'PROPRIO',
    options.bond ?? 'NAO_INFORMADO',
  );
  const tally = Attendance.tallyPeriod(
    period,
    WORKER_ID,
    options.entries ?? [],
    clock,
    ALWAYS,
  );
  const breakdown = Wages.calculate(
    base,
    tally,
    Advances.paidInFull(options.advance ?? Money.brl(0)),
  );
  return Receipts.receipt({
    company: COMPANY,
    issuedOn: day('2026-08-20'),
    worker: WORKER,
    site: SITE,
    period,
    base,
    breakdown,
  });
};

describe('the written amount', () => {
  it('comes from the figure, so the two cannot disagree', () => {
    const receipt = build({ from: '2026-08-03', to: '2026-08-04' });

    expect(Money.format(receipt.total)).toBe('R$ 275,10');
    expect(receipt.totalInWords).toBe(
      'duzentos e setenta e cinco reais e dez centavos',
    );
  });

  it('carries the rounded cent into the words as well', () => {
    // 1,5 × R$ 137,55 = R$ 206,325, which ADR 0002 sends up to R$ 206,33.
    const receipt = build({
      from: '2026-08-03',
      to: '2026-08-04',
      entries: [Entries.halfDay(WORKER_ID, day('2026-08-04'))],
    });

    expect(Money.format(receipt.total)).toBe('R$ 206,33');
    expect(receipt.totalInWords).toBe(
      'duzentos e seis reais e trinta e três centavos',
    );
  });
});

describe('the optional clauses', () => {
  it('leaves out the lines that do not apply', () => {
    const receipt = build({ from: '2026-08-03' });

    expect(receipt.lines).toHaveLength(1);
    expect(receipt.lines[0]?.label).toBe('Diárias (1 × R$ 137,55)');
    expect(receipt.advance).toBeUndefined();
  });

  it('brings in each line only when there is something to say', () => {
    const receipt = build({
      bonusPerDay: Money.brl(10),
      allowance: Money.brl(50),
      advance: Money.brl(20),
    });

    expect(receipt.lines.map((line) => line.label)).toEqual([
      'Diárias (10 × R$ 137,55)',
      'Gratificação (10 × R$ 10,00)',
      'Auxílio',
    ]);
    expect(receipt.advance).toBe(2000);
  });

  it('conta a gratificação pelos dias inteiros, como a conta, e não pelos trabalhados', () => {
    // A meia diária abonada não zera a gratificação, e também não gera
    // gratificação para si: são 9 dias inteiros × R$ 10,00 = R$ 90,00. O
    // rótulo dizia "9,5 × R$ 10,00" ao lado de R$ 90,00 — uma conta que não
    // fecha, no papel que a pessoa assina.
    const receipt = build({
      bonusPerDay: Money.brl(10),
      entries: [Entries.halfDay(WORKER_ID, day('2026-08-03'), true)],
    });
    const bonus = receipt.lines.find((line) =>
      line.label.startsWith('Gratificação'),
    );
    expect(bonus?.label).toBe('Gratificação (9 × R$ 10,00)');
    expect(Money.format(bonus?.amount ?? Money.ZERO)).toBe('R$ 90,00');
  });

  it('diz quantas das diárias são de abono, quando o abono paga', () => {
    // Um dia que ninguém trabalhou, pago: sem dizer, o papel parece errado.
    const receipt = build({
      entries: [Entries.absence(WORKER_ID, day('2026-08-03'), true)],
      bond: 'COM_CARTEIRA',
    });
    expect(receipt.lines[0]?.label).toBe(
      'Diárias (10 × R$ 137,55, 1 de abono)',
    );

    // Para quem o abono não paga, o dia some, e não há o que dizer.
    const other = build({
      entries: [Entries.absence(WORKER_ID, day('2026-08-03'), true)],
    });
    expect(other.lines[0]?.label).toBe('Diárias (9 × R$ 137,55)');
  });

  it('drops the bonus clause entirely when an absence wiped it', () => {
    // The receipt says nothing about a gratificação that was not earned. It
    // has to: the clause is a sentence someone signs.
    const receipt = build({
      entries: [Entries.absence(WORKER_ID, day('2026-08-03'))],
      bonusPerDay: Money.brl(10),
    });

    expect(receipt.lines.map((line) => line.label)).toEqual([
      'Diárias (9 × R$ 137,55)',
    ]);
  });

  it('says nothing about wages when the period holds no workday', () => {
    // A Saturday and a Sunday: nothing was expected, so there is nothing to
    // put on the paper.
    const receipt = build({ from: '2026-08-01', to: '2026-08-02' });
    expect(receipt.lines).toHaveLength(0);
    expect(receipt.totalInWords).toBe('zero reais');
  });
});

describe('a receipt from a period still open', () => {
  it('comes out as a preview, and says so before anything else', () => {
    // Um recibo de quinzena aberta pode ser útil para conferir, e é
    // perigoso se parecer definitivo: é esse que acaba assinado.
    const receipt = build({ status: 'OPEN' });

    expect(receipt.provisional).toMatch(/^PRÉVIA/);
    expect(Receipts.render(receipt).split('\n')[0]).toBe(receipt.provisional);
  });

  it('says nothing of the kind once the period is closed', () => {
    const receipt = build({});

    expect(receipt.provisional).toBeUndefined();
    expect(Receipts.render(receipt).startsWith('RECIBO DE DIÁRIAS')).toBe(true);
  });
});

describe('what the receipt refuses to be', () => {
  it('refuses to come out of a period nobody has opened', () => {
    expect(() => build({ status: 'NOT_OPENED' })).toThrow(
      'O fechamento ainda não foi aberto: não há apuração para virar recibo.',
    );
  });

  it('refuses to be signed for a debt', () => {
    expect(() =>
      build({ from: '2026-08-03', advance: Money.brl(200) }),
    ).toThrow(/Não há recibo a assinar/);
  });

  it('refuses to exist for somebody outside the calculation', () => {
    // Um papel com R$ 0,00 para assinar afirmaria que a pessoa não tem nada a
    // receber. O que o sistema sabe é outra coisa: que ninguém fez a conta.
    const period = fortnight();
    const base = wageBase(
      Money.brl(137, 55),
      Money.brl(0),
      Money.brl(0),
      'FORA_DO_CALCULO',
    );
    const breakdown = Wages.calculate(
      base,
      Attendance.tallyPeriod(period, WORKER_ID, [], clock, ALWAYS),
    );

    expect(() =>
      Receipts.receipt({
        company: COMPANY,
        issuedOn: day('2026-08-20'),
        worker: WORKER,
        site: SITE,
        period,
        base,
        breakdown,
      }),
    ).toThrow(/fora do cálculo neste período/);
  });

  it('refuses a worker from another site', () => {
    const other = siteNamed(siteId('obra-2'), 'Outra Obra');
    const period = fortnight();
    const base = wageBase(Money.brl(137, 55));
    const breakdown = Wages.calculate(
      base,
      Attendance.tallyPeriod(period, WORKER_ID, [], clock, ALWAYS),
    );

    expect(() =>
      Receipts.receipt({
        company: COMPANY,
        issuedOn: day('2026-08-20'),
        worker: WORKER,
        site: other,
        period,
        base,
        breakdown,
      }),
    ).toThrow(DomainError);
  });
});

describe('the wording', () => {
  it('says what it is and what it is not', () => {
    // The ordinary fortnight: closed, nothing written down, ten workdays paid.
    const receipt = build({});

    // Quem paga é a empresa, e é o nome dela que abre a frase. Em
    // maiúsculas, como o recibo de papel que este substitui.
    expect(receipt.statement).toBe(
      'RECEBI DE CONSTRUTORA EXEMPLO LTDA O VALOR DE R$ 1.375,50 ' +
        '(MIL TREZENTOS E SETENTA E CINCO REAIS E CINQUENTA CENTAVOS) ' +
        'REFERENTE A 10 DIÁRIAS ENTRE OS DIAS 01/08/2026 A 15/08/2026.',
    );
    expect(receipt.companyName).toBe('Construtora Exemplo Ltda');
    // A praça e a data fecham o documento, e a cidade vai em maiúsculas.
    expect(receipt.place).toBe('CIDADE INVENTADA, 20/08/2026');
    expect(Receipts.render(receipt)).toContain('CIDADE INVENTADA, 20/08/2026');
    expect(receipt.notice).toMatch(/Não substitui folha de pagamento/);
  });

  it('renders as text with every part a signed receipt needs', () => {
    const text = Receipts.render(
      build({ from: '2026-08-03', to: '2026-08-04', advance: Money.brl(20) }),
    );

    expect(text).toContain('RECIBO DE DIÁRIAS');
    expect(text).toContain('Obra: Obra Rua Inventada');
    expect(text).toContain('Funcionário: Fulano de Tal');
    expect(text).toContain('Período: 03/08/2026 a 04/08/2026');
    expect(text).toContain('Total bruto: R$ 275,10');
    expect(text).toContain('Adiantamento: -R$ 20,00');
    expect(text).toContain('DUZENTOS E CINQUENTA E CINCO REAIS E DEZ CENTAVOS');
    expect(text).toContain('Assinatura: ');
  });

  it('diz uma diária, no singular, e a meia como ela é contada', () => {
    expect(build({ from: '2026-08-03' }).statement).toContain(
      'REFERENTE A 1 DIÁRIA ENTRE OS DIAS 03/08/2026 A 03/08/2026.',
    );
    const half = build({
      from: '2026-08-03',
      to: '2026-08-04',
      entries: [Entries.halfDay(WORKER_ID, day('2026-08-04'))],
    });
    expect(half.statement).toContain('REFERENTE A 1,5 DIÁRIAS');
  });

  it('dá a cada parcela o seu extenso, e fecha com o total quando há mais de uma', () => {
    // O extenso é o que vale. Com diárias, gratificação e auxílio na mesma
    // frase, o total que a pessoa recebe precisa do dele — senão nenhum
    // extenso do papel diz quanto ela levou.
    const receipt = build({
      from: '2026-08-03',
      to: '2026-08-04',
      bonusPerDay: Money.brl(10),
      allowance: Money.brl(50),
    });

    expect(receipt.statement).toBe(
      'RECEBI DE CONSTRUTORA EXEMPLO LTDA O VALOR DE R$ 275,10 ' +
        '(DUZENTOS E SETENTA E CINCO REAIS E DEZ CENTAVOS) REFERENTE A 2 ' +
        'DIÁRIAS ENTRE OS DIAS 03/08/2026 A 04/08/2026. E O VALOR DE R$ 20,00 ' +
        '(VINTE REAIS) COMO GRATIFICAÇÃO. E O VALOR DE R$ 50,00 (CINQUENTA ' +
        'REAIS) COMO AUXÍLIO. RESULTANDO NO TOTAL DE R$ 345,10 (TREZENTOS E ' +
        'QUARENTA E CINCO REAIS E DEZ CENTAVOS).',
    );
  });

  it('diz o adiantamento descontado, e o total é o que a pessoa recebe', () => {
    // No recibo de papel o desconto era escrito à mão. Aqui ele vem no texto,
    // como o `dominio.md` §8 manda, e o total que fecha o texto é o mesmo
    // número que vai no alto.
    const receipt = build({
      from: '2026-08-03',
      to: '2026-08-04',
      advance: Money.brl(20),
    });

    expect(receipt.statement).toBe(
      'RECEBI DE CONSTRUTORA EXEMPLO LTDA O VALOR DE R$ 275,10 ' +
        '(DUZENTOS E SETENTA E CINCO REAIS E DEZ CENTAVOS) REFERENTE A 2 ' +
        'DIÁRIAS ENTRE OS DIAS 03/08/2026 A 04/08/2026. E TIVE UM DESCONTO DE ' +
        'R$ 20,00 (VINTE REAIS) REFERENTE A UM ADIANTAMENTO SALARIAL. ' +
        'RESULTANDO NO TOTAL DE R$ 255,10 (DUZENTOS E CINQUENTA E CINCO REAIS ' +
        'E DEZ CENTAVOS).',
    );
    expect(Money.format(receipt.total)).toBe('R$ 255,10');
  });

  it('diz o valor zero com o extenso, em vez de uma frase sem valor', () => {
    const receipt = build({ from: '2026-08-01', to: '2026-08-02' });
    expect(receipt.statement).toBe(
      'RECEBI DE CONSTRUTORA EXEMPLO LTDA O VALOR DE R$ 0,00 (ZERO REAIS) ' +
        'REFERENTE ÀS DIÁRIAS ENTRE OS DIAS 01/08/2026 A 02/08/2026.',
    );
  });
});

describe('a logo da empresa', () => {
  it('vai só no recibo de quem é do regime próprio', () => {
    // Decidido com o dono do produto: o regime, e não o vínculo. Um
    // terceirizado do regime próprio leva a logo; um registrado sem
    // gratificação, não.
    expect(build({ bond: 'TERCEIRIZADO' }).withLogo).toBe(true);
    expect(
      build({ regime: 'SEM_GRATIFICACAO', bond: 'COM_CARTEIRA' }).withLogo,
    ).toBe(false);
  });
});
