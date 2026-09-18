import { describe, expect, it } from 'vitest';
import { REMINDER_LIMIT, reminderText } from '../src/reminder.js';

describe('o texto de um lembrete', () => {
  it('é arrumado: sem espaço nas pontas nem sobrando no meio', () => {
    expect(reminderText('  Reunião com   o encarregado  ')).toBe(
      'Reunião com o encarregado',
    );
  });

  it('recusa o vazio, e diz que apagar é outra coisa', () => {
    expect(() => reminderText('   ')).toThrow(/Lembrete vazio não é lembrete/);
  });

  it('recusa o que passa de uma linha de agenda', () => {
    expect(() => reminderText('a'.repeat(REMINDER_LIMIT))).not.toThrow();
    expect(() => reminderText('a'.repeat(REMINDER_LIMIT + 1))).toThrow(
      /limite é 200/,
    );
  });
});
