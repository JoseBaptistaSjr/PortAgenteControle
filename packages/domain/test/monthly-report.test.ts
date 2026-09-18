import { describe, expect, it } from 'vitest';
import * as Attendance from '../src/attendance.js';
import { fixedClock } from '../src/clock.js';
import * as ClosingReports from '../src/closing-report.js';
import * as Employments from '../src/employment.js';
import type { EmploymentHistory } from '../src/employment.js';
import * as Entries from '../src/entry.js';
import * as FoodBaskets from '../src/food-basket.js';
import { siteId, workerId } from '../src/ids.js';
import * as Money from '../src/money.js';
import * as MonthlyReports from '../src/monthly-report.js';
import type { MonthlyNote, MonthlyPerson } from '../src/monthly-report.js';
import type { Period } from '../src/period.js';
import * as Periods from '../src/period.js';
import { wageBase } from '../src/wage-base.js';
import * as WorkDates from '../src/work-date.js';

const day = (text: string) => WorkDates.workDate(text);
const WORKER = workerId('func-1');
const SITE = siteId('obra-1');
const OTHER = siteId('obra-2');
const SEPTEMBER = FoodBaskets.month(2026, 9);
const clock = fixedClock(day('2026-10-05'));

const FIRST = Periods.period(day('2026-09-01'), day('2026-09-15'), 'CLOSED');
const SECOND = Periods.period(day('2026-09-16'), day('2026-09-30'), 'CLOSED');

const SITES = [
  { siteId: SITE, siteName: 'Obra Rua Inventada' },
  { siteId: OTHER, siteName: 'Obra Travessa Fictícia' },
];

const tallyOf = (
  period: Period,
  entries: readonly Entries.DailyEntry[],
  history: EmploymentHistory,
  where = SITE,
) =>
  Attendance.tallyPeriod(
    Periods.sitePeriod(period, where),
    WORKER,
    entries.filter((entry) => Periods.covers(period, entry.date)),
    clock,
    history,
  );

const person = (
  name: string,
  options: {
    readonly history?: EmploymentHistory;
    readonly entries?: readonly Entries.DailyEntry[];
    readonly notes?: readonly MonthlyNote[];
    readonly fortnights?: readonly Period[];
  } = {},
): MonthlyPerson => {
  const history = options.history ?? Employments.hire(day('2026-01-05'), SITE);
  const entries = options.entries ?? [];
  return {
    workerId: workerId(`id-${name}`),
    name,
    bond: 'COM_CARTEIRA',
    history,
    days: (options.fortnights ?? [FIRST, SECOND]).flatMap(
      (period) => tallyOf(period, entries, history).days,
    ),
    notes: options.notes ?? [],
  };
};

describe('o fechamento mensal', () => {
  const entries = [
    Entries.absence(WORKER, day('2026-09-02')),
    Entries.absence(WORKER, day('2026-09-07'), true),
    Entries.sickNote(WORKER, day('2026-09-17')),
    Entries.halfDay(WORKER, day('2026-09-24')),
  ];

  it('é a soma dos fechamentos do mês, quando eles cabem nele', () => {
    const history = Employments.hire(day('2026-01-05'), SITE);
    const monthly = MonthlyReports.monthlyReport(SEPTEMBER, SITES, [
      person('Alfa Fulano', { entries }),
    ]);

    // Os dois relatórios de fechamento das mesmas quinzenas, somados.
    const closing = [FIRST, SECOND].map(
      (period) =>
        ClosingReports.closingReport(period, [
          {
            siteId: SITE,
            siteName: 'Obra Rua Inventada',
            people: [
              {
                workerId: workerId('id-Alfa Fulano'),
                name: 'Alfa Fulano',
                tally: tallyOf(period, entries, history),
                base: wageBase(Money.brl(150), Money.brl(30)),
                history,
                advanceBalance: Money.brl(0),
                note: '',
              },
            ],
          },
        ]).totals,
    );
    const sum = (of: (each: (typeof closing)[number]) => number): number =>
      closing.reduce((all, each) => all + of(each), 0);

    expect(monthly.totals).toMatchObject({
      people: 1,
      absentDays: sum((each) => each.absentDays),
      waivedDays: sum((each) => each.waivedDays),
      sickNoteDays: sum((each) => each.sickNoteDays),
      partialDays: sum((each) => each.partialDays),
    });
    expect(monthly.totals).toMatchObject({
      absentDays: 2,
      waivedDays: 1,
      sickNoteDays: 1,
      partialDays: 1,
    });
    // 22 dias úteis em setembro de 2026: duas faltas, um atestado e meia.
    expect(monthly.sections[0]?.lines[0]?.workedDays).toBe('18,5');
  });

  it('de uma quinzena que cruza a virada, conta só os dias do mês', () => {
    // A primeira quinzena de setembro começa em agosto, como no negócio.
    const crossing = Periods.period(
      day('2026-08-31'),
      day('2026-09-11'),
      'CLOSED',
    );
    const monthly = MonthlyReports.monthlyReport(SEPTEMBER, SITES, [
      person('Bravo', {
        fortnights: [crossing],
        entries: [
          Entries.absence(WORKER, day('2026-08-31')),
          Entries.absence(WORKER, day('2026-09-01')),
        ],
      }),
    ]);
    expect(monthly.totals.absentDays).toBe(1);
  });

  it('traz a cesta de cada um, com o motivo', () => {
    const monthly = MonthlyReports.monthlyReport(SEPTEMBER, SITES, [
      person('Charlie', { entries }),
      person('Delta'),
    ]);
    const [charlie, delta] = monthly.sections[0]?.lines ?? [];
    expect(charlie?.basket.reasons).toEqual([
      'FALTA',
      'MEIA_DIARIA',
      'ATESTADO',
    ]);
    expect(delta?.basket.reasons).toEqual([]);
    expect(monthly.totals.basketEligible).toBe(1);
  });

  it('junta as observações das quinzenas do mês, e deixa as de fora', () => {
    const august = Periods.period(
      day('2026-08-16'),
      day('2026-08-31'),
      'CLOSED',
    );
    const monthly = MonthlyReports.monthlyReport(SEPTEMBER, SITES, [
      person('Eco', {
        notes: [
          { period: august, text: 'De agosto: não é deste mês.' },
          { period: FIRST, text: 'Empréstimo em folha.' },
          { period: SECOND, text: 'Salário-família.' },
        ],
      }),
    ]);
    expect(
      monthly.sections[0]?.lines[0]?.notes.map((each) => each.text),
    ).toEqual(['Empréstimo em folha.', 'Salário-família.']);
    expect(monthly.totals.notes).toBe(2);
  });

  it('põe quem trocou de obra uma vez, onde terminou o mês, com o mês inteiro', () => {
    const history = Employments.transfer(
      Employments.hire(day('2026-01-05'), SITE),
      OTHER,
      day('2026-09-14'),
    );
    const monthly = MonthlyReports.monthlyReport(SEPTEMBER, SITES, [
      person('Foxtrote', {
        history,
        entries: [Entries.absence(WORKER, day('2026-09-02'))],
      }),
    ]);
    expect(monthly.sections).toHaveLength(1);
    expect(monthly.sections[0]?.siteName).toBe('Obra Travessa Fictícia');
    // A falta foi na primeira obra, e o mês é da pessoa inteira.
    expect(monthly.totals).toMatchObject({ people: 1, absentDays: 1 });
  });

  it('deixa de fora quem não esteve empregado no mês', () => {
    const monthly = MonthlyReports.monthlyReport(SEPTEMBER, SITES, [
      person('Golfe', {
        history: Employments.dismiss(
          Employments.hire(day('2025-01-06'), SITE),
          day('2026-08-28'),
        ),
      }),
    ]);
    expect(monthly.sections).toEqual([]);
    expect(monthly.totals.people).toBe(0);
  });
});
