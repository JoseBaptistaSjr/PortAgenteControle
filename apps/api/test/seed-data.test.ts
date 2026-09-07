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

const closedPeriod = data.periods.find((period) => period.status === 'CLOSED');

const isConferred = (periodId: string, site: string) =>
  data.conferences.some(
    (each) => each.periodId === periodId && each.siteId === site,
  );

const tallyFor = (workerName: string) => {
  const worker = data.workers.find((each) => each.name === workerName);
  if (worker === undefined) throw new Error(`sem ${workerName} no seed`);
  const period = closedPeriod;
  if (period === undefined) throw new Error('sem quinzena fechada');

  const entries = data.entries
    .filter(
      (entry) => entry.periodId === period.id && entry.workerId === worker.id,
    )
    .map((entry) => {
      const worker = workerId(entry.workerId);
      if (entry.kind === 'SICK_NOTE')
        return Entries.sickNote(worker, entry.day);
      if (entry.kind === 'ABSENCE')
        return Entries.absence(worker, entry.day, entry.waived);
      if (entry.kind === 'HALF_DAY')
        return Entries.halfDay(worker, entry.day, entry.waived);
      return Entries.worked(worker, entry.day);
    });

  return Attendance.tallyPeriod(
    Periods.sitePeriod(
      Periods.period(period.start, period.end, 'CLOSED'),
      siteId(worker.siteId),
      isConferred(period.id, worker.siteId),
    ),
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
    // Uma quinzena sem exceção nenhuma: dez dias úteis, dez presenças, e nem
    // uma linha escrita. É o caso mais comum e o que menos gera dado.
    const tally = tallyFor('Charlie Fulano');
    expect(WorkedDays.format(tally.workedHalfDays)).toBe('10');
    expect(tally.absentDays).toBe(0);
    expect(tally.partialDays).toBe(0);
    expect(tally.weekendDays).toBe(5);
  });
});

describe('what the demo has to show', () => {
  it('has three sites and twenty workers', () => {
    expect(data.sites).toHaveLength(3);
    expect(data.workers).toHaveLength(20);
  });

  it('has one closed fortnight and one open one, for the whole company', () => {
    // Two periods, not two per site: the dates are the company's and every
    // site is tallied inside them.
    expect(data.periods).toHaveLength(2);
    expect(data.periods.map((each) => each.status).sort()).toEqual([
      'CLOSED',
      'OPEN',
    ]);
  });

  it('shows two sites in opposite states inside the same fortnight', () => {
    // The reason the checking is per site, visible on the panel: the closed
    // fortnight is checked everywhere, and the open one on the last site only.
    const open = data.periods.find((each) => each.status === 'OPEN');
    const checked = data.conferences.filter(
      (each) => each.periodId === open?.id,
    );

    expect(checked).toHaveLength(1);
    expect(
      data.conferences.filter((each) => each.periodId === closedPeriod?.id),
    ).toHaveLength(data.sites.length);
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

  it('writes down only the exception, and leaves the ordinary silent', () => {
    // A grade tem dez dias úteis e é preenchida inteira, mas as linhas
    // gravadas são só as exceções. Afirmar a relação, e não um número, é o que
    // mantém este teste dizendo a mesma coisa quando o sorteio andar.
    // Alguém com exceções: sem elas o teste passaria por vacuidade.
    const worker = data.workers.find((each) =>
      data.entries.some(
        (entry) =>
          entry.workerId === each.id && entry.periodId === closedPeriod?.id,
      ),
    );
    expect(worker).toBeDefined();
    const written = data.entries.filter(
      (each) =>
        each.workerId === worker?.id && each.periodId === closedPeriod?.id,
    );
    const tally = tallyFor(worker?.name ?? '');

    const decided =
      tally.absentDays +
      tally.partialDays +
      tally.sickNoteDays +
      tally.fullWorkedDays;
    expect(decided).toBe(10);
    // Dez dias decididos, e só as exceções escritas — cada linha gravada
    // correspondendo a um dia que fugiu do ordinário, e nenhuma a mais.
    expect(written.length).toBeLessThan(decided);

    const byKind = (kind: string) =>
      written.filter((each) => each.kind === kind).length;
    expect(byKind('ABSENCE')).toBe(tally.absentDays);
    expect(byKind('HALF_DAY')).toBe(tally.partialDays);
    expect(byKind('SICK_NOTE')).toBe(tally.sickNoteDays);
  });

  it('records far fewer entries than there are days', () => {
    // The measure of the inversion: presence is derived, so the table holds
    // the exceptions and nothing else.
    const cells =
      data.periods
        .flatMap((period) => WorkDates.range(period.start, period.end))
        .filter((day) => !WorkDates.isWeekend(day)).length *
      data.workers.length;

    // One row per person per workday would be hundreds. The table holds the
    // exceptions, which is a small fraction of that.
    expect(data.entries.length).toBeLessThan(cells / 5);
  });
});

describe('the demonstration shows the bonus rule in all three states', () => {
  // Uma regra cujo efeito não aparece em lugar nenhum da demonstração é uma
  // regra que ninguém vai acreditar que existe. Este teste é o que impede o
  // abono de virar código morto na vitrine.
  const outcomes = () => {
    const clock = fixedClock(WorkDates.workDate('2026-08-26'));
    let clean = 0;
    let savedByWaiver = 0;
    let forfeited = 0;
    let lostToHalfDay = 0;

    for (const period of data.periods) {
      for (const site of data.sites) {
        const conferred = data.conferences.some(
          (each) => each.periodId === period.id && each.siteId === site.id,
        );
        if (!conferred) continue;

        const subject = Periods.sitePeriod(
          Periods.period(period.start, period.end, period.status),
          siteId(site.id),
          true,
        );

        for (const person of data.workers.filter(
          (each) => each.siteId === site.id,
        )) {
          const base = data.bases.find(
            (each) =>
              each.periodId === period.id && each.workerId === person.id,
          );
          if (base === undefined || base.bonusPerDayCents === 0) continue;

          const entries = data.entries
            .filter(
              (each) =>
                each.periodId === period.id && each.workerId === person.id,
            )
            .map((entry) => {
              const id = workerId(entry.workerId);
              if (entry.kind === 'SICK_NOTE')
                return Entries.sickNote(id, entry.day);
              if (entry.kind === 'ABSENCE')
                return Entries.absence(id, entry.day, entry.waived);
              if (entry.kind === 'HALF_DAY')
                return Entries.halfDay(id, entry.day, entry.waived);
              return Entries.worked(id, entry.day);
            });

          const tally = Attendance.tallyPeriod(
            subject,
            workerId(person.id),
            entries,
            clock,
          );

          const wiping = tally.days.filter((each) => each.forfeits);
          if (wiping.some((each) => each.status === 'HALF_DAY')) {
            lostToHalfDay += 1;
          }
          if (wiping.length > 0) forfeited += 1;
          else if (tally.waivedDays > 0) savedByWaiver += 1;
          else clean += 1;
        }
      }
    }

    return { clean, savedByWaiver, forfeited, lostToHalfDay };
  };

  it('has somebody who lost the bonus to an absence', () => {
    expect(outcomes().forfeited).toBeGreaterThan(0);
  });

  it('has somebody who kept it only because the absence was excused', () => {
    // O caso que prova que o abono faz alguma coisa. Sem ele no seed, a regra
    // existiria e a demonstração nunca a mostraria.
    expect(outcomes().savedByWaiver).toBeGreaterThan(0);
  });

  it('has somebody who kept it with nothing to excuse', () => {
    expect(outcomes().clean).toBeGreaterThan(0);
  });

  it('has somebody who lost it to half a day', () => {
    // Meia diária zera o período como a falta, e a demonstração precisa
    // mostrar isso acontecendo — senão a regra existe e ninguém a vê.
    expect(outcomes().lostToHalfDay).toBeGreaterThan(0);
  });
});

describe('os três regimes de remuneração', () => {
  it('aparecem todos, e em todas as obras', () => {
    // Um regime que não aparece é uma regra que a vitrine não mostra. E como
    // as obras são três, um padrão de comprimento múltiplo de três daria a
    // cada obra sempre as mesmas posições — a primeira delas já ficou inteira
    // em PROPRIO por causa disso, antes de alguém medir.
    for (const site of data.sites) {
      const regimes = new Set(
        data.workers
          .filter((worker) => worker.siteId === site.id)
          .map((worker) => worker.regime),
      );

      expect([...regimes].sort()).toEqual([
        'FORA_DO_CALCULO',
        'PROPRIO',
        'SEM_GRATIFICACAO',
      ]);
    }
  });

  it('vão congelados para a base de cada período', () => {
    for (const base of data.bases) {
      const worker = data.workers.find((each) => each.id === base.workerId);
      expect(base.regime).toBe(worker?.regime);
    }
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
