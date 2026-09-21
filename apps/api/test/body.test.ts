import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { fixedClock, WorkDates } from '@portagentecontrole/domain';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { Repository } from '../src/repository.js';
import { requireBodySchema } from '../src/routes/body.js';
import { buildServer } from '../src/server.js';

/**
 * O corpo de uma escrita, conferido na borda — sem banco.
 *
 * Nenhuma destas requisições chega à rota: o esquema as recusa antes, e por
 * isso um cliente de banco vazio basta.
 */
const offline = new Repository({} as PrismaClient);
const clock = fixedClock(WorkDates.workDate('2026-08-26'));
const erroDe = (resposta: { json: () => unknown }): string =>
  (resposta.json() as { erro: string }).erro;

describe('o corpo que chega numa escrita', () => {
  it('com o tipo errado é recusado na borda, em português', async () => {
    const app = buildServer(offline, clock);
    const resposta = await app.inject({
      method: 'PUT',
      url: '/periodos/quinzena-2/funcionarios/func-01/observacao',
      payload: { text: 12345 },
    });

    // Antes, o número atravessava a rota e estourava num `.trim()` lá dentro:
    // 500 na tela, e a frase que a pessoa lia era "erro interno".
    expect(resposta.statusCode).toBe(400);
    expect(erroDe(resposta)).toBe('O campo "texto" precisa ser um texto.');
    await app.close();
  });

  it('diz qual é o campo, mesmo quando ele aceita duas formas', async () => {
    const app = buildServer(offline, clock);
    const resposta = await app.inject({
      method: 'PUT',
      url: '/funcionarios/func-01/vinculo',
      payload: { start: '2026-08-01', end: 7 },
    });

    expect(resposta.statusCode).toBe(400);
    expect(erroDe(resposta)).toBe(
      'O campo "fim" precisa ser um texto ou vazio.',
    );
    await app.close();
  });

  it('em dinheiro, recusa o que não é número inteiro', async () => {
    const app = buildServer(offline, clock);
    const resposta = await app.inject({
      method: 'POST',
      url: '/funcionarios/func-01/adiantamentos',
      payload: { totalCents: '900,00' },
    });

    expect(resposta.statusCode).toBe(400);
    expect(erroDe(resposta)).toBe(
      'O campo "valor" precisa ser um número inteiro.',
    );
    await app.close();
  });

  it('quando não é um objeto, diz que falta o corpo', async () => {
    const app = buildServer(offline, clock);
    const resposta = await app.inject({
      method: 'POST',
      url: '/lembretes',
      headers: { 'content-type': 'application/json' },
      payload: '"só um texto"',
    });

    expect(resposta.statusCode).toBe(400);
    expect(erroDe(resposta)).toBe(
      'Esta requisição precisa de um corpo em JSON, com os campos da tela.',
    );
    await app.close();
  });
});

describe('a cobrança de declarar o corpo', () => {
  it('uma rota de escrita nova, sem dizer o que aceita, impede o servidor de subir', () => {
    const app = Fastify();
    requireBodySchema(app);
    expect(() =>
      app.post('/uma-escrita-nova', async () => ({ ok: true })),
    ).toThrow(/não diz que corpo aceita/);
  });

  it('rota de leitura não precisa declarar nada: ela não recebe corpo', async () => {
    const app = Fastify();
    requireBodySchema(app);
    app.get('/uma-leitura-nova', async () => ({ ok: true }));
    await expect(app.ready()).resolves.toBeDefined();
    await app.close();
  });
});
