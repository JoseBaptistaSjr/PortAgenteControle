import { describe, expect, it } from 'vitest';

// Teste de andaime: prova que TypeScript e Vitest estão de pé antes de existir
// domínio. Sai quando o primeiro módulo chegar — dinheiro, na próxima fatia.
describe('andaime', () => {
  it('roda TypeScript sob tipagem estrita', () => {
    const centavos = 13755;
    expect(centavos).toBe(13755);
  });

  it('mostra por que dinheiro é inteiro de centavos', () => {
    // O motivo do ADR 0001, item 5, em uma linha: o saldo de um adiantamento
    // quitado tem de ser zero, e com fração ele não é.
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(10 + 20).toBe(30);
  });
});
