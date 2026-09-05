import { describe, expect, it } from 'vitest';
import { fixedClock } from '../src/clock.js';
import type { Clock } from '../src/clock.js';
import * as WorkDates from '../src/work-date.js';

describe('a fixed clock', () => {
  it('answers the same day however often it is asked', () => {
    const clock = fixedClock(WorkDates.workDate('2026-08-30'));
    expect(clock.today()).toBe('2026-08-30');
    expect(clock.today()).toBe(clock.today());
  });

  it('lets a test decide what today is', () => {
    // This is the whole point of injecting the clock: a rule that depends on
    // "today" can be tested against a chosen day instead of the day the suite
    // happens to run.
    const closingDay = WorkDates.workDate('2026-08-15');
    const clock: Clock = fixedClock(closingDay);
    const isFortnightClosed = !WorkDates.isBefore(
      clock.today(),
      WorkDates.workDate('2026-08-15'),
    );
    expect(isFortnightClosed).toBe(true);
  });

  it('does not drift when the day is at a month boundary', () => {
    const clock = fixedClock(WorkDates.workDate('2026-12-31'));
    expect(WorkDates.format(clock.today())).toBe('31/12/2026');
  });
});
