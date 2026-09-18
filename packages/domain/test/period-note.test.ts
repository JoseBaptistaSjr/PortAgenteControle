import { describe, expect, it } from 'vitest';
import { NOTE_LIMIT, periodNote } from '../src/period-note.js';

describe('o recado da quinzena', () => {
  it('arruma os espaços, das pontas e do meio', () => {
    // É um recado escrito com pressa, não um desenho.
    expect(periodNote('  Empréstimo   em folha.  ')).toBe(
      'Empréstimo em folha.',
    );
  });

  it('lê campo vazio como recado nenhum', () => {
    // Observação em branco não é observação: quem apaga está dizendo que não
    // há recado, e a linha sai do banco.
    expect(periodNote('    ')).toBe('');
  });

  it('aceita o limite e recusa o que passa dele', () => {
    expect(periodNote('x'.repeat(NOTE_LIMIT))).toHaveLength(NOTE_LIMIT);
    expect(() => periodNote('x'.repeat(NOTE_LIMIT + 1))).toThrow(
      `A observação tem ${NOTE_LIMIT + 1} caracteres e o limite é ${NOTE_LIMIT}`,
    );
  });
});
