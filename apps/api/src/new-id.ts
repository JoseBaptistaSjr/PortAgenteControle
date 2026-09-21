import { randomUUID } from 'node:crypto';

/**
 * O identificador de um registro novo, num lugar só.
 *
 * Legível de propósito — `lembrete-2026-08-27-3f9c1a2b` —, porque ele aparece
 * no endereço, no histórico e numa consulta ao banco. As partes dizem o que é
 * e de quando; o sufixo sorteado é o que garante que dois registros feitos no
 * mesmo instante não colidam.
 *
 * É a única porta: o lint recusa `randomUUID` e `Date.now()` fora daqui. Um id
 * feito do relógio colide quando dois nascem no mesmo milissegundo, e foi o que
 * já aconteceu com o adiantamento.
 */
export function newId(...parts: readonly string[]): string {
  return [...parts, randomUUID().slice(0, 8)].join('-');
}
