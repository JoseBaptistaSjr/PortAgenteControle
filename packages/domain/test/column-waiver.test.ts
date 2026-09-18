import { describe, expect, it } from 'vitest';
import type { ColumnCell, ColumnChange } from '../src/column-waiver.js';
import * as ColumnWaivers from '../src/column-waiver.js';
import * as Entries from '../src/entry.js';
import { workerId } from '../src/ids.js';
import * as WorkDates from '../src/work-date.js';

const HOLIDAY = WorkDates.workDate('2026-09-07');
const id = (name: string) => workerId(name);
const [A, B, C, D, E, F, G] = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id) as [
  ReturnType<typeof id>,
  ReturnType<typeof id>,
  ReturnType<typeof id>,
  ReturnType<typeof id>,
  ReturnType<typeof id>,
  ReturnType<typeof id>,
  ReturnType<typeof id>,
];

/** Uma coluna com um de cada, tudo lançado à mão: o dia de uma obra inteira. */
const COLUMN: readonly ColumnCell[] = [
  { workerId: A, entry: undefined, mark: undefined },
  { workerId: B, entry: Entries.absence(B, HOLIDAY), mark: undefined },
  { workerId: C, entry: Entries.halfDay(C, HOLIDAY), mark: undefined },
  { workerId: D, entry: Entries.sickNote(D, HOLIDAY), mark: undefined },
  { workerId: E, entry: Entries.worked(E, HOLIDAY), mark: undefined },
  { workerId: F, entry: Entries.absence(F, HOLIDAY, true), mark: undefined },
  { workerId: G, entry: Entries.halfDay(G, HOLIDAY, true), mark: undefined },
];

/** A coluna depois de aplicar as mudanças — o que o banco guardaria. */
const apply = (
  cells: readonly ColumnCell[],
  changes: readonly ColumnChange[],
): readonly ColumnCell[] =>
  cells.map((cell) => {
    const change = changes.find((each) => each.workerId === cell.workerId);
    if (change === undefined) return cell;
    return 'remove' in change
      ? { workerId: cell.workerId, entry: undefined, mark: undefined }
      : { workerId: cell.workerId, entry: change.record, mark: change.mark };
  });

describe('abonar o dia da obra inteira', () => {
  it('abona presença, falta e meia diária, e deixa o resto como está', () => {
    expect(ColumnWaivers.waiveColumn(HOLIDAY, COLUMN)).toEqual([
      {
        workerId: A,
        record: Entries.absence(A, HOLIDAY, true),
        mark: 'CREATED',
      },
      {
        workerId: B,
        record: Entries.absence(B, HOLIDAY, true),
        mark: 'WAIVED',
      },
      {
        workerId: C,
        record: Entries.halfDay(C, HOLIDAY, true),
        mark: 'WAIVED',
      },
    ]);
  });

  it('desfazer devolve exatamente o que havia — a falta de verdade inclusive', () => {
    const waived = apply(COLUMN, ColumnWaivers.waiveColumn(HOLIDAY, COLUMN));
    const undone = apply(waived, ColumnWaivers.unwaiveColumn(HOLIDAY, waived));
    expect(undone).toEqual(COLUMN);
  });

  it('desfazer não toca no que foi abonado à mão', () => {
    expect(ColumnWaivers.unwaiveColumn(HOLIDAY, COLUMN)).toEqual([]);
  });

  it('recusa o fim de semana: nada era esperado ali', () => {
    const saturday = WorkDates.workDate('2026-09-05');
    expect(() => ColumnWaivers.waiveColumn(saturday, [])).toThrow(
      /fim de semana/,
    );
    expect(() => ColumnWaivers.unwaiveColumn(saturday, [])).toThrow(
      /fim de semana/,
    );
  });
});
