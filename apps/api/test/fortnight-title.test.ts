import { describe, expect, it } from 'vitest';
import { Periods, WorkDates } from '@portagentecontrole/domain';
import { fortnightTitle } from '../src/presenter.js';

const of = (start: string, end: string) =>
  Periods.period(WorkDates.workDate(start), WorkDates.workDate(end), 'OPEN');

describe('a quinzena por extenso, no título do painel', () => {
  it('dentro de um mês, diz o mês uma vez', () => {
    expect(fortnightTitle(of('2026-08-16', '2026-08-31'))).toBe(
      '16 a 31 de agosto',
    );
    expect(fortnightTitle(of('2026-09-01', '2026-09-15'))).toBe(
      '1 a 15 de setembro',
    );
  });

  it('quando vira o mês, diz os dois', () => {
    expect(fortnightTitle(of('2026-08-27', '2026-09-11'))).toBe(
      '27 de agosto a 11 de setembro',
    );
  });
});
