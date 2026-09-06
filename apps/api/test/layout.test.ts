import { describe, expect, it } from 'vitest';
import { toWinAnsi, wrap } from '../src/pdf/layout.js';

/** Cada caractere vale 10, para que a conta do teste seja evidente. */
const fixed = (text: string) => text.length * 10;

describe('breaking a paragraph into lines', () => {
  it('fills the line and breaks before overflowing', () => {
    expect(wrap('um dois tres quatro', 100, fixed)).toEqual([
      'um dois',
      'tres',
      'quatro',
    ]);
  });

  it('keeps a short text on one line', () => {
    expect(wrap('recibo', 200, fixed)).toEqual(['recibo']);
  });

  it('gives an oversized word a line of its own instead of cutting it', () => {
    // Recibo com palavra cortada ao meio parece falsificado.
    expect(wrap('a superlongaword b', 60, fixed)).toEqual([
      'a',
      'superlongaword',
      'b',
    ]);
  });

  it('has nothing to break when there is nothing to say', () => {
    expect(wrap('   ', 100, fixed)).toEqual([]);
  });

  it('collapses the whitespace the API may send', () => {
    expect(wrap('um\n  dois', 200, fixed)).toEqual(['um dois']);
  });
});

describe('what the standard PDF fonts can write', () => {
  it('keeps Portuguese untouched', () => {
    // Acento, cedilha e o sinal de multiplicação estão todos no WinAnsi.
    const text = 'Apuração de diárias — 10,5 × R$ 137,55';
    expect(toWinAnsi(text)).toContain('Apuração');
    expect(toWinAnsi(text)).toContain('×');
    expect(toWinAnsi(text)).toContain('—');
  });

  it('swaps what would make the file fail to be written', () => {
    expect(toWinAnsi('menos − dez')).toBe('menos - dez');
    expect(toWinAnsi('aspas “fora”')).toBe('aspas "fora"');
    expect(toWinAnsi('espaço\u00a0fixo')).toBe('espaço fixo');
    expect(toWinAnsi('reticências…')).toBe('reticências...');
  });
});
