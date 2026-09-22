import { describe, expect, it } from 'vitest';
import { targetSize } from '../src/logo.js';

describe('o tamanho do logo que sobe', () => {
  it('reduz a foto grande para a altura que o recibo usa, na mesma proporção', () => {
    expect(targetSize({ width: 2400, height: 800 })).toEqual({
      width: 900,
      height: 300,
    });
  });

  it('deixa intacto o logo que já cabe — sem recodificar à toa', () => {
    expect(targetSize({ width: 600, height: 150 })).toBeUndefined();
    expect(targetSize({ width: 1200, height: 300 })).toBeUndefined();
    expect(targetSize({ width: 1, height: 1 })).toBeUndefined();
  });

  it('segura também a largura, para o logo muito largo', () => {
    expect(targetSize({ width: 4000, height: 500 })).toEqual({
      width: 1200,
      height: 150,
    });
  });

  it('e o muito alto, sem chegar a zero pixel de largura', () => {
    expect(targetSize({ width: 100, height: 2000 })).toEqual({
      width: 15,
      height: 300,
    });
    expect(targetSize({ width: 1, height: 5000 })).toEqual({
      width: 1,
      height: 300,
    });
  });
});
