import { describe, expect, it } from 'vitest';
import { fixedClock, WorkDates } from '@portagentecontrole/domain';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { ACTIONS } from '../src/history.js';
import { Repository } from '../src/repository.js';
import { buildServer } from '../src/server.js';

/**
 * Uma página aberta no mesmo navegador não escreve na instância — conferido
 * rota por rota, sem banco.
 *
 * O que uma página de outra origem consegue mandar sem o navegador perguntar
 * antes é um POST sem corpo, com `text/plain` ou como formulário. Antes, as
 * sete rotas de gesto — abrir, fechar, reabrir, arquivar e desarquivar
 * quinzena, desativar e reativar obra — executavam com qualquer um dos três.
 *
 * A lista de rotas vem do histórico, que já obriga toda escrita a ter rótulo:
 * uma rota nova entra aqui sozinha.
 */
const offline = new Repository({} as PrismaClient);
const clock = fixedClock(WorkDates.workDate('2026-08-26'));

const SIMPLE_REQUESTS = [
  { name: 'sem corpo', headers: {}, payload: undefined },
  {
    name: 'text/plain',
    headers: { 'content-type': 'text/plain' },
    payload: '{"x":1}',
  },
  {
    name: 'formulário',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload: 'x=1',
  },
] as const;

const addressOf = (route: string): string =>
  route.replace(/:(\w+)/g, (_match, name: string) =>
    name === 'day' ? '2026-08-20' : `x-${name}`,
  );

describe('escrita que não chega em JSON', () => {
  it('é recusada em toda rota de escrita, antes de chegar a ela', async () => {
    const app = buildServer(offline, clock);
    const passed: string[] = [];

    for (const action of Object.keys(ACTIONS)) {
      const [method, route] = action.split(' ') as [string, string];
      for (const each of SIMPLE_REQUESTS) {
        const response = await app.inject({
          method: method as 'POST',
          url: addressOf(route),
          headers: each.headers,
          ...(each.payload === undefined ? {} : { payload: each.payload }),
        });
        if (response.statusCode !== 415) {
          passed.push(`${action} · ${each.name} → ${response.statusCode}`);
        }
      }
    }

    expect(passed).toEqual([]);
    await app.close();
  });

  it('diz por que, e o que pode ter acontecido', async () => {
    const app = buildServer(offline, clock);
    const response = await app.inject({
      method: 'POST',
      url: '/periodos/quinzena-2/reabertura',
    });

    expect(response.statusCode).toBe(415);
    expect((response.json() as { erro: string }).erro).toBe(
      'Esta alteração foi recusada: toda escrita precisa chegar como JSON, e esta chegou sem tipo. Se não foi você, uma página aberta no navegador pode ter tentado fazê-la sozinha.',
    );
    await app.close();
  });

  it('leitura não precisa de nada: ela não muda a instância', async () => {
    const app = buildServer(offline, clock);
    const response = await app.inject({ method: 'GET', url: '/saude' });

    expect(response.statusCode).toBe(200);
    await app.close();
  });
});
