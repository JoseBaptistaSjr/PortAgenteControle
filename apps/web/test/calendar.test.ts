import { describe, expect, it } from 'vitest';
import { monthTitle, shiftMonth, weeksOf } from '../src/calendar.js';

describe('o calendário da agenda', () => {
  it('começa no domingo, e os dias de fora do mês ficam vazios', () => {
    // Agosto de 2026 começa num sábado.
    const weeks = weeksOf('2026-08');
    expect(weeks[0]).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      '2026-08-01',
    ]);
    expect(weeks[1]?.[0]).toBe('2026-08-02');
    expect(
      weeks
        .at(-1)
        ?.filter((day) => day !== null)
        .at(-1),
    ).toBe('2026-08-31');
    expect(weeks.every((week) => week.length === 7)).toBe(true);
  });

  it('conta fevereiro de ano bissexto', () => {
    const days = weeksOf('2028-02')
      .flat()
      .filter((day) => day !== null);
    expect(days).toHaveLength(29);
  });

  it('anda de mês em mês, virando o ano', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-08', 0)).toBe('2026-08');
  });

  it('diz o mês por extenso', () => {
    expect(monthTitle('2026-08')).toBe('Agosto de 2026');
    expect(monthTitle('2027-03')).toBe('Março de 2027');
  });
});
