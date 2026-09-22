import type { FastifyInstance } from 'fastify';
import type { Period, WorkDate } from '@portagentecontrole/domain';
import {
  DomainError,
  Leaves,
  Movements,
  Periods,
  WorkDates,
} from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import { newId } from '../new-id.js';
import { sourceOf, leaveKindOf } from './parsing.js';
import { body, NO_BODY, TEXT } from './body.js';

/**
 * Onde a pessoa esteve: a movimentação temporária e os períodos fora do trabalho.
 */
export function registerWhereabouts(
  app: FastifyInstance,
  repository: Repository,
): void {
  /**
   * Onde a pessoa esteve: os trechos do vínculo e as movimentações
   * temporárias, numa linha só. Registro — nada aqui muda a obra do cadastro,
   * a grade ou quem paga a quinzena.
   */
  app.get<{ Params: { workerId: string }; Querystring: { periodo?: string } }>(
    '/funcionarios/:workerId/onde-esteve',
    async (request) => {
      const person = await repository.registrationOf(request.params.workerId);
      // Com `periodo`, só o que toca aquela quinzena: é o que a ficha da
      // pessoa mostra. Sem, a vida inteira, como a tela de onde esteve.
      const within =
        request.query.periodo === undefined
          ? undefined
          : (await repository.period(request.query.periodo)).period;
      const touches = (start: WorkDate, end: WorkDate | undefined): boolean =>
        within === undefined || Periods.overlaps(within, start, end);
      const names = new Map<string, string>(
        (await repository.sites()).map((each) => [each.id, each.name] as const),
      );
      const nameOf = (id: string): string => names.get(id) ?? id;
      const movements = await repository.movementsOf(person.id);
      const leaves = await repository.leavesOf(person.id);
      return {
        worker: { id: person.id, name: person.name, siteId: person.siteId },
        // Afastado, férias e sumido: à parte da linha do tempo de onde ela
        // esteve, porque não dizem onde, e sim que não estava trabalhando.
        leaves: leaves
          .filter((each) => touches(each.start, each.end))
          .map((each) => ({
            id: each.id,
            kind: each.kind,
            start: each.start,
            end: each.end ?? null,
            formatted:
              each.end === undefined
                ? `desde ${WorkDates.format(each.start)}, em aberto`
                : `${WorkDates.format(each.start)} a ${WorkDates.format(each.end)}`,
            note: each.note,
          })),
        whereabouts: Movements.whereabouts(person.history, movements)
          .filter((each) => touches(each.start, each.end))
          .map((each) =>
            each.kind === 'VINCULO'
              ? {
                  kind: each.kind,
                  site: nameOf(each.site),
                  start: each.start,
                  end: each.end ?? null,
                  formatted: `${WorkDates.format(each.start)} a ${
                    each.end === undefined ? 'hoje' : WorkDates.format(each.end)
                  }`,
                }
              : {
                  kind: each.kind,
                  id: each.id,
                  from: nameOf(each.from),
                  site: nameOf(each.to),
                  start: each.start,
                  end: each.end,
                  formatted: `${WorkDates.format(each.start)} a ${WorkDates.format(each.end)}`,
                  reason: each.reason,
                  reportedBy: each.reportedBy,
                  source: each.source,
                },
          ),
      };
    },
  );

  /**
   * Afastado, de férias ou sumido: períodos da pessoa, com o fim em aberto
   * enquanto ninguém sabe. Nada aqui alcança uma quinzena fechada — mudaria o
   * valor dela depois de fechada.
   */
  const closedPeriods = async (): Promise<readonly Period[]> =>
    (await repository.periods())
      .filter((record) => record.period.status === 'CLOSED')
      .map((record) => record.period);

  app.post<{
    Params: { workerId: string };
    Body: { kind?: string; start?: string; end?: string; note?: string };
  }>(
    '/funcionarios/:workerId/situacoes',
    body({ kind: TEXT, start: TEXT, end: TEXT, note: TEXT }),
    async (request, reply) => {
      const body = request.body;
      if (body.start === undefined) {
        throw new DomainError('Informe o primeiro dia do período.');
      }
      const person = await repository.registrationOf(request.params.workerId);
      const subject = Leaves.leave(
        {
          kind: leaveKindOf(body.kind),
          start: WorkDates.workDate(body.start),
          end:
            body.end === undefined || body.end === ''
              ? undefined
              : WorkDates.workDate(body.end),
          note: body.note ?? '',
        },
        person.history,
        await repository.leavesOf(person.id),
      );
      Leaves.refuseReachingClosed(subject, await closedPeriods());
      const id = newId('situacao', subject.start);
      await repository.createLeave(id, person.id, subject);
      reply.code(201);
      return { id };
    },
  );

  /**
   * Dar fim a um período — o sumido que voltou, o afastado que teve alta — ou
   * corrigir o fim. Só os dias que mudam são conferidos contra as quinzenas
   * fechadas: o período pode ter atravessado uma que fechou com ele em aberto.
   */
  app.put<{
    Params: { workerId: string; leaveId: string };
    Body: { end?: string };
  }>(
    '/funcionarios/:workerId/situacoes/:leaveId/fim',
    body({ end: TEXT }),
    async (request) => {
      if (request.body.end === undefined || request.body.end === '') {
        throw new DomainError('Informe o último dia do período.');
      }
      const end = WorkDates.workDate(request.body.end);
      const person = await repository.registrationOf(request.params.workerId);
      const all = await repository.leavesOf(person.id);
      const current = all.find((each) => each.id === request.params.leaveId);
      if (current === undefined) {
        throw new DomainError('Período não encontrado.');
      }
      const changed = Leaves.leave(
        { ...current, end },
        person.history,
        all.filter((each) => each.id !== current.id),
      );
      const moved =
        current.end !== undefined && WorkDates.isBefore(current.end, end)
          ? { start: WorkDates.nextDay(current.end), end }
          : { start: WorkDates.nextDay(end), end: current.end };
      Leaves.refuseReachingClosed(moved, await closedPeriods());
      await repository.setLeaveEnd(current.id, end);
      return { id: current.id, end: changed.end };
    },
  );

  app.delete<{ Params: { workerId: string; leaveId: string } }>(
    '/funcionarios/:workerId/situacoes/:leaveId',
    NO_BODY,
    async (request) => {
      const current = (await repository.leavesOf(request.params.workerId)).find(
        (each) => each.id === request.params.leaveId,
      );
      if (current === undefined) {
        throw new DomainError('Período não encontrado.');
      }
      Leaves.refuseReachingClosed(current, await closedPeriods());
      await repository.deleteLeave(request.params.workerId, current.id);
      return { ok: true };
    },
  );

  app.post<{
    Params: { workerId: string };
    Body: {
      toSiteId?: string;
      start?: string;
      end?: string;
      reason?: string;
      reportedBy?: string;
      source?: string;
    };
  }>(
    '/funcionarios/:workerId/movimentacoes',
    body({
      toSiteId: TEXT,
      start: TEXT,
      end: TEXT,
      reason: TEXT,
      reportedBy: TEXT,
      source: TEXT,
    }),
    async (request, reply) => {
      const body = request.body;
      if (
        body.toSiteId === undefined ||
        body.start === undefined ||
        body.end === undefined
      ) {
        throw new DomainError(
          'Informe a obra de destino e o primeiro e o último dia da movimentação.',
        );
      }
      const person = await repository.registrationOf(request.params.workerId);
      const destination = await repository.site(body.toSiteId);
      const subject = Movements.movement(
        {
          to: destination.id,
          start: WorkDates.workDate(body.start),
          end: WorkDates.workDate(body.end),
          reason: body.reason ?? '',
          reportedBy: body.reportedBy ?? '',
          source: sourceOf(body.source),
        },
        person.history,
        await repository.movementsOf(person.id),
      );
      const id = newId('movimentacao', subject.start);
      await repository.createMovement(id, person.id, subject);
      reply.code(201);
      return { id };
    },
  );

  app.delete<{ Params: { workerId: string; movementId: string } }>(
    '/funcionarios/:workerId/movimentacoes/:movementId',
    NO_BODY,
    async (request) => {
      await repository.deleteMovement(
        request.params.workerId,
        request.params.movementId,
      );
      return { ok: true };
    },
  );
}
