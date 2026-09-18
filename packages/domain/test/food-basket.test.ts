import { describe, expect, it } from 'vitest';
import * as Attendance from '../src/attendance.js';
import { fixedClock } from '../src/clock.js';
import * as Employments from '../src/employment.js';
import type { EmploymentHistory } from '../src/employment.js';
import * as Entries from '../src/entry.js';
import * as FoodBaskets from '../src/food-basket.js';
import type { BasketPerson } from '../src/food-basket.js';
import { siteId, workerId } from '../src/ids.js';
import * as Periods from '../src/period.js';
import type { Bond } from '../src/worker.js';
import * as WorkDates from '../src/work-date.js';

const day = (text: string) => WorkDates.workDate(text);
const WORKER = workerId('func-1');
const SITE = siteId('obra-1');
const OTHER = siteId('obra-2');
const SEPTEMBER = FoodBaskets.month(2026, 9);
const clock = fixedClock(day('2026-10-05'));

/** As duas quinzenas de setembro, como a empresa fecha. */
const FORTNIGHTS = [
  Periods.period(day('2026-09-01'), day('2026-09-15'), 'CLOSED'),
  Periods.period(day('2026-09-16'), day('2026-09-30'), 'OPEN'),
];

const SITES = [
  { siteId: SITE, siteName: 'Obra Rua Inventada' },
  { siteId: OTHER, siteName: 'Obra Travessa Fictícia' },
];

const person = (
  name: string,
  options: {
    readonly bond?: Bond;
    readonly history?: EmploymentHistory;
    readonly entries?: readonly Entries.DailyEntry[];
  } = {},
): BasketPerson => {
  const history = options.history ?? Employments.hire(day('2026-01-05'), SITE);
  const entries = options.entries ?? [];
  return {
    name,
    bond: options.bond ?? 'COM_CARTEIRA',
    history,
    days: FORTNIGHTS.flatMap(
      (period) =>
        Attendance.tallyPeriod(
          Periods.sitePeriod(period, SITE),
          WORKER,
          entries.filter((entry) => Periods.covers(period, entry.date)),
          clock,
          history,
        ).days,
    ),
  };
};

const reasonsOf = (subject: BasketPerson) => {
  const report = FoodBaskets.basketReport(SEPTEMBER, SITES, [subject]);
  const section = report.sections[0];
  return [...(section?.eligible ?? []), ...(section?.notEligible ?? [])][0]
    ?.reasons;
};

describe('quem recebe a cesta', () => {
  it('com carteira e sem nada registrado no mês: o silêncio não pune', () => {
    expect(reasonsOf(person('Alfa Fulano'))).toEqual([]);
  });

  it('só com carteira é elegível', () => {
    expect(reasonsOf(person('Bravo', { bond: 'TERCEIRIZADO' }))).toEqual([
      'VINCULO',
    ]);
    expect(reasonsOf(person('Charlie', { bond: 'SEM_CARTEIRA' }))).toEqual([
      'VINCULO',
    ]);
  });

  it('falta, meia diária e atestado tiram a cesta, com o dia de cada um', () => {
    const report = FoodBaskets.basketReport(SEPTEMBER, SITES, [
      person('Delta', {
        entries: [
          Entries.absence(WORKER, day('2026-09-02')),
          Entries.halfDay(WORKER, day('2026-09-17')),
          Entries.sickNote(WORKER, day('2026-09-21')),
        ],
      }),
    ]);

    expect(report.sections[0]?.notEligible[0]).toMatchObject({
      reasons: ['FALTA', 'MEIA_DIARIA', 'ATESTADO'],
      absences: [day('2026-09-02')],
      halfDays: [day('2026-09-17')],
      sickNotes: [day('2026-09-21')],
    });
  });

  it('meia diária sozinha já tira: o original não tirava, e aqui tira', () => {
    expect(
      reasonsOf(
        person('Eco', {
          entries: [Entries.halfDay(WORKER, day('2026-09-08'))],
        }),
      ),
    ).toEqual(['MEIA_DIARIA']);
  });

  it('falta e meia diária abonadas não tiram: o feriado não leva a cesta de ninguém', () => {
    expect(
      reasonsOf(
        person('Foxtrote', {
          entries: [
            Entries.absence(WORKER, day('2026-09-07'), true),
            Entries.halfDay(WORKER, day('2026-09-08'), true),
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('o que caiu fora do mês não conta', () => {
    const agosto = Periods.period(
      day('2026-08-17'),
      day('2026-08-31'),
      'CLOSED',
    );
    const history = Employments.hire(day('2026-01-05'), SITE);
    const subject: BasketPerson = {
      ...person('Golfe'),
      days: Attendance.tallyPeriod(
        Periods.sitePeriod(agosto, SITE),
        WORKER,
        [Entries.absence(WORKER, day('2026-08-31'))],
        clock,
        history,
      ).days,
    };
    expect(reasonsOf(subject)).toEqual([]);
  });

  describe('a admissão', () => {
    it('até o dia 10 recebe; depois do dia 10, não', () => {
      expect(
        reasonsOf(
          person('Hotel', {
            history: Employments.hire(day('2026-09-10'), SITE),
          }),
        ),
      ).toEqual([]);
      expect(
        reasonsOf(
          person('India', {
            history: Employments.hire(day('2026-09-11'), SITE),
          }),
        ),
      ).toEqual(['ADMISSAO_RECENTE']);
    });

    it('a readmissão depois do dia 10 é uma admissão nova', () => {
      const history = Employments.readmit(
        Employments.dismiss(
          Employments.hire(day('2025-03-02'), SITE),
          day('2026-08-20'),
        ),
        day('2026-09-14'),
      );
      expect(reasonsOf(person('Julieta', { history }))).toEqual([
        'ADMISSAO_RECENTE',
      ]);
    });

    it('a troca de obra não é admissão', () => {
      const history = Employments.transfer(
        Employments.hire(day('2025-03-02'), SITE),
        OTHER,
        day('2026-09-20'),
      );
      const report = FoodBaskets.basketReport(SEPTEMBER, SITES, [
        person('Kilo', { history }),
      ]);

      // Aparece uma vez só, na obra onde terminou o mês.
      expect(report.sections).toHaveLength(1);
      expect(report.sections[0]?.siteName).toBe('Obra Travessa Fictícia');
      expect(report.sections[0]?.eligible[0]?.workerName).toBe('Kilo');
    });
  });

  describe('a saída', () => {
    it('quem saiu antes do fim do mês aparece, e não recebe', () => {
      const history = Employments.dismiss(
        Employments.hire(day('2025-03-02'), SITE),
        day('2026-09-18'),
      );
      const report = FoodBaskets.basketReport(SEPTEMBER, SITES, [
        person('Lima', { history }),
      ]);
      expect(report.sections[0]?.notEligible[0]).toMatchObject({
        workerName: 'Lima',
        reasons: ['SAIU_NO_MES'],
        departure: day('2026-09-18'),
      });
    });

    it('quem saiu no último dia do mês cumpriu o mês', () => {
      const history = Employments.dismiss(
        Employments.hire(day('2025-03-02'), SITE),
        day('2026-09-30'),
      );
      expect(reasonsOf(person('Mike', { history }))).toEqual([]);
    });

    it('quem saiu antes do mês começar nem entra no relatório', () => {
      const history = Employments.dismiss(
        Employments.hire(day('2025-03-02'), SITE),
        day('2026-08-31'),
      );
      const report = FoodBaskets.basketReport(SEPTEMBER, SITES, [
        person('Novembro', { history }),
      ]);
      expect(report.sections).toEqual([]);
      expect(report.eligible + report.notEligible).toBe(0);
    });
  });

  it('conta elegíveis e não elegíveis, por obra e no total', () => {
    const report = FoodBaskets.basketReport(SEPTEMBER, SITES, [
      person('Oscar'),
      person('Papa', { bond: 'DIARISTA' }),
      person('Quebec', { history: Employments.hire(day('2025-01-06'), OTHER) }),
    ]);
    expect(report.eligible).toBe(2);
    expect(report.notEligible).toBe(1);
    expect(report.sections.map((each) => each.siteName)).toEqual([
      'Obra Rua Inventada',
      'Obra Travessa Fictícia',
    ]);
  });

  it('recusa um mês que não existe', () => {
    expect(() => FoodBaskets.month(2026, 13)).toThrow(/entre 1 e 12/);
  });
});
