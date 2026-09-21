import { describe, expect, it } from 'vitest';
import { fixedClock, WorkDates } from '@portagentecontrole/domain';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { Repository } from '../src/repository.js';
import { buildServer } from '../src/server.js';

/**
 * A recusa de protocolo — o que o Fastify recusa antes de a rota existir —
 * sai com o código certo e em português. Sem banco: nada chega à rota.
 *
 * Antes, só 400 e 404 tinham caminho no tratador de erro, e passavam adiante a
 * mensagem do Fastify, em inglês — foi assim que "Body cannot be empty when
 * content-type is set to 'application/json'" chegou à tela no primeiro dia de
 * uso real. Qualquer outro 4xx virava 500, "erro interno", e ia para o log
 * como defeito do servidor.
 */
const offline = new Repository({} as PrismaClient);
const clock = fixedClock(WorkDates.workDate('2026-08-26'));
const JSON_HEADER = { 'content-type': 'application/json' };
const erroDe = (response: { json: () => unknown }): string =>
  (response.json() as { erro: string }).erro;

describe('a recusa de protocolo', () => {
  it('JSON quebrado: 400, em português', async () => {
    const app = buildServer(offline, clock);
    const response = await app.inject({
      method: 'POST',
      url: '/lembretes',
      headers: JSON_HEADER,
      payload: '{"day":',
    });

    expect(response.statusCode).toBe(400);
    expect(erroDe(response)).toBe(
      'O que chegou não é um JSON válido. Se veio da tela, recarregue a página e tente de novo.',
    );
    await app.close();
  });

  it('diz ser JSON e chega vazio: 400, em português', async () => {
    const app = buildServer(offline, clock);
    const response = await app.inject({
      method: 'POST',
      url: '/lembretes',
      headers: JSON_HEADER,
      payload: '',
    });

    expect(response.statusCode).toBe(400);
    expect(erroDe(response)).toBe(
      'A requisição diz que manda JSON, mas chegou vazia.',
    );
    await app.close();
  });

  it('um 4xx sem frase própria mantém o código, e não vira "erro interno"', async () => {
    const app = buildServer(offline, clock);
    // Uma leitura, para não passar pelas cobranças de escrita.
    app.get('/recusa-qualquer', async () => {
      throw Object.assign(new Error('Too Many Requests'), { statusCode: 429 });
    });
    const response = await app.inject({
      method: 'GET',
      url: '/recusa-qualquer',
    });

    expect(response.statusCode).toBe(429);
    expect(erroDe(response)).toBe(
      'A requisição não pôde ser atendida (código 429).',
    );
    await app.close();
  });

  it('a recusa do esquema continua dizendo o campo', async () => {
    const app = buildServer(offline, clock);
    const response = await app.inject({
      method: 'POST',
      url: '/lembretes',
      payload: { day: 7 },
    });

    expect(response.statusCode).toBe(400);
    expect(erroDe(response)).toBe('O campo "dia" precisa ser um texto.');
    await app.close();
  });
});
