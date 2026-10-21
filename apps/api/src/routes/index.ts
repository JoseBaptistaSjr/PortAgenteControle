import type { FastifyInstance } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import { registerAdvances } from './advances.js';
import { registerAttendance } from './attendance.js';
import { registerCheckpoints } from './checkpoints.js';
import { registerCompany } from './company.js';
import { registerHistoryReading } from './history.js';
import { registerManualReceipts } from './manual-receipts.js';
import { registerNicknames } from './nicknames.js';
import { registerPeriods } from './periods.js';
import { registerReminders } from './reminders.js';
import { registerReports } from './reports.js';
import { registerSites } from './sites.js';
import { registerTimesheets } from './timesheets.js';
import { registerWages } from './wages.js';
import { registerWhereabouts } from './whereabouts.js';
import { registerWorkers } from './workers.js';

/**
 * The vertical slice, over HTTP.
 *
 * The address says what the work is about: the **period** belongs to the
 * company, and everything that reads or prices a grid happens inside one
 * **site** of it — `/periodos/:periodId/obras/:siteId/...`. Closing and
 * reopening are the company's, and have no site in their address.
 *
 * No rule is decided here. Every route loads data, hands it to the domain and
 * renders what comes back — a route that starts deciding is a rule that stopped
 * being testable without a server.
 *
 * Este arquivo só compõe: cada recurso registra as suas rotas num arquivo ao
 * lado, e é lá que se procura uma delas. A ordem daqui não decide nada — quem
 * casa endereço com rota é a árvore do Fastify —, e o inventário inteiro está
 * fixado em `test/routes.test.ts`, para nenhuma rota sumir numa próxima
 * arrumação.
 */
export function registerRoutes(
  app: FastifyInstance,
  repository: Repository,
  clock: Clock,
): void {
  app.get('/saude', async () => ({ status: 'ok', hoje: clock.today() }));

  registerCompany(app, repository);
  registerReminders(app, repository, clock);
  registerHistoryReading(app, repository);
  registerSites(app, repository, clock);
  registerNicknames(app, repository);
  registerCheckpoints(app, repository);
  registerWhereabouts(app, repository);
  registerWorkers(app, repository);
  registerPeriods(app, repository, clock);
  registerAttendance(app, repository, clock);
  registerWages(app, repository, clock);
  registerManualReceipts(app, repository);
  registerReports(app, repository, clock);
  registerTimesheets(app, repository, clock);
  registerAdvances(app, repository, clock);
}
