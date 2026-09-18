import { describe, expect, it } from 'vitest';
import * as Attendance from '../src/attendance.js';
import { fixedClock } from '../src/clock.js';
import * as ClosingReports from '../src/closing-report.js';
import type { ReportPerson, ReportSite } from '../src/closing-report.js';
import * as Employments from '../src/employment.js';
import * as Entries from '../src/entry.js';
import { siteId, workerId } from '../src/ids.js';
import * as Money from '../src/money.js';
import * as Periods from '../src/period.js';
import { wageBase } from '../src/wage-base.js';
import * as WorkDates from '../src/work-date.js';

const day = (text: string) => WorkDates.workDate(text);
const WORKER = workerId('func-1');
const SITE = siteId('obra-1');
const OTHER = siteId('obra-2');

/** 01/09 (terça) a 12/09 (sábado): nove dias úteis. */
const period = Periods.period(day('2026-09-01'), day('2026-09-12'), 'OPEN');
const clock = fixedClock(day('2026-09-30'));

const person = (
  name: string,
  options: {
    readonly entries?: readonly Entries.DailyEntry[];
    readonly history?: Employments.EmploymentHistory;
    readonly base?: ReturnType<typeof wageBase>;
    readonly advanceBalance?: ReturnType<typeof Money.brl>;
    readonly note?: string;
  } = {},
): ReportPerson => {
  const history = options.history ?? Employments.hire(day('2026-01-05'), SITE);
  return {
    name,
    tally: Attendance.tallyPeriod(
      Periods.sitePeriod(period, SITE),
      WORKER,
      options.entries ?? [],
      clock,
      history,
    ),
    base: options.base ?? wageBase(Money.brl(150), Money.brl(30)),
    history,
    advanceBalance: options.advanceBalance ?? Money.brl(0),
    note: options.note ?? '',
  };
};

const site = (people: readonly ReportPerson[]): ReportSite => ({
  siteId: SITE,
  siteName: 'Obra Rua Inventada',
  people,
});

describe('o que o relatório conta', () => {
  it('soma por obra e no geral o que aconteceu na quinzena', () => {
    const report = ClosingReports.closingReport(period, [
      site([
        person('Alfa Fulano', {
          entries: [
            Entries.absence(WORKER, day('2026-09-02')),
            Entries.absence(WORKER, day('2026-09-03'), true),
            Entries.sickNote(WORKER, day('2026-09-04')),
          ],
          note: 'Empréstimo em folha.',
        }),
        person('Bravo Beltrano', {
          entries: [Entries.halfDay(WORKER, day('2026-09-08'))],
        }),
      ]),
    ]);

    const [section] = report.sections;
    expect(section?.totals).toEqual({
      people: 2,
      absentDays: 2,
      waivedDays: 1,
      sickNoteDays: 1,
      partialDays: 1,
      notes: 1,
    });
    expect(report.totals).toEqual(section?.totals);
    // As diárias saem no formato do sistema: meia diária é meia.
    expect(section?.lines[1]?.workedDays).toBe('8,5');
  });
});

describe('o quadro de atenção', () => {
  const reasonsOf = (subject: ReportPerson): readonly string[] =>
    ClosingReports.closingReport(period, [site([subject])]).attention[0]
      ?.reasons ?? [];

  it('aponta a gratificação perdida por falta não abonada', () => {
    expect(
      reasonsOf(
        person('Alfa', {
          entries: [Entries.absence(WORKER, day('2026-09-02'))],
        }),
      ),
    ).toEqual(['GRATIFICACAO_PERDIDA']);
    // Abonada não custa nada, e não vai para o quadro.
    expect(
      reasonsOf(
        person('Alfa', {
          entries: [Entries.absence(WORKER, day('2026-09-02'), true)],
        }),
      ),
    ).toEqual([]);
  });

  it('aponta quem entrou e quem saiu no meio da quinzena', () => {
    expect(
      reasonsOf(
        person('Alfa', { history: Employments.hire(day('2026-09-03'), SITE) }),
      ),
    ).toEqual(['ENTROU_NO_MEIO']);
    expect(
      reasonsOf(
        person('Alfa', {
          history: Employments.dismiss(
            Employments.hire(day('2026-01-05'), SITE),
            day('2026-09-04'),
          ),
        }),
      ),
    ).toEqual(['GRATIFICACAO_PERDIDA', 'SAIU_NO_MEIO']);
  });

  it('aponta quem trocou de obra dentro da quinzena', () => {
    expect(
      reasonsOf(
        person('Alfa', {
          history: Employments.transfer(
            Employments.hire(day('2026-01-05'), SITE),
            OTHER,
            day('2026-09-07'),
          ),
        }),
      ),
    ).toEqual(['TROCOU_DE_OBRA']);
  });

  it('aponta sem diária, fora do cálculo e adiantamento em aberto', () => {
    expect(
      reasonsOf(person('Alfa', { base: wageBase(undefined, Money.brl(30)) })),
    ).toEqual(['SEM_DIARIA']);
    expect(
      reasonsOf(
        person('Alfa', {
          base: wageBase(
            undefined,
            Money.brl(30),
            Money.brl(0),
            'FORA_DO_CALCULO',
          ),
        }),
      ),
    ).toEqual(['FORA_DO_CALCULO']);
    expect(
      reasonsOf(person('Alfa', { advanceBalance: Money.brl(560) })),
    ).toEqual(['ADIANTAMENTO_EM_ABERTO']);
  });

  it('deixa de fora quem não tem nada a olhar, e leva a observação junto', () => {
    const report = ClosingReports.closingReport(period, [
      site([
        person('Alfa Fulano'),
        person('Bravo Beltrano', {
          advanceBalance: Money.brl(100),
          note: 'Acordo até o fim do mês.',
        }),
      ]),
    ]);

    expect(report.attention).toEqual([
      {
        siteName: 'Obra Rua Inventada',
        workerName: 'Bravo Beltrano',
        reasons: ['ADIANTAMENTO_EM_ABERTO'],
        note: 'Acordo até o fim do mês.',
      },
    ]);
  });
});
