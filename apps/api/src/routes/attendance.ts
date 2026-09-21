import type { FastifyInstance } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import {
  Attendance,
  ColumnWaivers,
  DomainError,
  Employments,
  Periods,
  periodNote,
  WorkDates,
} from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import * as present from '../presenter.js';
import { kindOf } from './parsing.js';
import { body, NO_BODY, TEXT, FLAG } from './body.js';

/**
 * A grade de uma obra na quinzena: apuração, lançamento, abono e observação.
 */
export function registerAttendance(
  app: FastifyInstance,
  repository: Repository,
  clock: Clock,
): void {
  app.get<{ Params: { periodId: string; siteId: string } }>(
    '/periodos/:periodId/obras/:siteId/apuracao',
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const inputs = await repository.tallyInputs(record);

      return {
        period: {
          id: record.id,
          site: record.siteName,
          siteId: record.sitePeriod.siteId,
          ...present.period(record.sitePeriod.period),
          archivedOn: record.archivedOn ?? null,
        },
        today: clock.today(),
        workers: inputs.map((input) => ({
          id: input.worker.id,
          name: input.worker.name,
          note: input.note,
          tally: present.tally(
            Attendance.tallyPeriod(
              record.sitePeriod,
              input.worker.id,
              input.entries,
              clock,
              input.history,
              input.leaves,
            ),
          ),
        })),
      };
    },
  );

  app.post<{
    Params: { periodId: string; siteId: string };
    Body: {
      workerId?: string;
      day?: string;
      kind?: string;
      waived?: boolean;
    };
  }>(
    '/periodos/:periodId/obras/:siteId/lancamentos',
    body({ workerId: TEXT, day: TEXT, kind: TEXT, waived: FLAG }),
    async (request, reply) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      if (record.sitePeriod.period.status !== 'OPEN') {
        throw new DomainError(
          record.sitePeriod.period.status === 'CLOSED'
            ? 'O período está fechado: reabra-o para corrigir um lançamento.'
            : 'O fechamento ainda não foi aberto: abra-o antes de lançar.',
        );
      }

      const body = request.body;
      if (body.workerId === undefined || body.day === undefined) {
        throw new DomainError('Informe o funcionário e o dia do lançamento.');
      }
      const day = WorkDates.workDate(body.day);
      if (!Periods.covers(record.sitePeriod.period, day)) {
        throw new DomainError(
          `O dia ${WorkDates.format(day)} está fora do período.`,
        );
      }

      // Dia fora do vínculo não recebe lançamento: um atestado ali pagaria um
      // dia que não era da pessoa.
      const person = await repository.registrationOf(body.workerId);
      if (Employments.standingOn(person.history, day) !== 'EMPLOYED') {
        throw new DomainError(
          `${person.name} não tinha vínculo em ${WorkDates.format(day)}: não se lança fora do vínculo.`,
        );
      }
      // Cada obra lança os dias em que a pessoa estava nela.
      const where = Employments.siteOn(person.history, day);
      if (where !== request.params.siteId) {
        const other = await repository.site(where ?? '');
        throw new DomainError(
          `${person.name} estava na obra ${other.name} em ${WorkDates.format(day)}: lance por lá.`,
        );
      }

      const kind = kindOf(body.kind);
      // Só se abona o que zera a gratificação. Marcar qualquer outra coisa
      // seria guardar um estado que o domínio nunca vai ler.
      if (body.waived === true && kind !== 'ABSENCE' && kind !== 'HALF_DAY') {
        throw new DomainError(
          'Só se abona falta ou meia diária: atestado e dia trabalhado não zeram a gratificação, então não há o que abonar.',
        );
      }

      await repository.recordEntry({
        periodId: record.id,
        workerId: body.workerId,
        day,
        kind,
        waived: body.waived === true,
      });

      reply.code(201);
      return { ok: true };
    },
  );

  /**
   * Abonar o dia de uma obra inteira — o feriado —, e desfazer do mesmo jeito.
   *
   * A coluna é de quem estava nesta obra naquele dia, com vínculo. O que muda
   * em cada pessoa é o domínio que decide; aqui se busca a coluna e se grava
   * tudo de uma vez.
   */
  const changeColumn = async (
    periodId: string,
    siteId: string,
    dayText: string | undefined,
    decide: typeof ColumnWaivers.waiveColumn,
  ): Promise<{ changed: number }> => {
    const record = await repository.sitePeriod(periodId, siteId);
    if (record.sitePeriod.period.status !== 'OPEN') {
      throw new DomainError(
        record.sitePeriod.period.status === 'CLOSED'
          ? 'O período está fechado: reabra-o para abonar um dia.'
          : 'O fechamento ainda não foi aberto: abra-o antes de abonar.',
      );
    }
    if (dayText === undefined) {
      throw new DomainError('Informe o dia a abonar.');
    }
    const day = WorkDates.workDate(dayText);
    if (!Periods.covers(record.sitePeriod.period, day)) {
      throw new DomainError(
        `O dia ${WorkDates.format(day)} está fora do período.`,
      );
    }

    const marks = await repository.columnMarks(day);
    const cells = (await repository.tallyInputs(record))
      .filter(
        (input) =>
          Employments.standingOn(input.history, day) === 'EMPLOYED' &&
          Employments.siteOn(input.history, day) === record.sitePeriod.siteId,
      )
      .map((input) => ({
        workerId: input.worker.id,
        entry: input.entries.find((entry) => entry.date === day),
        mark: marks.get(input.worker.id),
      }));

    const changes = decide(day, cells);
    await repository.applyColumn(record.id, day, changes);
    return { changed: changes.length };
  };

  app.post<{
    Params: { periodId: string; siteId: string };
    Body: { day?: string };
  }>(
    '/periodos/:periodId/obras/:siteId/abono-do-dia',
    body({ day: TEXT }),
    async (request) =>
      changeColumn(
        request.params.periodId,
        request.params.siteId,
        request.body.day,
        ColumnWaivers.waiveColumn,
      ),
  );

  app.delete<{
    Params: { periodId: string; siteId: string; day: string };
  }>(
    '/periodos/:periodId/obras/:siteId/abono-do-dia/:day',
    NO_BODY,
    async (request) =>
      changeColumn(
        request.params.periodId,
        request.params.siteId,
        request.params.day,
        ColumnWaivers.unwaiveColumn,
      ),
  );

  app.delete<{
    Params: {
      periodId: string;
      siteId: string;
      workerId: string;
      day: string;
    };
  }>(
    '/periodos/:periodId/obras/:siteId/lancamentos/:workerId/:day',
    NO_BODY,
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      if (record.sitePeriod.period.status === 'CLOSED') {
        throw new DomainError(
          'O período está fechado: reabra-o para corrigir um lançamento.',
        );
      }
      await repository.removeEntry(
        request.params.workerId,
        WorkDates.workDate(request.params.day),
      );
      return { ok: true };
    },
  );

  /**
   * A observação do período: o recado daquela quinzena sobre uma pessoa.
   *
   * É onde fica o que o sistema não modela — empréstimo, salário-família, um
   * acordo pontual (`dominio.md` §9). Texto vazio apaga o recado, e não guarda
   * um em branco.
   */
  app.put<{
    Params: { periodId: string; workerId: string };
    Body: { text?: string };
  }>(
    '/periodos/:periodId/funcionarios/:workerId/observacao',
    body({ text: TEXT }),
    async (request) => {
      const record = await repository.period(request.params.periodId);
      if (record.period.status !== 'OPEN') {
        throw new DomainError(
          record.period.status === 'CLOSED'
            ? 'O período está fechado: reabra-o para mudar a observação.'
            : 'O fechamento ainda não foi aberto: abra-o antes de escrever a observação.',
        );
      }

      const text = periodNote(request.body.text ?? '');
      await repository.saveNote(record.id, request.params.workerId, text);
      return { text };
    },
  );
}
