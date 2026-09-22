import { describe, expect, it } from 'vitest';
import * as Advances from '../src/advance.js';
import * as Attendance from '../src/attendance.js';
import * as ClosingReports from '../src/closing-report.js';
import { fixedClock } from '../src/clock.js';
import * as Employments from '../src/employment.js';
import * as Entries from '../src/entry.js';
import { siteId, workerId } from '../src/ids.js';
import * as Money from '../src/money.js';
import * as Periods from '../src/period.js';
import { siteSummary } from '../src/site-summary.js';
import { wageBase } from '../src/wage-base.js';
import * as WageReports from '../src/wage-report.js';
import * as WorkDates from '../src/work-date.js';
import * as WorkedDays from '../src/worked-days.js';

const day = (text: string) => WorkDates.workDate(text);
const SITE = siteId('obra-1');

/** 01/09 (terça) a 12/09 (sábado): nove dias úteis. */
const period = Periods.period(day('2026-09-01'), day('2026-09-12'), 'OPEN');
const clock = fixedClock(day('2026-09-30'));
const history = Employments.hire(day('2026-01-05'), SITE);

const people = [
  {
    id: 'func-1',
    name: 'Alfa Fulano',
    entries: (worker: ReturnType<typeof workerId>) => [
      Entries.absence(worker, day('2026-09-02')),
      Entries.sickNote(worker, day('2026-09-03')),
    ],
    base: wageBase(Money.brl(150), Money.brl(30)),
    advance: Advances.NO_ADVANCE,
  },
  {
    id: 'func-2',
    name: 'Bravo Beltrano',
    entries: () => [],
    base: wageBase(
      Money.brl(150),
      Money.brl(30),
      Money.ZERO,
      'FORA_DO_CALCULO',
    ),
    advance: Advances.NO_ADVANCE,
  },
  {
    id: 'func-3',
    name: 'Charlie Sicrano',
    entries: (worker: ReturnType<typeof workerId>) => [
      Entries.halfDay(worker, day('2026-09-08')),
    ],
    base: wageBase(Money.brl(100), Money.brl(20)),
    advance: Advances.advanceCharge(Money.brl(500), Money.ZERO, Money.brl(200)),
  },
].map((each) => {
  const worker = workerId(each.id);
  return {
    ...each,
    worker,
    tally: Attendance.tallyPeriod(
      Periods.sitePeriod(period, SITE),
      worker,
      each.entries(worker),
      clock,
      history,
    ),
  };
});

const happened = ClosingReports.closingReport(period, [
  {
    siteId: SITE,
    siteName: 'Obra Rua Inventada',
    people: people.map((each) => ({
      workerId: each.worker,
      name: each.name,
      tally: each.tally,
      base: each.base,
      history,
      advanceBalance: Advances.balance(each.advance),
      note: '',
    })),
  },
]).sections[0];

const money = WageReports.wageReport(period, [
  {
    siteName: 'Obra Rua Inventada',
    people: people.map((each) => ({
      name: each.name,
      base: each.base,
      tally: each.tally,
      advance: each.advance,
    })),
  },
]).sections[0];

describe('o resumo de uma obra na quinzena', () => {
  const summary = siteSummary(happened, money);

  it('conta as pessoas como o relatório de remuneração conta', () => {
    expect(summary).toMatchObject({
      people: 3,
      calculated: 2,
      outOfCalculation: 1,
      missingWage: 0,
      paidElsewhere: 0,
    });
  });

  it('conta os dias como o relatório de fechamento conta', () => {
    // Alfa: 9 dias úteis, 1 falta e 1 atestado — 7 trabalhados. Bravo: 9.
    // Charlie: 8 e meio. Em meias: 14 + 18 + 17.
    expect(summary.workedHalfDays).toBe(WorkedDays.halfDays(49));
    expect(summary).toMatchObject({
      sickNoteDays: 1,
      absentDays: 1,
      waivedDays: 0,
      partialDays: 1,
    });
  });

  it('diz quantos perderam a gratificação, pelo quadro de atenção', () => {
    // Alfa pela falta e Charlie pela meia diária; Bravo está fora do cálculo.
    expect(summary.bonusForfeited).toBe(2);
    expect(summary.bonusForfeited).toBe(
      happened?.lines.filter((line) =>
        line.attention.includes('GRATIFICACAO_PERDIDA'),
      ).length,
    );
  });

  it('traz quem pede atenção, com o dia que custou a gratificação', () => {
    expect(
      summary.attention.map((line) => [line.workerName, line.attention]),
    ).toEqual([
      ['Alfa Fulano', ['GRATIFICACAO_PERDIDA']],
      ['Bravo Beltrano', ['FORA_DO_CALCULO']],
      ['Charlie Sicrano', ['GRATIFICACAO_PERDIDA', 'ADIANTAMENTO_EM_ABERTO']],
    ]);
    expect(summary.attention[0]?.forfeitedOn).toEqual({
      day: day('2026-09-02'),
      status: 'ABSENT',
    });
  });

  it('e o dinheiro é o total da obra no relatório de remuneração', () => {
    expect(summary.toReceive).toBe(money?.totals.toReceive);
    expect(summary.advance).toBe(Money.brl(200));
  });

  it('a obra sem ninguém na quinzena tem resumo zero, e não erro', () => {
    expect(siteSummary(undefined, undefined)).toEqual({
      people: 0,
      calculated: 0,
      outOfCalculation: 0,
      missingWage: 0,
      paidElsewhere: 0,
      workedHalfDays: WorkedDays.NONE,
      sickNoteDays: 0,
      absentDays: 0,
      waivedDays: 0,
      partialDays: 0,
      bonusForfeited: 0,
      toReceive: Money.ZERO,
      advance: Money.ZERO,
      attention: [],
      daily: [],
    });
  });
});
