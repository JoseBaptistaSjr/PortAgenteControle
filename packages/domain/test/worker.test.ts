import { describe, expect, it } from 'vitest';
import * as Money from '../src/money.js';
import type { WorkerRegistration } from '../src/worker.js';
import * as Workers from '../src/worker.js';

const filled = (
  overrides: Partial<WorkerRegistration> = {},
): WorkerRegistration => ({
  name: 'Alfa Fulano',
  role: 'Pedreiro',
  bond: 'COM_CARTEIRA',
  notes: '',
  regime: 'PROPRIO',
  dailyWage: Money.brl(163, 50),
  allowance: Money.brl(0),
  ...overrides,
});

describe('registering a person', () => {
  it('keeps what was filled in, trimmed', () => {
    const registered = Workers.registration(
      filled({ name: ' Alfa Fulano ', role: ' Pedreiro', notes: ' ok ' }),
    );
    expect(registered).toMatchObject({
      name: 'Alfa Fulano',
      role: 'Pedreiro',
      notes: 'ok',
    });
  });

  it('refuses a person with no name or no role', () => {
    expect(() => Workers.registration(filled({ name: ' ' }))).toThrow(
      'Nome do funcionário não pode ser vazio.',
    );
    expect(() => Workers.registration(filled({ role: '' }))).toThrow(
      'Função do funcionário não pode ser vazia.',
    );
  });

  it('refuses to leave without a daily wage somebody who is calculated', () => {
    // Sem diária a quinzena não fecha: é melhor recusar no cadastro, onde dá
    // para corrigir, do que no fechamento.
    expect(() =>
      Workers.registration(filled({ dailyWage: undefined })),
    ).toThrow(/precisa de valor de diária/);
    expect(() =>
      Workers.registration(
        filled({ regime: 'FORA_DO_CALCULO', dailyWage: undefined }),
      ),
    ).not.toThrow();
  });

  it('refuses a negative daily wage or allowance', () => {
    expect(() =>
      Workers.registration(filled({ dailyWage: Money.cents(-1) })),
    ).toThrow(/não pode ser negativa/);
    expect(() =>
      Workers.registration(filled({ allowance: Money.cents(-1) })),
    ).toThrow(/não pode ser negativa/);
  });
});

describe('two people with the same name on the same site', () => {
  const colleagues = [{ id: 'alfa-fulano', name: 'Alfa Fulano' }];

  it('are refused, whatever the case and the spaces', () => {
    expect(() =>
      Workers.refuseDuplicateName(
        ' alfa  FULANO',
        'Obra Rua Inventada',
        colleagues,
      ),
    ).toThrow(
      'Já existe um funcionário com o nome "Alfa Fulano" na obra Obra Rua Inventada.',
    );
  });

  it('are not a clash when the person keeps their own name', () => {
    expect(() =>
      Workers.refuseDuplicateName(
        'Alfa Fulano',
        'Obra Rua Inventada',
        colleagues,
        'alfa-fulano',
      ),
    ).not.toThrow();
  });
});
