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

/**
 * 01/08/2026 to 15/08/2026: ten workdays, and five weekend days — the 1st,
 * 8th and 15th are Saturdays, the 2nd and 9th Sundays.
 *
 * A closed period is conferred by definition; an open one is not, unless the
 * test says so.
 */
const fortnight = (
  status: PeriodStatus = 'CLOSED',
  conferred = status === 'CLOSED',
) =>
  Periods.sitePeriod(
    Periods.period(day('2026-08-01'), day('2026-08-15'), status),
    SITE,
    conferred,
  );

const clockOn = (text: string) => fixedClock(day(text));

const statusOn = (tally: Attendance.PeriodTally, text: string) =>
  tally.days.find((each) => each.date === text)?.status;

describe('the day with nothing recorded', () => {
  it('means "nobody looked" while the site has not been checked', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('OPEN'),
      WORKER,
      [],
      clockOn('2026-08-20'),
    );

    expect(tally.pendingDays).toBe(10);
    expect(tally.absentDays).toBe(0);
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('0');
    // The other five are the weekends, and they were never anybody's to look at.
    expect(tally.weekendDays).toBe(5);
  });

  it('means "I looked, and the ordinary happened" once the site is checked', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [],
      clockOn('2026-08-20'),
    );

    // Ten workdays, all present. Nobody wrote anything down because there was
    // nothing out of the ordinary to write.
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('10');
    expect(tally.absentDays).toBe(0);
    expect(tally.pendingDays).toBe(0);
    expect(tally.weekendDays).toBe(5);
  });

  it('is the same absence of data meaning opposite things', () => {
    // The contradiction the whole module exists for, in one assertion: same
    // day, same (empty) entries, same clock — only the checking differs.
    const subject = day('2026-08-10');
    const clock = clockOn('2026-08-20');

    const unchecked = Attendance.tallyDay(
      subject,
      undefined,
      fortnight('OPEN'),
      clock,
    );
    const checked = Attendance.tallyDay(
      subject,
      undefined,
      fortnight('OPEN', true),
      clock,
    );

    expect(unchecked.status).toBe('PENDING');
    expect(checked.status).toBe('WORKED');
  });

  it('decides nothing about a day that has not arrived, checked or not', () => {
    // Nobody looks at tomorrow. Reading it as presence would pay days that
    // have not happened, which is the mirror of inventing an absence.
    const tally = Attendance.tallyPeriod(
      fortnight('OPEN', true),
      WORKER,
      [],
      clockOn('2026-08-10'),
    );

    expect(statusOn(tally, '2026-08-07')).toBe('WORKED');
    expect(statusOn(tally, '2026-08-10')).toBe('WORKED');
    expect(statusOn(tally, '2026-08-11')).toBe('PENDING');
    // Six workdays up to and including today; four still ahead.
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('6');
    expect(tally.pendingDays).toBe(4);
  });

  it('counts the day it is today, because today can be looked at', () => {
    // The 3rd is the first workday of this fortnight; the 1st and 2nd are the
    // weekend it opens on.
    const tally = Attendance.tallyPeriod(
      fortnight('OPEN', true),
      WORKER,
      [],
      clockOn('2026-08-03'),
    );

    expect(statusOn(tally, '2026-08-03')).toBe('WORKED');
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('1');
  });

  it('expects nothing on a Saturday or a Sunday', () => {
    // Nobody works the weekend by default, so an empty one is neither an
    // absence nor a paid day.
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [],
      clockOn('2026-08-20'),
    );

    expect(statusOn(tally, '2026-08-01')).toBe('WEEKEND');
    expect(statusOn(tally, '2026-08-02')).toBe('WEEKEND');
    expect(statusOn(tally, '2026-08-03')).toBe('WORKED');
  });

  it('still counts a Saturday that was actually worked', () => {
    // A Saturday shift is a real thing on a building site: the entry decides,
    // and the weekend default only fills in where nothing was recorded.
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [Entries.worked(WORKER, day('2026-08-08'))],
      clockOn('2026-08-20'),
    );

    expect(statusOn(tally, '2026-08-08')).toBe('WORKED');
    expect(tally.weekendDays).toBe(4);
    // The ten workdays, plus the Saturday somebody put in.
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('11');
  });
});

describe('the absence, which is recorded and never inferred', () => {
  it('comes from an entry, and only from an entry', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [Entries.absence(WORKER, day('2026-08-05'))],
      clockOn('2026-08-20'),
    );

    expect(statusOn(tally, '2026-08-05')).toBe('ABSENT');
    expect(tally.absentDays).toBe(1);
    // The other nine workdays are still present.
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('9');
  });

  it('is never produced by a checked period nobody wrote in', () => {
    // The regression this whole change exists to prevent: an absence costs the
    // bonus of the entire fortnight, so it may not be produced by silence.
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [],
      clockOn('2026-08-20'),
    );

    expect(tally.absentDays).toBe(0);
  });

  it('is never produced by a weekend, nor by a day still ahead', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('OPEN', true),
      WORKER,
      [],
      clockOn('2026-08-05'),
    );

    expect(tally.absentDays).toBe(0);
    expect(tally.weekendDays).toBe(5);
  });
});

describe('the abono, on the grid', () => {
  it('is a mark on the absence, not a status of its own', () => {
    // Uma falta abonada continua sendo falta, e continua parecendo uma. O que
    // muda não é o dia — é o que ele custa, três módulos adiante.
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [Entries.absence(WORKER, day('2026-08-05'), true)],
      clockOn('2026-08-20'),
    );

    expect(statusOn(tally, '2026-08-05')).toBe('ABSENT');
    expect(tally.absentDays).toBe(1);
    expect(tally.waivedDays).toBe(1);
    // E continua sem render diária nenhuma.
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('9');
  });

  it('counts the excused apart from the rest', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [
        Entries.absence(WORKER, day('2026-08-05'), true),
        Entries.absence(WORKER, day('2026-08-06'), false),
      ],
      clockOn('2026-08-20'),
    );

    expect(tally.absentDays).toBe(2);
    expect(tally.waivedDays).toBe(1);
  });

  it('marks nothing else as excused', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [Entries.sickNote(WORKER, day('2026-08-03'))],
      clockOn('2026-08-20'),
    );

    expect(tally.waivedDays).toBe(0);
    expect(tally.days.every((each) => !each.waived)).toBe(true);
  });
});

describe('what was recorded', () => {
  it('counts half a day as half, and the rest of the fortnight as whole', () => {
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [Entries.halfDay(WORKER, day('2026-08-04'))],
      clockOn('2026-08-20'),
    );

    // É status próprio, e não um dia trabalhado menor: paga metade e zera a
    // gratificação do período, como a falta.
    expect(statusOn(tally, '2026-08-04')).toBe('HALF_DAY');
    expect(tally.partialDays).toBe(1);
    expect(tally.forfeitingDays).toBe(1);
    // Nine whole days plus one half.
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('9,5');
    expect(WorkedDays.inWages(tally.workedHalfDays)).toBe(9.5);
    // E só os nove inteiros geram gratificação.
    expect(tally.fullWorkedDays).toBe(9);
  });

  it('does not let half a Saturday cost anybody the fortnight', () => {
    // Nada era esperado no sábado, então quem trabalhou metade dele trabalhou
    // a mais, não a menos.
    const tally = Attendance.tallyPeriod(
      fortnight('CLOSED'),
      WORKER,
      [Entries.halfDay(WORKER, day('2026-08-08'))],
      clockOn('2026-08-20'),
    );

    expect(statusOn(tally, '2026-08-08')).toBe('HALF_DAY');
    expect(tally.forfeitingDays).toBe(0);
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
    // The sick note is not a worked day, so the fortnight is one day shorter.
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('9');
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
    ).toThrow(DomainError);
  });

  it('refuses an entry from another worker', () => {
    expect(() =>
      Attendance.tallyPeriod(
        fortnight('OPEN'),
        WORKER,
        [Entries.worked(workerId('func-2'), day('2026-08-03'))],
        clockOn('2026-08-20'),
      ),
    ).toThrow(/de outro funcionário/);
  });

  it('refuses an entry outside the period', () => {
    expect(() =>
      Attendance.tallyPeriod(
        fortnight('OPEN'),
        WORKER,
        [Entries.worked(WORKER, day('2026-07-30'))],
        clockOn('2026-08-20'),
      ),
    ).toThrow(/fora do período/);
  });
});
