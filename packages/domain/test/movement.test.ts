import { describe, expect, it } from 'vitest';
import * as Employments from '../src/employment.js';
import { siteId } from '../src/ids.js';
import type { MovementRequest } from '../src/movement.js';
import * as Movements from '../src/movement.js';
import * as WorkDates from '../src/work-date.js';

const day = (text: string) => WorkDates.workDate(text);
const A = siteId('obra-1');
const B = siteId('obra-2');
const C = siteId('obra-3');

const history = Employments.hire(day('2026-01-05'), A);

const request = (
  overrides: Partial<MovementRequest> = {},
): MovementRequest => ({
  to: B,
  start: day('2026-08-17'),
  end: day('2026-08-19'),
  reason: '  Concretagem   da laje ',
  reportedBy: 'Encarregado da obra',
  source: 'ENCARREGADO',
  ...overrides,
});

describe('uma movimentação temporária', () => {
  it('tem a origem que o vínculo diz, e o texto arrumado', () => {
    expect(Movements.movement(request(), history, [])).toEqual({
      from: A,
      to: B,
      start: day('2026-08-17'),
      end: day('2026-08-19'),
      reason: 'Concretagem da laje',
      reportedBy: 'Encarregado da obra',
      source: 'ENCARREGADO',
    });
  });

  it('não termina antes de começar, nem vai para a obra onde a pessoa já está', () => {
    expect(() =>
      Movements.movement(request({ end: day('2026-08-16') }), history, []),
    ).toThrow(/antes de começar/);
    expect(() => Movements.movement(request({ to: A }), history, [])).toThrow(
      /mesma em que a pessoa já está/,
    );
  });

  it('cabe dentro de um trecho do vínculo: não atravessa saída nem troca de obra', () => {
    const transferred = Employments.transfer(history, C, day('2026-08-18'));
    expect(() => Movements.movement(request(), transferred, [])).toThrow(
      /use a troca de obra/,
    );
    const left = Employments.dismiss(history, day('2026-08-18'));
    expect(() => Movements.movement(request(), left, [])).toThrow(
      /cabe dentro de um trecho do vínculo/,
    );
  });

  it('não começa fora do vínculo', () => {
    expect(() =>
      Movements.movement(
        request({ start: day('2025-12-20'), end: day('2025-12-22') }),
        history,
        [],
      ),
    ).toThrow(/não tinha vínculo/);
  });

  it('não se sobrepõe a outra da mesma pessoa', () => {
    const first = Movements.movement(request(), history, []);
    expect(() =>
      Movements.movement(
        request({ start: day('2026-08-19'), end: day('2026-08-21') }),
        history,
        [first],
      ),
    ).toThrow(/duas obras no mesmo dia/);
    expect(
      Movements.movement(
        request({ start: day('2026-08-20'), end: day('2026-08-21') }),
        history,
        [first],
      ).start,
    ).toBe(day('2026-08-20'));
  });
});

describe('onde a pessoa esteve', () => {
  it('junta vínculo e movimentações numa linha só, pela data', () => {
    const transferred = Employments.transfer(history, C, day('2026-08-24'));
    const temporary = Movements.movement(request(), transferred, []);
    expect(
      Movements.whereabouts(transferred, [temporary]).map((each) => [
        each.kind,
        each.kind === 'VINCULO' ? each.site : each.to,
        each.start,
      ]),
    ).toEqual([
      ['VINCULO', A, day('2026-01-05')],
      ['TEMPORARIA', B, day('2026-08-17')],
      ['VINCULO', C, day('2026-08-24')],
    ]);
  });
});
