import { describe, expect, it } from 'vitest';
import { DomainError } from '../src/errors.js';
import * as WorkedDays from '../src/worked-days.js';

describe('counting wages in halves', () => {
  it('turns what a day is worth into halves', () => {
    expect(WorkedDays.ofAmount('FULL')).toBe(2);
    expect(WorkedDays.ofAmount('HALF')).toBe(1);
  });

  it('refuses a count that is not a whole number of halves', () => {
    // A quarter of a daily wage does not exist. Keeping the count whole is
    // what stops a total from arriving as 9.499999999999998.
    expect(() => WorkedDays.halfDays(1.5)).toThrow(DomainError);
    expect(() => WorkedDays.halfDays(-1)).toThrow(/não negativo/);
  });

  it('adds up without drifting', () => {
    const nine = WorkedDays.sum(
      Array.from({ length: 9 }, () => WorkedDays.ofAmount('FULL')),
    );
    const total = WorkedDays.add(nine, WorkedDays.ofAmount('HALF'));
    expect(WorkedDays.inWages(total)).toBe(9.5);
  });

  it('sums an empty list to nothing', () => {
    expect(WorkedDays.sum([])).toBe(0);
  });

  it('says the quantity the way a tally sheet does', () => {
    expect(WorkedDays.format(WorkedDays.halfDays(19))).toBe('9,5');
    expect(WorkedDays.format(WorkedDays.halfDays(20))).toBe('10');
    expect(WorkedDays.format(WorkedDays.halfDays(1))).toBe('0,5');
    expect(WorkedDays.format(WorkedDays.NONE)).toBe('0');
  });
});
