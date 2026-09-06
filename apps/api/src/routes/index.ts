import type { FastifyInstance } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import {
  Attendance,
  DomainError,
  Receipts,
  Wages,
  WorkDates,
} from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import * as present from '../presenter.js';

/**
 * The vertical slice, over HTTP: list sites, tally a period, record a day,
 * close the period, read the calculation and read the receipt.
 *
 * No rule is decided here. Every route loads data, hands it to the domain and
 * renders what comes back — a route that starts deciding is a rule that stopped
 * being testable without a server.
 */
export function registerRoutes(
  app: FastifyInstance,
  repository: Repository,
  clock: Clock,
): void {
  app.get('/saude', async () => ({ status: 'ok', hoje: clock.today() }));

  app.get('/obras', async () => {
    const sites = await repository.sites();
    return Promise.all(
      sites.map(async (site) => ({
        id: site.id,
        name: site.name,
        periods: (await repository.periodsOfSite(site.id)).map((record) => ({
          id: record.id,
          start: record.period.start,
          end: record.period.end,
          formatted: `${WorkDates.format(record.period.start)} a ${WorkDates.format(record.period.end)}`,
          status: record.period.status,
        })),
      })),
    );
  });

  app.get<{ Params: { periodId: string } }>(
    '/periodos/:periodId/apuracao',
    async (request) => {
      const record = await repository.period(request.params.periodId);
      const inputs = await repository.tallyInputs(record);

      return {
        period: {
          id: record.id,
          site: record.siteName,
          start: record.period.start,
          end: record.period.end,
          status: record.period.status,
        },
        today: clock.today(),
        workers: inputs.map((input) => ({
          id: input.worker.id,
          name: input.worker.name,
          tally: present.tally(
            Attendance.tallyPeriod(
              record.period,
              input.worker.id,
              input.entries,
              clock,
            ),
          ),
        })),
      };
    },
  );

  app.get<{ Params: { periodId: string } }>(
    '/periodos/:periodId/calculo',
    async (request) => {
      const record = await repository.period(request.params.periodId);
      const inputs = await repository.tallyInputs(record);

      return {
        period: { id: record.id, site: record.siteName },
        workers: inputs.map((input) => ({
          id: input.worker.id,
          name: input.worker.name,
          dailyWage: present.amount(input.base.dailyWage),
          breakdown: present.breakdown(
            Wages.calculate(
              record.period,
              input.base,
              Attendance.tallyPeriod(
                record.period,
                input.worker.id,
                input.entries,
                clock,
              ),
              input.advance,
            ),
          ),
        })),
      };
    },
  );

  app.get<{ Params: { periodId: string; workerId: string } }>(
    '/periodos/:periodId/funcionarios/:workerId/recibo',
    async (request) => {
      const record = await repository.period(request.params.periodId);
      const inputs = await repository.tallyInputs(record);
      const input = inputs.find(
        (each) => each.worker.id === request.params.workerId,
      );
      if (input === undefined) {
        throw new DomainError(
          `Funcionário ${request.params.workerId} não trabalha na obra deste período.`,
        );
      }

      const sites = await repository.sites();
      const site = sites.find((each) => each.id === record.period.siteId);
      /* c8 ignore next 3 -- o período veio do banco com a obra junto */
      if (site === undefined) {
        throw new DomainError('Obra do período não encontrada.');
      }

      const receipt = Receipts.receipt({
        worker: input.worker,
        site,
        period: record.period,
        base: input.base,
        breakdown: Wages.calculate(
          record.period,
          input.base,
          Attendance.tallyPeriod(
            record.period,
            input.worker.id,
            input.entries,
            clock,
          ),
          input.advance,
        ),
      });

      return { ...present.receipt(receipt), text: Receipts.render(receipt) };
    },
  );

  app.post<{
    Params: { periodId: string };
    Body: { workerId?: string; day?: string; kind?: string; amount?: string };
  }>('/periodos/:periodId/lancamentos', async (request, reply) => {
    const record = await repository.period(request.params.periodId);
    if (record.period.status === 'CLOSED') {
      throw new DomainError(
        'O período está fechado: não se lança em quinzena já apurada.',
      );
    }

    const body = request.body;
    if (body.workerId === undefined || body.day === undefined) {
      throw new DomainError('Informe o funcionário e o dia do lançamento.');
    }
    const day = WorkDates.workDate(body.day);
    if (!(await periodCovers(repository, record.id, day))) {
      throw new DomainError(
        `O dia ${WorkDates.format(day)} está fora do período.`,
      );
    }

    const kind = body.kind === 'SICK_NOTE' ? 'SICK_NOTE' : 'WORKED';
    const amount = kind === 'SICK_NOTE' ? undefined : amountOf(body.amount);

    await repository.recordEntry({
      periodId: record.id,
      workerId: body.workerId,
      day,
      kind,
      amount,
    });

    reply.code(201);
    return { ok: true };
  });

  app.delete<{
    Params: { periodId: string; workerId: string; day: string };
  }>('/periodos/:periodId/lancamentos/:workerId/:day', async (request) => {
    const record = await repository.period(request.params.periodId);
    if (record.period.status === 'CLOSED') {
      throw new DomainError(
        'O período está fechado: não se apaga lançamento de quinzena já apurada.',
      );
    }
    await repository.removeEntry(
      request.params.workerId,
      WorkDates.workDate(request.params.day),
    );
    return { ok: true };
  });

  app.post<{ Params: { periodId: string } }>(
    '/periodos/:periodId/fechamento',
    async (request) => {
      const record = await repository.period(request.params.periodId);
      if (record.period.status !== 'OPEN') {
        throw new DomainError(
          'Só se fecha período aberto: este não está em apuração.',
        );
      }
      await repository.closePeriod(record.id);
      return { id: record.id, status: 'CLOSED' };
    },
  );
}

function amountOf(value: string | undefined): 'FULL' | 'HALF' {
  if (value === undefined || value === 'FULL') return 'FULL';
  if (value === 'HALF') return 'HALF';
  throw new DomainError(
    `Um dia vale uma diária ou meia; "${value}" não é nenhuma das duas.`,
  );
}

async function periodCovers(
  repository: Repository,
  periodId: string,
  day: Parameters<typeof WorkDates.format>[0],
): Promise<boolean> {
  const record = await repository.period(periodId);
  return (
    !WorkDates.isBefore(day, record.period.start) &&
    !WorkDates.isAfter(day, record.period.end)
  );
}
