import { describe, expect, it } from 'vitest';
import * as Attendance from '../src/attendance.js';
import { fixedClock } from '../src/clock.js';
import * as Employments from '../src/employment.js';
import * as Entries from '../src/entry.js';
import { siteId, workerId } from '../src/ids.js';
import * as Money from '../src/money.js';
import * as Periods from '../src/period.js';
import { wageBase } from '../src/wage-base.js';
import * as Wages from '../src/wage.js';
import * as WorkDates from '../src/work-date.js';
import * as WorkedDays from '../src/worked-days.js';

const day = (text: string) => WorkDates.workDate(text);
const WORKER = workerId('func-1');
const SITE = siteId('obra-1');

/** 01/09 (terça) a 12/09 (sábado): nove dias úteis. */
const fortnight = Periods.sitePeriod(
  Periods.period(day('2026-09-01'), day('2026-09-12'), 'CLOSED'),
  SITE,
);
const clock = fixedClock(day('2026-09-30'));
const base = wageBase(Money.brl(150), Money.brl(30));

const priced = (history: Employments.EmploymentHistory) => {
  const tally = Attendance.tallyPeriod(fortnight, WORKER, [], clock, history);
  return { tally, wage: Wages.calculate(base, tally) };
};

describe('where a person stands on a day', () => {
  const history = Employments.readmit(
    Employments.dismiss(
      Employments.hire(day('2026-09-03'), SITE),
      day('2026-09-08'),
    ),
    day('2026-09-10'),
  );

  it('counts both the day of admission and the day of departure as theirs', () => {
    expect(Employments.standingOn(history, day('2026-09-02'))).toBe('NOT_YET');
    expect(Employments.standingOn(history, day('2026-09-03'))).toBe('EMPLOYED');
    expect(Employments.standingOn(history, day('2026-09-08'))).toBe('EMPLOYED');
    expect(Employments.standingOn(history, day('2026-09-09'))).toBe('LEFT');
    expect(Employments.standingOn(history, day('2026-09-10'))).toBe('EMPLOYED');
  });

  it('knows whether the person belonged at all inside a period', () => {
    const period = Periods.period(day('2026-08-17'), day('2026-08-28'), 'OPEN');
    expect(Employments.overlaps(history, period)).toBe(false);
    expect(Employments.overlaps(history, fortnight.period)).toBe(true);
  });
});

describe('what arriving and leaving partway cost', () => {
  it('pays only the days after arriving, and keeps the bonus', () => {
    // Admitido na segunda, 07/09: seis dias úteis dele, e nenhum antes conta
    // como falta.
    const { tally, wage } = priced(Employments.hire(day('2026-09-07'), SITE));

    expect(tally.outsideDays).toBe(6);
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('5');
    expect(Money.format(wage.wages)).toBe('R$ 750,00');
    expect(wage.bonusForfeited).toBe(false);
    expect(Money.format(wage.bonus)).toBe('R$ 150,00');
  });

  it('pays the days before leaving, and loses the bonus of the fortnight', () => {
    // Saiu na sexta, 04/09: quatro dias úteis pagos, e quem sai no meio não
    // esteve a quinzena inteira — decisão do dono do produto, ADR 0015.
    const { tally, wage } = priced(
      Employments.dismiss(
        Employments.hire(day('2026-01-05'), SITE),
        day('2026-09-04'),
      ),
    );

    expect(WorkedDays.format(tally.workedHalfDays)).toBe('4');
    expect(Money.format(wage.wages)).toBe('R$ 600,00');
    expect(wage.bonusForfeited).toBe(true);
    expect(Money.isZero(wage.bonus)).toBe(true);
  });

  it('keeps the bonus of whoever leaves on the last workday', () => {
    // Sexta, 11/09, é o último dia útil; o sábado depois dela não era esperado.
    const { wage } = priced(
      Employments.dismiss(
        Employments.hire(day('2026-01-05'), SITE),
        day('2026-09-11'),
      ),
    );

    expect(wage.bonusForfeited).toBe(false);
    expect(Money.format(wage.wages)).toBe('R$ 1.350,00');
  });

  it('never pays a day outside the tie, whatever was recorded on it', () => {
    const tally = Attendance.tallyPeriod(
      fortnight,
      WORKER,
      [Entries.sickNote(WORKER, day('2026-09-02'))],
      clock,
      Employments.hire(day('2026-09-07'), SITE),
    );
    expect(tally.sickNoteDays).toBe(0);
    expect(tally.days.find((each) => each.date === '2026-09-02')?.status).toBe(
      'BEFORE_ADMISSION',
    );
  });
});

describe('changing the dates', () => {
  const hired = Employments.hire(day('2026-09-03'), SITE);

  it('refuses a departure before the admission, and a second one', () => {
    expect(() => Employments.dismiss(hired, day('2026-09-02'))).toThrow(
      'A saída (02/09/2026) não pode ser antes da admissão, em 03/09/2026.',
    );
    const left = Employments.dismiss(hired, day('2026-09-08'));
    expect(() => Employments.dismiss(left, day('2026-09-09'))).toThrow(
      'Esta pessoa já saiu em 08/09/2026.',
    );
  });

  it('refuses to readmit whoever is still in, or on the day they left', () => {
    expect(() => Employments.readmit(hired, day('2026-09-20'))).toThrow(
      /está com vínculo aberto desde 03\/09\/2026/,
    );
    const left = Employments.dismiss(hired, day('2026-09-08'));
    expect(() => Employments.readmit(left, day('2026-09-08'))).toThrow(
      'A readmissão precisa ser depois da última saída, em 08/09/2026.',
    );
  });

  it('corrects the last stretch, and only within the one before it', () => {
    const readmitted = Employments.readmit(
      Employments.dismiss(hired, day('2026-09-08')),
      day('2026-09-20'),
    );
    expect(
      Employments.correctLast(readmitted, {
        start: day('2026-09-21'),
        end: undefined,
      })[1],
    ).toEqual({ siteId: 'obra-1', start: '2026-09-21', end: undefined });
    expect(() =>
      Employments.correctLast(readmitted, {
        start: day('2026-09-05'),
        end: undefined,
      }),
    ).toThrow(
      'A admissão precisa ser depois da saída anterior, em 08/09/2026.',
    );
  });

  it('refuses to move a day of a closed fortnight', () => {
    // A quinzena fechada é lida de novo a partir destas datas: mudar quem
    // pertencia num dia dela mudaria o que ela paga.
    const after = Employments.correctLast(hired, {
      start: day('2026-09-05'),
      end: undefined,
    });
    expect(() =>
      Employments.refuseMovingClosedDays(hired, after, [fortnight.period]),
    ).toThrow(
      'A mudança alcança o dia 03/09/2026, do fechamento de 01/09/2026 a 12/09/2026, que está fechado: reabra-o para corrigir.',
    );
    expect(() =>
      Employments.refuseMovingClosedDays(hired, after, []),
    ).not.toThrow();
  });

  it('refuses dates that leave a recorded day outside the tie', () => {
    const after = Employments.dismiss(hired, day('2026-09-08'));
    expect(() =>
      Employments.refuseOrphanEntries(after, [
        day('2026-09-04'),
        day('2026-09-10'),
      ]),
    ).toThrow(
      'Há lançamento em 10/09/2026, fora do vínculo que ficaria: apague o lançamento antes de mudar as datas.',
    );
  });
});

describe('moving to another site', () => {
  const OTHER = siteId('obra-2');
  // Na obra 1 desde janeiro, na obra 2 a partir de segunda, 07/09.
  const moved = Employments.transfer(
    Employments.hire(day('2026-01-05'), SITE),
    OTHER,
    day('2026-09-07'),
  );

  it('ends the stretch the day before, and leaves no day in between', () => {
    expect(moved).toEqual([
      { siteId: 'obra-1', start: '2026-01-05', end: '2026-09-06' },
      { siteId: 'obra-2', start: '2026-09-07', end: undefined },
    ]);
    expect(Employments.siteOn(moved, day('2026-09-04'))).toBe('obra-1');
    expect(Employments.siteOn(moved, day('2026-09-07'))).toBe('obra-2');
  });

  it('costs nothing: a transfer is not a departure', () => {
    // Nenhum dia fica fora do vínculo, então nada zera a gratificação.
    const { tally, wage } = priced(moved);
    expect(tally.outsideDays).toBe(0);
    expect(wage.bonusForfeited).toBe(false);
    expect(Money.format(wage.wages)).toBe('R$ 1.350,00');
  });

  it('is paid once, on the site where the fortnight ended', () => {
    expect(Employments.payingSite(moved, fortnight.period)).toBe('obra-2');
    expect(Employments.presentAt(moved, SITE, fortnight.period)).toBe(true);
    expect(Employments.presentAt(moved, OTHER, fortnight.period)).toBe(true);
  });

  it('shows each site the days that were not its own, without dropping them', () => {
    const onFirst = Attendance.tallyPeriod(fortnight, WORKER, [], clock, moved);
    const friday = onFirst.days.find((each) => each.date === '2026-09-04');
    const monday = onFirst.days.find((each) => each.date === '2026-09-07');
    expect(friday?.elsewhere).toBe(false);
    expect(monday?.elsewhere).toBe(true);
    // O dia em outra obra continua sendo trabalhado: a quinzena é uma só.
    expect(monday?.status).toBe('WORKED');
  });

  it('refuses a move to the same site, too early, or of somebody who left', () => {
    expect(() => Employments.transfer(moved, OTHER, day('2026-09-20'))).toThrow(
      'A pessoa já está nesta obra.',
    );
    expect(() =>
      Employments.transfer(
        Employments.hire(day('2026-09-07'), SITE),
        OTHER,
        day('2026-09-07'),
      ),
    ).toThrow(/precisa ser depois do começo na obra atual, em 07\/09\/2026/);
    expect(() =>
      Employments.transfer(
        Employments.dismiss(
          Employments.hire(day('2026-01-05'), SITE),
          day('2026-09-04'),
        ),
        OTHER,
        day('2026-09-07'),
      ),
    ).toThrow('Só se transfere quem está com vínculo aberto: readmita antes.');
  });

  it('corrects the transfer day on both stretches at once', () => {
    // Corrigir só o começo na obra nova abriria um buraco entre as duas — e
    // buraco é saída, que custa a gratificação.
    expect(
      Employments.correctLast(moved, {
        start: day('2026-09-09'),
        end: undefined,
      }),
    ).toEqual([
      { siteId: 'obra-1', start: '2026-01-05', end: '2026-09-08' },
      { siteId: 'obra-2', start: '2026-09-09', end: undefined },
    ]);
  });

  it('refuses to move a day of a closed fortnight to another site', () => {
    const later = Employments.correctLast(moved, {
      start: day('2026-09-09'),
      end: undefined,
    });
    expect(() =>
      Employments.refuseMovingClosedDays(moved, later, [fortnight.period]),
    ).toThrow(/alcança o dia 07\/09\/2026/);
  });

  it('readmits on the site the person left, unless told otherwise', () => {
    const left = Employments.dismiss(moved, day('2026-09-11'));
    expect(Employments.readmit(left, day('2026-10-01')).at(-1)?.siteId).toBe(
      'obra-2',
    );
    expect(
      Employments.readmit(left, day('2026-10-01'), SITE).at(-1)?.siteId,
    ).toBe('obra-1');
  });
});
