import { describe, expect, it } from 'vitest';
import * as Advances from '../src/advance.js';
import * as Attendance from '../src/attendance.js';
import { fixedClock } from '../src/clock.js';
import * as Employments from '../src/employment.js';
import * as Entries from '../src/entry.js';
import { siteId, workerId } from '../src/ids.js';
import * as Money from '../src/money.js';
import * as Periods from '../src/period.js';
import * as Wages from '../src/wage.js';
import { wageBase } from '../src/wage-base.js';
import * as WageReports from '../src/wage-report.js';
import type { WagePerson, WageSite } from '../src/wage-report.js';
import * as WorkDates from '../src/work-date.js';

const day = (text: string) => WorkDates.workDate(text);
const WORKER = workerId('func-1');
const SITE = siteId('obra-1');

/** 01/09 (terça) a 12/09 (sábado): nove dias úteis. */
const period = Periods.period(day('2026-09-01'), day('2026-09-12'), 'OPEN');
const clock = fixedClock(day('2026-09-30'));

const person = (
  name: string,
  options: {
    readonly entries?: readonly Entries.DailyEntry[];
    readonly base?: ReturnType<typeof wageBase>;
    readonly advance?: Advances.AdvanceCharge;
    readonly paidAt?: string;
  } = {},
): WagePerson => ({
  name,
  base: options.base ?? wageBase(Money.brl(150), Money.brl(30)),
  tally: Attendance.tallyPeriod(
    Periods.sitePeriod(period, SITE),
    WORKER,
    options.entries ?? [],
    clock,
    Employments.hire(day('2026-01-05'), SITE),
  ),
  advance: options.advance ?? Advances.NO_ADVANCE,
  ...(options.paidAt === undefined ? {} : { paidAt: options.paidAt }),
});

const site = (siteName: string, people: readonly WagePerson[]): WageSite => ({
  siteName,
  people,
});

describe('o que o relatório de remuneração imprime', () => {
  it('é a conta do cálculo, e não uma segunda conta', () => {
    const alfa = person('Alfa Fulano', {
      entries: [Entries.absence(WORKER, day('2026-09-02'))],
      advance: Advances.advanceCharge(
        Money.brl(300),
        Money.brl(0),
        Money.brl(100),
      ),
    });
    const report = WageReports.wageReport(period, [site('Obra A', [alfa])]);

    const [line] = report.sections[0]?.lines ?? [];
    expect(line?.kind).toBe('CALCULATED');
    if (line?.kind !== 'CALCULATED') return;
    // O mesmo número da tela e do recibo, ao centavo: é a mesma chamada.
    expect(line.breakdown).toEqual(
      Wages.calculate(alfa.base, alfa.tally, alfa.advance),
    );
    expect(line.dailyWage).toBe(Money.brl(150));
    expect(line.regime).toBe('PROPRIO');
    // Oito dias × 150, gratificação perdida pela falta, 100 de parcela.
    expect(line.breakdown.wages).toBe(Money.brl(1200));
    expect(line.breakdown.bonusForfeited).toBe(true);
    expect(line.breakdown.toReceive).toBe(Money.brl(1100));
  });

  it('lista pelo nome quem ficou fora, separando decisão de falta de dado', () => {
    const report = WageReports.wageReport(period, [
      site('Obra A', [
        person('Alfa Fulano'),
        person('Bravo Sicrano', {
          base: wageBase(
            undefined,
            Money.brl(0),
            Money.brl(0),
            'FORA_DO_CALCULO',
          ),
        }),
        // Sem diária: o cálculo recusa, e o relatório não para nele.
        person('Charlie Beltrano', {
          base: wageBase(undefined, Money.brl(30)),
        }),
      ]),
    ]);

    const section = report.sections[0];
    expect(section?.lines.map((each) => [each.workerName, each.kind])).toEqual([
      ['Alfa Fulano', 'CALCULATED'],
      ['Bravo Sicrano', 'OUT_OF_CALCULATION'],
      ['Charlie Beltrano', 'MISSING_WAGE'],
    ]);
    expect(section?.totals).toMatchObject({
      people: 3,
      calculated: 1,
      outOfCalculation: 1,
      missingWage: 1,
      // Só quem foi calculado soma: 9 × 150 + 9 × 30.
      gross: Money.brl(1620),
    });
  });

  it('quem trocou de obra aparece onde saiu, e só é somado onde é pago', () => {
    const report = WageReports.wageReport(period, [
      site('Obra A', [person('Delta Fulano', { paidAt: 'Obra B' })]),
      site('Obra B', [person('Delta Fulano')]),
    ]);

    expect(report.sections[0]?.lines[0]).toEqual({
      kind: 'PAID_ELSEWHERE',
      workerName: 'Delta Fulano',
      paidAt: 'Obra B',
    });
    expect(report.sections[0]?.totals.gross).toBe(Money.brl(0));
    expect(report.totals).toMatchObject({
      people: 2,
      calculated: 1,
      paidElsewhere: 1,
      gross: Money.brl(1620),
    });
  });

  it('o total da empresa é a soma das obras, com o desconto fora do bruto', () => {
    const report = WageReports.wageReport(period, [
      site('Obra A', [
        person('Alfa Fulano', { advance: Advances.paidInFull(Money.brl(200)) }),
      ]),
      site('Obra B', [
        person('Eco Sicrano', {
          base: wageBase(
            Money.brl(100),
            Money.brl(0),
            Money.brl(80),
            'SEM_GRATIFICACAO',
          ),
        }),
      ]),
    ]);

    expect(report.totals).toMatchObject({
      wages: Money.brl(1350 + 900),
      bonus: Money.brl(270),
      allowance: Money.brl(80),
      gross: Money.brl(1620 + 980),
      advance: Money.brl(200),
      toReceive: Money.brl(1420 + 980),
    });
  });

  it('diz que é prévia enquanto a quinzena está aberta', () => {
    const open = WageReports.wageReport(period, [
      site('Obra A', [person('Alfa')]),
    ]);
    const closed = WageReports.wageReport(
      Periods.period(period.start, period.end, 'CLOSED'),
      [site('Obra A', [person('Alfa')])],
    );

    expect(open.provisional).toBe(true);
    expect(closed.provisional).toBe(false);
  });
});
