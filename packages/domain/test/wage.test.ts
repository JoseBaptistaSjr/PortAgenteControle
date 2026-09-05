import { describe, expect, it } from 'vitest';
import * as Attendance from '../src/attendance.js';
import { fixedClock } from '../src/clock.js';
import * as Entries from '../src/entry.js';
import { DomainError } from '../src/errors.js';
import { siteId, workerId } from '../src/ids.js';
import * as Money from '../src/money.js';
import * as Periods from '../src/period.js';
import type { PeriodStatus } from '../src/period.js';
import * as WorkDates from '../src/work-date.js';
import { wageBase } from '../src/wage-base.js';
import * as Wages from '../src/wage.js';

const SITE = siteId('obra-1');
const WORKER = workerId('func-1');

const day = (text: string) => WorkDates.workDate(text);
const clock = fixedClock(day('2026-08-20'));

const fortnight = (status: PeriodStatus = 'CLOSED') =>
  Periods.period(SITE, day('2026-08-01'), day('2026-08-15'), status);

const workedOn = (dates: readonly string[]) =>
  dates.map((each) => Entries.worked(WORKER, day(each)));

const tallyOf = (
  entries: readonly Entries.DailyEntry[],
  status: PeriodStatus = 'CLOSED',
) => Attendance.tallyPeriod(fortnight(status), WORKER, entries, clock);

describe('daily wage times the days tallied', () => {
  it('pays a whole day and half a day', () => {
    const tally = tallyOf([
      Entries.worked(WORKER, day('2026-08-03')),
      Entries.worked(WORKER, day('2026-08-04'), 'HALF'),
    ]);

    const result = Wages.calculate(
      fortnight(),
      wageBase(Money.brl(137, 55)),
      tally,
    );

    // 1,5 × R$ 137,55 = R$ 206,325 -> sobe para R$ 206,33 (ADR 0002).
    expect(Money.format(result.wages)).toBe('R$ 206,33');
    expect(Money.format(result.gross)).toBe('R$ 206,33');
  });

  it('pays a fortnight of full days exactly', () => {
    const tally = tallyOf(
      workedOn([
        '2026-08-03',
        '2026-08-04',
        '2026-08-05',
        '2026-08-06',
        '2026-08-07',
      ]),
    );

    const result = Wages.calculate(
      fortnight(),
      wageBase(Money.brl(137, 55)),
      tally,
    );
    expect(Money.format(result.wages)).toBe('R$ 687,75');
  });

  it('pays nothing for a period with nothing recorded', () => {
    const result = Wages.calculate(
      fortnight(),
      wageBase(Money.brl(137, 55)),
      tallyOf([]),
    );
    expect(Money.isZero(result.gross)).toBe(true);
  });
});

describe('the sick note', () => {
  it('pays the daily wage', () => {
    const result = Wages.calculate(
      fortnight(),
      wageBase(Money.brl(137, 55)),
      tallyOf([Entries.sickNote(WORKER, day('2026-08-03'))]),
    );

    expect(Money.format(result.wages)).toBe('R$ 137,55');
    expect(result.sickNoteDays).toBe(1);
  });

  it('earns no bonus, while a worked day does', () => {
    // Two rules pointing opposite ways at the same day. This is the assertion
    // that keeps them apart.
    const base = wageBase(Money.brl(137, 55), Money.brl(10));

    const sick = Wages.calculate(
      fortnight(),
      base,
      tallyOf([Entries.sickNote(WORKER, day('2026-08-03'))]),
    );
    const worked = Wages.calculate(
      fortnight(),
      base,
      tallyOf([Entries.worked(WORKER, day('2026-08-03'))]),
    );

    expect(Money.format(sick.wages)).toBe(Money.format(worked.wages));
    expect(Money.isZero(sick.bonus)).toBe(true);
    expect(Money.format(worked.bonus)).toBe('R$ 10,00');
  });

  it('counts toward what the wage is paid for, and not toward what is worked', () => {
    const result = Wages.calculate(
      fortnight(),
      wageBase(Money.brl(137, 55)),
      tallyOf([
        Entries.worked(WORKER, day('2026-08-03')),
        Entries.sickNote(WORKER, day('2026-08-04')),
      ]),
    );

    expect(result.paidHalfDays).toBe(4);
    expect(result.workedHalfDays).toBe(2);
  });
});

describe('bonus, allowance and advance', () => {
  it('pays half a bonus for half a day worked', () => {
    const result = Wages.calculate(
      fortnight(),
      wageBase(Money.brl(137, 55), Money.brl(11)),
      tallyOf([Entries.worked(WORKER, day('2026-08-03'), 'HALF')]),
    );

    expect(Money.format(result.bonus)).toBe('R$ 5,50');
  });

  it('adds the allowance flat, whatever the days', () => {
    const base = wageBase(Money.brl(137, 55), Money.brl(10), Money.brl(50));

    const oneDay = Wages.calculate(
      fortnight(),
      base,
      tallyOf(workedOn(['2026-08-03'])),
    );
    const twoDays = Wages.calculate(
      fortnight(),
      base,
      tallyOf(workedOn(['2026-08-03', '2026-08-04'])),
    );

    expect(Money.format(oneDay.allowance)).toBe('R$ 50,00');
    expect(Money.format(twoDays.allowance)).toBe('R$ 50,00');
  });

  it('takes the advance off the gross', () => {
    const result = Wages.calculate(
      fortnight(),
      wageBase(Money.brl(137, 55)),
      tallyOf(workedOn(['2026-08-03', '2026-08-04'])),
      Money.brl(100),
    );

    expect(Money.format(result.gross)).toBe('R$ 275,10');
    expect(Money.format(result.toReceive)).toBe('R$ 175,10');
  });

  it('settles an advance that covers everything to exactly zero', () => {
    const tally = tallyOf(workedOn(['2026-08-03', '2026-08-04']));
    const result = Wages.calculate(
      fortnight(),
      wageBase(Money.brl(137, 55)),
      tally,
      Money.brl(275, 10),
    );

    expect(Money.isZero(result.toReceive)).toBe(true);
  });

  it('shows a debt when the advance was larger than the period', () => {
    const result = Wages.calculate(
      fortnight(),
      wageBase(Money.brl(137, 55)),
      tallyOf(workedOn(['2026-08-03'])),
      Money.brl(200),
    );

    expect(Money.isNegative(result.toReceive)).toBe(true);
    expect(Money.format(result.toReceive)).toBe('-R$ 62,45');
  });
});

describe('what the calculation refuses', () => {
  it('refuses a period nobody opened, because no base was frozen', () => {
    expect(() =>
      Wages.calculate(
        fortnight('NOT_OPENED'),
        wageBase(Money.brl(137, 55)),
        tallyOf([], 'NOT_OPENED'),
      ),
    ).toThrow(
      'O período ainda não foi aberto: não existe base de remuneração congelada para calcular.',
    );
  });

  it('refuses a negative advance', () => {
    expect(() =>
      Wages.calculate(
        fortnight(),
        wageBase(Money.brl(137, 55)),
        tallyOf([]),
        Money.brl(-10),
      ),
    ).toThrow(/adiantamento não pode ser negativo/);
  });

  it('refuses a negative base', () => {
    expect(() => wageBase(Money.brl(-1))).toThrow(DomainError);
    expect(() => wageBase(Money.brl(100), Money.brl(-1))).toThrow(
      /gratificação/,
    );
    expect(() => wageBase(Money.brl(100), Money.brl(1), Money.brl(-1))).toThrow(
      /auxílio/i,
    );
  });
});
