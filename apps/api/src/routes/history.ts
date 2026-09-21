import type { FastifyInstance } from 'fastify';
import { DomainError } from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import { details as historyDetails } from '../history.js';

/**
 * O histórico das escritas: quem mexeu em quê, e quando — a leitura dele.
 *
 * "Reading" no nome porque quem **grava** o histórico é o gancho de
 * `../history.ts`, e as duas funções conviveriam com o mesmo nome em quem
 * importa as duas.
 */
export function registerHistoryReading(
  app: FastifyInstance,
  repository: Repository,
): void {
  /**
   * O histórico de alterações, do mais recente para o mais antigo, uma página
   * por vez: `antes` é o número da última linha da página anterior.
   */
  app.get<{ Querystring: { antes?: string; limite?: string } }>(
    '/historico',
    async (request) => {
      const limit = Number(request.query.limite ?? '100');
      if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
        throw new DomainError('O limite do histórico vai de 1 a 500 linhas.');
      }
      const before =
        request.query.antes === undefined
          ? undefined
          : Number(request.query.antes);
      if (before !== undefined && !Number.isInteger(before)) {
        throw new DomainError('Informe em "antes" o número de uma linha.');
      }
      // Os detalhes já redigidos: data e dinheiro se formatam aqui, num lugar
      // só, como em toda resposta desta API.
      return (await repository.history(limit, before)).map((record) => ({
        ...record,
        details: historyDetails(record),
      }));
    },
  );
}
