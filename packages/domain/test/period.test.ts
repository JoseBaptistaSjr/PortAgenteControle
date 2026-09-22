import { describe, expect, it } from 'vitest';
import { DomainError } from '../src/errors.js';
import { siteId, workerId } from '../src/ids.js';
import * as Periods from '../src/period.js';
import * as WorkDates from '../src/work-date.js';
import { worker } from '../src/worker.js';

const SITE = siteId('obra-1');
const day = (text: string) => WorkDates.workDate(text);

describe('a period', () => {
  it('covers every day from the first to the last', () => {
    const fortnight = Periods.period(
      day('2026-08-01'),
      day('2026-08-15'),
      'OPEN',
    );
    expect(Periods.daysOf(fortnight)).toHaveLength(15);
    expect(Periods.covers(fortnight, day('2026-08-01'))).toBe(true);
    expect(Periods.covers(fortnight, day('2026-08-15'))).toBe(true);
    expect(Periods.covers(fortnight, day('2026-07-31'))).toBe(false);
    expect(Periods.covers(fortnight, day('2026-08-16'))).toBe(false);
  });

  it('refuses to end before it starts', () => {
    expect(() =>
      Periods.period(day('2026-08-15'), day('2026-08-01'), 'OPEN'),
    ).toThrow(/começa em 15\/08\/2026 e termina em 01\/08\/2026/);
  });

  it('accepts a single day', () => {
    const oneDay = Periods.period(day('2026-08-01'), day('2026-08-01'), 'OPEN');
    expect(Periods.daysOf(oneDay)).toHaveLength(1);
  });
});

describe('registration', () => {
  it('keeps a worker with the name trimmed', () => {
    expect(worker(workerId('func-1'), ' Fulano ', SITE).name).toBe('Fulano');
  });

  it('refuses an empty name or an empty identifier', () => {
    expect(() => worker(workerId('func-1'), '', SITE)).toThrow(DomainError);
    expect(() => siteId('  ')).toThrow(
      'Identificador de obra não pode ser vazio.',
    );
    expect(() => workerId('')).toThrow(/funcionário/);
  });
});

describe('the period as one site sees it', () => {
  const fortnight = (status: Periods.PeriodStatus) =>
    Periods.period(
      WorkDates.workDate('2026-08-01'),
      WorkDates.workDate('2026-08-15'),
      status,
    );

  it('shares the company period, dates and status alike, with every site', () => {
    // Fechar é da empresa: as obras não têm estado próprio dentro da quinzena.
    const period = fortnight('CLOSED');
    const one = Periods.sitePeriod(period, SITE);
    const other = Periods.sitePeriod(period, siteId('obra-2'));

    expect(one.period).toBe(other.period);
    expect(one.siteId).not.toBe(other.siteId);
  });
});

describe('closing a period', () => {
  const fortnight = Periods.period(
    WorkDates.workDate('2026-09-14'),
    WorkDates.workDate('2026-09-25'),
    'OPEN',
  );

  it('refuses before the last day, and says how many are left', () => {
    // Um dia que ainda não chegou fica pendente e não paga nada: fechar antes
    // deixaria esses dias sem pagar para sempre.
    expect(() =>
      Periods.refuseClosingBeforeTheEnd(
        fortnight,
        WorkDates.workDate('2026-09-22'),
      ),
    ).toThrow('A quinzena termina em 25/09/2026: faltam 3 dias úteis.');
    expect(() =>
      Periods.refuseClosingBeforeTheEnd(
        fortnight,
        WorkDates.workDate('2026-09-24'),
      ),
    ).toThrow(/falta 1 dia útil\./);
  });

  it('conta dias úteis, a mesma medida que a tela mostra', () => {
    // Na sexta, 18/09: sete dias corridos até o dia 25, cinco úteis. O
    // cabeçalho da apuração e a recusa dizem o mesmo número.
    const friday = WorkDates.workDate('2026-09-18');
    expect(Periods.workdaysLeft(fortnight, friday)).toBe(5);
    expect(() => Periods.refuseClosingBeforeTheEnd(fortnight, friday)).toThrow(
      /faltam 5 dias úteis/,
    );
  });

  it('na quinzena que termina num domingo, os dias úteis acabam antes dela', () => {
    const endsOnSunday = Periods.period(
      WorkDates.workDate('2026-09-01'),
      WorkDates.workDate('2026-09-13'),
      'OPEN',
    );
    const friday = WorkDates.workDate('2026-09-11');
    expect(Periods.workdaysLeft(endsOnSunday, friday)).toBe(0);
    expect(() =>
      Periods.refuseClosingBeforeTheEnd(endsOnSunday, friday),
    ).toThrow(
      'A quinzena termina em 13/09/2026: os dias úteis já passaram, mas ela só fecha a partir do último dia.',
    );
  });

  it('lets it close on the last day itself, and on any day after', () => {
    expect(() =>
      Periods.refuseClosingBeforeTheEnd(
        fortnight,
        WorkDates.workDate('2026-09-25'),
      ),
    ).not.toThrow();
    expect(() =>
      Periods.refuseClosingBeforeTheEnd(
        fortnight,
        WorkDates.workDate('2026-10-02'),
      ),
    ).not.toThrow();
  });
});

describe('arquivar um fechamento', () => {
  const closed = Periods.period(
    WorkDates.workDate('2026-08-01'),
    WorkDates.workDate('2026-08-15'),
    'CLOSED',
  );

  it('só o fechado se arquiva', () => {
    expect(() => Periods.refuseArchiving(closed, false)).not.toThrow();
    for (const status of ['OPEN', 'NOT_OPENED'] as const) {
      expect(() =>
        Periods.refuseArchiving({ ...closed, status }, false),
      ).toThrow(/Só se arquiva fechamento fechado/);
    }
  });

  it('não arquiva de novo, nem desarquiva o que não está arquivado', () => {
    expect(() => Periods.refuseArchiving(closed, true)).toThrow(
      /já está arquivado/,
    );
    expect(() => Periods.refuseUnarchiving(false)).toThrow(
      /não está arquivado/,
    );
    expect(() => Periods.refuseUnarchiving(true)).not.toThrow();
  });

  it('arquivado não reabre: volta para a lista antes', () => {
    expect(() => Periods.refuseReopeningArchived(true)).toThrow(
      /desarquive antes de reabrir/,
    );
    expect(() => Periods.refuseReopeningArchived(false)).not.toThrow();
  });
});

describe('um trecho que toca a quinzena', () => {
  const fortnight = Periods.period(
    WorkDates.workDate('2026-08-16'),
    WorkDates.workDate('2026-08-31'),
    'OPEN',
  );
  const d = (text: string) => WorkDates.workDate(text);

  it('toca quando tem ao menos um dia dentro dela, pontas incluídas', () => {
    expect(Periods.overlaps(fortnight, d('2026-08-01'), d('2026-08-16'))).toBe(
      true,
    );
    expect(Periods.overlaps(fortnight, d('2026-08-31'), d('2026-09-10'))).toBe(
      true,
    );
    expect(Periods.overlaps(fortnight, d('2026-08-20'), d('2026-08-21'))).toBe(
      true,
    );
    // Em aberto, começando antes: continua valendo.
    expect(Periods.overlaps(fortnight, d('2026-01-05'), undefined)).toBe(true);
  });

  it('não toca quando acaba antes ou começa depois', () => {
    expect(Periods.overlaps(fortnight, d('2026-08-01'), d('2026-08-15'))).toBe(
      false,
    );
    expect(Periods.overlaps(fortnight, d('2026-09-01'), undefined)).toBe(false);
  });
});

describe('os dias úteis da quinzena', () => {
  it('conta de segunda a sexta, do primeiro ao último dia', () => {
    // 16 a 31/08/2026: 17 a 21, 24 a 28 e 31.
    expect(
      Periods.workdays(
        Periods.period(
          WorkDates.workDate('2026-08-16'),
          WorkDates.workDate('2026-08-31'),
          'OPEN',
        ),
      ),
    ).toBe(11);
  });
});
