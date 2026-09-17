import { describe, expect, it } from 'vitest';
import { DomainError } from '../src/errors.js';
import * as WorkDates from '../src/work-date.js';

describe('building a day', () => {
  it('accepts ISO text and keeps it', () => {
    expect(WorkDates.workDate('2026-08-30')).toBe('2026-08-30');
  });

  it('builds from parts, counting January as month 1', () => {
    expect(WorkDates.of(2026, 8, 30)).toBe('2026-08-30');
    expect(WorkDates.of(2026, 1, 1)).toBe('2026-01-01');
  });

  it('refuses text that is not a day', () => {
    expect(() => WorkDates.workDate('30/08/2026')).toThrow(DomainError);
    expect(() => WorkDates.workDate('2026-8-3')).toThrow(/AAAA-MM-DD/);
    expect(() => WorkDates.workDate('')).toThrow(DomainError);
    expect(() => WorkDates.workDate('2026-08-30T00:00:00Z')).toThrow(
      DomainError,
    );
  });

  it('refuses a day the calendar does not have', () => {
    expect(() => WorkDates.workDate('2026-02-30')).toThrow(
      'Dia precisa estar entre 1 e 28 para 02/2026; recebido 30.',
    );
    expect(() => WorkDates.workDate('2026-04-31')).toThrow(/entre 1 e 30/);
    expect(() => WorkDates.workDate('2026-13-01')).toThrow(/entre 1 e 12/);
    expect(() => WorkDates.workDate('2026-00-10')).toThrow(/entre 1 e 12/);
    expect(() => WorkDates.of(2026, 8, 0)).toThrow(/entre 1 e 31/);
  });

  it('knows which Februaries have 29 days', () => {
    expect(WorkDates.workDate('2024-02-29')).toBe('2024-02-29');
    expect(WorkDates.workDate('2000-02-29')).toBe('2000-02-29');
    expect(() => WorkDates.workDate('2026-02-29')).toThrow(DomainError);
    expect(() => WorkDates.workDate('1900-02-29')).toThrow(DomainError);
  });
});

describe('a day has no time and no timezone', () => {
  it('is the same text no matter what, so no conversion can shift it', () => {
    // The failure this type exists to prevent: a date built at midnight local
    // time and read back in UTC lands on the previous day. Here the day is the
    // text itself — there is nothing to convert.
    const day = WorkDates.workDate('2026-08-30');
    expect(String(day)).toBe('2026-08-30');
    expect(WorkDates.partsOf(day)).toEqual({ year: 2026, month: 8, day: 30 });
  });
});

describe('ordering', () => {
  it('puts days in chronological order', () => {
    const first = WorkDates.workDate('2026-08-30');
    const second = WorkDates.workDate('2026-09-01');
    expect(WorkDates.compare(first, second)).toBe(-1);
    expect(WorkDates.compare(second, first)).toBe(1);
    expect(WorkDates.compare(first, first)).toBe(0);
    expect(WorkDates.isBefore(first, second)).toBe(true);
    expect(WorkDates.isAfter(second, first)).toBe(true);
  });

  it('orders across a year, where text order and calendar order must agree', () => {
    const days = [
      WorkDates.workDate('2026-01-02'),
      WorkDates.workDate('2025-12-31'),
      WorkDates.workDate('2026-01-10'),
    ];
    expect([...days].sort(WorkDates.compare)).toEqual([
      '2025-12-31',
      '2026-01-02',
      '2026-01-10',
    ]);
  });
});

describe('rendering', () => {
  it('writes what a receipt shows', () => {
    expect(WorkDates.format(WorkDates.workDate('2026-08-30'))).toBe(
      '30/08/2026',
    );
    expect(WorkDates.format(WorkDates.workDate('2026-01-05'))).toBe(
      '05/01/2026',
    );
  });
});

describe('the calendar itself', () => {
  it('counts the days of each month', () => {
    expect(WorkDates.daysInMonth(2026, 1)).toBe(31);
    expect(WorkDates.daysInMonth(2026, 4)).toBe(30);
    expect(WorkDates.daysInMonth(2026, 2)).toBe(28);
    expect(WorkDates.daysInMonth(2024, 2)).toBe(29);
  });

  it('applies the century rule for leap years', () => {
    expect(WorkDates.isLeapYear(2024)).toBe(true);
    expect(WorkDates.isLeapYear(2026)).toBe(false);
    expect(WorkDates.isLeapYear(1900)).toBe(false);
    expect(WorkDates.isLeapYear(2000)).toBe(true);
  });
});

describe('walking the calendar', () => {
  it('moves to the next day', () => {
    expect(WorkDates.nextDay(WorkDates.workDate('2026-08-30'))).toBe(
      '2026-08-31',
    );
  });

  it('rolls over the end of a month, a year and a leap February', () => {
    expect(WorkDates.nextDay(WorkDates.workDate('2026-08-31'))).toBe(
      '2026-09-01',
    );
    expect(WorkDates.nextDay(WorkDates.workDate('2026-12-31'))).toBe(
      '2027-01-01',
    );
    expect(WorkDates.nextDay(WorkDates.workDate('2024-02-28'))).toBe(
      '2024-02-29',
    );
    expect(WorkDates.nextDay(WorkDates.workDate('2026-02-28'))).toBe(
      '2026-03-01',
    );
  });

  it('lists every day of a range, both ends included', () => {
    const days = WorkDates.range(
      WorkDates.workDate('2026-08-30'),
      WorkDates.workDate('2026-09-02'),
    );
    expect(days).toEqual([
      '2026-08-30',
      '2026-08-31',
      '2026-09-01',
      '2026-09-02',
    ]);
  });

  it('lists a single day when both ends are the same', () => {
    const only = WorkDates.workDate('2026-08-30');
    expect(WorkDates.range(only, only)).toEqual(['2026-08-30']);
  });

  it('counts the days of a fortnight', () => {
    expect(
      WorkDates.range(
        WorkDates.workDate('2026-08-01'),
        WorkDates.workDate('2026-08-15'),
      ),
    ).toHaveLength(15);
  });

  it('refuses a range that ends before it begins', () => {
    expect(() =>
      WorkDates.range(
        WorkDates.workDate('2026-08-30'),
        WorkDates.workDate('2026-08-01'),
      ),
    ).toThrow(DomainError);
  });
});

describe('the day before', () => {
  it('crosses the start of a month and of a year', () => {
    expect(WorkDates.previousDay(WorkDates.workDate('2026-09-18'))).toBe(
      '2026-09-17',
    );
    expect(WorkDates.previousDay(WorkDates.workDate('2026-03-01'))).toBe(
      '2026-02-28',
    );
    expect(WorkDates.previousDay(WorkDates.workDate('2028-03-01'))).toBe(
      '2028-02-29',
    );
    expect(WorkDates.previousDay(WorkDates.workDate('2027-01-01'))).toBe(
      '2026-12-31',
    );
  });
});
