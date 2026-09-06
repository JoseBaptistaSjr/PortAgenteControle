import { beforeAll, describe, expect, it } from 'vitest';
import { WorkDates } from '@portagentecontrole/domain';
import { toColumnDate, toWorkDate } from '../src/db/mapping.js';

describe('the day crossing to the database and back', () => {
  it('keeps the day it was', () => {
    const day = WorkDates.workDate('2026-08-30');
    expect(toWorkDate(toColumnDate(day))).toBe('2026-08-30');
  });

  it('writes midnight UTC, which is what a DATE column reads back', () => {
    const stored = toColumnDate(WorkDates.workDate('2026-08-30'));
    expect(stored.toISOString()).toBe('2026-08-30T00:00:00.000Z');
  });

  it('survives every day of a leap year', () => {
    let day = WorkDates.workDate('2024-01-01');
    const last = WorkDates.workDate('2024-12-31');
    let count = 0;
    while (WorkDates.isBefore(day, last)) {
      expect(toWorkDate(toColumnDate(day))).toBe(day);
      day = WorkDates.nextDay(day);
      count += 1;
    }
    expect(count).toBe(365);
  });
});

describe('the timezone that is not there', () => {
  beforeAll(() => {
    // The failure this module exists to prevent: read with local-time
    // accessors, the 30th becomes the 29th west of Greenwich. Kiritimati is
    // UTC+14 and Baker Island is UTC-12 — if anything shifts a day, it shifts
    // under one of these.
    process.env.TZ = 'Pacific/Kiritimati';
  });

  it('does not shift the day fourteen hours east of Greenwich', () => {
    const day = WorkDates.workDate('2026-08-30');
    expect(toWorkDate(toColumnDate(day))).toBe('2026-08-30');
  });

  it('does not shift the day twelve hours west of it either', () => {
    process.env.TZ = 'Etc/GMT+12';
    const day = WorkDates.workDate('2026-08-30');
    expect(toWorkDate(toColumnDate(day))).toBe('2026-08-30');
    expect(toColumnDate(day).toISOString().slice(0, 10)).toBe('2026-08-30');
  });
});
