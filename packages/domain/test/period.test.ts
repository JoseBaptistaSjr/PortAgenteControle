import { describe, expect, it } from 'vitest';
import { DomainError } from '../src/errors.js';
import { siteId, workerId } from '../src/ids.js';
import * as Periods from '../src/period.js';
import { site } from '../src/site.js';
import * as WorkDates from '../src/work-date.js';
import { worker } from '../src/worker.js';

const SITE = siteId('obra-1');
const day = (text: string) => WorkDates.workDate(text);

describe('a period', () => {
  it('covers every day from the first to the last', () => {
    const fortnight = Periods.period(
      day('2026-08-01'),
      day('2026-08-15'),
      'OPEN',
    );
    expect(Periods.daysOf(fortnight)).toHaveLength(15);
    expect(Periods.covers(fortnight, day('2026-08-01'))).toBe(true);
    expect(Periods.covers(fortnight, day('2026-08-15'))).toBe(true);
    expect(Periods.covers(fortnight, day('2026-07-31'))).toBe(false);
    expect(Periods.covers(fortnight, day('2026-08-16'))).toBe(false);
  });

  it('refuses to end before it starts', () => {
    expect(() =>
      Periods.period(day('2026-08-15'), day('2026-08-01'), 'OPEN'),
    ).toThrow(/começa em 15\/08\/2026 e termina em 01\/08\/2026/);
  });

  it('accepts a single day', () => {
    const oneDay = Periods.period(day('2026-08-01'), day('2026-08-01'), 'OPEN');
    expect(Periods.daysOf(oneDay)).toHaveLength(1);
  });
});

describe('registration', () => {
  it('keeps a site and a worker with their names trimmed', () => {
    expect(site(SITE, '  Rua Inventada  ').name).toBe('Rua Inventada');
    expect(worker(workerId('func-1'), ' Fulano ', SITE).name).toBe('Fulano');
  });

  it('refuses an empty name or an empty identifier', () => {
    expect(() => site(SITE, '   ')).toThrow(DomainError);
    expect(() => worker(workerId('func-1'), '', SITE)).toThrow(DomainError);
    expect(() => siteId('  ')).toThrow(
      'Identificador de obra não pode ser vazio.',
    );
    expect(() => workerId('')).toThrow(/funcionário/);
  });
});

describe('the period as one site sees it', () => {
  const fortnight = (status: Periods.PeriodStatus) =>
    Periods.period(
      WorkDates.workDate('2026-08-01'),
      WorkDates.workDate('2026-08-15'),
      status,
    );

  it('starts unchecked, so an empty day means nobody looked', () => {
    expect(Periods.sitePeriod(fortnight('OPEN'), SITE).conferred).toBe(false);
  });

  it('lets two sites be in opposite states inside the same fortnight', () => {
    // The ordinary case, not an edge one: the office goes through the sites
    // one at a time, and the dates are the company's.
    const period = fortnight('OPEN');
    const read = Periods.sitePeriod(period, SITE, true);
    const untouched = Periods.sitePeriod(period, siteId('obra-2'));

    expect(read.conferred).toBe(true);
    expect(untouched.conferred).toBe(false);
    expect(read.period).toBe(untouched.period);
  });

  it('refuses a closed period on a site that was never checked', () => {
    // Checking comes before settling, always. A site settled without it would
    // have been paid on a grid nobody read.
    expect(() => Periods.sitePeriod(fortnight('CLOSED'), SITE)).toThrow(
      /conferido/,
    );
  });
});
