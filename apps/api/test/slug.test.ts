import { describe, expect, it } from 'vitest';
import { slugOf, uniqueSlug } from '../src/slug.js';

describe('an identifier made from a name', () => {
  it('drops accents, case and anything a URL would escape', () => {
    expect(slugOf('Obra Travessa Fictícia')).toBe('obra-travessa-ficticia');
    expect(slugOf('  Obra — Avenida do Exemplo, 120 ')).toBe(
      'obra-avenida-do-exemplo-120',
    );
  });

  it('still says something when the name has nothing to keep', () => {
    expect(slugOf('—')).toBe('registro');
  });

  it('numbers the second one instead of reusing the first', () => {
    const taken = new Set(['obra-exemplo', 'obra-exemplo-2']);
    expect(uniqueSlug('Obra Exemplo', taken)).toBe('obra-exemplo-3');
    expect(uniqueSlug('Obra Nova', taken)).toBe('obra-nova');
  });
});
