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

/** Every workday of the fortnight below — the weekends are not in it. */
const EVERY_WORKDAY = [
  '2026-08-03',
  '2026-08-04',
  '2026-08-05',
  '2026-08-06',
  '2026-08-07',
  '2026-08-10',
  '2026-08-11',
  '2026-08-12',
  '2026-08-13',
  '2026-08-14',
] as const;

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
    // that keeps them apart. The rest of the fortnight is worked so that no
    // absence wipes the bonus and hides the difference.
    const base = wageBase(Money.brl(137, 55), Money.brl(10));
    const [firstDay, ...restOfFortnight] = EVERY_WORKDAY;

    const sick = Wages.calculate(
      fortnight(),
      base,
      tallyOf([
        Entries.sickNote(WORKER, day(firstDay)),
        ...workedOn(restOfFortnight),
      ]),
    );
    const worked = Wages.calculate(
      fortnight(),
      base,
      tallyOf(workedOn(EVERY_WORKDAY)),
    );

    // Ten days paid either way; nine days of bonus against ten.
    expect(Money.format(sick.wages)).toBe(Money.format(worked.wages));
    expect(Money.format(sick.bonus)).toBe('R$ 90,00');
    expect(Money.format(worked.bonus)).toBe('R$ 100,00');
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
    // A half day is worked, not missed: the bonus shrinks by half a day
    // instead of being wiped.
    const [firstDay, ...restOfFortnight] = EVERY_WORKDAY;

    const result = Wages.calculate(
      fortnight(),
      wageBase(Money.brl(137, 55), Money.brl(11)),
      tallyOf([
        Entries.worked(WORKER, day(firstDay), 'HALF'),
        ...workedOn(restOfFortnight),
      ]),
    );

    // 9,5 × R$ 11,00 — meio dia abaixo dos R$ 110,00 da quinzena cheia.
    expect(Money.format(result.bonus)).toBe('R$ 104,50');
    expect(result.bonusForfeited).toBe(false);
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

describe('an absence and the bonus', () => {
  const base = wageBase(Money.brl(137, 55), Money.brl(10));
  const [missedDay, ...restOfFortnight] = EVERY_WORKDAY;

  it('wipes the bonus of the whole period, not of the day it fell on', () => {
    const full = Wages.calculate(
      fortnight(),
      base,
      tallyOf(workedOn(EVERY_WORKDAY)),
    );
    const withOneAbsence = Wages.calculate(
      fortnight(),
      base,
      tallyOf(workedOn(restOfFortnight)),
    );

    expect(missedDay).toBe('2026-08-03');
    expect(Money.format(full.bonus)).toBe('R$ 100,00');
    // Nine days worked, and the bonus is gone entirely — not R$ 90,00.
    expect(Money.isZero(withOneAbsence.bonus)).toBe(true);
    expect(withOneAbsence.bonusForfeited).toBe(true);
  });

  it('still pays the wages of every day that was worked', () => {
    const result = Wages.calculate(
      fortnight(),
      base,
      tallyOf(workedOn(restOfFortnight)),
    );

    // The bonus is what an absence costs. The daily wage is not.
    expect(Money.format(result.wages)).toBe('R$ 1.237,95');
  });

  it('is not set off by a sick note', () => {
    const result = Wages.calculate(
      fortnight(),
      base,
      tallyOf([
        Entries.sickNote(WORKER, day(missedDay)),
        ...workedOn(restOfFortnight),
      ]),
    );

    expect(result.bonusForfeited).toBe(false);
    expect(Money.format(result.bonus)).toBe('R$ 90,00');
  });

  it('is not set off by a weekend nobody worked', () => {
    // Five weekend days sit inside this fortnight. Counting them would wipe
    // every bonus the system ever pays.
    const result = Wages.calculate(
      fortnight(),
      base,
      tallyOf(workedOn(EVERY_WORKDAY)),
    );

    expect(result.bonusForfeited).toBe(false);
    expect(Money.format(result.bonus)).toBe('R$ 100,00');
  });

  it('is not set off by a day nobody has looked at yet', () => {
    // An open period mid-flight has days still to come. They are not absences,
    // so the bonus is not lost before the fortnight has even ended.
    const stillRunning = Periods.period(
      SITE,
      day('2026-08-17'),
      day('2026-08-28'),
      'OPEN',
    );
    const tally = Attendance.tallyPeriod(
      stillRunning,
      WORKER,
      workedOn(['2026-08-17', '2026-08-18', '2026-08-19', '2026-08-20']),
      clock,
    );

    const result = Wages.calculate(stillRunning, base, tally);

    expect(tally.pendingDays).toBeGreaterThan(0);
    expect(result.bonusForfeited).toBe(false);
    expect(Money.format(result.bonus)).toBe('R$ 40,00');
  });

  it('tells a wiped bonus apart from a base that never had one', () => {
    // Both pay R$ 0,00 of bonus, and the reason is opposite. The amount alone
    // cannot say which, so the flag does.
    const noBonusInBase = Wages.calculate(
      fortnight(),
      wageBase(Money.brl(137, 55)),
      tallyOf(workedOn(EVERY_WORKDAY)),
    );
    const lostIt = Wages.calculate(
      fortnight(),
      base,
      tallyOf(workedOn(restOfFortnight)),
    );

    expect(Money.isZero(noBonusInBase.bonus)).toBe(true);
    expect(noBonusInBase.bonusForfeited).toBe(false);

    expect(Money.isZero(lostIt.bonus)).toBe(true);
    expect(lostIt.bonusForfeited).toBe(true);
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
