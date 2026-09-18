import { describe, expect, it } from 'vitest';
import type { Findable } from '../src/nickname.js';
import * as Nicknames from '../src/nickname.js';

const EVERYONE: readonly Findable[] = [
  {
    kind: 'SITE',
    id: 'obra-1',
    name: 'Obra Rua Inventada',
    nicknames: ['a do Centro'],
  },
  { kind: 'SITE', id: 'obra-2', name: 'Obra Travessa Fictícia', nicknames: [] },
  {
    kind: 'WORKER',
    id: 'func-01',
    name: 'Sebastião Fulano',
    nicknames: ['Tião'],
  },
  { kind: 'WORKER', id: 'func-02', name: 'Bravo Sicrano', nicknames: [] },
];

const bravo = { kind: 'WORKER' as const, id: 'func-02', name: 'Bravo Sicrano' };

describe('os apelidos de um cadastro', () => {
  it('são arrumados: sem vazio, sem espaço sobrando, sem repetir', () => {
    expect(
      Nicknames.nicknames(
        bravo,
        ['  Bravinho ', '', 'BRAVINHO', 'o  Bravo'],
        EVERYONE,
      ),
    ).toEqual(['Bravinho', 'o Bravo']);
  });

  it('dois cadastros não podem ter o mesmo, nem com outro acento ou caixa', () => {
    expect(() => Nicknames.nicknames(bravo, ['tiao'], EVERYONE)).toThrow(
      /já é apelido de Sebastião Fulano/,
    );
    // Obra e pessoa dividem a mesma busca, e a mesma regra.
    expect(() => Nicknames.nicknames(bravo, ['A DO CENTRO'], EVERYONE)).toThrow(
      /já é apelido da obra Obra Rua Inventada/,
    );
  });

  it('não pode ser o nome oficial de outro cadastro, nem o próprio', () => {
    expect(() =>
      Nicknames.nicknames(bravo, ['obra travessa ficticia'], EVERYONE),
    ).toThrow(/é o nome da obra Obra Travessa Fictícia/);
    expect(() =>
      Nicknames.nicknames(bravo, ['bravo sicrano'], EVERYONE),
    ).toThrow(/próprio nome/);
  });

  it('manter o próprio apelido não conflita consigo mesmo', () => {
    const tiao = {
      kind: 'WORKER' as const,
      id: 'func-01',
      name: 'Sebastião Fulano',
    };
    expect(Nicknames.nicknames(tiao, ['Tião'], EVERYONE)).toEqual(['Tião']);
  });

  it('recusa o que passa de como se fala', () => {
    expect(() =>
      Nicknames.nicknames(
        bravo,
        ['a'.repeat(Nicknames.NICKNAME_LIMIT + 1)],
        EVERYONE,
      ),
    ).toThrow(/limite é 60/);
  });
});

describe('a busca', () => {
  it('acha pelo apelido, sem acento e sem caixa, e diz por qual', () => {
    expect(Nicknames.search('tiao', EVERYONE)).toEqual([
      {
        kind: 'WORKER',
        id: 'func-01',
        name: 'Sebastião Fulano',
        matchedBy: 'Tião',
      },
    ]);
  });

  it('acha pelo começo de qualquer palavra do nome', () => {
    expect(Nicknames.search('fict', EVERYONE).map((each) => each.id)).toEqual([
      'obra-2',
    ]);
    expect(Nicknames.search('centro', EVERYONE)[0]?.id).toBe('obra-1');
  });

  it('põe primeiro quem foi chamado pelo nome inteiro', () => {
    const everyone: readonly Findable[] = [
      ...EVERYONE,
      { kind: 'WORKER', id: 'func-03', name: 'Bravo', nicknames: [] },
    ];
    expect(Nicknames.search('bravo', everyone).map((each) => each.id)).toEqual([
      'func-03',
      'func-02',
    ]);
  });

  it('busca vazia não acha nada', () => {
    expect(Nicknames.search('   ', EVERYONE)).toEqual([]);
  });
});
