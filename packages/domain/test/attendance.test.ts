import { describe, expect, it } from 'vitest';
import * as Attendance from '../src/attendance.js';
import { fixedClock } from '../src/clock.js';
import * as Entries from '../src/entry.js';
import { DomainError } from '../src/errors.js';
import { siteId, workerId } from '../src/ids.js';
import * as Periods from '../src/period.js';
import type { PeriodStatus } from '../src/period.js';
import * as WorkDates from '../src/work-date.js';
import * as WorkedDays from '../src/worked-days.js';

const SITE = siteId('obra-1');
const WORKER = workerId('func-1');

const day = (text: string) => WorkDates.workDate(text);

const fortnight = (status: PeriodStatus) =>
  Periods.period(SITE, day('2026-08-01'), day('2026-08-15'), status);

const clockOn = (text: string) => fixedClock(day(text));

const statusOn = (tally: Attendance.PeriodTally, text: string) =>
  tally.days.find((each) => each.date === text)?.status;

describe('the day with nothing recorded', () => {
  it('means "nobody looked" while the period was never opened', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('NOT_OPENED'),
      WORKER,
      [],
      clockOn('2026-08-20'),
    );

    expect(tally.pendingDays).toBe(15);
    expect(tally.absentDays).toBe(0);
  });

  it('means "looked and nothing happened" once the period is open', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('OPEN'),
      WORKER,
      [],
      clockOn('2026-08-20'),
    );

    expect(tally.absentDays).toBe(15);
    expect(tally.pendingDays).toBe(0);
  });

  it('is the same absence of data meaning opposite things', () => {
    // The contradiction the whole module exists for, in one assertion: same
    // day, same (empty) entries, same clock — only the period state differs.
    const subject = day('2026-08-10');
    const clock = clockOn('2026-08-20');

    const untouched = Attendance.tallyDay(
      subject,
      undefined,
      fortnight('NOT_OPENED'),
      clock,
    );
    const open = Attendance.tallyDay(
      subject,
      undefined,
      fortnight('OPEN'),
      clock,
    );

    expect(untouched.status).toBe('PENDING');
    expect(open.status).toBe('ABSENT');
  });

  it('never invents an absence for a day that has not arrived', () => {
    // Marking tomorrow as an absence is exactly "produzir falta onde não
    // houve": nobody could have looked at it yet.
    const tally = Attendance.tallyPeriod(
      fortnight('OPEN'),
      WORKER,
      [],
      clockOn('2026-08-10'),
    );

    expect(statusOn(tally, '2026-08-09')).toBe('ABSENT');
    expect(statusOn(tally, '2026-08-10')).toBe('ABSENT');
    expect(statusOn(tally, '2026-08-11')).toBe('PENDING');
    expect(tally.absentDays).toBe(10);
    expect(tally.pendingDays).toBe(5);
  });

  it('counts the day it is today, because today can be looked at', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('OPEN'),
      WORKER,
      [],
      clockOn('2026-08-01'),
    );

    expect(statusOn(tally, '2026-08-01')).toBe('ABSENT');
    expect(tally.absentDays).toBe(1);
  });

  it('is settled once the period is closed, whatever the clock says', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [],
      clockOn('2026-08-05'),
    );

    expect(tally.absentDays).toBe(15);
    expect(tally.pendingDays).toBe(0);
  });
});

describe('what was recorded', () => {
  it('counts a full day as one wage and half a day as half', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [
        Entries.worked(WORKER, day('2026-08-03')),
        Entries.worked(WORKER, day('2026-08-04'), 'HALF'),
      ],
      clockOn('2026-08-20'),
    );

    expect(statusOn(tally, '2026-08-03')).toBe('WORKED');
    expect(WorkedDays.inWages(tally.workedHalfDays)).toBe(1.5);
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('1,5');
  });

  it('adds up to a fortnight with a half in it', () => {
    const worked = [
      '2026-08-03',
      '2026-08-04',
      '2026-08-05',
      '2026-08-06',
      '2026-08-07',
      '2026-08-10',
      '2026-08-11',
      '2026-08-12',
      '2026-08-13',
    ].map((each) => Entries.worked(WORKER, day(each)));

    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [...worked, Entries.worked(WORKER, day('2026-08-14'), 'HALF')],
      clockOn('2026-08-20'),
    );

    expect(WorkedDays.format(tally.workedHalfDays)).toBe('9,5');
    expect(WorkedDays.inWages(tally.workedHalfDays)).toBe(9.5);
  });

  it('keeps a sick note apart from a worked day', () => {
    // It pays the daily wage but earns no bonus. Counting it as worked here
    // would quietly pay the bonus too, three modules away from this decision.
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [Entries.sickNote(WORKER, day('2026-08-03'))],
      clockOn('2026-08-20'),
    );

    expect(statusOn(tally, '2026-08-03')).toBe('SICK_NOTE');
    expect(tally.sickNoteDays).toBe(1);
    expect(tally.workedHalfDays).toBe(0);
  });

  it('reports one line per day of the period, recorded or not', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('OPEN'),
      WORKER,
      [Entries.worked(WORKER, day('2026-08-03'))],
      clockOn('2026-08-20'),
    );

    expect(tally.days).toHaveLength(15);
    expect(tally.days[0]?.date).toBe('2026-08-01');
    expect(tally.days[14]?.date).toBe('2026-08-15');
  });
});

describe('what the tally refuses', () => {
  it('refuses two entries for the same day', () => {
    expect(() =>
      Attendance.tallyPeriod(
        fortnight('OPEN'),
        WORKER,
        [
          Entries.worked(WORKER, day('2026-08-03')),
          Entries.sickNote(WORKER, day('2026-08-03')),
        ],
        clockOn('2026-08-20'),
      ),
    ).toThrow('Há mais de um lançamento para 03/08/2026.');
  });

  it('refuses an entry from outside the period', () => {
    expect(() =>
      Attendance.tallyPeriod(
        fortnight('OPEN'),
        WORKER,
        [Entries.worked(WORKER, day('2026-08-16'))],
        clockOn('2026-08-20'),
      ),
    ).toThrow(/fora do período, que vai de 01\/08\/2026 a 15\/08\/2026/);
  });

  it("refuses another worker's entry", () => {
    expect(() =>
      Attendance.tallyPeriod(
        fortnight('OPEN'),
        WORKER,
        [Entries.worked(workerId('func-2'), day('2026-08-03'))],
        clockOn('2026-08-20'),
      ),
    ).toThrow(DomainError);
  });
});
