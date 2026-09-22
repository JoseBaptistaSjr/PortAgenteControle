import { describe, expect, it } from 'vitest';
import { parseRoute, toHash } from '../src/route.js';

describe('reading the address', () => {
  it('opens the front door when there is nothing to read', () => {
    expect(parseRoute('')).toEqual({ name: 'sites' });
    expect(parseRoute('#')).toEqual({ name: 'sites' });
    expect(parseRoute('#/')).toEqual({ name: 'sites' });
  });

  it('opens one site of one fortnight straight from a link', () => {
    // As duas chaves, porque nenhuma sozinha identifica uma tela: o
    // fechamento é da empresa e a apuração acontece dentro de uma obra.
    expect(parseRoute('#/periodo/quinzena-2/obra/obra-1')).toEqual({
      name: 'period',
      periodId: 'quinzena-2',
      siteId: 'obra-1',
    });
  });

  it('abre a ficha de uma pessoa ao lado da grade, pelo endereço', () => {
    expect(
      parseRoute('#/periodo/quinzena-2/obra/obra-1/pessoa/func-01'),
    ).toEqual({
      name: 'period',
      periodId: 'quinzena-2',
      siteId: 'obra-1',
      workerId: 'func-01',
    });
    // Sem a pessoa, é a grade sozinha.
    expect(parseRoute('#/periodo/quinzena-2/obra/obra-1/pessoa')).toEqual({
      name: 'period',
      periodId: 'quinzena-2',
      siteId: 'obra-1',
    });
  });

  it('opens one person receipt straight from a link', () => {
    expect(
      parseRoute('#/periodo/quinzena-1/obra/obra-1/recibo/func-01'),
    ).toEqual({
      name: 'receipt',
      periodId: 'quinzena-1',
      siteId: 'obra-1',
      workerId: 'func-01',
    });
  });

  it('opens a site registration straight from a link', () => {
    // O cadastro é da obra e não de um fechamento: o endereço não leva período.
    expect(parseRoute('#/obra/obra-1/cadastro')).toEqual({
      name: 'registration',
      siteId: 'obra-1',
    });
  });

  it('abre onde a pessoa esteve pelo endereço, e o endereço volta igual', () => {
    expect(parseRoute('#/funcionario/func-01/onde-esteve')).toEqual({
      name: 'whereabouts',
      workerId: 'func-01',
    });
    expect(toHash({ name: 'whereabouts', workerId: 'func-01' })).toBe(
      '#/funcionario/func-01/onde-esteve',
    );
  });

  it('abre o histórico pelo endereço, e o endereço volta igual', () => {
    expect(parseRoute('#/historico')).toEqual({ name: 'history' });
    expect(toHash({ name: 'history' })).toBe('#/historico');
  });

  it('abre as telas do menu do topo pelo endereço, e o endereço volta igual', () => {
    for (const [hash, name] of [
      ['#/obras', 'siteList'],
      ['#/pessoas', 'people'],
      ['#/fechamentos', 'fortnights'],
      ['#/documentos', 'documents'],
    ] as const) {
      expect(parseRoute(hash)).toEqual({ name });
      expect(toHash({ name })).toBe(hash);
    }
  });

  it('sends an address nobody recognises to the front door', () => {
    // Quem digitou errado quer chegar a algum lugar, não a uma tela de erro.
    expect(parseRoute('#/nada')).toEqual({ name: 'sites' });
    expect(parseRoute('#/periodo')).toEqual({ name: 'sites' });
    // Um período sem obra não é uma tela: falta metade do endereço.
    expect(parseRoute('#/periodo/quinzena-2')).toEqual({ name: 'sites' });
    expect(parseRoute('#/periodo/quinzena-2/obra')).toEqual({ name: 'sites' });
    expect(parseRoute('#/periodo/quinzena-1/obra/obra-1/recibo')).toEqual({
      name: 'period',
      periodId: 'quinzena-1',
      siteId: 'obra-1',
    });
  });
});

describe('writing the address', () => {
  it('writes what it can read back', () => {
    const routes = [
      { name: 'sites' },
      { name: 'registration', siteId: 'obra-1' },
      { name: 'period', periodId: 'quinzena-2', siteId: 'obra-1' },
      {
        name: 'period',
        periodId: 'quinzena-2',
        siteId: 'obra-1',
        workerId: 'func-01',
      },
      {
        name: 'receipt',
        periodId: 'quinzena-1',
        siteId: 'obra-1',
        workerId: 'func-01',
      },
    ] as const;

    for (const route of routes) {
      expect(parseRoute(toHash(route))).toEqual(route);
    }
  });
});
