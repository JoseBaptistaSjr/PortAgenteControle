import type { FastifyInstance } from 'fastify';
import { DomainError } from '@portagentecontrole/domain';
import type { HistoryRecord, Repository } from '../repository.js';
import { asObject, brief, details as historyDetails } from '../history.js';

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

  /**
   * As últimas alterações de uma obra numa quinzena, para a coluna lateral da
   * apuração: o que foi escrito sobre esta quinzena, e desta obra.
   *
   * Uma linha é da obra quando o endereço dela diz a obra; quando diz só a
   * pessoa — a observação — ou só o adiantamento — a parcela —, quando a
   * pessoa é desta obra na quinzena. O que é da quinzena inteira — abrir,
   * fechar, reabrir — vale para todas.
   */
  app.get<{
    Params: { periodId: string; siteId: string };
    Querystring: { limite?: string };
  }>('/periodos/:periodId/obras/:siteId/historico', async (request) => {
    const limit = Number(request.query.limite ?? '5');
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new DomainError(
        'O limite das últimas alterações vai de 1 a 50 linhas.',
      );
    }
    const { periodId, siteId } = request.params;
    const record = await repository.sitePeriod(periodId, siteId);
    const workers = new Map(
      (await repository.tallyInputs(record)).map(
        (input) => [String(input.worker.id), input.worker.name] as const,
      ),
    );
    const advances = new Map(
      (await repository.advancesOfSite(siteId, record.sitePeriod.period)).map(
        (advance) => [advance.id, advance.workerName] as const,
      ),
    );

    const nameOf = (line: Pick<HistoryRecord, 'params' | 'body'>) => {
      const params = asObject(line.params);
      const worker = params['workerId'] ?? asObject(line.body)['workerId'];
      const advance = params['advanceId'];
      return typeof worker === 'string'
        ? workers.get(worker)
        : typeof advance === 'string'
          ? advances.get(advance)
          : undefined;
    };
    const belongs = (line: HistoryRecord): boolean => {
      const params = asObject(line.params);
      if (params['siteId'] !== undefined) return params['siteId'] === siteId;
      if (params['workerId'] !== undefined || params['advanceId'] !== undefined)
        return nameOf(line) !== undefined;
      return true;
    };

    return (await repository.historyOfPeriod(periodId))
      .filter(belongs)
      .slice(0, limit)
      .map((line) => ({ id: line.id, at: line.at, text: brief(line, nameOf) }));
  });
}
