import { describe, expect, it } from 'vitest';
import { parseRoute, toHash } from '../src/route.js';

describe('reading the address', () => {
  it('opens the front door when there is nothing to read', () => {
    expect(parseRoute('')).toEqual({ name: 'sites' });
    expect(parseRoute('#')).toEqual({ name: 'sites' });
    expect(parseRoute('#/')).toEqual({ name: 'sites' });
  });

  it('opens a fortnight straight from a link', () => {
    expect(parseRoute('#/periodo/obra-1-quinzena-2')).toEqual({
      name: 'period',
      periodId: 'obra-1-quinzena-2',
    });
  });

  it('opens one person receipt straight from a link', () => {
    expect(parseRoute('#/periodo/obra-1-quinzena-1/recibo/func-01')).toEqual({
      name: 'receipt',
      periodId: 'obra-1-quinzena-1',
      workerId: 'func-01',
    });
  });

  it('sends an address nobody recognises to the front door', () => {
    // Quem digitou errado quer chegar a algum lugar, não a uma tela de erro.
    expect(parseRoute('#/nada')).toEqual({ name: 'sites' });
    expect(parseRoute('#/periodo')).toEqual({ name: 'sites' });
    expect(parseRoute('#/periodo/obra-1/recibo')).toEqual({
      name: 'period',
      periodId: 'obra-1',
    });
  });
});

describe('writing the address', () => {
  it('writes what it can read back', () => {
    const routes = [
      { name: 'sites' },
      { name: 'period', periodId: 'obra-1-quinzena-2' },
      { name: 'receipt', periodId: 'obra-1-quinzena-1', workerId: 'func-01' },
    ] as const;

    for (const route of routes) {
      expect(parseRoute(toHash(route))).toEqual(route);
    }
  });
});
