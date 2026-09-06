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
      SITE,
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
      Periods.period(SITE, day('2026-08-15'), day('2026-08-01'), 'OPEN'),
    ).toThrow(/começa em 15\/08\/2026 e termina em 01\/08\/2026/);
  });

  it('accepts a single day', () => {
    const oneDay = Periods.period(
      SITE,
      day('2026-08-01'),
      day('2026-08-01'),
      'OPEN',
    );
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

describe('checking, which is the act the tally turns on', () => {
  it('starts unchecked, so an empty day means nobody looked', () => {
    const period = Periods.period(
      SITE,
      WorkDates.workDate('2026-08-01'),
      WorkDates.workDate('2026-08-15'),
      'OPEN',
    );

    expect(period.conferred).toBe(false);
  });

  it('refuses a closed period that was never checked', () => {
    // Checking comes before settling, always. A period closed without it
    // would have been settled on a grid nobody read — and under the present-
    // by-default rule, that grid pays.
    expect(() =>
      Periods.period(
        SITE,
        WorkDates.workDate('2026-08-01'),
        WorkDates.workDate('2026-08-15'),
        'CLOSED',
      ),
    ).toThrow(/conferido/);
  });
});
