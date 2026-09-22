import { describe, expect, it } from 'vitest';
import * as Attendance from '../src/attendance.js';
import type { ReportPerson } from '../src/closing-report.js';
import * as ClosingReports from '../src/closing-report.js';
import { fixedClock } from '../src/clock.js';
import { companySummary } from '../src/company-summary.js';
import * as Employments from '../src/employment.js';
import * as Entries from '../src/entry.js';
import { siteId, workerId } from '../src/ids.js';
import * as Money from '../src/money.js';
import * as Periods from '../src/period.js';
import { wageBase } from '../src/wage-base.js';
import * as WageReports from '../src/wage-report.js';
import * as WorkDates from '../src/work-date.js';
import * as Advances from '../src/advance.js';

const day = (text: string) => WorkDates.workDate(text);
const ONE = siteId('obra-1');
const TWO = siteId('obra-2');
const period = Periods.period(day('2026-09-01'), day('2026-09-12'), 'OPEN');
const clock = fixedClock(day('2026-09-30'));

const person = (
  id: string,
  name: string,
  site: typeof ONE,
  options: {
    readonly entries?: (
      worker: ReturnType<typeof workerId>,
    ) => readonly Entries.DailyEntry[];
    readonly base?: ReturnType<typeof wageBase>;
    readonly history?: Employments.EmploymentHistory;
    readonly advanceBalance?: ReturnType<typeof Money.brl>;
  } = {},
): ReportPerson => {
  const worker = workerId(id);
  const history = options.history ?? Employments.hire(day('2026-01-05'), site);
  return {
    workerId: worker,
    name,
    tally: Attendance.tallyPeriod(
      Periods.sitePeriod(period, site),
      worker,
      options.entries?.(worker) ?? [],
      clock,
      history,
    ),
    base: options.base ?? wageBase(Money.brl(150), Money.brl(30)),
    history,
    advanceBalance: options.advanceBalance ?? Money.ZERO,
    note: '',
  };
};

// Delta trocou de obra no dia 07: aparece nas duas, com o mesmo saldo.
const moved = Employments.transfer(
  Employments.hire(day('2026-01-05'), ONE),
  TWO,
  day('2026-09-07'),
);
const people = {
  one: [
    person('f1', 'Alfa Fulano', ONE, {
      entries: (w) => [Entries.absence(w, day('2026-09-02'))],
    }),
    person('f2', 'Bravo Beltrano', ONE, {
      base: wageBase(
        Money.brl(150),
        Money.brl(30),
        Money.ZERO,
        'FORA_DO_CALCULO',
      ),
      advanceBalance: Money.brl(560),
    }),
    person('f4', 'Delta Sicrano', ONE, {
      history: moved,
      advanceBalance: Money.brl(100),
    }),
  ],
  two: [
    person('f3', 'Charlie Fulano', TWO, {
      entries: (w) => [Entries.halfDay(w, day('2026-09-08'))],
    }),
    person('f4', 'Delta Sicrano', TWO, {
      history: moved,
      advanceBalance: Money.brl(100),
    }),
  ],
};

const happened = ClosingReports.closingReport(period, [
  { siteId: ONE, siteName: 'Obra Um', people: people.one },
  { siteId: TWO, siteName: 'Obra Dois', people: people.two },
]);
const money = WageReports.wageReport(period, [
  {
    siteName: 'Obra Um',
    people: people.one.map((each) => ({
      name: each.name,
      base: each.base,
      tally: each.tally,
      advance: Advances.NO_ADVANCE,
      ...(each.workerId === workerId('f4') ? { paidAt: 'Obra Dois' } : {}),
    })),
  },
  {
    siteName: 'Obra Dois',
    people: people.two.map((each) => ({
      name: each.name,
      base: each.base,
      tally: each.tally,
      advance: Advances.NO_ADVANCE,
    })),
  },
]);

describe('a quinzena da empresa', () => {
  const summary = companySummary(happened, money);

  it('conta cada pessoa e cada saldo uma vez, mesmo quem trocou de obra', () => {
    expect(summary.people).toBe(4);
    // R$ 560 de Bravo e R$ 100 de Delta — não R$ 200.
    expect(summary.advanceBalance).toBe(Money.brl(660));
  });

  it('e o dinheiro é o total da empresa no relatório de remuneração', () => {
    expect(summary.toReceive).toBe(money.totals.toReceive);
  });

  it('agrupa o quadro de atenção por motivo, na ordem de quem fecha', () => {
    expect(
      summary.attention.map((group) => [
        group.reason,
        group.people.map((each) => each.workerName),
      ]),
    ).toEqual([
      ['GRATIFICACAO_PERDIDA', ['Alfa Fulano', 'Charlie Fulano']],
      ['ADIANTAMENTO_EM_ABERTO', ['Bravo Beltrano', 'Delta Sicrano']],
      ['TROCOU_DE_OBRA', ['Delta Sicrano']],
      ['FORA_DO_CALCULO', ['Bravo Beltrano']],
    ]);
  });
});
