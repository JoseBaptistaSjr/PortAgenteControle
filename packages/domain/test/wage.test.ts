import { describe, expect, it } from 'vitest';
import * as Advances from '../src/advance.js';
import * as Attendance from '../src/attendance.js';
import { fixedClock } from '../src/clock.js';
import * as Entries from '../src/entry.js';
import { DomainError } from '../src/errors.js';
import { siteId, workerId } from '../src/ids.js';
import * as Money from '../src/money.js';
import * as Periods from '../src/period.js';
import type { PeriodStatus } from '../src/period.js';
import * as WorkDates from '../src/work-date.js';
import { BONUS_PER_DAY, wageBase } from '../src/wage-base.js';
import * as Wages from '../src/wage.js';
import * as Employments from '../src/employment.js';

/** Vinculado desde muito antes de qualquer período daqui. */
const ALWAYS = Employments.hire(
  WorkDates.workDate('2000-01-01'),
  siteId('obra-1'),
);

const SITE = siteId('obra-1');
const WORKER = workerId('func-1');

const day = (text: string) => WorkDates.workDate(text);
const clock = fixedClock(day('2026-08-20'));

const fortnight = (status: PeriodStatus = 'CLOSED') =>
  Periods.sitePeriod(
    Periods.period(day('2026-08-01'), day('2026-08-15'), status),
    SITE,
  );

/** Every workday of the fortnight below — the weekends are not in it. */
const EVERY_WORKDAY = [
  '2026-08-03',
  '2026-08-04',
  '2026-08-05',
  '2026-08-06',
  '2026-08-07',
  '2026-08-10',
  '2026-08-11',
  '2026-08-12',
  '2026-08-13',
  '2026-08-14',
] as const;

/**
 * A closed window covering exactly the days a test is about.
 *
 * Presence is the default now, so a test that wants two paid days asks for a
 * two-day window instead of recording two days inside a fortnight — otherwise
 * the other eight workdays would be paid too, and rightly so.
 */
const windowOf = (start: string, end: string) =>
  Periods.sitePeriod(Periods.period(day(start), day(end), 'CLOSED'), SITE);

const tallyIn = (
  period: ReturnType<typeof windowOf>,
  entries: readonly Entries.DailyEntry[] = [],
) => Attendance.tallyPeriod(period, WORKER, entries, clock, ALWAYS);

const tallyOf = (
  entries: readonly Entries.DailyEntry[],
  status: PeriodStatus = 'CLOSED',
) => Attendance.tallyPeriod(fortnight(status), WORKER, entries, clock, ALWAYS);

describe('daily wage times the days tallied', () => {
  it('pays a whole day and half a day', () => {
    // Monday and Tuesday. The Monday is present by default; only the half
    // Tuesday had to be written down.
    const period = windowOf('2026-08-03', '2026-08-04');
    const tally = tallyIn(period, [Entries.halfDay(WORKER, day('2026-08-04'))]);

    const result = Wages.calculate(wageBase(Money.brl(137, 55)), tally);

    // 1,5 × R$ 137,55 = R$ 206,325 -> sobe para R$ 206,33 (ADR 0002).
    expect(Money.format(result.wages)).toBe('R$ 206,33');
    expect(Money.format(result.gross)).toBe('R$ 206,33');
  });

  it('pays a week of full days exactly, with nothing written down', () => {
    // Monday to Friday, closed, no entries at all. This is the ordinary
    // fortnight: the grid is empty because nothing out of the ordinary
    // happened, and every one of those days is paid.
    const period = windowOf('2026-08-03', '2026-08-07');

    const result = Wages.calculate(
      wageBase(Money.brl(137, 55)),
      tallyIn(period),
    );
    expect(Money.format(result.wages)).toBe('R$ 687,75');
  });

  it('pays nothing for a window with no workday in it', () => {
    // A Saturday and a Sunday. Nothing was expected, so nothing is owed —
    // the one case where an empty grid still pays zero.
    const period = windowOf('2026-08-01', '2026-08-02');

    const result = Wages.calculate(
      wageBase(Money.brl(137, 55)),
      tallyIn(period),
    );
    expect(Money.isZero(result.gross)).toBe(true);
  });
});

describe('the sick note', () => {
  it('pays the daily wage', () => {
    const period = windowOf('2026-08-03', '2026-08-03');
    const result = Wages.calculate(
      wageBase(Money.brl(137, 55)),
      tallyIn(period, [Entries.sickNote(WORKER, day('2026-08-03'))]),
    );

    expect(Money.format(result.wages)).toBe('R$ 137,55');
    expect(result.sickNoteDays).toBe(1);
  });

  it('earns no bonus, while a worked day does', () => {
    // Two rules pointing opposite ways at the same day. This is the assertion
    // that keeps them apart. The rest of the fortnight is worked so that no
    // absence wipes the bonus and hides the difference.
    const base = wageBase(Money.brl(137, 55), Money.brl(10));

    const sick = Wages.calculate(
      base,
      tallyOf([Entries.sickNote(WORKER, day(EVERY_WORKDAY[0] ?? ''))]),
    );
    const worked = Wages.calculate(base, tallyOf([]));

    // Ten days paid either way; nine days of bonus against ten.
    expect(Money.format(sick.wages)).toBe(Money.format(worked.wages));
    expect(Money.format(sick.bonus)).toBe('R$ 90,00');
    expect(Money.format(worked.bonus)).toBe('R$ 100,00');
  });

  it('counts toward what the wage is paid for, and not toward what is worked', () => {
    const period = windowOf('2026-08-03', '2026-08-04');
    const result = Wages.calculate(
      wageBase(Money.brl(137, 55)),
      tallyIn(period, [Entries.sickNote(WORKER, day('2026-08-04'))]),
    );

    expect(result.paidHalfDays).toBe(4);
    expect(result.workedHalfDays).toBe(2);
  });
});

describe('bonus, allowance and advance', () => {
  it('wipes the bonus for half a day, exactly like an absence', () => {
    // Meia diária não é presença menor: é não ter comparecido, e a
    // gratificação premia ter comparecido à quinzena inteira. ADR 0008.
    const result = Wages.calculate(
      wageBase(Money.brl(137, 55), Money.brl(11)),
      tallyOf([Entries.halfDay(WORKER, day(EVERY_WORKDAY[0] ?? ''))]),
    );

    expect(result.bonusForfeited).toBe(true);
    expect(Money.isZero(result.bonus)).toBe(true);
    // E continua pagando a metade da diária daquele dia.
    expect(Money.format(result.wages)).toBe('R$ 1.306,73');
  });

  it('pays no bonus for the half day itself, even when it was excused', () => {
    // Abonada, a meia diária deixa de zerar o período — e continua não
    // gerando gratificação nenhuma para si mesma.
    const result = Wages.calculate(
      wageBase(Money.brl(137, 55), Money.brl(11)),
      tallyOf([Entries.halfDay(WORKER, day(EVERY_WORKDAY[0] ?? ''), true)]),
    );

    expect(result.bonusForfeited).toBe(false);
    // Nove dias inteiros × R$ 11,00. A metade não entra.
    expect(Money.format(result.bonus)).toBe('R$ 99,00');
  });

  it('adds the allowance flat, whatever the days', () => {
    const base = wageBase(Money.brl(137, 55), Money.brl(10), Money.brl(50));

    const one = windowOf('2026-08-03', '2026-08-03');
    const two = windowOf('2026-08-03', '2026-08-04');

    const oneDay = Wages.calculate(base, tallyIn(one));
    const twoDays = Wages.calculate(base, tallyIn(two));

    expect(Money.format(oneDay.allowance)).toBe('R$ 50,00');
    expect(Money.format(twoDays.allowance)).toBe('R$ 50,00');
  });

  it('takes the advance off the gross', () => {
    const period = windowOf('2026-08-03', '2026-08-04');
    const result = Wages.calculate(
      wageBase(Money.brl(137, 55)),
      tallyIn(period),
      Advances.paidInFull(Money.brl(100)),
    );

    expect(Money.format(result.gross)).toBe('R$ 275,10');
    expect(Money.format(result.toReceive)).toBe('R$ 175,10');
  });

  it('settles an advance that covers everything to exactly zero', () => {
    const period = windowOf('2026-08-03', '2026-08-04');
    const result = Wages.calculate(
      wageBase(Money.brl(137, 55)),
      tallyIn(period),
      Advances.paidInFull(Money.brl(275, 10)),
    );

    expect(Money.isZero(result.toReceive)).toBe(true);
  });

  it('shows a debt when the advance was larger than the period', () => {
    const period = windowOf('2026-08-03', '2026-08-03');
    const result = Wages.calculate(
      wageBase(Money.brl(137, 55)),
      tallyIn(period),
      Advances.paidInFull(Money.brl(200)),
    );

    expect(Money.isNegative(result.toReceive)).toBe(true);
    expect(Money.format(result.toReceive)).toBe('-R$ 62,45');
  });
});

describe('an absence and the bonus', () => {
  const base = wageBase(Money.brl(137, 55), Money.brl(10));
  const missedDay = '2026-08-03';
  const oneAbsence = [Entries.absence(WORKER, day(missedDay))];

  it('wipes the bonus of the whole period, not of the day it fell on', () => {
    const full = Wages.calculate(base, tallyOf([]));
    const withOneAbsence = Wages.calculate(base, tallyOf(oneAbsence));

    expect(missedDay).toBe('2026-08-03');
    expect(Money.format(full.bonus)).toBe('R$ 100,00');
    // Nine days worked, and the bonus is gone entirely — not R$ 90,00.
    expect(Money.isZero(withOneAbsence.bonus)).toBe(true);
    expect(withOneAbsence.bonusForfeited).toBe(true);
  });

  it('still pays the wages of every day that was worked', () => {
    const result = Wages.calculate(base, tallyOf(oneAbsence));

    // The bonus is what an absence costs. The daily wage is not.
    expect(Money.format(result.wages)).toBe('R$ 1.237,95');
  });

  it('is not set off by a sick note', () => {
    const result = Wages.calculate(
      base,
      tallyOf([Entries.sickNote(WORKER, day(missedDay))]),
    );

    expect(result.bonusForfeited).toBe(false);
    expect(Money.format(result.bonus)).toBe('R$ 90,00');
  });

  it('is not set off by a weekend nobody worked', () => {
    // Five weekend days sit inside this fortnight. Counting them would wipe
    // every bonus the system ever pays.
    const result = Wages.calculate(base, tallyOf([]));

    expect(result.bonusForfeited).toBe(false);
    expect(Money.format(result.bonus)).toBe('R$ 100,00');
  });

  it('is not set off by a day nobody has looked at yet', () => {
    // An open period mid-flight has days still to come. They are not absences,
    // so the bonus is not lost before the fortnight has even ended.
    const stillRunning = Periods.sitePeriod(
      Periods.period(day('2026-08-17'), day('2026-08-28'), 'OPEN'),
      SITE,
    );
    const tally = Attendance.tallyPeriod(
      stillRunning,
      WORKER,
      [],
      clock,
      ALWAYS,
    );

    const result = Wages.calculate(base, tally);

    expect(tally.pendingDays).toBeGreaterThan(0);
    expect(result.bonusForfeited).toBe(false);
    expect(Money.format(result.bonus)).toBe('R$ 40,00');
  });

  it('tells a wiped bonus apart from a base that never had one', () => {
    // Both pay R$ 0,00 of bonus, and the reason is opposite. The amount alone
    // cannot say which, so the flag does.
    const noBonusInBase = Wages.calculate(
      wageBase(Money.brl(137, 55)),
      tallyOf([]),
    );
    const lostIt = Wages.calculate(base, tallyOf(oneAbsence));

    expect(Money.isZero(noBonusInBase.bonus)).toBe(true);
    expect(noBonusInBase.bonusForfeited).toBe(false);

    expect(Money.isZero(lostIt.bonus)).toBe(true);
    expect(lostIt.bonusForfeited).toBe(true);
  });
});

describe('a gratificação, que é valor único do projeto', () => {
  it('vale o mesmo para todo mundo, e ninguém escolhe quanto é', () => {
    expect(Money.format(BONUS_PER_DAY)).toBe('R$ 30,00');
  });

  it('é lida da cópia congelada, e não da constante', () => {
    // A constante é a origem no momento de congelar; o cálculo lê a cópia.
    // Sem isso, mudar o valor do projeto amanhã reescreveria toda quinzena já
    // fechada — e um recibo assinado tem de continuar somando o que diz.
    const congeladaAntiga = wageBase(Money.brl(137, 55), Money.brl(20));

    const result = Wages.calculate(congeladaAntiga, tallyOf([]));

    // Dez dias × R$ 20,00, o valor daquele período — não × R$ 30,00.
    expect(Money.format(result.bonus)).toBe('R$ 200,00');
  });

  it('paga por dia inteiro trabalhado, e o atestado não é um deles', () => {
    // Isto era consequência acidental da forma da fórmula. Passa a ser regra
    // afirmada: o atestado paga a diária e tira só a gratificação do dia dele
    // — não a da quinzena, que é o que a falta faz.
    const base = wageBase(Money.brl(137, 55), BONUS_PER_DAY);

    const limpa = Wages.calculate(base, tallyOf([]));
    const comAtestado = Wages.calculate(
      base,
      tallyOf([Entries.sickNote(WORKER, day(EVERY_WORKDAY[0] ?? ''))]),
    );

    // A diária é paga nos dois casos, e o total é o mesmo.
    expect(Money.format(comAtestado.wages)).toBe(Money.format(limpa.wages));
    // A gratificação perde um dia, e só um.
    expect(Money.format(limpa.bonus)).toBe('R$ 300,00');
    expect(Money.format(comAtestado.bonus)).toBe('R$ 270,00');
    // E a quinzena não é zerada: atestado não é falta.
    expect(comAtestado.bonusForfeited).toBe(false);
  });
});

describe('a diária ausente, que não é diária zero', () => {
  it('recusa calcular, e diz por quê', () => {
    // Zero seria uma resposta; ausente é uma pergunta. Estimar aqui produziria
    // um recibo assinado sobre um palpite.
    expect(() => Wages.calculate(wageBase(undefined), tallyOf([]))).toThrow(
      /o cálculo não estima/,
    );
  });

  it('não recusa quem está fora do cálculo, onde ausente é o normal', () => {
    // Ninguém ia calcular a remuneração dessa pessoa de qualquer jeito, e é
    // por isso que ela não tem diária no cadastro.
    const result = Wages.calculate(
      wageBase(undefined, Money.brl(0), Money.brl(0), 'FORA_DO_CALCULO'),
      tallyOf([]),
    );

    expect(result.outOfCalculation).toBe(true);
    expect(Money.isZero(result.toReceive)).toBe(true);
  });
});

describe('o adiantamento em parcelas', () => {
  const base = wageBase(Money.brl(137, 55));

  it('desconta só a parcela deste fechamento, e leva o saldo junto', () => {
    const result = Wages.calculate(
      base,
      tallyOf([]),
      Advances.advanceCharge(Money.brl(600), Money.brl(200), Money.brl(200)),
    );

    // Dez dias × R$ 137,55 = R$ 1.375,50, menos os R$ 200,00 desta parcela.
    expect(Money.format(result.gross)).toBe('R$ 1.375,50');
    expect(Money.format(result.advance)).toBe('R$ 200,00');
    expect(Money.format(result.toReceive)).toBe('R$ 1.175,50');
    // E o que ainda falta viaja junto do número, derivado.
    expect(Money.format(result.advanceBalance)).toBe('R$ 200,00');
  });

  it('não desconta nada num fechamento em que ninguém cobrou parcela', () => {
    // A cobrança nunca é automática. Ter dívida não é ter desconto.
    const result = Wages.calculate(
      base,
      tallyOf([]),
      Advances.advanceCharge(Money.brl(600), Money.brl(200)),
    );

    expect(Money.isZero(result.advance)).toBe(true);
    expect(Money.format(result.toReceive)).toBe('R$ 1.375,50');
    // O saldo continua o que era: nada foi cobrado aqui.
    expect(Money.format(result.advanceBalance)).toBe('R$ 400,00');
  });

  it('leva o saldo mesmo para quem está fora do cálculo', () => {
    // A remuneração não é calculada; a dívida continua existindo, e some da
    // tela seria fingir que ela foi paga.
    const result = Wages.calculate(
      wageBase(
        Money.brl(137, 55),
        Money.brl(0),
        Money.brl(0),
        'FORA_DO_CALCULO',
      ),
      tallyOf([]),
      Advances.advanceCharge(Money.brl(600), Money.brl(200)),
    );

    expect(result.outOfCalculation).toBe(true);
    expect(Money.isZero(result.advance)).toBe(true);
    expect(Money.format(result.advanceBalance)).toBe('R$ 400,00');
  });
});

describe('o regime de remuneração', () => {
  const base = (regime: Parameters<typeof wageBase>[3]) =>
    wageBase(Money.brl(137, 55), BONUS_PER_DAY, Money.brl(50), regime);

  it('paga diária e gratificação no regime próprio', () => {
    const result = Wages.calculate(base('PROPRIO'), tallyOf([]));

    expect(Money.format(result.wages)).toBe('R$ 1.375,50');
    expect(Money.format(result.bonus)).toBe('R$ 300,00');
    expect(result.outOfCalculation).toBe(false);
  });

  it('nunca soma a gratificação em sem_gratificacao, nem com o período limpo', () => {
    // "Mesmo com o período limpo" é a parte que importa: não é uma
    // gratificação perdida, é uma que não existe para esta pessoa.
    const result = Wages.calculate(base('SEM_GRATIFICACAO'), tallyOf([]));

    expect(Money.format(result.wages)).toBe('R$ 1.375,50');
    expect(Money.isZero(result.bonus)).toBe(true);
    expect(Money.format(result.allowance)).toBe('R$ 50,00');
  });

  it('distingue "nunca teve gratificação" de "perdeu a gratificação"', () => {
    // As duas mostram R$ 0,00, e a razão é oposta. É para isto que
    // bonusForfeited existe, e o regime devolveu a distinção ao sistema.
    const semGratificacao = Wages.calculate(
      base('SEM_GRATIFICACAO'),
      tallyOf([Entries.absence(WORKER, day('2026-08-03'))]),
    );
    const perdeu = Wages.calculate(
      base('PROPRIO'),
      tallyOf([Entries.absence(WORKER, day('2026-08-03'))]),
    );

    expect(Money.isZero(semGratificacao.bonus)).toBe(true);
    expect(semGratificacao.bonusForfeited).toBe(false);

    expect(Money.isZero(perdeu.bonus)).toBe(true);
    expect(perdeu.bonusForfeited).toBe(true);
  });

  it('não calcula nada em fora_do_calculo, e diz que não calculou', () => {
    const result = Wages.calculate(base('FORA_DO_CALCULO'), tallyOf([]));

    expect(result.outOfCalculation).toBe(true);
    expect(Money.isZero(result.wages)).toBe(true);
    expect(Money.isZero(result.bonus)).toBe(true);
    expect(Money.isZero(result.allowance)).toBe(true);
    expect(Money.isZero(result.toReceive)).toBe(true);
    // E não é "perdeu": ninguém fez a conta.
    expect(result.bonusForfeited).toBe(false);
  });

  it('mantém a presença apurada de quem está fora do cálculo', () => {
    // A presença é registrada; o que não acontece é a remuneração. Zerar a
    // apuração junto seria esquecer a pessoa, que é o que a especificação
    // proíbe em letras miúdas.
    const result = Wages.calculate(
      base('FORA_DO_CALCULO'),
      tallyOf([Entries.sickNote(WORKER, day('2026-08-03'))]),
    );

    expect(result.workedHalfDays).toBe(18);
    expect(result.sickNoteDays).toBe(1);
    expect(result.paidHalfDays).toBe(20);
  });
});

describe('the abono, and exactly how far it goes', () => {
  const base = wageBase(Money.brl(137, 55), Money.brl(10));
  const missedDay = '2026-08-03';

  it('stops the absence from wiping the bonus, which is its whole job', () => {
    const excused = Wages.calculate(
      base,
      tallyOf([Entries.absence(WORKER, day(missedDay), true)]),
    );

    expect(excused.bonusForfeited).toBe(false);
    // Nove dias trabalhados: o dia abonado continua não sendo trabalhado.
    expect(Money.format(excused.bonus)).toBe('R$ 90,00');
  });

  it('changes nothing else at all — the limit, asserted', () => {
    // Abono que faz mais do que impedir a zeragem é a forma óbvia de errar
    // aqui. Este teste existe para que essa forma falhe.
    const excused = Wages.calculate(
      base,
      tallyOf([Entries.absence(WORKER, day(missedDay), true)]),
    );
    const notExcused = Wages.calculate(
      base,
      tallyOf([Entries.absence(WORKER, day(missedDay), false)]),
    );

    // O dia continua sem pagar diária: as duas contas de salário são iguais.
    expect(Money.format(excused.wages)).toBe(Money.format(notExcused.wages));
    expect(excused.workedHalfDays).toBe(notExcused.workedHalfDays);
    expect(excused.paidHalfDays).toBe(notExcused.paidHalfDays);
    expect(Money.format(excused.allowance)).toBe(
      Money.format(notExcused.allowance),
    );
    expect(Money.format(excused.advance)).toBe(
      Money.format(notExcused.advance),
    );

    // A única diferença é a gratificação.
    expect(Money.isZero(notExcused.bonus)).toBe(true);
    expect(Money.format(excused.bonus)).toBe('R$ 90,00');
  });

  it('does not cover an absence somebody did not excuse', () => {
    // Duas faltas, uma abonada: a outra ainda zera. O abono é do dia, e o que
    // ele impede é aquele dia zerar — não o período ficar imune.
    const result = Wages.calculate(
      base,
      tallyOf([
        Entries.absence(WORKER, day('2026-08-03'), true),
        Entries.absence(WORKER, day('2026-08-04'), false),
      ]),
    );

    expect(result.bonusForfeited).toBe(true);
    expect(Money.isZero(result.bonus)).toBe(true);
  });

  it('leaves the fortnight paying its bonus when every absence is excused', () => {
    const result = Wages.calculate(
      base,
      tallyOf([
        Entries.absence(WORKER, day('2026-08-03'), true),
        Entries.absence(WORKER, day('2026-08-04'), true),
      ]),
    );

    expect(result.bonusForfeited).toBe(false);
    // Oito dias trabalhados, e os dois abonados continuam fora da conta.
    expect(Money.format(result.bonus)).toBe('R$ 80,00');
  });
});

describe('an open period', () => {
  it('is priced as a preview, with nobody having to check it first', () => {
    // Enquanto a quinzena está aberta tudo ainda pode mudar, e a conta mostra
    // onde ela está hoje. Quem torna o valor definitivo é o fechamento.
    const result = Wages.calculate(
      wageBase(Money.brl(137, 55)),
      tallyOf([], 'OPEN'),
    );

    expect(Money.format(result.wages)).toBe('R$ 1.375,50');
  });
});

describe('what the calculation refuses', () => {
  it('refuses a negative advance', () => {
    expect(() =>
      Wages.calculate(
        wageBase(Money.brl(137, 55)),
        tallyOf([]),
        Advances.paidInFull(Money.brl(-10)),
      ),
    ).toThrow(/adiantamento não pode ser negativo/);
  });

  it('refuses a negative base', () => {
    expect(() => wageBase(Money.brl(-1))).toThrow(DomainError);
    expect(() => wageBase(Money.brl(100), Money.brl(-1))).toThrow(
      /gratificação/,
    );
    expect(() => wageBase(Money.brl(100), Money.brl(1), Money.brl(-1))).toThrow(
      /auxílio/i,
    );
  });
});

describe('o dia abonado, conforme o regime e o vínculo', () => {
  // Segunda a quarta: três dias úteis. A segunda é feriado, abonado.
  const window = windowOf('2026-08-03', '2026-08-05');
  const DIARIA = Money.brl(150);
  const GRATIFICACAO = Money.brl(30);
  const feriado = [Entries.absence(WORKER, day('2026-08-03'), true)];
  const meiaAbonada = [Entries.halfDay(WORKER, day('2026-08-03'), true)];

  it('regime próprio e com carteira recebe a diária do dia abonado, sem a gratificação dele', () => {
    const base = wageBase(
      DIARIA,
      GRATIFICACAO,
      Money.brl(0),
      'PROPRIO',
      'COM_CARTEIRA',
    );
    const result = Wages.calculate(base, tallyIn(window, feriado));
    // Três diárias pagas, duas trabalhadas: a gratificação é só das duas.
    expect(result.wages).toBe(Money.brl(450));
    expect(result.bonus).toBe(Money.brl(60));
    expect(result.bonusForfeited).toBe(false);
    expect(result.waivedPaidHalfDays).toBe(2);
  });

  it('e a meia diária abonada, para ele, vira a diária inteira', () => {
    const base = wageBase(
      DIARIA,
      GRATIFICACAO,
      Money.brl(0),
      'PROPRIO',
      'COM_CARTEIRA',
    );
    const result = Wages.calculate(base, tallyIn(window, meiaAbonada));
    expect(result.wages).toBe(Money.brl(450));
    expect(result.bonus).toBe(Money.brl(60));
    expect(result.waivedPaidHalfDays).toBe(1);
  });

  it('terceirizado perde o dia, mas não a gratificação da quinzena', () => {
    const base = wageBase(
      DIARIA,
      GRATIFICACAO,
      Money.brl(0),
      'PROPRIO',
      'TERCEIRIZADO',
    );
    const result = Wages.calculate(base, tallyIn(window, feriado));
    expect(result.wages).toBe(Money.brl(300));
    expect(result.bonus).toBe(Money.brl(60));
    expect(result.bonusForfeited).toBe(false);
    expect(result.waivedPaidHalfDays).toBe(0);
  });

  it('sem carteira e diarista também perdem o dia', () => {
    for (const bond of ['SEM_CARTEIRA', 'DIARISTA', 'NAO_INFORMADO'] as const) {
      const base = wageBase(
        DIARIA,
        GRATIFICACAO,
        Money.brl(0),
        'PROPRIO',
        bond,
      );
      expect(Wages.calculate(base, tallyIn(window, feriado)).wages, bond).toBe(
        Money.brl(300),
      );
    }
  });

  it('sem gratificação perde o dia, mesmo com carteira', () => {
    const base = wageBase(
      DIARIA,
      Money.brl(0),
      Money.brl(0),
      'SEM_GRATIFICACAO',
      'COM_CARTEIRA',
    );
    const result = Wages.calculate(base, tallyIn(window, feriado));
    expect(result.wages).toBe(Money.brl(300));
    // E a meia abonada continua sendo meia.
    expect(Wages.calculate(base, tallyIn(window, meiaAbonada)).wages).toBe(
      Money.brl(375),
    );
  });

  it('a falta não abonada continua não pagando para ninguém', () => {
    const base = wageBase(
      DIARIA,
      GRATIFICACAO,
      Money.brl(0),
      'PROPRIO',
      'COM_CARTEIRA',
    );
    const result = Wages.calculate(
      base,
      tallyIn(window, [Entries.absence(WORKER, day('2026-08-03'))]),
    );
    expect(result.wages).toBe(Money.brl(300));
    expect(result.bonusForfeited).toBe(true);
  });
});

describe('o que a conta conta sobre si mesma', () => {
  it('diz quando a diária arredondou meio centavo para cima', () => {
    // 9,5 × R$ 137,55 dá R$ 1.306,725: o meio centavo sobe — ADR 0002. Quem
    // confere à mão chega no R$ 1.306,72 e precisa saber por que o papel diz
    // R$ 1.306,73.
    const half = Wages.calculate(
      wageBase(Money.brl(137, 55), Money.brl(11)),
      tallyOf([Entries.halfDay(WORKER, day(EVERY_WORKDAY[0] ?? ''))]),
    );
    expect(Money.format(half.wages)).toBe('R$ 1.306,73');
    expect(half.roundedHalfCent).toBe(true);

    // Dez dias inteiros: conta exata, nada arredondou.
    const whole = Wages.calculate(
      wageBase(Money.brl(137, 55), Money.brl(11)),
      tallyOf([]),
    );
    expect(whole.roundedHalfCent).toBe(false);
  });

  it('diz o primeiro dia que custou a gratificação, e só quando custou', () => {
    const lost = Wages.calculate(
      wageBase(Money.brl(137, 55), Money.brl(11)),
      tallyOf([
        Entries.absence(WORKER, day(EVERY_WORKDAY[4] ?? '')),
        Entries.halfDay(WORKER, day(EVERY_WORKDAY[2] ?? '')),
      ]),
    );
    expect(lost.forfeitedOn).toEqual({
      day: day('2026-08-05'),
      status: 'HALF_DAY',
    });

    // Sem gratificação no regime, não há o que ter sido perdido.
    const none = Wages.calculate(
      wageBase(
        Money.brl(137, 55),
        Money.brl(11),
        Money.ZERO,
        'SEM_GRATIFICACAO',
      ),
      tallyOf([Entries.absence(WORKER, day(EVERY_WORKDAY[4] ?? ''))]),
    );
    expect(none.forfeitedOn).toBeUndefined();
  });
});
