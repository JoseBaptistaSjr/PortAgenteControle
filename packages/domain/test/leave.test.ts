import { describe, expect, it } from 'vitest';
import * as Attendance from '../src/attendance.js';
import { fixedClock } from '../src/clock.js';
import * as Employments from '../src/employment.js';
import * as Entries from '../src/entry.js';
import * as FoodBaskets from '../src/food-basket.js';
import { siteId, workerId } from '../src/ids.js';
import type { Leave } from '../src/leave.js';
import * as Leaves from '../src/leave.js';
import * as Money from '../src/money.js';
import * as Periods from '../src/period.js';
import * as Wages from '../src/wage.js';
import { wageBase } from '../src/wage-base.js';
import * as WorkDates from '../src/work-date.js';

const day = (text: string) => WorkDates.workDate(text);
const SITE = siteId('obra-1');
const WORKER = workerId('func-1');
const history = Employments.hire(day('2026-01-05'), SITE);
const clock = fixedClock(day('2026-09-30'));

/** Segunda 07/09 a sexta 11/09: cinco dias úteis. */
const week = Periods.sitePeriod(
  Periods.period(day('2026-09-07'), day('2026-09-11'), 'OPEN'),
  SITE,
);

const period = (
  kind: Leave['kind'],
  start: string,
  end: string | undefined,
): Leave => ({
  kind,
  start: day(start),
  end: end === undefined ? undefined : day(end),
  note: '',
});

const tallyWith = (
  leaves: readonly Leave[],
  entries: readonly Entries.DailyEntry[] = [],
) => Attendance.tallyPeriod(week, WORKER, entries, clock, history, leaves);

const base = wageBase(Money.brl(100), Money.brl(30));

describe('um período fora do trabalho', () => {
  it('não termina antes de começar, e começa com vínculo', () => {
    expect(() =>
      Leaves.leave(period('FERIAS', '2026-09-10', '2026-09-09'), history, []),
    ).toThrow(/antes de começar/);
    expect(() =>
      Leaves.leave(period('FERIAS', '2025-12-01', '2025-12-05'), history, []),
    ).toThrow(/não tinha vínculo/);
  });

  it('não se sobrepõe a outro, nem a um em aberto', () => {
    const sumido = period('SUMIDO', '2026-09-08', undefined);
    expect(() =>
      Leaves.leave(period('FERIAS', '2026-10-01', '2026-10-10'), history, [
        sumido,
      ]),
    ).toThrow(/sumiço, sem informação desde 08\/09\/2026, em aberto/);
    expect(
      Leaves.leave(period('FERIAS', '2026-09-01', '2026-09-07'), history, [
        sumido,
      ]).kind,
    ).toBe('FERIAS');
  });

  it('não alcança quinzena fechada, nem com o fim em aberto', () => {
    const closed = [
      Periods.period(day('2026-08-16'), day('2026-08-31'), 'CLOSED'),
    ];
    expect(() =>
      Leaves.refuseReachingClosed(
        period('SUMIDO', '2026-08-30', undefined),
        closed,
      ),
    ).toThrow(/que está fechada: reabra-a/);
    expect(() =>
      Leaves.refuseReachingClosed(
        period('SUMIDO', '2026-09-01', undefined),
        closed,
      ),
    ).not.toThrow();
  });
});

describe('os dias dentro do período', () => {
  it('ficam com o estado, e nenhum paga', () => {
    for (const kind of ['AFASTADO', 'FERIAS', 'SUMIDO'] as const) {
      const tally = tallyWith([period(kind, '2026-09-09', '2026-09-11')]);
      expect(
        tally.days.map((each) => each.status),
        kind,
      ).toEqual(['WORKED', 'WORKED', kind, kind, kind]);
      // Dois dias pagos, de cinco.
      expect(Wages.calculate(base, tally).wages, kind).toBe(Money.brl(200));
    }
  });

  it('só o sumiço zera a gratificação da quinzena', () => {
    const sumido = Wages.calculate(
      base,
      tallyWith([period('SUMIDO', '2026-09-11', '2026-09-11')]),
    );
    expect(sumido.bonusForfeited).toBe(true);
    expect(sumido.bonus).toBe(Money.brl(0));

    for (const kind of ['AFASTADO', 'FERIAS'] as const) {
      const result = Wages.calculate(
        base,
        tallyWith([period(kind, '2026-09-11', '2026-09-11')]),
      );
      expect(result.bonusForfeited, kind).toBe(false);
      // A gratificação dos quatro dias trabalhados continua.
      expect(result.bonus, kind).toBe(Money.brl(120));
    }
  });

  it('o que foi lançado à mão no dia continua valendo', () => {
    const tally = tallyWith(
      [period('FERIAS', '2026-09-07', '2026-09-11')],
      [Entries.worked(WORKER, day('2026-09-08'))],
    );
    expect(tally.days[1]?.status).toBe('WORKED');
    expect(tally.vacationDays).toBe(4);
  });

  it('no fim de semana o sumiço não custa nada: nada era esperado ali', () => {
    const weekend = Periods.sitePeriod(
      Periods.period(day('2026-09-12'), day('2026-09-13'), 'OPEN'),
      SITE,
    );
    const tally = Attendance.tallyPeriod(weekend, WORKER, [], clock, history, [
      period('SUMIDO', '2026-09-12', undefined),
    ]);
    expect(tally.missingDays).toBe(2);
    expect(tally.forfeitingDays).toBe(0);
  });
});

describe('a cesta do mês', () => {
  const september = FoodBaskets.month(2026, 9);
  const sites = [{ siteId: SITE, siteName: 'Obra Rua Inventada' }];
  const reasonsWith = (leave: Leave): readonly string[] => {
    const days = Attendance.tallyPeriod(
      Periods.sitePeriod(FoodBaskets.periodOf(september), SITE),
      WORKER,
      [],
      clock,
      history,
      [leave],
    ).days;
    const report = FoodBaskets.basketReport(september, sites, [
      { name: 'Alfa', bond: 'COM_CARTEIRA', history, days },
    ]);
    const section = report.sections[0];
    return (
      [...(section?.eligible ?? []), ...(section?.notEligible ?? [])][0]
        ?.reasons ?? []
    );
  };

  it('afastado e sumido tiram; férias não', () => {
    expect(reasonsWith(period('AFASTADO', '2026-09-08', '2026-09-09'))).toEqual(
      ['AFASTADO'],
    );
    expect(reasonsWith(period('SUMIDO', '2026-09-08', undefined))).toEqual([
      'SUMIDO',
    ]);
    expect(reasonsWith(period('FERIAS', '2026-09-08', '2026-09-20'))).toEqual(
      [],
    );
  });
});
