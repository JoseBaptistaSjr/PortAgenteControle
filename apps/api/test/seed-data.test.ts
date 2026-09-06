import { describe, expect, it } from 'vitest';
import {
  Attendance,
  Entries,
  Periods,
  WorkedDays,
  fixedClock,
  siteId,
  workerId,
} from '@portagentecontrole/domain';
import { WorkDates } from '@portagentecontrole/domain';
import { buildSeedData, CLOSED_PERIOD, TALLIED_UNTIL } from '../seed/data.js';

const data = buildSeedData();

const closedPeriodOf = (site: string) =>
  data.periods.find(
    (period) => period.siteId === site && period.status === 'CLOSED',
  );

const tallyFor = (workerName: string) => {
  const worker = data.workers.find((each) => each.name === workerName);
  if (worker === undefined) throw new Error(`sem ${workerName} no seed`);
  const period = closedPeriodOf(worker.siteId);
  if (period === undefined) throw new Error('sem quinzena fechada');

  const entries = data.entries
    .filter(
      (entry) => entry.periodId === period.id && entry.workerId === worker.id,
    )
    .map((entry) =>
      entry.kind === 'SICK_NOTE'
        ? Entries.sickNote(workerId(entry.workerId), entry.day)
        : Entries.worked(
            workerId(entry.workerId),
            entry.day,
            entry.amount ?? 'FULL',
          ),
    );

  return Attendance.tallyPeriod(
    Periods.period(siteId(period.siteId), period.start, period.end, 'CLOSED'),
    workerId(worker.id),
    entries,
    fixedClock(CLOSED_PERIOD.end),
  );
};

describe('the same command builds the same database', () => {
  it('produces byte-for-byte the same data on every run', () => {
    // Without this, nothing below could be asserted: a demo that changes every
    // day cannot be tested, and a screenshot of it would go stale silently.
    expect(JSON.stringify(buildSeedData())).toBe(JSON.stringify(data));
  });

  it('says exactly what someone worked, and keeps saying it tomorrow', () => {
    const tally = tallyFor('Charlie Fulano');
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('9,5');
    expect(tally.sickNoteDays).toBe(1);
    // Two absences, and two Sundays that are not absences. Before the weekend
    // was modelled, the Sundays were counted here too and this said four.
    expect(tally.absentDays).toBe(2);
    expect(tally.weekendDays).toBe(2);
  });
});

describe('what the demo has to show', () => {
  it('has three sites and twenty workers', () => {
    expect(data.sites).toHaveLength(3);
    expect(data.workers).toHaveLength(20);
  });

  it('gives every site a closed fortnight and an open one', () => {
    for (const site of data.sites) {
      const periods = data.periods.filter((each) => each.siteId === site.id);
      expect(periods.map((each) => each.status).sort()).toEqual([
        'CLOSED',
        'OPEN',
      ]);
    }
  });

  it('stops tallying the open fortnight partway, leaving days pending', () => {
    // The open period exists to show the rule: past this day nobody looked.
    const openEntries = data.entries.filter((entry) =>
      entry.periodId.endsWith('quinzena-2'),
    );
    expect(openEntries.length).toBeGreaterThan(0);
    for (const entry of openEntries) {
      expect(WorkDates.isAfter(entry.day, TALLIED_UNTIL)).toBe(false);
    }
  });

  it('has someone who got a raise between the fortnights', () => {
    // The frozen base has to be visible in the demo, otherwise the rule is
    // only a sentence in the README.
    const raised = data.workers.filter((worker) => {
      const closed = data.bases.find(
        (base) =>
          base.workerId === worker.id && base.periodId.endsWith('quinzena-1'),
      );
      const open = data.bases.find(
        (base) =>
          base.workerId === worker.id && base.periodId.endsWith('quinzena-2'),
      );
      return (
        closed !== undefined &&
        open !== undefined &&
        open.dailyWageCents !== closed.dailyWageCents
      );
    });

    expect(raised.length).toBeGreaterThan(0);
  });

  it('records nothing on a Sunday', () => {
    for (const entry of data.entries) {
      const { year, month, day } = WorkDates.partsOf(entry.day);
      expect(new Date(Date.UTC(year, month - 1, day)).getUTCDay()).not.toBe(0);
    }
  });

  it('leaves days with nothing recorded, which is not a gap but an absence', () => {
    const tally = tallyFor('Alfa Fulano');
    expect(tally.absentDays).toBeGreaterThan(0);
  });
});

describe('the names are invented, and look it', () => {
  it('calls people what a placeholder is called', () => {
    for (const worker of data.workers) {
      expect(worker.name).toMatch(/ (Fulano|Beltrano|Sicrano)$/);
    }
  });

  it('puts the sites on streets that do not exist', () => {
    for (const site of data.sites) {
      expect(site.name).toMatch(/Inventada|Fictícia|Exemplo/);
    }
  });
});
