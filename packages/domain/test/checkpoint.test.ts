import { describe, expect, it } from 'vitest';
import type { CheckpointRequest } from '../src/checkpoint.js';
import * as Checkpoints from '../src/checkpoint.js';
import * as WorkDates from '../src/work-date.js';

const day = (text: string) => WorkDates.workDate(text);

const request = (
  overrides: Partial<CheckpointRequest> = {},
): CheckpointRequest => ({
  collectedOn: day('2026-08-20'),
  kind: 'QUINTA_PRIMEIRA_SEMANA',
  coversFrom: day('2026-08-16'),
  coversTo: day('2026-08-20'),
  reportedBy: '  Encarregado  da obra ',
  receivedBy: 'Escritório',
  summary: 'Duas faltas, uma troca de turma.',
  notes: '',
  ...overrides,
});

describe('um checkpoint de encarregado', () => {
  it('nasce pendente, com o texto arrumado', () => {
    expect(Checkpoints.checkpoint(request())).toEqual({
      collectedOn: day('2026-08-20'),
      kind: 'QUINTA_PRIMEIRA_SEMANA',
      coversFrom: day('2026-08-16'),
      coversTo: day('2026-08-20'),
      reportedBy: 'Encarregado da obra',
      receivedBy: 'Escritório',
      summary: 'Duas faltas, uma troca de turma.',
      notes: '',
      status: 'PENDENTE',
    });
  });

  it('não cobre um período que termina antes de começar', () => {
    expect(() =>
      Checkpoints.checkpoint(request({ coversTo: day('2026-08-15') })),
    ).toThrow(/antes de começar/);
  });

  it('exige quem informou, quem recebeu e o resumo', () => {
    for (const field of ['reportedBy', 'receivedBy', 'summary'] as const) {
      expect(() => Checkpoints.checkpoint(request({ [field]: '   ' }))).toThrow(
        /é obrigatório/,
      );
    }
  });

  it('recusa texto que passa do limite', () => {
    expect(() =>
      Checkpoints.checkpoint(request({ summary: 'a'.repeat(501) })),
    ).toThrow(/limite é 500/);
    expect(() =>
      Checkpoints.checkpoint(request({ reportedBy: 'a'.repeat(201) })),
    ).toThrow(/limite é 200/);
  });
});
