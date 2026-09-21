import type { FastifyInstance } from 'fastify';
import {
  DomainError,
  Checkpoints,
  WorkDates,
} from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import { newId } from '../new-id.js';
import { checkpointKindOf, checkpointStatusOf } from './parsing.js';
import { body, NO_BODY, TEXT } from './body.js';

/**
 * As coletas do encarregado, registradas na obra.
 */
export function registerCheckpoints(
  app: FastifyInstance,
  repository: Repository,
): void {
  /**
   * Os checkpoints de encarregado de uma obra: cada coleta de informação,
   * com quem informou, quem recebeu, o período e o que foi dito. Registro —
   * nada aqui lança dia nem calcula valor.
   */
  app.get<{ Params: { siteId: string } }>(
    '/obras/:siteId/checkpoints',
    async (request) => {
      await repository.site(request.params.siteId);
      return (await repository.checkpointsOf(request.params.siteId)).map(
        (each) => ({
          ...each,
          collectedOnFormatted: WorkDates.format(each.collectedOn),
          covers: `${WorkDates.format(each.coversFrom)} a ${WorkDates.format(each.coversTo)}`,
        }),
      );
    },
  );

  app.post<{
    Params: { siteId: string };
    Body: {
      collectedOn?: string;
      kind?: string;
      coversFrom?: string;
      coversTo?: string;
      reportedBy?: string;
      receivedBy?: string;
      summary?: string;
      notes?: string;
    };
  }>(
    '/obras/:siteId/checkpoints',
    body({
      collectedOn: TEXT,
      kind: TEXT,
      coversFrom: TEXT,
      coversTo: TEXT,
      reportedBy: TEXT,
      receivedBy: TEXT,
      summary: TEXT,
      notes: TEXT,
    }),
    async (request, reply) => {
      const body = request.body;
      if (
        body.collectedOn === undefined ||
        body.coversFrom === undefined ||
        body.coversTo === undefined
      ) {
        throw new DomainError(
          'Informe a data da coleta e o primeiro e o último dia que ela cobre.',
        );
      }
      const site = await repository.site(request.params.siteId);
      const subject = Checkpoints.checkpoint({
        collectedOn: WorkDates.workDate(body.collectedOn),
        kind: checkpointKindOf(body.kind),
        coversFrom: WorkDates.workDate(body.coversFrom),
        coversTo: WorkDates.workDate(body.coversTo),
        reportedBy: body.reportedBy ?? '',
        receivedBy: body.receivedBy ?? '',
        summary: body.summary ?? '',
        notes: body.notes ?? '',
      });
      const id = newId('checkpoint', site.id, subject.collectedOn);
      await repository.createCheckpoint(id, site.id, subject);
      reply.code(201);
      return { id, status: subject.status };
    },
  );

  app.put<{
    Params: { siteId: string; checkpointId: string };
    Body: { status?: string };
  }>(
    '/obras/:siteId/checkpoints/:checkpointId/situacao',
    body({ status: TEXT }),
    async (request) => {
      const status = checkpointStatusOf(request.body.status);
      await repository.setCheckpointStatus(
        request.params.siteId,
        request.params.checkpointId,
        status,
      );
      return { id: request.params.checkpointId, status };
    },
  );

  app.delete<{ Params: { siteId: string; checkpointId: string } }>(
    '/obras/:siteId/checkpoints/:checkpointId',
    NO_BODY,
    async (request) => {
      await repository.deleteCheckpoint(
        request.params.siteId,
        request.params.checkpointId,
      );
      return { ok: true };
    },
  );
}
