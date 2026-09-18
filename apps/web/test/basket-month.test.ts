import { describe, expect, it } from 'vitest';
import { defaultMonth } from '../src/basket-month.js';
import type { PeriodSummary } from '../src/types.js';

const fortnight = (start: string, end: string): PeriodSummary => ({
  id: start,
  start,
  end,
  formatted: '',
  status: 'OPEN',
});

describe('o mês em que a cesta começa', () => {
  it('é o da quinzena mais recente, em qualquer ordem que ela venha', () => {
    expect(
      defaultMonth([
        fortnight('2026-09-01', '2026-09-15'),
        fortnight('2026-08-16', '2026-08-31'),
      ]),
    ).toBe('2026-09');
  });

  it('fica vazio quando ainda não há quinzena', () => {
    expect(defaultMonth([])).toBe('');
  });
});
