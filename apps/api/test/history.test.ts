import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { fixedClock, WorkDates } from '@portagentecontrole/domain';
import { ACTIONS, details, registerHistory } from '../src/history.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { Repository } from '../src/repository.js';
import { registerRoutes } from '../src/routes/index.js';

/**
 * Nenhuma rota de escrita escapa do histórico — verificado sem banco.
 *
 * As rotas são só registradas, nunca chamadas: o repositório não é tocado, e
 * por isso um cliente de banco vazio basta.
 */
const offline = new Repository({} as PrismaClient);
const clock = fixedClock(WorkDates.workDate('2026-08-26'));

describe('o histórico de alterações', () => {
  it('toda rota de escrita tem rótulo, e todo rótulo é de uma rota que existe', async () => {
    const app = Fastify();
    const seen = registerHistory(app, offline);
    registerRoutes(app, offline, clock);
    await app.ready();

    // Um a um: rota sem rótulo impede o servidor de subir, e rótulo sem rota
    // seria o histórico prometendo registrar o que nem existe mais.
    expect([...seen].sort()).toEqual(Object.keys(ACTIONS).sort());
    await app.close();
  });

  it('uma rota de escrita nova, sem rótulo, impede o servidor de subir', () => {
    const app = Fastify();
    registerHistory(app, offline);
    expect(() =>
      app.post('/uma-escrita-nova', async () => ({ ok: true })),
    ).toThrow(/não tem rótulo no histórico/);
  });

  it('rota de leitura não precisa de rótulo: ela não muda nada', async () => {
    const app = Fastify();
    registerHistory(app, offline);
    app.get('/uma-leitura-nova', async () => ({ ok: true }));
    await expect(app.ready()).resolves.toBeDefined();
    await app.close();
  });
});

describe('o que uma linha do histórico diz', () => {
  it('fala a língua do escritório: campo em português, data e dinheiro como se lê', () => {
    expect(
      details({
        params: { periodId: 'quinzena-2', siteId: 'obra-1' },
        body: {
          workerId: 'func-01',
          day: '2026-08-21',
          kind: 'SICK_NOTE',
          waived: false,
        },
      }),
    ).toEqual([
      'fechamento: quinzena-2',
      'obra: obra-1',
      'funcionário: func-01',
      'dia: 21/08/2026',
      'tipo: atestado',
      'abonado: não',
    ]);
  });

  it('dinheiro em centavos sai como dinheiro, e ausente não vira zero', () => {
    expect(
      details({
        params: {},
        body: { amountCents: 150000, dailyWageCents: null },
      }),
    ).toEqual(['diária: sem valor', 'valor: R$ 1.500,00']);
  });

  it('põe os campos sempre na mesma ordem, e texto em branco é sem valor', () => {
    expect(
      details({
        params: { siteId: 'obra-1', periodId: 'quinzena-2' },
        body: { text: '   ', day: '2026-08-24' },
      }),
    ).toEqual([
      'fechamento: quinzena-2',
      'obra: obra-1',
      'dia: 24/08/2026',
      'texto: sem valor',
    ]);
  });

  it('corpo vazio não diz nada além do endereço', () => {
    expect(details({ params: { periodId: 'q' }, body: null })).toEqual([
      'fechamento: q',
    ]);
  });
});
