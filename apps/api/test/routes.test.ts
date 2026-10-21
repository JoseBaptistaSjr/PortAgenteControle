import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { fixedClock, WorkDates } from '@portagentecontrole/domain';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { Repository } from '../src/repository.js';
import { registerRoutes } from '../src/routes/index.js';

/**
 * O inventário das rotas, uma a uma — conferido sem banco.
 *
 * As rotas moram em arquivos por recurso, e `registerRoutes` só os compõe.
 * Quem move uma rota de arquivo não pode deixá-la para trás no caminho: o
 * módulo esquecido não quebra nada que o compilador veja, e some em silêncio
 * até alguém clicar no botão que chamava aquele endereço.
 *
 * Por isso a lista é escrita à mão aqui. Rota nova entra nesta lista de
 * propósito, e não por acidente.
 */
const ROTAS = [
  'DELETE /funcionarios/:workerId/movimentacoes/:movementId',
  'DELETE /funcionarios/:workerId/situacoes/:leaveId',
  'DELETE /lembretes/:reminderId',
  'DELETE /obras/:siteId/checkpoints/:checkpointId',
  'DELETE /periodos/:periodId/adiantamentos/:advanceId/parcela',
  'DELETE /periodos/:periodId/obras/:siteId/abono-do-dia/:day',
  'DELETE /periodos/:periodId/obras/:siteId/lancamentos/:workerId/:day',
  'GET /busca',
  'GET /cesta-basica',
  'GET /cesta-basica.pdf',
  'GET /empresa',
  'GET /empresa/logo',
  'GET /fechamento-mensal',
  'GET /fechamento-mensal.pdf',
  'GET /folhas-diarias.pdf',
  'GET /folhas-semanais.pdf',
  'GET /funcionarios',
  'GET /funcionarios/:workerId/onde-esteve',
  'GET /historico',
  'GET /lembretes',
  'GET /obras',
  'GET /obras/:siteId',
  'GET /obras/:siteId/checkpoints',
  'GET /obras/:siteId/folha-diaria.pdf',
  'GET /obras/:siteId/folha-semanal.pdf',
  'GET /obras/:siteId/folhas-da-semana.pdf',
  'GET /obras/:siteId/funcionarios',
  'GET /painel',
  'GET /periodos',
  'GET /periodos/:periodId/obras/:siteId/adiantamentos',
  'GET /periodos/:periodId/obras/:siteId/apuracao',
  'GET /periodos/:periodId/obras/:siteId/calculo',
  'GET /periodos/:periodId/obras/:siteId/funcionarios/:workerId/recibo',
  'GET /periodos/:periodId/obras/:siteId/historico',
  'GET /periodos/:periodId/obras/:siteId/funcionarios/:workerId/recibo.pdf',
  'GET /periodos/:periodId/obras/:siteId/recibos.pdf',
  'GET /periodos/:periodId/obras/:siteId/resumo',
  'GET /periodos/:periodId/relatorio-fechamento',
  'GET /periodos/:periodId/relatorio-fechamento.pdf',
  'GET /periodos/:periodId/relatorio-remuneracao',
  'GET /periodos/:periodId/relatorio-remuneracao.pdf',
  'GET /recibos-manuais.pdf',
  'GET /saude',
  'PATCH /funcionarios/:workerId',
  'PATCH /obras/:siteId',
  'POST /funcionarios/:workerId/adiantamentos',
  'POST /funcionarios/:workerId/movimentacoes',
  'POST /funcionarios/:workerId/readmissao',
  'POST /funcionarios/:workerId/saida',
  'POST /funcionarios/:workerId/situacoes',
  'POST /funcionarios/:workerId/transferencia',
  'POST /lembretes',
  'POST /obras',
  'POST /obras/:siteId/checkpoints',
  'POST /obras/:siteId/desativacao',
  'POST /obras/:siteId/funcionarios',
  'POST /obras/:siteId/reativacao',
  'POST /periodos',
  'POST /periodos/:periodId/abertura',
  'POST /periodos/:periodId/adiantamentos/:advanceId/parcela',
  'POST /periodos/:periodId/arquivamento',
  'POST /periodos/:periodId/desarquivamento',
  'POST /periodos/:periodId/fechamento',
  'POST /periodos/:periodId/obras/:siteId/abono-do-dia',
  'POST /periodos/:periodId/obras/:siteId/lancamentos',
  'POST /periodos/:periodId/reabertura',
  'PUT /empresa',
  'PUT /funcionarios/:workerId/apelidos',
  'PUT /funcionarios/:workerId/situacoes/:leaveId/fim',
  'PUT /funcionarios/:workerId/vinculo',
  'PUT /lembretes/:reminderId/concluido',
  'PUT /obras/:siteId/apelidos',
  'PUT /obras/:siteId/checkpoints/:checkpointId/situacao',
  'PUT /periodos/:periodId/funcionarios/:workerId/observacao',
] as const;

describe('as rotas registradas', () => {
  it('são exatamente estas, e nenhuma se perdeu no caminho entre os arquivos', async () => {
    const app = Fastify();
    const vistas: string[] = [];
    app.addHook('onRoute', (rota) => {
      const metodos = Array.isArray(rota.method) ? rota.method : [rota.method];
      for (const metodo of metodos) {
        // `HEAD` é de graça, dado pelo Fastify em toda rota de leitura.
        if (metodo !== 'HEAD') vistas.push(`${metodo} ${rota.url}`);
      }
    });

    registerRoutes(
      app,
      new Repository({} as PrismaClient),
      fixedClock(WorkDates.workDate('2026-08-26')),
    );
    await app.ready();

    expect(vistas.sort()).toEqual([...ROTAS].sort());
    await app.close();
  });
});
