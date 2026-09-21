import { describe, expect, it } from 'vitest';
import {
  LEGEND,
  canRecord,
  nextChoice,
  previousChoice,
  statusDetail,
  statusMark,
  statusTitle,
} from '../src/labels.js';
import type { DayStatus, DayTally } from '../src/types.js';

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

describe('what a click means next', () => {
  it('starts from presence, because presence is what an empty workday is', () => {
    // Only the exception is written down, so the cycle records one and the
    // last step deletes it instead of writing another.
    expect(nextChoice(day({ status: 'WORKED', halfDays: 2 }))).toBe('ABSENCE');
    expect(nextChoice(day({ status: 'ABSENT' }))).toBe('ABSENCE_WAIVED');
    expect(nextChoice(day({ status: 'ABSENT', waived: true }))).toBe(
      'SICK_NOTE',
    );
    expect(nextChoice(day({ status: 'SICK_NOTE' }))).toBe('HALF_DAY');
    expect(nextChoice(day({ status: 'HALF_DAY', halfDays: 1 }))).toBe(
      'HALF_DAY_WAIVED',
    );
    expect(
      nextChoice(day({ status: 'HALF_DAY', halfDays: 1, waived: true })),
    ).toBe('NONE');
  });

  it('marks an exception on a pending day', () => {
    // The encarregado reports the faltas before the office checks the site.
    expect(nextChoice(day({ status: 'PENDING' }))).toBe('ABSENCE');
  });

  it('never puts a falta on a weekend, whatever the click', () => {
    // Nothing was expected on a Saturday, so an absence there is meaningless —
    // and it would cost the bonus of the whole fortnight.
    const saturday = { weekend: true } as const;
    expect(nextChoice(day({ status: 'WEEKEND', ...saturday }))).toBe('FULL');
    expect(
      nextChoice(day({ status: 'WORKED', halfDays: 2, ...saturday })),
    ).toBe('NONE');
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

  it('o primeiro clique no dia lança que a pessoa veio trabalhar', () => {
    // O que se lança à mão vence o período: quem estava de férias e veio
    // trabalhar num dia tem o dia lançado — e o ciclo segue daí.
    for (const status of ['AFASTADO', 'FERIAS', 'SUMIDO'] as const) {
      expect(nextChoice(day({ status })), status).toBe('FULL');
    }
    // No fim da volta, apagar o lançamento devolve o dia ao período.
    expect(previousChoice(day({ status: 'SUMIDO' }))).toBe('HALF_DAY_WAIVED');
  });
});

describe('voltar um passo', () => {
  const CYCLE = [
    day({ status: 'WORKED', halfDays: 2 }),
    day({ status: 'ABSENT' }),
    day({ status: 'ABSENT', waived: true }),
    day({ status: 'SICK_NOTE' }),
    day({ status: 'HALF_DAY', halfDays: 1 }),
    day({ status: 'HALF_DAY', halfDays: 1, waived: true }),
  ];
  /** O que cada escolha vira, na grade, para comparar com o passo de antes. */
  const CHOICE_OF: readonly string[] = [
    'NONE',
    'ABSENCE',
    'ABSENCE_WAIVED',
    'SICK_NOTE',
    'HALF_DAY',
    'HALF_DAY_WAIVED',
  ];

  it('desfaz exatamente o passo para a frente, em todo ponto do ciclo', () => {
    CYCLE.forEach((each, index) => {
      const before = CHOICE_OF[(index - 1 + CYCLE.length) % CYCLE.length];
      expect(previousChoice(each), each.status).toBe(before);
    });
  });

  it('falta volta a presente, e falta abonada volta a falta', () => {
    expect(previousChoice(day({ status: 'ABSENT' }))).toBe('NONE');
    expect(previousChoice(day({ status: 'ABSENT', waived: true }))).toBe(
      'ABSENCE',
    );
  });

  it('no fim de semana continua sem poder pôr falta', () => {
    const saturday = { weekend: true } as const;
    expect(previousChoice(day({ status: 'WEEKEND', ...saturday }))).toBe(
      'FULL',
    );
    expect(
      previousChoice(day({ status: 'WORKED', halfDays: 2, ...saturday })),
    ).toBe('NONE');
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

  it('is offered right after the falta, which is the gesture of a holiday', () => {
    expect(nextChoice(day({ status: 'ABSENT' }))).toBe('ABSENCE_WAIVED');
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
