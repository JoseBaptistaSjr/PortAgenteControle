import { describe, expect, it } from 'vitest';
import {
  canRecord,
  nextChoice,
  statusMark,
  statusTitle,
} from '../src/labels.js';
import type { DayTally } from '../src/types.js';

const day = (
  overrides: Partial<DayTally> & Pick<DayTally, 'status'>,
): DayTally => ({
  day: '2026-08-20',
  formatted: '20/08/2026',
  halfDays: 0,
  ...overrides,
});

describe('what a day looks like', () => {
  it('fills a whole day and hollows half of one', () => {
    expect(statusMark(day({ status: 'WORKED', halfDays: 2 }))).toBe('●');
    expect(statusMark(day({ status: 'WORKED', halfDays: 1 }))).toBe('◐');
  });

  it('shows an absence and shows nothing at all for a pending day', () => {
    // A day nobody looked at has to look empty. Drawing anything there would
    // be the screen inventing a fact the tally refused to invent.
    expect(statusMark(day({ status: 'ABSENT' }))).toBe('—');
    expect(statusMark(day({ status: 'WEEKEND' }))).toBe('·');
    expect(statusMark(day({ status: 'PENDING' }))).toBe('');
    expect(statusMark(day({ status: 'SICK_NOTE' }))).toBe('A');
  });

  it('says in words what the mark means', () => {
    expect(statusTitle(day({ status: 'PENDING' }))).toBe(
      '20/08/2026 — Ninguém lançou ainda',
    );
    expect(statusTitle(day({ status: 'WORKED', halfDays: 1 }))).toBe(
      '20/08/2026 — Trabalhou (meia diária)',
    );
    expect(statusTitle(day({ status: 'ABSENT' }))).toBe('20/08/2026 — Falta');
  });
});

describe('what a click means next', () => {
  it('goes whole day, half day, sick note, nothing, and back', () => {
    expect(nextChoice(day({ status: 'PENDING' }))).toBe('FULL');
    expect(nextChoice(day({ status: 'ABSENT' }))).toBe('FULL');
    expect(nextChoice(day({ status: 'WORKED', halfDays: 2 }))).toBe('HALF');
    expect(nextChoice(day({ status: 'WORKED', halfDays: 1 }))).toBe(
      'SICK_NOTE',
    );
    expect(nextChoice(day({ status: 'SICK_NOTE' }))).toBe('NONE');
  });
});

describe('what the screen refuses to let anyone record', () => {
  const today = '2026-08-26';

  it('refuses everything once the period is closed', () => {
    // Um sábado continua lançável: turno de sábado existe em obra.
    expect(canRecord('OPEN', day({ status: 'WEEKEND' }), today)).toBe(true);
    expect(canRecord('CLOSED', day({ status: 'ABSENT' }), today)).toBe(false);
    expect(canRecord('NOT_OPENED', day({ status: 'PENDING' }), today)).toBe(
      false,
    );
  });

  it('refuses a day that has not arrived', () => {
    // The screen must not offer what the tally would not accept: nobody looked
    // at tomorrow, so nobody records it either.
    expect(
      canRecord('OPEN', day({ status: 'PENDING', day: '2026-08-27' }), today),
    ).toBe(false);
  });

  it('accepts today and every day before it', () => {
    expect(
      canRecord('OPEN', day({ status: 'PENDING', day: today }), today),
    ).toBe(true);
    expect(
      canRecord('OPEN', day({ status: 'ABSENT', day: '2026-08-17' }), today),
    ).toBe(true);
  });
});
