import { describe, expect, it } from 'vitest';
import { company } from '../src/company.js';

describe('quem emite o recibo', () => {
  it('guarda nome e cidade sem espaços nas pontas', () => {
    expect(
      company('  Construtora Exemplo Ltda ', ' Cidade Inventada '),
    ).toEqual({ name: 'Construtora Exemplo Ltda', city: 'Cidade Inventada' });
  });

  it('recusa nome vazio: o recibo diria de quem se recebeu sem dizer', () => {
    expect(() => company('   ', 'Cidade Inventada')).toThrow(
      'Nome da empresa não pode ser vazio.',
    );
  });

  it('recusa cidade vazia, porque ela é a praça do recibo', () => {
    expect(() => company('Construtora Exemplo Ltda', '')).toThrow(
      'Cidade da empresa não pode ser vazia: é a praça do recibo.',
    );
  });
});
