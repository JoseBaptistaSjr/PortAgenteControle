import type { FastifyInstance } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import { DomainError, Periods, WorkDates } from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import * as present from '../presenter.js';
import { body, NO_BODY, TEXT } from './body.js';

/**
 * A quinzena da empresa: abrir, fechar, reabrir e arquivar.
 */
export function registerPeriods(
  app: FastifyInstance,
  repository: Repository,
  clock: Clock,
): void {
  /**
   * The company's periods, with no site in sight — archived ones included,
   * and saying so. This is where an archived period is still found.
   */
  app.get('/periodos', async () => {
    const periods = await repository.periods();
    return periods.map((record) => ({
      id: record.id,
      ...present.period(record.period),
      archivedOn: record.archivedOn ?? null,
    }));
  });

  /**
   * Criar um fechamento, com as datas que o operador escolheu.
   *
   * Ele nasce `NOT_OPENED`: existe, e ainda não recebe lançamento. É o estado
   * que o enum sempre teve e que nada alcançava.
   */
  app.post<{ Body: { start?: string; end?: string } }>(
    '/periodos',
    body({ start: TEXT, end: TEXT }),
    async (request, reply) => {
      const body = request.body;
      if (body.start === undefined || body.end === undefined) {
        throw new DomainError(
          'Informe a data inicial e a final do fechamento.',
        );
      }

      const start = WorkDates.workDate(body.start);
      const end = WorkDates.workDate(body.end);
      // Constrói o período para o domínio recusar o intervalo invertido antes
      // de qualquer coisa tocar o banco.
      Periods.period(start, end, 'NOT_OPENED');

      // Dois fechamentos sobre o mesmo dia fariam o dia ser apurado duas
      // vezes, e pago duas vezes: o lançamento é único por pessoa e dia, então
      // o segundo período leria o dia como vazio — presença — e pagaria.
      const overlapping = await repository.periodsOverlapping(start, end);
      if (overlapping.length > 0) {
        const conflito = overlapping
          .map(
            (each) =>
              `${WorkDates.format(each.period.start)} a ${WorkDates.format(each.period.end)}`,
          )
          .join(', ');
        throw new DomainError(
          `Já existe fechamento cobrindo esses dias (${conflito}): um dia pertence a um fechamento só, senão seria apurado duas vezes.`,
        );
      }

      // Derivado das datas, e não escolhido por quem chama: o fechamento é
      // um por intervalo, e o id diz qual é o intervalo.
      const id = `fechamento-${body.start}-${body.end}`;
      await repository.createPeriod({ id, start, end });

      reply.code(201);
      return {
        id,
        ...present.period(Periods.period(start, end, 'NOT_OPENED')),
      };
    },
  );

  /** Abrir o fechamento: daqui em diante ele recebe lançamento. */
  app.post<{ Params: { periodId: string } }>(
    '/periodos/:periodId/abertura',
    NO_BODY,
    async (request) => {
      const record = await repository.period(request.params.periodId);
      if (record.period.status !== 'NOT_OPENED') {
        throw new DomainError(
          'Só se abre fechamento que ainda não foi aberto: este já passou desse ponto.',
        );
      }
      await repository.openPeriod(record.id);
      return { id: record.id, status: 'OPEN' };
    },
  );

  /**
   * Fechar a quinzena: é a revisão da empresa inteira, e é o ato que congela a
   * base de remuneração. Fechar é da empresa, e por isso não leva obra no
   * endereço.
   */
  app.post<{ Params: { periodId: string } }>(
    '/periodos/:periodId/fechamento',
    NO_BODY,
    async (request) => {
      const record = await repository.period(request.params.periodId);
      if (record.period.status !== 'OPEN') {
        throw new DomainError(
          'Só se fecha período aberto: este não está em apuração.',
        );
      }
      Periods.refuseClosingBeforeTheEnd(record.period, clock.today());
      await repository.closePeriod(record.id);
      return { id: record.id, status: 'CLOSED' };
    },
  );

  /**
   * Reabrir uma quinzena fechada para corrigir.
   *
   * Os recibos já emitidos podem deixar de bater, e a tela avisa antes. A base
   * congelada fica: reabrir corrige a grade e as parcelas, não a diária da
   * época.
   */
  app.post<{ Params: { periodId: string } }>(
    '/periodos/:periodId/reabertura',
    NO_BODY,
    async (request) => {
      const record = await repository.period(request.params.periodId);
      if (record.period.status !== 'CLOSED') {
        throw new DomainError(
          'Só se reabre período fechado: este já está aberto para correção.',
        );
      }
      Periods.refuseReopeningArchived(record.archivedOn !== undefined);
      await repository.reopenPeriod(record.id);
      return { id: record.id, status: 'OPEN' };
    },
  );

  /**
   * Arquivar: tirar um fechamento fechado da lista do dia a dia.
   *
   * Nada mais muda — ele continua fechado, com recibo, relatórios e apuração
   * consultáveis pelo endereço, e na lista de arquivados (ADR 0018).
   */
  app.post<{ Params: { periodId: string } }>(
    '/periodos/:periodId/arquivamento',
    NO_BODY,
    async (request) => {
      const record = await repository.period(request.params.periodId);
      Periods.refuseArchiving(record.period, record.archivedOn !== undefined);
      const today = clock.today();
      await repository.archivePeriod(record.id, today);
      return { id: record.id, archivedOn: today };
    },
  );

  app.post<{ Params: { periodId: string } }>(
    '/periodos/:periodId/desarquivamento',
    NO_BODY,
    async (request) => {
      const record = await repository.period(request.params.periodId);
      Periods.refuseUnarchiving(record.archivedOn !== undefined);
      await repository.unarchivePeriod(record.id);
      return { id: record.id, archivedOn: null };
    },
  );
}
