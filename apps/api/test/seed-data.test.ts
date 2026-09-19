import { describe, expect, it } from 'vitest';
import {
  Attendance,
  Checkpoints,
  Employments,
  Entries,
  Leaves,
  Movements,
  Periods,
  WorkedDays,
  fixedClock,
  siteId,
  workerId,
} from '@portagentecontrole/domain';
import { WorkDates } from '@portagentecontrole/domain';
import {
  ARRIVES,
  buildSeedData,
  CLOSED_PERIOD,
  LEAVES,
  MOVES,
  TALLIED_UNTIL,
} from '../seed/data.js';

const data = buildSeedData();

/** O vínculo de uma pessoa, do jeito que o seed o gravou. */
const historyOf = (worker: string): Employments.EmploymentHistory =>
  data.employments
    .filter((each) => each.workerId === worker)
    .map((each) => ({
      siteId: siteId(each.siteId),
      start: each.start,
      end: each.end,
    }));

const closedPeriod = data.periods.find((period) => period.status === 'CLOSED');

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
    ),
    workerId(worker.id),
    entries,
    fixedClock(CLOSED_PERIOD.end),
    historyOf(worker.id),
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

  it('has someone who got a raise after the first fortnight closed', () => {
    // A base congelada precisa aparecer na demonstração, senão a regra é só
    // uma frase no README: o cadastro já tem o valor novo, e a quinzena
    // fechada continua com o dela.
    const raised = data.workers.filter((worker) => {
      const closed = data.bases.find(
        (base) =>
          base.workerId === worker.id && base.periodId === closedPeriod?.id,
      );
      return (
        closed?.dailyWageCents !== undefined &&
        worker.dailyWageCents !== undefined &&
        worker.dailyWageCents > closed.dailyWageCents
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
        const subject = Periods.sitePeriod(
          Periods.period(period.start, period.end, period.status),
          siteId(site.id),
        );

        for (const person of data.workers.filter(
          (each) => each.siteId === site.id,
        )) {
          // A quinzena aberta não tem base: a prévia lê o cadastro.
          const base = data.bases.find(
            (each) =>
              each.periodId === period.id && each.workerId === person.id,
          ) ?? { regime: person.regime };
          if (base.regime === 'SEM_GRATIFICACAO') continue;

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

          const history = historyOf(person.id);
          if (!Employments.overlaps(history, subject.period)) continue;
          const tally = Attendance.tallyPeriod(
            subject,
            workerId(person.id),
            entries,
            clock,
            history,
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

describe('o seed só grava o que o sistema alcança pelo próprio caminho', () => {
  // Um estado que o sistema não produz sozinho faz a demonstração — e todo
  // teste que lê a demonstração — concordar com algo que o uso real nunca
  // verá. Já escondeu um defeito uma vez: docs/retrabalhos.md.
  const closed = data.periods.filter((each) => each.status === 'CLOSED');
  const open = data.periods.filter((each) => each.status !== 'CLOSED');

  it('congela base só em quinzena fechada, e para quem tinha vínculo nela', () => {
    // A base nasce no fechamento. Aberta, a quinzena lê o cadastro.
    for (const period of open) {
      expect(data.bases.filter((each) => each.periodId === period.id)).toEqual(
        [],
      );
    }
    for (const period of closed) {
      const frozen = new Set(
        data.bases
          .filter((each) => each.periodId === period.id)
          .map((each) => each.workerId),
      );
      const employed = data.workers.filter((worker) =>
        Employments.overlaps(
          historyOf(worker.id),
          Periods.period(period.start, period.end, period.status),
        ),
      );
      expect([...frozen].sort()).toEqual(
        employed.map((worker) => worker.id).sort(),
      );
    }
  });

  it('dá vínculo a todo mundo, e lança só dentro dele', () => {
    // Ninguém existe sem admissão, e dia fora do vínculo não recebe
    // lançamento: é o que a tela recusa.
    for (const worker of data.workers) {
      expect(historyOf(worker.id).length).toBeGreaterThan(0);
    }
    for (const entry of data.entries) {
      expect(Employments.standingOn(historyOf(entry.workerId), entry.day)).toBe(
        'EMPLOYED',
      );
    }
  });

  it('só deixa o cadastro diferente da base para cima, e só na diária', () => {
    // A base é a cópia do cadastro no dia do fechamento. Depois dele, o que o
    // seed conta é um aumento: diária maior, regime e auxílio iguais. Uma
    // base maior que o cadastro exigiria alguém ter reduzido o salário.
    for (const base of data.bases) {
      const worker = data.workers.find((each) => each.id === base.workerId);
      expect(base.regime).toBe(worker?.regime);
      expect(base.allowanceCents).toBe(worker?.allowanceCents);
      if (base.dailyWageCents === undefined) {
        expect(worker?.dailyWageCents).toBeUndefined();
      } else {
        expect(worker?.dailyWageCents).toBeGreaterThanOrEqual(
          base.dailyWageCents,
        );
      }
    }
  });

  it('lança só dentro das datas, e abona só o que se abona', () => {
    for (const entry of data.entries) {
      const period = data.periods.find((each) => each.id === entry.periodId);
      expect(period).toBeDefined();
      if (period === undefined) continue;
      expect(WorkDates.isBefore(entry.day, period.start)).toBe(false);
      expect(WorkDates.isAfter(entry.day, period.end)).toBe(false);
      if (entry.waived) expect(['ABSENCE', 'HALF_DAY']).toContain(entry.kind);
    }
  });

  it('nunca cobra mais do que foi adiantado', () => {
    for (const advance of data.advances) {
      const charged = data.instalments
        .filter((each) => each.advanceId === advance.id)
        .reduce((sum, each) => sum + each.amountCents, 0);
      expect(charged).toBeLessThanOrEqual(advance.totalCents);
    }
  });
});

describe('o vínculo com datas, na demonstração', () => {
  const period = (status: 'OPEN' | 'CLOSED') => {
    const found = data.periods.find((each) => each.status === status);
    if (found === undefined) throw new Error(`sem quinzena ${status}`);
    return Periods.period(found.start, found.end, found.status);
  };

  it('tem alguém que sai no meio da quinzena fechada', () => {
    const closed = period('CLOSED');
    const somebody = data.workers.filter((worker) => {
      const last = historyOf(worker.id).at(-1)?.end;
      return (
        last !== undefined &&
        !WorkDates.isBefore(last, closed.start) &&
        WorkDates.isBefore(last, closed.end)
      );
    });
    expect(somebody.length).toBeGreaterThan(0);
  });

  it('mostra quem sai perdendo a gratificação, e quem entra mantendo', () => {
    // A regra é assimétrica por decisão do dono do produto (ADR 0015), e a
    // demonstração precisa mostrar os dois lados — num regime que tem
    // gratificação, senão não há o que perder nem o que manter.
    const tallyOf = (id: string, status: 'OPEN' | 'CLOSED') => {
      const person = data.workers.find((each) => each.id === id);
      const found = data.periods.find((each) => each.status === status);
      if (person === undefined || found === undefined) throw new Error('seed');
      expect(person.regime).toBe('PROPRIO');
      const who = workerId(person.id);
      return Attendance.tallyPeriod(
        Periods.sitePeriod(
          Periods.period(found.start, found.end, found.status),
          siteId(person.siteId),
        ),
        who,
        data.entries
          .filter(
            (each) => each.workerId === person.id && each.periodId === found.id,
          )
          .map((each) =>
            each.kind === 'SICK_NOTE'
              ? Entries.sickNote(who, each.day)
              : each.kind === 'ABSENCE'
                ? Entries.absence(who, each.day, each.waived)
                : each.kind === 'HALF_DAY'
                  ? Entries.halfDay(who, each.day, each.waived)
                  : Entries.worked(who, each.day),
          ),
        fixedClock(WorkDates.workDate('2026-08-26')),
        historyOf(person.id),
      );
    };

    const saiu = tallyOf(LEAVES.workerId, 'CLOSED');
    expect(saiu.days.some((each) => each.status === 'AFTER_DEPARTURE')).toBe(
      true,
    );
    expect(saiu.forfeitingDays).toBeGreaterThan(0);

    const entrou = tallyOf(ARRIVES.workerId, 'OPEN');
    expect(entrou.days.some((each) => each.status === 'BEFORE_ADMISSION')).toBe(
      true,
    );
    expect(entrou.forfeitingDays).toBe(0);
  });

  it('tem alguém transferido no meio da quinzena aberta, pago na obra nova', () => {
    const open = period('OPEN');
    const history = historyOf(MOVES.workerId);
    expect(history).toHaveLength(2);
    // Sem dia no meio: transferência não é saída.
    expect(history[0]?.end).toBe(WorkDates.previousDay(MOVES.on));
    expect(Employments.payingSite(history, open)).toBe(MOVES.to);
    expect(
      Employments.presentAt(history, history[0]?.siteId ?? siteId('x'), open),
    ).toBe(true);
  });

  it('tem alguém que entra no meio da quinzena aberta', () => {
    const open = period('OPEN');
    const somebody = data.workers.filter((worker) => {
      const first = historyOf(worker.id)[0]?.start;
      return (
        first !== undefined &&
        WorkDates.isAfter(first, open.start) &&
        !WorkDates.isAfter(first, open.end)
      );
    });
    expect(somebody.length).toBeGreaterThan(0);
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
      expect(site.location).toMatch(/Inventada|Fictícia|Exemplo/);
    }
  });
});

describe('as movimentações temporárias do seed', () => {
  it('são as que o sistema aceitaria pelo próprio caminho', () => {
    expect(data.movements.length).toBeGreaterThan(0);
    for (const each of data.movements) {
      const history = historyOf(each.workerId);
      const others = data.movements
        .filter((other) => other.workerId === each.workerId && other !== each)
        .map((other) => ({
          ...other,
          from: siteId(other.fromSiteId),
          to: siteId(other.toSiteId),
        }));
      // A mesma regra da rota: a origem é o vínculo que diz, e não o seed.
      const accepted = Movements.movement(
        {
          to: siteId(each.toSiteId),
          start: each.start,
          end: each.end,
          reason: each.reason,
          reportedBy: each.reportedBy,
          source: each.source,
        },
        history,
        others,
      );
      expect(accepted.from).toBe(each.fromSiteId);
    }
  });
});

describe('os checkpoints do seed', () => {
  it('são os que o sistema aceitaria, numa obra em que o encarregado informa', () => {
    expect(data.checkpoints.length).toBeGreaterThan(0);
    for (const each of data.checkpoints) {
      // A mesma regra da rota; a situação muda depois, pela própria rota.
      const accepted = Checkpoints.checkpoint(each);
      expect({ ...accepted, status: each.status }).toEqual({
        collectedOn: each.collectedOn,
        kind: each.kind,
        coversFrom: each.coversFrom,
        coversTo: each.coversTo,
        reportedBy: each.reportedBy,
        receivedBy: each.receivedBy,
        summary: each.summary,
        notes: each.notes,
        status: each.status,
      });
      const site = data.sites.find((other) => other.id === each.siteId);
      expect(site?.attendanceControl).toBe('ENCARREGADO_PERIODICO');
    }
  });
});

describe('os afastamentos, férias e sumiços do seed', () => {
  it('são os que o sistema aceitaria, e não alcançam quinzena fechada', () => {
    expect(data.leaves.length).toBeGreaterThan(0);
    const closed = data.periods
      .filter((period) => period.status === 'CLOSED')
      .map((period) => ({ ...period, status: 'CLOSED' as const }));
    for (const each of data.leaves) {
      const others = data.leaves.filter(
        (other) => other.workerId === each.workerId && other !== each,
      );
      // A mesma regra das rotas: vínculo, sobreposição e quinzena fechada.
      const accepted = Leaves.leave(each, historyOf(each.workerId), others);
      expect(accepted.kind).toBe(each.kind);
      expect(() => Leaves.refuseReachingClosed(each, closed)).not.toThrow();
    }
  });
});
