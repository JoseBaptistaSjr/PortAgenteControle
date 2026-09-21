import type { FastifyInstance } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import {
  DomainError,
  FoodBaskets,
  reminderText,
  WorkDates,
} from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import { newId } from '../new-id.js';
import { monthFrom } from './parsing.js';
import { body, NO_BODY, TEXT, FLAG } from './body.js';

/**
 * A agenda do escritório: os lembretes de um mês, anotados à mão.
 */
export function registerReminders(
  app: FastifyInstance,
  repository: Repository,
  clock: Clock,
): void {
  /**
   * A agenda do escritório: os lembretes de um mês, anotados à mão.
   *
   * Sem mês, é o de hoje — o relógio é o da instância, o mesmo da apuração.
   * O calendário não mostra dado do sistema: só o que alguém escreveu aqui.
   */
  app.get<{ Querystring: { mes?: string } }>('/lembretes', async (request) => {
    const today = clock.today();
    const month =
      request.query.mes === undefined
        ? FoodBaskets.month(
            WorkDates.partsOf(today).year,
            WorkDates.partsOf(today).month,
          )
        : monthFrom(request.query.mes);
    const range = FoodBaskets.periodOf(month);
    const reminders = await repository.reminders(range.start, range.end);
    return {
      month: `${month.year}-${String(month.month).padStart(2, '0')}`,
      today,
      reminders: reminders.map((each) => ({
        ...each,
        formatted: WorkDates.format(each.day),
      })),
    };
  });

  app.post<{ Body: { day?: string; text?: string } }>(
    '/lembretes',
    body({ day: TEXT, text: TEXT }),
    async (request, reply) => {
      if (request.body.day === undefined) {
        throw new DomainError('Informe o dia do lembrete.');
      }
      const day = WorkDates.workDate(request.body.day);
      const text = reminderText(request.body.text ?? '');
      const id = newId('lembrete', day);
      await repository.createReminder({ id, day, text });
      reply.code(201);
      return { id, day, text, done: false };
    },
  );

  app.put<{ Params: { reminderId: string }; Body: { done?: boolean } }>(
    '/lembretes/:reminderId/concluido',
    body({ done: FLAG }),
    async (request) => {
      if (typeof request.body.done !== 'boolean') {
        throw new DomainError('Diga se o lembrete está concluído ou não.');
      }
      await repository.setReminderDone(
        request.params.reminderId,
        request.body.done,
      );
      return { id: request.params.reminderId, done: request.body.done };
    },
  );

  app.delete<{ Params: { reminderId: string } }>(
    '/lembretes/:reminderId',
    NO_BODY,
    async (request) => {
      await repository.deleteReminder(request.params.reminderId);
      return { ok: true };
    },
  );
}
