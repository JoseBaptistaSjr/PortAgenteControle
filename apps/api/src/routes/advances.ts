import type { FastifyInstance } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import {
  Advances,
  DomainError,
  Money,
  WorkDates,
} from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import * as present from '../presenter.js';
import { newId } from '../new-id.js';
import { centsOf } from './parsing.js';
import { body, NO_BODY, INTEGER } from './body.js';

/**
 * O adiantamento e a parcela cobrada numa quinzena.
 */
export function registerAdvances(
  app: FastifyInstance,
  repository: Repository,
  clock: Clock,
): void {
  /**
   * Os adiantamentos de uma obra, vistos deste fechamento.
   *
   * Cada um diz o total, o que já foi cobrado antes, o que este fechamento
   * cobra e o que ainda falta — e o que falta é derivado aqui, como em todo
   * lugar. Não há coluna de saldo para ler.
   */
  app.get<{ Params: { periodId: string; siteId: string } }>(
    '/periodos/:periodId/obras/:siteId/adiantamentos',
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const advances = await repository.advancesOfSite(
        request.params.siteId,
        record.sitePeriod.period,
      );
      const periods = await repository.periods();
      const startsOn = new Map(
        periods.map((each) => [each.id, each.period.start] as const),
      );

      return advances.map((advance) => {
        const charge = chargeOf(advance, record.id, startsOn);
        return {
          id: advance.id,
          workerId: advance.workerId,
          worker: advance.workerName,
          total: present.amount(charge.total),
          before: present.amount(charge.before),
          now: present.amount(charge.now),
          balance: present.amount(Advances.balance(charge)),
        };
      });
    },
  );

  /** Registrar um adiantamento pelo valor cheio. As parcelas vêm depois. */
  app.post<{
    Params: { workerId: string };
    Body: { totalCents?: number };
  }>(
    '/funcionarios/:workerId/adiantamentos',
    body({ totalCents: INTEGER }),
    async (request, reply) => {
      const total = centsOf(request.body.totalCents, 'O adiantamento');
      if (Money.isZero(total)) {
        throw new DomainError('Um adiantamento de R$ 0,00 não é adiantamento.');
      }

      // Do mesmo jeito que todos os outros: dois adiantamentos registrados no
      // mesmo milissegundo ganhavam o mesmo id, e é o adiantamento que tem saldo
      // derivado para somar.
      const id = newId('adiantamento', clock.today());
      await repository.recordAdvance({
        id,
        workerId: request.params.workerId,
        totalCents: total,
      });

      reply.code(201);
      return { id, total: present.amount(total) };
    },
  );

  /**
   * Cobrar uma parcela neste fechamento, ou trocar a que estava cobrada.
   *
   * A cobrança nunca é automática: ela existe porque alguém decidiu aqui.
   */
  app.post<{
    Params: { periodId: string; advanceId: string };
    Body: { amountCents?: number };
  }>(
    '/periodos/:periodId/adiantamentos/:advanceId/parcela',
    body({ amountCents: INTEGER }),
    async (request) => {
      const record = await repository.period(request.params.periodId);
      if (record.period.status === 'CLOSED') {
        throw new DomainError(
          'O período está fechado: reabra-o para mudar a cobrança.',
        );
      }

      const advance = await repository.advance(request.params.advanceId);
      const amount = centsOf(request.body.amountCents, 'A parcela');
      const periods = await repository.periods();
      const startsOn = new Map(
        periods.map((each) => [each.id, each.period.start] as const),
      );

      // O domínio é quem recusa cobrar mais do que foi adiantado, e ele recusa
      // sobre o quadro inteiro — não sobre esta parcela isolada.
      Advances.advanceCharge(
        Money.cents(advance.totalCents),
        chargeOf(advance, record.id, startsOn).before,
        amount,
      );

      await repository.chargeInstalment({
        advanceId: advance.id,
        periodId: record.id,
        amountCents: amount,
      });

      return { ok: true };
    },
  );

  /** Descobrar: o fechamento volta a não descontar nada deste adiantamento. */
  app.delete<{ Params: { periodId: string; advanceId: string } }>(
    '/periodos/:periodId/adiantamentos/:advanceId/parcela',
    NO_BODY,
    async (request) => {
      const record = await repository.period(request.params.periodId);
      if (record.period.status === 'CLOSED') {
        throw new DomainError(
          'O período está fechado: reabra-o para mudar a cobrança.',
        );
      }
      await repository.dropInstalment(
        request.params.advanceId,
        request.params.periodId,
      );
      return { ok: true };
    },
  );
}

/**
 * O adiantamento visto de um fechamento.
 *
 * O "antes" é decidido pela data de início do período, e não pela ordem em que
 * as linhas foram escritas: o operador pode cobrar numa quinzena antiga depois
 * de ter cobrado numa recente.
 */
function chargeOf(
  advance: {
    readonly totalCents: number;
    readonly instalments: ReadonlyArray<{
      readonly periodId: string;
      readonly amountCents: number;
    }>;
  },
  periodId: string,
  startsOn: ReadonlyMap<string, ReturnType<typeof WorkDates.workDate>>,
): ReturnType<typeof Advances.advanceCharge> {
  const here = startsOn.get(periodId);
  let before = 0;
  let now = 0;

  for (const instalment of advance.instalments) {
    if (instalment.periodId === periodId) {
      now += instalment.amountCents;
      continue;
    }
    const when = startsOn.get(instalment.periodId);
    if (
      here !== undefined &&
      when !== undefined &&
      WorkDates.isBefore(when, here)
    ) {
      before += instalment.amountCents;
    }
  }

  return Advances.advanceCharge(
    Money.cents(advance.totalCents),
    Money.cents(before),
    Money.cents(now),
  );
}
