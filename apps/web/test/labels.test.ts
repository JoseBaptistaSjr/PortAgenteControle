import { describe, expect, it } from 'vitest';
import {
  LEGEND,
  canRecord,
  dayOptions,
  dayWord,
  daysLine,
  optionForKey,
  statusDetail,
  statusMark,
  statusTitle,
} from '../src/labels.js';
import type { DayStatus, DayTally, Tally } from '../src/types.js';

const day = (
  overrides: Partial<DayTally> & Pick<DayTally, 'status'>,
): DayTally => ({
  day: '2026-08-20',
  formatted: '20/08/2026',
  halfDays: 0,
  weekend: false,
  waived: false,
  forfeits: false,
  elsewhere: false,
  ...overrides,
});

describe('what a day looks like', () => {
  it('fills a whole day and hollows half of one', () => {
    expect(statusMark(day({ status: 'WORKED', halfDays: 2 }))).toBe('●');
    // Meia diária é status próprio, e não um dia trabalhado menor.
    expect(statusMark(day({ status: 'HALF_DAY', halfDays: 1 }))).toBe('◐');
  });

  it('shows an absence and shows nothing at all for a pending day', () => {
    // A day that has not come has to look empty. Drawing anything there would
    // be the screen inventing a fact the tally refused to invent.
    expect(statusMark(day({ status: 'ABSENT' }))).toBe('—');
    expect(statusMark(day({ status: 'WEEKEND' }))).toBe('·');
    expect(statusMark(day({ status: 'PENDING' }))).toBe('');
    expect(statusMark(day({ status: 'SICK_NOTE' }))).toBe('A');
  });

  it('says in words what the mark means', () => {
    expect(statusTitle(day({ status: 'PENDING' }))).toBe(
      '20/08/2026 — Ainda não chegou',
    );
    expect(statusTitle(day({ status: 'HALF_DAY', halfDays: 1 }))).toBe(
      '20/08/2026 — Meia diária',
    );
    expect(statusTitle(day({ status: 'ABSENT' }))).toBe('20/08/2026 — Falta');
    // Quando o dia custa a quinzena, o título diz isso.
    expect(statusTitle(day({ status: 'ABSENT', forfeits: true }))).toBe(
      '20/08/2026 — Falta (zera a gratificação da quinzena)',
    );
  });
});

describe('o que se pode lançar num dia útil', () => {
  const choices = (each: DayTally) =>
    dayOptions(each).map((option) => [option.key, option.label, option.choice]);

  it('são seis opções, cada uma com a sua letra', () => {
    expect(choices(day({ status: 'WORKED', halfDays: 2 }))).toEqual([
      ['P', 'Presente', 'NONE'],
      ['F', 'Falta', 'ABSENCE'],
      ['B', 'Falta abonada', 'ABSENCE_WAIVED'],
      ['A', 'Atestado', 'SICK_NOTE'],
      ['M', 'Meia diária', 'HALF_DAY'],
      ['N', 'Meia diária abonada', 'HALF_DAY_WAIVED'],
    ]);
  });

  it('"presente" apaga o lançamento: o dia vazio já vale presença', () => {
    expect(optionForKey(day({ status: 'ABSENT' }), 'p')?.choice).toBe('NONE');
  });

  it('marca o que o dia já é', () => {
    const current = (each: DayTally) =>
      dayOptions(each).find((option) => option.current)?.key;
    expect(current(day({ status: 'WORKED', halfDays: 2 }))).toBe('P');
    expect(current(day({ status: 'ABSENT' }))).toBe('F');
    expect(current(day({ status: 'ABSENT', waived: true }))).toBe('B');
    expect(
      current(day({ status: 'HALF_DAY', halfDays: 1, waived: true })),
    ).toBe('N');
    // Dia que ainda não chegou não é nenhuma das opções.
    expect(current(day({ status: 'PENDING' }))).toBeUndefined();
  });

  it('a falta e a meia diária dizem, antes, que custam a gratificação', () => {
    const warning = (key: string) =>
      optionForKey(day({ status: 'WORKED', halfDays: 2 }), key)?.warning;
    expect(warning('F')).toMatch(/zera a gratificação da quinzena inteira/);
    expect(warning('M')).toMatch(/zera a gratificação da quinzena inteira/);
    expect(warning('B')).toMatch(/não zera a gratificação/);
    expect(warning('P')).toBe('');
  });

  it('a letra vale maiúscula ou minúscula, e o resto das teclas não lança', () => {
    const today = day({ status: 'WORKED', halfDays: 2 });
    expect(optionForKey(today, 'f')?.choice).toBe('ABSENCE');
    expect(optionForKey(today, 'F')?.choice).toBe('ABSENCE');
    expect(optionForKey(today, 'x')).toBeUndefined();
    expect(optionForKey(today, 'Enter')).toBeUndefined();
    // Apagar só existe no fim de semana; no dia útil, é o "presente".
    expect(optionForKey(today, 'Delete')).toBeUndefined();
  });
});

describe('o que se pode lançar no fim de semana', () => {
  const saturday = { weekend: true } as const;

  it('só trabalhou ou folga — o menu não deixa pôr falta num sábado', () => {
    const options = dayOptions(day({ status: 'WEEKEND', ...saturday }));
    expect(options.map((option) => [option.key, option.choice])).toEqual([
      ['P', 'FULL'],
      ['Delete', 'NONE'],
    ]);
    expect(
      optionForKey(day({ status: 'WEEKEND', ...saturday }), 'F'),
    ).toBeUndefined();
  });

  it('Delete e Backspace são a folga', () => {
    const worked = day({ status: 'WORKED', halfDays: 2, ...saturday });
    expect(optionForKey(worked, 'Delete')?.choice).toBe('NONE');
    expect(optionForKey(worked, 'Backspace')?.choice).toBe('NONE');
  });
});

describe('afastado, férias e sumido, na grade', () => {
  it('têm letra própria, e o sumido diz que zera a gratificação', () => {
    expect(statusMark(day({ status: 'AFASTADO' }))).toBe('Af');
    expect(statusMark(day({ status: 'FERIAS' }))).toBe('Fé');
    expect(statusMark(day({ status: 'SUMIDO', forfeits: true }))).toBe('S?');
    expect(statusTitle(day({ status: 'SUMIDO', forfeits: true }))).toBe(
      '20/08/2026 — Sumido, sem informação (zera a gratificação da quinzena)',
    );
  });

  it('"presente" lança que a pessoa veio trabalhar, e não apaga', () => {
    // O que se lança à mão vence o período: quem estava de férias e veio
    // trabalhar num dia tem o dia lançado. Apagar devolveria o dia ao período.
    for (const status of ['AFASTADO', 'FERIAS', 'SUMIDO'] as const) {
      expect(optionForKey(day({ status }), 'P')?.choice, status).toBe('FULL');
    }
  });
});

describe('the abono, on the grid', () => {
  it('does not look like a plain falta, because it does not cost the same', () => {
    expect(statusMark(day({ status: 'ABSENT' }))).toBe('—');
    expect(statusMark(day({ status: 'ABSENT', waived: true }))).toBe('⊘');
  });

  it('says in words what it spares, para os dois casos', () => {
    expect(statusTitle(day({ status: 'ABSENT', waived: true }))).toBe(
      '20/08/2026 — Falta abonada (não zera a gratificação)',
    );
    expect(
      statusTitle(day({ status: 'HALF_DAY', halfDays: 1, waived: true })),
    ).toBe('20/08/2026 — Meia diária abonada (não zera a gratificação)');
  });

  it('tem letra própria no menu, com o mesmo símbolo da grade', () => {
    const abonada = optionForKey(day({ status: 'ABSENT' }), 'B');
    expect(abonada?.mark).toBe('⊘');
    expect(abonada?.label).toBe('Falta abonada');
  });
});

describe('what the tooltip says about a day nobody wrote in', () => {
  it('says the default is doing the talking', () => {
    expect(statusDetail(day({ status: 'WORKED', halfDays: 2 }))).toBe(
      '20/08/2026 — Presente (nada foi lançado)',
    );
  });

  it('says nothing extra about a day somebody did write in', () => {
    expect(statusDetail(day({ status: 'ABSENT' }))).toBe('20/08/2026 — Falta');
  });
});

describe('what the screen refuses to let anyone record', () => {
  const today = '2026-08-26';

  it('refuses everything once the period is closed', () => {
    // Um sábado continua lançável: turno de sábado existe em obra.
    expect(
      canRecord('OPEN', day({ status: 'WEEKEND', weekend: true }), today),
    ).toBe(true);
    expect(canRecord('CLOSED', day({ status: 'ABSENT' }), today)).toBe(false);
    expect(canRecord('NOT_OPENED', day({ status: 'PENDING' }), today)).toBe(
      false,
    );
  });

  it('refuses a day the person did not belong', () => {
    // Antes da admissão ou depois da saída, o dia não é de ninguém: um
    // lançamento ali pagaria um dia que não era da pessoa.
    expect(
      canRecord(
        'OPEN',
        day({ status: 'BEFORE_ADMISSION', day: '2026-08-17' }),
        today,
      ),
    ).toBe(false);
    expect(
      canRecord(
        'OPEN',
        day({ status: 'AFTER_DEPARTURE', day: '2026-08-17' }),
        today,
      ),
    ).toBe(false);
  });

  it('refuses a day the person spent on another site', () => {
    // A obra onde a pessoa estava é que lança aquele dia.
    expect(
      canRecord(
        'OPEN',
        day({ status: 'WORKED', day: '2026-08-17', elsewhere: true }),
        today,
      ),
    ).toBe(false);
  });

  it('refuses a day that has not arrived', () => {
    // The screen must not offer what the tally would not accept: nobody looked
    // at tomorrow, so nobody records it either.
    expect(
      canRecord('OPEN', day({ status: 'PENDING', day: '2026-08-27' }), today),
    ).toBe(false);
  });

  it('accepts today and every day before it', () => {
    expect(
      canRecord('OPEN', day({ status: 'PENDING', day: today }), today),
    ).toBe(true);
    expect(
      canRecord('OPEN', day({ status: 'ABSENT', day: '2026-08-17' }), today),
    ).toBe(true);
  });
});

/**
 * Todo estado de dia, um por um. O `satisfies` é o que faz desta lista uma
 * barreira: um estado novo que ninguém acrescentar aqui não compila.
 */
const EVERY_STATUS = {
  WORKED: true,
  HALF_DAY: true,
  SICK_NOTE: true,
  ABSENT: true,
  PENDING: true,
  WEEKEND: true,
  BEFORE_ADMISSION: true,
  AFTER_DEPARTURE: true,
  AFASTADO: true,
  FERIAS: true,
  SUMIDO: true,
} satisfies Record<DayStatus, true>;

describe('a legenda da grade', () => {
  it('explica todo símbolo que a grade pode mostrar, abonado ou não', () => {
    const explained = LEGEND.map((entry) => entry.mark);
    const unexplained = (Object.keys(EVERY_STATUS) as DayStatus[])
      .flatMap((status) =>
        [false, true].map((waived) => statusMark(day({ status, waived }))),
      )
      .filter((mark) => mark !== '' && !explained.includes(mark));

    expect([...new Set(unexplained)]).toEqual([]);
  });

  it('explica também o símbolo apagado, do dia que valeu em outra obra', () => {
    // O caractere é o mesmo da presença; o que muda é o jeito de desenhar.
    // Comparar só caracteres deixou este de fora na primeira versão.
    expect(LEGEND.filter((entry) => entry.elsewhere)).toEqual([
      {
        status: 'WORKED',
        waived: false,
        elsewhere: true,
        mark: '●',
        meaning: 'Em outra obra',
      },
    ]);
  });

  it('diz o mesmo nome que a grade diz, e o abono como abono', () => {
    expect(LEGEND).toContainEqual({
      status: 'ABSENT',
      waived: true,
      elsewhere: false,
      mark: '⊘',
      meaning: 'Falta abonada',
    });
    expect(LEGEND).toContainEqual({
      status: 'SICK_NOTE',
      waived: false,
      elsewhere: false,
      mark: 'A',
      meaning: 'Atestado',
    });
  });
});

describe('os dias na ficha da pessoa', () => {
  it('cada dia leva uma palavra curta, e fica em branco quando o fundo diz', () => {
    expect(dayWord(day({ status: 'WORKED', halfDays: 2 }))).toBe('pres.');
    expect(dayWord(day({ status: 'SICK_NOTE' }))).toBe('atest.');
    expect(dayWord(day({ status: 'HALF_DAY', halfDays: 1 }))).toBe('meia');
    expect(dayWord(day({ status: 'ABSENT' }))).toBe('falta');
    // A abonada não pode se ler como a falta que custa a gratificação.
    expect(dayWord(day({ status: 'ABSENT', waived: true }))).toBe('abon.');
    expect(dayWord(day({ status: 'HALF_DAY', waived: true }))).toBe(
      'meia abon.',
    );
    expect(
      dayWord(day({ status: 'WORKED', halfDays: 2, elsewhere: true })),
    ).toBe('outra obra');
    expect(dayWord(day({ status: 'WEEKEND', weekend: true }))).toBe('');
    expect(dayWord(day({ status: 'PENDING' }))).toBe('');
  });

  it('a linha dos dias diz só o que aconteceu', () => {
    const tally: Tally = {
      days: [],
      workedDays: '5,5',
      sickNoteDays: 2,
      fullWorkedDays: 5,
      absentDays: 0,
      partialDays: 1,
      waivedDays: 0,
      forfeitingDays: 1,
      pendingDays: 3,
      weekendDays: 4,
      outsideDays: 0,
    };
    expect(daysLine(tally)).toBe(
      '5,5 trabalhadas · 2 atestados · 1 meia diária · 3 dias por vir',
    );
    expect(
      daysLine({
        ...tally,
        sickNoteDays: 0,
        absentDays: 1,
        waivedDays: 1,
        partialDays: 0,
        pendingDays: 1,
      }),
    ).toBe('5,5 trabalhadas · 1 falta · 1 abonada · 1 dia por vir');
  });
});
