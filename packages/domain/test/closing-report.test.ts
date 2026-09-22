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
    workerId: workerId(`id-${name}`),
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
      // 6 dias de Alfa e 8,5 de Bravo, em meias: 12 + 17.
      workedHalfDays: 29,
      absentDays: 2,
      waivedDays: 1,
      sickNoteDays: 1,
      partialDays: 1,
      notes: 1,
      advanceBalance: Money.ZERO,
    });
    expect(report.totals).toEqual(section?.totals);
    // As diárias saem no formato do sistema: meia diária é meia.
    expect(section?.lines[1]?.workedDays).toBe('8,5');
    expect(section?.lines[0]?.workedDays).toBe('6');
  });
});

describe('a presença da obra dia a dia', () => {
  // 01 a 12/09: o relógio está em 30/09, então nenhum dia está por vir.
  const report = ClosingReports.closingReport(period, [
    site([
      person('Alfa Fulano', {
        entries: [Entries.absence(WORKER, day('2026-09-02'))],
      }),
      person('Bravo Beltrano', {
        entries: [Entries.halfDay(WORKER, day('2026-09-02'))],
      }),
    ]),
  ]);
  const daily = report.sections[0]?.daily ?? [];

  it('tem um dia para cada dia da quinzena', () => {
    expect(daily).toHaveLength(12);
    expect(daily[0]?.day).toEqual(day('2026-09-01'));
  });

  it('soma as diárias do dia, em meias', () => {
    // 01/09: dois dias inteiros. 02/09: a falta e a meia diária.
    expect(daily[0]?.workedHalfDays).toBe(4);
    expect(daily[1]?.workedHalfDays).toBe(1);
  });

  it('marca o fim de semana, e nada está por vir depois do relógio', () => {
    // 05/09 é sábado.
    expect(daily[4]).toMatchObject({ weekend: true, workedHalfDays: 0 });
    expect(daily.some((each) => each.pending)).toBe(false);
  });

  it('o dia por vir para todo mundo vem marcado', () => {
    const early = ClosingReports.closingReport(period, [
      site([
        {
          ...person('Alfa Fulano'),
          tally: Attendance.tallyPeriod(
            Periods.sitePeriod(period, SITE),
            WORKER,
            [],
            fixedClock(day('2026-09-08')),
            Employments.hire(day('2026-01-05'), SITE),
          ),
        },
      ]),
    ]);
    const days = early.sections[0]?.daily ?? [];
    expect(days[7]).toMatchObject({ pending: false, workedHalfDays: 2 });
    expect(days[8]).toMatchObject({ pending: true, workedHalfDays: 0 });
  });

  it('e continua por vir quando alguém já saiu antes dele', () => {
    // O dia ainda não chegou é o mesmo para todos: quem saiu no dia 03 tem os
    // dias seguintes fora do vínculo, e não deixa o dia 09 parecer apurado.
    const clock8 = fixedClock(day('2026-09-08'));
    const left = Employments.dismiss(
      Employments.hire(day('2026-01-05'), SITE),
      day('2026-09-03'),
    );
    const tallyWith = (history: Employments.EmploymentHistory) =>
      Attendance.tallyPeriod(
        Periods.sitePeriod(period, SITE),
        WORKER,
        [],
        clock8,
        history,
      );
    const mixed = ClosingReports.closingReport(period, [
      site([
        {
          ...person('Alfa Fulano'),
          tally: tallyWith(Employments.hire(day('2026-01-05'), SITE)),
        },
        { ...person('Bravo Beltrano'), tally: tallyWith(left) },
      ]),
    ]);
    expect(mixed.sections[0]?.daily[8]?.pending).toBe(true);
  });
});

describe('o dia que custou a gratificação', () => {
  it('é o primeiro que zerou, e diz o que foi', () => {
    const report = ClosingReports.closingReport(period, [
      site([
        person('Alfa Fulano', {
          entries: [
            Entries.halfDay(WORKER, day('2026-09-04')),
            Entries.absence(WORKER, day('2026-09-08')),
          ],
        }),
        person('Bravo Beltrano', {
          // Abonada não custa: não há dia a apontar.
          entries: [Entries.absence(WORKER, day('2026-09-02'), true)],
        }),
      ]),
    ]);
    const [alfa, bravo] = report.sections[0]?.lines ?? [];
    expect(alfa?.forfeitedOn).toEqual({
      day: day('2026-09-04'),
      status: 'HALF_DAY',
    });
    expect(bravo?.forfeitedOn).toBeUndefined();
  });
});

describe('quem trocou de obra dentro da quinzena', () => {
  // Cada obra apura a quinzena inteira da pessoa, com os dias da outra obra
  // marcados. O relatório somava os dois lados, e a mesma falta e as mesmas
  // diárias apareciam nas duas obras — e duas vezes no total da empresa.
  const history = Employments.transfer(
    Employments.hire(day('2026-01-05'), SITE),
    OTHER,
    day('2026-09-07'),
  );
  const entries = [Entries.absence(WORKER, day('2026-09-02'))];
  const at = (where: typeof SITE): ReportPerson => ({
    ...person('Alfa Fulano', { history, entries }),
    tally: Attendance.tallyPeriod(
      Periods.sitePeriod(period, where),
      WORKER,
      entries,
      clock,
      history,
    ),
  });
  const report = ClosingReports.closingReport(period, [
    { siteId: SITE, siteName: 'Obra Rua Inventada', people: [at(SITE)] },
    { siteId: OTHER, siteName: 'Obra Travessa Fictícia', people: [at(OTHER)] },
  ]);

  it('cada obra conta só os dias que foram dela', () => {
    // 01 a 04/09 na primeira, com a falta do dia 02; 07 a 11/09 na segunda.
    expect(report.sections[0]?.lines[0]).toMatchObject({
      workedDays: '3',
      absentDays: 1,
    });
    expect(report.sections[1]?.lines[0]).toMatchObject({
      workedDays: '5',
      absentDays: 0,
    });
  });

  it('e a empresa conta a pessoa e a falta uma vez só', () => {
    expect(report.totals).toMatchObject({ people: 1, absentDays: 1 });
  });

  it('e o saldo do adiantamento também, que vem igual nas duas obras', () => {
    const owing = (where: typeof SITE): ReportPerson => ({
      ...at(where),
      advanceBalance: Money.brl(300),
    });
    const withAdvance = ClosingReports.closingReport(period, [
      { siteId: SITE, siteName: 'Obra Rua Inventada', people: [owing(SITE)] },
      {
        siteId: OTHER,
        siteName: 'Obra Travessa Fictícia',
        people: [owing(OTHER)],
      },
    ]);
    // Cada obra mostra o saldo de quem está nela; a empresa, uma vez.
    expect(withAdvance.sections[0]?.totals.advanceBalance).toBe(Money.brl(300));
    expect(withAdvance.totals.advanceBalance).toBe(Money.brl(300));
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
        workerId: workerId('id-Bravo Beltrano'),
        siteName: 'Obra Rua Inventada',
        workerName: 'Bravo Beltrano',
        reasons: ['ADIANTAMENTO_EM_ABERTO'],
        note: 'Acordo até o fim do mês.',
      },
    ]);
  });
});
