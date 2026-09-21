import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import type { Receipt } from '@portagentecontrole/domain';
import type { Cents } from '@portagentecontrole/domain';
import type {
  AttendanceControl,
  Bond,
  DayTally,
  MonthlyNote,
  MonthlyPerson,
  Period,
  EmploymentHistory,
  WorkDate,
  SheetType,
  SiteDetails,
  WorkerRegistration,
} from '@portagentecontrole/domain';
import {
  Advances,
  Attendance,
  ClosingReports,
  ColumnWaivers,
  DomainError,
  Employments,
  FoodBaskets,
  Money,
  Checkpoints,
  Leaves,
  MonthlyReports,
  Movements,
  Nicknames,
  Periods,
  Receipts,
  Sites,
  Timesheets,
  periodNote,
  reminderText,
  company as buildCompany,
  Wages,
  WageReports,
  WorkDates,
  Workers,
  site as buildSite,
  siteId,
  workerId as buildWorkerId,
} from '@portagentecontrole/domain';
import type { Repository, SitePeriodRecord } from '../repository.js';
import * as present from '../presenter.js';
import { details as historyDetails } from '../history.js';
import { newId } from '../new-id.js';
import { uniqueSlug } from '../slug.js';
import { basketPdf } from '../pdf/basket-pdf.js';
import { closingReportPdf } from '../pdf/closing-report-pdf.js';
import { monthlyPdf } from '../pdf/monthly-pdf.js';
import { receiptsPdf } from '../pdf/receipt-pdf.js';
import { timesheetsPdf } from '../pdf/timesheet-pdf.js';
import { wageReportPdf } from '../pdf/wage-report-pdf.js';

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
 */
export function registerRoutes(
  app: FastifyInstance,
  repository: Repository,
  clock: Clock,
): void {
  app.get('/saude', async () => ({ status: 'ok', hoje: clock.today() }));

  /**
   * A empresa que emite o recibo. Uma só, e sem ela não há recibo a emitir.
   *
   * O logo vai e volta como data URL: é imagem pequena, e mandá-la assim
   * dispensa outra forma de requisição só para um arquivo por instância.
   */
  app.get('/empresa', async () => {
    const issuer = await repository.company();
    return issuer === undefined
      ? { configured: false, name: '', city: '', hasLogo: false }
      : {
          configured: true,
          name: issuer.company.name,
          city: issuer.company.city,
          hasLogo: issuer.logo !== undefined,
        };
  });

  app.put<{
    Body: { name?: string; city?: string; logo?: string | null };
  }>('/empresa', async (request) => {
    const subject = buildCompany(
      request.body.name ?? '',
      request.body.city ?? '',
    );
    await repository.saveCompany(subject, logoOf(request.body.logo));
    return { configured: true, ...subject };
  });

  app.get('/empresa/logo', async (_request, reply) => {
    const issuer = await repository.company();
    if (issuer?.logo === undefined) {
      throw new DomainError('A empresa não tem logo cadastrado.');
    }
    void reply.type(issuer.logo.type);
    return Buffer.from(issuer.logo.bytes);
  });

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
    async (request) => {
      await repository.deleteReminder(request.params.reminderId);
      return { ok: true };
    },
  );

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
   * The sites, active or not, each carrying the company periods in use.
   *
   * The archived ones are left out: this is the day-to-day list, and taking a
   * period off it is what archiving is for (ADR 0018).
   */
  app.get('/obras', async () => {
    const [sites, periods] = await Promise.all([
      repository.sites(),
      repository.periods(),
    ]);
    const inUse = periods.filter((record) => record.archivedOn === undefined);

    return sites.map((site) => ({
      ...site,
      periods: inUse.map((record) => ({
        id: record.id,
        ...present.period(record.period),
      })),
    }));
  });

  app.get<{ Params: { siteId: string } }>(
    '/obras/:siteId',
    async (request) => ({
      ...(await repository.site(request.params.siteId)),
      nicknames: await repository.siteNicknames(request.params.siteId),
    }),
  );

  /**
   * Os apelidos de uma obra ou de uma pessoa, trocados de uma vez.
   *
   * Quem confere é o domínio, contra todos os cadastros: dois não podem ter o
   * mesmo, e um apelido não pode ser o nome de outro.
   */
  const changeNicknames = async (
    kind: 'SITE' | 'WORKER',
    id: string,
    wanted: unknown,
  ): Promise<{ nicknames: readonly string[] }> => {
    if (
      !Array.isArray(wanted) ||
      !wanted.every((each) => typeof each === 'string')
    ) {
      throw new DomainError('Informe os apelidos como uma lista de textos.');
    }
    const everyone = await repository.findables();
    const owner = everyone.find((each) => each.kind === kind && each.id === id);
    if (owner === undefined) {
      throw new DomainError(
        kind === 'SITE'
          ? `Obra ${id} não encontrada.`
          : `Funcionário ${id} não encontrado.`,
      );
    }
    const nicknames = Nicknames.nicknames(owner, wanted, everyone);
    await repository.setNicknames(kind, id, nicknames);
    return { nicknames };
  };

  app.put<{ Params: { siteId: string }; Body: { nicknames?: unknown } }>(
    '/obras/:siteId/apelidos',
    async (request) =>
      changeNicknames('SITE', request.params.siteId, request.body.nicknames),
  );

  app.put<{ Params: { workerId: string }; Body: { nicknames?: unknown } }>(
    '/funcionarios/:workerId/apelidos',
    async (request) =>
      changeNicknames(
        'WORKER',
        request.params.workerId,
        request.body.nicknames,
      ),
  );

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
  }>('/obras/:siteId/checkpoints', async (request, reply) => {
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
  });

  app.put<{
    Params: { siteId: string; checkpointId: string };
    Body: { status?: string };
  }>('/obras/:siteId/checkpoints/:checkpointId/situacao', async (request) => {
    const status = checkpointStatusOf(request.body.status);
    await repository.setCheckpointStatus(
      request.params.siteId,
      request.params.checkpointId,
      status,
    );
    return { id: request.params.checkpointId, status };
  });

  app.delete<{ Params: { siteId: string; checkpointId: string } }>(
    '/obras/:siteId/checkpoints/:checkpointId',
    async (request) => {
      await repository.deleteCheckpoint(
        request.params.siteId,
        request.params.checkpointId,
      );
      return { ok: true };
    },
  );

  /**
   * Onde a pessoa esteve: os trechos do vínculo e as movimentações
   * temporárias, numa linha só. Registro — nada aqui muda a obra do cadastro,
   * a grade ou quem paga a quinzena.
   */
  app.get<{ Params: { workerId: string } }>(
    '/funcionarios/:workerId/onde-esteve',
    async (request) => {
      const person = await repository.registrationOf(request.params.workerId);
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
        leaves: leaves.map((each) => ({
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
        whereabouts: Movements.whereabouts(person.history, movements).map(
          (each) =>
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
  }>('/funcionarios/:workerId/situacoes', async (request, reply) => {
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
  });

  /**
   * Dar fim a um período — o sumido que voltou, o afastado que teve alta — ou
   * corrigir o fim. Só os dias que mudam são conferidos contra as quinzenas
   * fechadas: o período pode ter atravessado uma que fechou com ele em aberto.
   */
  app.put<{
    Params: { workerId: string; leaveId: string };
    Body: { end?: string };
  }>('/funcionarios/:workerId/situacoes/:leaveId/fim', async (request) => {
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
  });

  app.delete<{ Params: { workerId: string; leaveId: string } }>(
    '/funcionarios/:workerId/situacoes/:leaveId',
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
  }>('/funcionarios/:workerId/movimentacoes', async (request, reply) => {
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
  });

  app.delete<{ Params: { workerId: string; movementId: string } }>(
    '/funcionarios/:workerId/movimentacoes/:movementId',
    async (request) => {
      await repository.deleteMovement(
        request.params.workerId,
        request.params.movementId,
      );
      return { ok: true };
    },
  );

  /**
   * Achar obra ou pessoa pelo nome, ou como ela é chamada. A pessoa leva a
   * obra de agora, que é onde o cadastro dela está.
   */
  app.get<{ Querystring: { q?: string } }>('/busca', async (request) => {
    const everyone = await repository.findables();
    const found = Nicknames.search(request.query.q ?? '', everyone);
    const people = new Map(
      (await repository.registrations()).map(
        (person) => [person.id, person.siteId] as const,
      ),
    );
    return found.map((each) => ({
      kind: each.kind,
      id: each.id,
      name: each.name,
      matchedBy: each.matchedBy ?? null,
      siteId: each.kind === 'SITE' ? each.id : (people.get(each.id) ?? ''),
    }));
  });

  /**
   * Cadastrar uma obra. O identificador sai do nome, para o endereço ser
   * legível, e não muda mais depois.
   */
  app.post<{ Body: Partial<Record<keyof SiteDetails, string>> }>(
    '/obras',
    async (request, reply) => {
      const existing = await repository.sites();
      const id = uniqueSlug(
        request.body.name ?? '',
        new Set(existing.map((each) => each.id)),
      );
      const created = buildSite(siteId(id), detailsOf(request.body));
      Sites.refuseDuplicateName(created.name, existing);

      await repository.createSite(created);
      reply.code(201);
      return created;
    },
  );

  /** Mudar o que a obra é: nome, local, folha e controle. */
  app.patch<{
    Params: { siteId: string };
    Body: Partial<Record<keyof SiteDetails, string>>;
  }>('/obras/:siteId', async (request) => {
    const current = await repository.site(request.params.siteId);
    const changed = buildSite(
      current.id,
      detailsOf(request.body),
      current.active,
    );
    Sites.refuseDuplicateName(
      changed.name,
      await repository.sites(),
      current.id,
    );

    await repository.updateSite(current.id, {
      name: changed.name,
      location: changed.location,
      sheetType: changed.sheetType,
      attendanceControl: changed.attendanceControl,
      footer: changed.footer,
    });
    return changed;
  });

  /**
   * Desativar tira a obra do painel e não apaga nada. Obra com gente cadastrada
   * não sai: a presença dessa gente continuaria correndo onde ninguém olha.
   */
  app.post<{ Params: { siteId: string } }>(
    '/obras/:siteId/desativacao',
    async (request) => {
      const current = await repository.site(request.params.siteId);
      Sites.refuseDeactivating(
        current,
        await repository.workersOnSite(current.id, clock.today()),
      );
      await repository.setSiteActive(current.id, false);
      return { ...current, active: false };
    },
  );

  app.post<{ Params: { siteId: string } }>(
    '/obras/:siteId/reativacao',
    async (request) => {
      const current = await repository.site(request.params.siteId);
      Sites.refuseReactivating(current);
      await repository.setSiteActive(current.id, true);
      return { ...current, active: true };
    },
  );

  /**
   * Criar um fechamento, com as datas que o operador escolheu.
   *
   * Ele nasce `NOT_OPENED`: existe, e ainda não recebe lançamento. É o estado
   * que o enum sempre teve e que nada alcançava.
   */
  app.post<{ Body: { start?: string; end?: string } }>(
    '/periodos',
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

  app.get<{ Params: { periodId: string; siteId: string } }>(
    '/periodos/:periodId/obras/:siteId/calculo',
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const inputs = await repository.tallyInputs(record);
      const siteNames = new Map(
        (await repository.sites()).map((each) => [each.id, each.name] as const),
      );

      return {
        period: {
          id: record.id,
          site: record.siteName,
          // Aberta, a conta é uma prévia: o cadastro, a grade e as parcelas
          // ainda podem mudar até o fechamento.
          provisional: record.sitePeriod.period.status !== 'CLOSED',
        },
        workers: inputs.map((input) => {
          const base = input.base;
          // Transferida no meio da quinzena: a conta é feita uma vez só, na
          // obra onde ela terminou — aqui ela aparece dizendo onde.
          if (!input.paidHere) {
            return {
              id: input.worker.id,
              name: input.worker.name,
              regime: base.regime,
              dailyWage: null,
              breakdown: null,
              paidAt: siteNames.get(input.worker.siteId) ?? input.worker.siteId,
            };
          }
          return {
            id: input.worker.id,
            name: input.worker.name,
            regime: base.regime,
            dailyWage:
              base.dailyWage === undefined
                ? null
                : present.amount(base.dailyWage),
            breakdown: present.breakdown(
              Wages.calculate(
                base,
                Attendance.tallyPeriod(
                  record.sitePeriod,
                  input.worker.id,
                  input.entries,
                  clock,
                  input.history,
                  input.leaves,
                ),
                input.advance,
              ),
            ),
          };
        }),
      };
    },
  );

  /** O recibo de uma pessoa, ou de todas: a montagem é a mesma, e uma cópia a
   * mais seria uma chance a mais de as duas divergirem. */
  const receiptsOf = async (
    record: SitePeriodRecord,
    workerId?: string,
  ): Promise<readonly Receipt[]> => {
    const inputs = await repository.tallyInputs(record);
    const sites = await repository.sites();
    const chosen =
      workerId === undefined
        ? // O maço é o que vai para a impressora: quem está fora do cálculo
          // não tem recibo a assinar, e quem é pago em outra obra assina lá.
          // Os dois continuam aparecendo na apuração, que é onde o sistema
          // não esquece ninguém.
          inputs.filter(
            (each) => each.paidHere && each.base.regime !== 'FORA_DO_CALCULO',
          )
        : inputs.filter((each) => each.worker.id === workerId);

    const elsewhere = chosen.find((each) => !each.paidHere);
    if (elsewhere !== undefined) {
      const paying = sites.find((each) => each.id === elsewhere.worker.siteId);
      throw new DomainError(
        `${elsewhere.worker.name} é paga na obra ${paying?.name ?? elsewhere.worker.siteId} nesta quinzena: o recibo é um só, e sai onde a quinzena terminou.`,
      );
    }
    if (chosen.length === 0) {
      throw new DomainError(
        workerId === undefined
          ? `Nenhuma pessoa da obra ${record.siteName} tem recibo a emitir neste período.`
          : `Funcionário ${workerId} não trabalha na obra ${record.siteName}.`,
      );
    }

    const site = sites.find((each) => each.id === record.sitePeriod.siteId);
    /* c8 ignore next 3 -- a obra veio do banco junto com o período */
    if (site === undefined) {
      throw new DomainError('Obra do período não encontrada.');
    }

    const issuer = await repository.company();
    if (issuer === undefined) {
      throw new DomainError(
        'Cadastre os dados da empresa antes de emitir recibo: sem eles, o papel não diz de quem a pessoa recebeu.',
      );
    }

    return chosen.map((input) =>
      Receipts.receipt({
        company: issuer.company,
        issuedOn: clock.today(),
        worker: input.worker,
        site,
        period: record.sitePeriod,
        base: input.base,
        breakdown: Wages.calculate(
          input.base,
          Attendance.tallyPeriod(
            record.sitePeriod,
            input.worker.id,
            input.entries,
            clock,
            input.history,
            input.leaves,
          ),
          input.advance,
        ),
      }),
    );
  };

  app.get<{
    Params: { periodId: string; siteId: string; workerId: string };
  }>(
    '/periodos/:periodId/obras/:siteId/funcionarios/:workerId/recibo',
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const [receipt] = await receiptsOf(record, request.params.workerId);
      /* c8 ignore next -- receiptsOf recusa lista vazia antes de chegar aqui */
      if (receipt === undefined)
        throw new DomainError('Recibo não encontrado.');
      return { ...present.receipt(receipt), text: Receipts.render(receipt) };
    },
  );

  /**
   * Um PDF por obra, com os recibos em sequência — é assim que eles são
   * impressos e assinados, um maço por obra, não um arquivo por pessoa.
   */
  app.get<{ Params: { periodId: string; siteId: string } }>(
    '/periodos/:periodId/obras/:siteId/recibos.pdf',
    async (request, reply) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const receipts = await receiptsOf(record);
      return sendPdf(
        reply,
        `recibos-${request.params.siteId}-${request.params.periodId}.pdf`,
        receipts,
        (await repository.company())?.logo,
      );
    },
  );

  app.get<{
    Params: { periodId: string; siteId: string; workerId: string };
  }>(
    '/periodos/:periodId/obras/:siteId/funcionarios/:workerId/recibo.pdf',
    async (request, reply) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const receipts = await receiptsOf(record, request.params.workerId);
      return sendPdf(
        reply,
        `recibo-${request.params.workerId}.pdf`,
        receipts,
        (await repository.company())?.logo,
      );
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
  }>('/periodos/:periodId/obras/:siteId/abono-do-dia', async (request) =>
    changeColumn(
      request.params.periodId,
      request.params.siteId,
      request.body.day,
      ColumnWaivers.waiveColumn,
    ),
  );

  app.delete<{
    Params: { periodId: string; siteId: string; day: string };
  }>('/periodos/:periodId/obras/:siteId/abono-do-dia/:day', async (request) =>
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
   * O relatório do fechamento: a quinzena inteira numa folha, obra por obra.
   *
   * Não traz dinheiro — para isso existem o cálculo e o recibo. Traz o que
   * aconteceu, e um quadro de atenção montado a partir de fato: quem perdeu a
   * gratificação, quem entrou ou saiu no meio, quem trocou de obra, quem está
   * sem diária, e quem tem adiantamento em aberto.
   */
  const reportOf = async (
    periodId: string,
  ): Promise<ReturnType<typeof ClosingReports.closingReport>> => {
    const record = await repository.period(periodId);
    const sites = await repository.sites();
    const sections = [];

    for (const site of sites) {
      const sitePeriod = await repository.sitePeriod(record.id, site.id);
      const inputs = await repository.tallyInputs(sitePeriod);
      if (inputs.length === 0) continue;

      sections.push({
        siteId: site.id,
        siteName: site.name,
        people: inputs.map((input) => ({
          workerId: input.worker.id,
          name: input.worker.name,
          tally: Attendance.tallyPeriod(
            sitePeriod.sitePeriod,
            input.worker.id,
            input.entries,
            clock,
            input.history,
            input.leaves,
          ),
          base: input.base,
          history: input.history,
          advanceBalance: Advances.balance(input.advance),
          note: input.note,
        })),
      });
    }

    if (sections.length === 0) {
      throw new DomainError(
        'Nenhuma obra tem gente neste fechamento: não há relatório a imprimir.',
      );
    }

    return ClosingReports.closingReport(record.period, sections);
  };

  /** O mesmo relatório que vira PDF, em número: é por ele que se confere. */
  app.get<{ Params: { periodId: string } }>(
    '/periodos/:periodId/relatorio-fechamento',
    async (request) => reportOf(request.params.periodId),
  );

  app.get<{ Params: { periodId: string } }>(
    '/periodos/:periodId/relatorio-fechamento.pdf',
    async (request, reply) => {
      const report = await reportOf(request.params.periodId);
      const issuer = await repository.company();
      const bytes = await closingReportPdf(
        report,
        issuer?.company.name ?? 'Empresa não cadastrada',
      );
      void reply
        .type('application/pdf')
        .header(
          'Content-Disposition',
          `inline; filename="fechamento-${request.params.periodId}.pdf"`,
        );
      return Buffer.from(bytes);
    },
  );

  /**
   * O relatório de remuneração: a fórmula do `dominio.md` §5, por pessoa.
   *
   * Monta cada linha com a mesma entrada do cálculo e do recibo, e a conta é a
   * do `Wages.calculate` — por isso o papel bate com a tela ao centavo. A obra
   * é opcional: sem ela, sai a empresa inteira, uma seção por obra.
   */
  const wageReportOf = async (
    periodId: string,
    onlySite: string | undefined,
  ): Promise<ReturnType<typeof WageReports.wageReport>> => {
    const record = await repository.period(periodId);
    const sites = await repository.sites();
    const names = new Map(sites.map((each) => [each.id, each.name] as const));
    const chosen =
      onlySite === undefined
        ? sites
        : sites.filter((each) => each.id === onlySite);
    if (chosen.length === 0) {
      throw new DomainError(`Obra ${onlySite ?? ''} não encontrada.`);
    }

    const sections = [];
    for (const site of chosen) {
      const sitePeriod = await repository.sitePeriod(record.id, site.id);
      const inputs = await repository.tallyInputs(sitePeriod);
      if (inputs.length === 0) continue;

      sections.push({
        siteName: site.name,
        people: inputs.map((input) => ({
          name: input.worker.name,
          base: input.base,
          tally: Attendance.tallyPeriod(
            sitePeriod.sitePeriod,
            input.worker.id,
            input.entries,
            clock,
            input.history,
            input.leaves,
          ),
          advance: input.advance,
          ...(input.paidHere
            ? {}
            : {
                paidAt: names.get(input.worker.siteId) ?? input.worker.siteId,
              }),
        })),
      });
    }

    if (sections.length === 0) {
      throw new DomainError(
        'Ninguém trabalhou neste fechamento: não há remuneração a imprimir.',
      );
    }

    return WageReports.wageReport(record.period, sections);
  };

  app.get<{ Params: { periodId: string }; Querystring: { obra?: string } }>(
    '/periodos/:periodId/relatorio-remuneracao',
    async (request) =>
      present.wageReport(
        await wageReportOf(request.params.periodId, request.query.obra),
      ),
  );

  app.get<{ Params: { periodId: string }; Querystring: { obra?: string } }>(
    '/periodos/:periodId/relatorio-remuneracao.pdf',
    async (request, reply) => {
      const report = await wageReportOf(
        request.params.periodId,
        request.query.obra,
      );
      const issuer = await repository.company();
      const bytes = await wageReportPdf(
        report,
        issuer?.company.name ?? 'Empresa não cadastrada',
      );
      void reply
        .type('application/pdf')
        .header(
          'Content-Disposition',
          `inline; filename="remuneracao-${request.params.periodId}.pdf"`,
        );
      return Buffer.from(bytes);
    },
  );

  /**
   * O mês que a cesta básica e o fechamento mensal leem, do mesmo jeito.
   *
   * O mês é o do calendário, e os dias vêm de toda quinzena que encosta nele,
   * apurados uma vez por pessoa — na obra que paga a quinzena, que é onde a
   * apuração dela está inteira. Dia que nenhuma quinzena cobre não aparece, e
   * não pune ninguém. As observações vêm junto, uma por quinzena.
   */
  const monthOf = async (
    monthText: string | undefined,
    onlySite: string | undefined,
  ): Promise<{
    month: ReturnType<typeof FoodBaskets.month>;
    sites: readonly { siteId: string; siteName: string }[];
    people: readonly MonthlyPerson[];
  }> => {
    const month = monthFrom(monthText);
    const range = FoodBaskets.periodOf(month);

    const sites = await repository.sites();
    const chosen =
      onlySite === undefined
        ? sites
        : sites.filter((each) => each.id === onlySite);
    if (chosen.length === 0) {
      throw new DomainError(`Obra ${onlySite ?? ''} não encontrada.`);
    }

    const days = new Map<string, DayTally[]>();
    const notes = new Map<string, MonthlyNote[]>();
    const touching = (await repository.periods()).filter(
      (record) =>
        !WorkDates.isAfter(record.period.start, range.end) &&
        !WorkDates.isBefore(record.period.end, range.start),
    );
    for (const record of touching) {
      for (const site of sites) {
        const sitePeriod = await repository.sitePeriod(record.id, site.id);
        for (const input of await repository.tallyInputs(sitePeriod)) {
          if (!input.paidHere) continue;
          const tally = Attendance.tallyPeriod(
            sitePeriod.sitePeriod,
            input.worker.id,
            input.entries,
            clock,
            input.history,
            input.leaves,
          );
          days.set(input.worker.id, [
            ...(days.get(input.worker.id) ?? []),
            ...tally.days,
          ]);
          notes.set(input.worker.id, [
            ...(notes.get(input.worker.id) ?? []),
            { period: record.period, text: input.note },
          ]);
        }
      }
    }

    const people = (await repository.registrations()).map((person) => ({
      workerId: buildWorkerId(person.id),
      name: person.name,
      bond: person.bond,
      history: person.history,
      days: days.get(person.id) ?? [],
      notes: notes.get(person.id) ?? [],
    }));

    return {
      month,
      sites: chosen.map((site) => ({ siteId: site.id, siteName: site.name })),
      people,
    };
  };

  /** A cesta básica de um mês (`dominio.md` §7), da empresa ou de uma obra. */
  const basketOf = async (
    monthText: string | undefined,
    onlySite: string | undefined,
  ): Promise<ReturnType<typeof FoodBaskets.basketReport>> => {
    const { month, sites, people } = await monthOf(monthText, onlySite);
    return FoodBaskets.basketReport(month, sites, people);
  };

  /**
   * O fechamento mensal (`dominio.md` §1 e §8): o que as quinzenas lançaram,
   * junto, no mês do calendário. Não recebe lançamento próprio.
   */
  const monthlyOf = async (
    monthText: string | undefined,
    onlySite: string | undefined,
  ): Promise<ReturnType<typeof MonthlyReports.monthlyReport>> => {
    const { month, sites, people } = await monthOf(monthText, onlySite);
    return MonthlyReports.monthlyReport(month, sites, people);
  };

  app.get<{ Querystring: { mes?: string; obra?: string } }>(
    '/fechamento-mensal',
    async (request) =>
      present.monthly(await monthlyOf(request.query.mes, request.query.obra)),
  );

  app.get<{ Querystring: { mes?: string; obra?: string } }>(
    '/fechamento-mensal.pdf',
    async (request, reply) => {
      const report = await monthlyOf(request.query.mes, request.query.obra);
      const issuer = await repository.company();
      const bytes = await monthlyPdf(
        report,
        issuer?.company.name ?? 'Empresa não cadastrada',
      );
      void reply
        .type('application/pdf')
        .header(
          'Content-Disposition',
          `inline; filename="fechamento-mensal-${request.query.mes ?? ''}.pdf"`,
        );
      return Buffer.from(bytes);
    },
  );

  app.get<{ Querystring: { mes?: string; obra?: string } }>(
    '/cesta-basica',
    async (request) =>
      present.basket(await basketOf(request.query.mes, request.query.obra)),
  );

  app.get<{ Querystring: { mes?: string; obra?: string } }>(
    '/cesta-basica.pdf',
    async (request, reply) => {
      const report = await basketOf(request.query.mes, request.query.obra);
      const issuer = await repository.company();
      const bytes = await basketPdf(
        report,
        issuer?.company.name ?? 'Empresa não cadastrada',
      );
      void reply
        .type('application/pdf')
        .header(
          'Content-Disposition',
          `inline; filename="cesta-basica-${request.query.mes ?? ''}.pdf"`,
        );
      return Buffer.from(bytes);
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

  /** O cadastro de quem trabalha numa obra. */
  app.get<{ Params: { siteId: string } }>(
    '/obras/:siteId/funcionarios',
    async (request) => {
      const people = await repository.registrationOfSite(request.params.siteId);
      return people.map((person) => present.registration(person));
    },
  );

  /**
   * As folhas de ponto: o papel que vai para a obra e volta assinado.
   *
   * Semanal para obra de folha semanal, diária para obra de folha diária — o
   * tipo é do canteiro, e o domínio recusa o outro. Sem data, a folha é a da
   * semana de hoje, ou a de hoje.
   */
  const sheetOf = async (
    site: string,
    days: readonly WorkDate[],
    build: (
      subject: Awaited<ReturnType<typeof repository.site>>,
      people: Awaited<ReturnType<typeof repository.peopleOnSite>>,
    ) => ReturnType<typeof Timesheets.weeklySheet>,
  ): Promise<ReturnType<typeof Timesheets.weeklySheet>> => {
    const subject = await repository.site(site);
    const first = days[0] ?? clock.today();
    const last = days[days.length - 1] ?? first;
    return build(subject, await repository.peopleOnSite(site, first, last));
  };

  const weekFrom = (value: string | undefined): readonly WorkDate[] =>
    Timesheets.weekDays(
      Timesheets.weekOf(
        value === undefined || value === ''
          ? clock.today()
          : WorkDates.workDate(value),
      ),
    );

  const dayFrom = (value: string | undefined): WorkDate =>
    value === undefined || value === ''
      ? clock.today()
      : WorkDates.workDate(value);

  app.get<{ Params: { siteId: string }; Querystring: { semana?: string } }>(
    '/obras/:siteId/folha-semanal.pdf',
    async (request, reply) => {
      const week = weekFrom(request.query.semana);
      const sheet = await sheetOf(request.params.siteId, week, (site, people) =>
        Timesheets.weeklySheet(site, people, week[0] ?? clock.today()),
      );
      return sendSheets(reply, `folha-semanal-${request.params.siteId}`, [
        sheet,
      ]);
    },
  );

  app.get<{ Params: { siteId: string }; Querystring: { dia?: string } }>(
    '/obras/:siteId/folha-diaria.pdf',
    async (request, reply) => {
      const day = dayFrom(request.query.dia);
      const sheet = await sheetOf(
        request.params.siteId,
        [day],
        (site, people) => Timesheets.dailySheet(site, people, day),
      );
      return sendSheets(reply, `folha-diaria-${request.params.siteId}`, [
        sheet,
      ]);
    },
  );

  /** A semana inteira de uma obra diária: seis folhas, uma por dia. */
  app.get<{ Params: { siteId: string }; Querystring: { semana?: string } }>(
    '/obras/:siteId/folhas-da-semana.pdf',
    async (request, reply) => {
      const week = weekFrom(request.query.semana);
      const site = await repository.site(request.params.siteId);
      const people = await repository.peopleOnSite(
        site.id,
        week[0] ?? clock.today(),
        week[week.length - 1] ?? clock.today(),
      );
      const sheets = week
        .filter((day) => Timesheets.linesFor(site, people, [day]).length > 0)
        .map((day) => Timesheets.dailySheet(site, people, day));
      if (sheets.length === 0) {
        throw new DomainError(
          `Ninguém está na obra ${site.name} nesta semana: não há folha a imprimir.`,
        );
      }
      return sendSheets(
        reply,
        `folhas-da-semana-${request.params.siteId}`,
        sheets,
      );
    },
  );

  /**
   * As folhas de todas as obras ativas do tipo, num maço só — é assim que elas
   * saem da impressora e vão para a rua. Obra sem ninguém naqueles dias é
   * pulada, e não recusada: o maço é das outras.
   */
  const allSheets = async (
    kind: 'SEMANAL' | 'DIARIA',
    days: readonly WorkDate[],
  ): Promise<ReadonlyArray<ReturnType<typeof Timesheets.weeklySheet>>> => {
    const first = days[0] ?? clock.today();
    const last = days[days.length - 1] ?? first;
    const sheets = [];

    for (const site of await repository.sites()) {
      if (!site.active || site.sheetType !== kind) continue;
      const people = await repository.peopleOnSite(site.id, first, last);
      if (Timesheets.linesFor(site, people, days).length === 0) continue;
      sheets.push(
        kind === 'SEMANAL'
          ? Timesheets.weeklySheet(site, people, first)
          : Timesheets.dailySheet(site, people, first),
      );
    }

    if (sheets.length === 0) {
      throw new DomainError(
        kind === 'SEMANAL'
          ? 'Nenhuma obra de folha semanal tem gente nesta semana: não há folha a imprimir.'
          : 'Nenhuma obra de folha diária tem gente neste dia: não há folha a imprimir.',
      );
    }
    return sheets;
  };

  app.get<{ Querystring: { semana?: string } }>(
    '/folhas-semanais.pdf',
    async (request, reply) => {
      const week = weekFrom(request.query.semana);
      return sendSheets(
        reply,
        `folhas-semanais-${week[0] ?? ''}`,
        await allSheets('SEMANAL', week),
      );
    },
  );

  app.get<{ Querystring: { dia?: string } }>(
    '/folhas-diarias.pdf',
    async (request, reply) => {
      const day = dayFrom(request.query.dia);
      return sendSheets(
        reply,
        `folhas-diarias-${day}`,
        await allSheets('DIARIA', [day]),
      );
    },
  );

  /**
   * Cadastrar alguém numa obra.
   *
   * Obra inativa não recebe gente: a presença de quem entrasse ali correria
   * numa obra que está fora do painel.
   */
  app.post<{
    Params: { siteId: string };
    Body: RegistrationBody & { readonly admittedOn?: string };
  }>('/obras/:siteId/funcionarios', async (request, reply) => {
    const site = await repository.site(request.params.siteId);
    if (!site.active) {
      throw new DomainError(
        `A obra ${site.name} está inativa: reative-a antes de cadastrar alguém nela.`,
      );
    }

    const values = Workers.registration(
      registrationOf(request.body, EMPTY_REGISTRATION),
    );
    Workers.refuseDuplicateName(
      values.name,
      site.name,
      await repository.registrationOfSite(site.id),
    );

    // Sem admissão, quem entra no meio da quinzena seria pago desde o
    // primeiro dia dela: a data é obrigatória, e não um detalhe do cadastro.
    if (
      request.body.admittedOn === undefined ||
      request.body.admittedOn === ''
    ) {
      throw new DomainError(
        'Informe a data de admissão: sem ela, quem entra no meio da quinzena seria pago desde o primeiro dia.',
      );
    }
    const history = Employments.hire(
      WorkDates.workDate(request.body.admittedOn),
      site.id,
    );

    const id = uniqueSlug(values.name, await repository.workerIds());
    await repository.createWorker(id, values, history);

    reply.code(201);
    return present.registration({
      id,
      siteId: site.id,
      history,
      nicknames: [],
      ...values,
    });
  });

  /**
   * Mudar o cadastro de alguém.
   *
   * O que não vem no corpo fica como está. Vale para a quinzena aberta e dali
   * para a frente: as quinzenas já fechadas guardam a cópia que congelaram, e
   * mudar aqui não reescreve recibo assinado.
   */
  app.patch<{ Params: { workerId: string }; Body: RegistrationBody }>(
    '/funcionarios/:workerId',
    async (request) => {
      const current = await repository.registrationOf(request.params.workerId);
      const values = Workers.registration(
        registrationOf(request.body, current),
      );
      const site = await repository.site(current.siteId);
      Workers.refuseDuplicateName(
        values.name,
        site.name,
        await repository.registrationOfSite(site.id),
        current.id,
      );

      await repository.updateRegistration(current.id, values);
      return present.registration({ ...current, ...values });
    },
  );

  /**
   * Mudar o vínculo de alguém: saída, readmissão ou correção das datas do
   * último vínculo.
   *
   * As três passam pelas mesmas duas recusas, porque as três mudam quem
   * pertencia em que dia: nenhuma pode mover um dia de quinzena fechada, e
   * nenhuma pode deixar um lançamento fora do vínculo.
   */
  const changeHistory = async (
    workerId: string,
    change: (history: EmploymentHistory) => EmploymentHistory,
  ): Promise<ReturnType<typeof present.registration>> => {
    const current = await repository.registrationOf(workerId);
    const history = change(current.history);
    Employments.refuseMovingClosedDays(
      current.history,
      history,
      await repository.closedPeriodsOf(current.id),
    );
    Employments.refuseOrphanEntries(
      history,
      await repository.recordedDaysOf(current.id),
    );
    await repository.replaceHistory(current.id, history);
    return present.registration({ ...current, history });
  };

  /** A saída: o dia informado é o último em que a pessoa pertencia. */
  app.post<{ Params: { workerId: string }; Body: { day?: string } }>(
    '/funcionarios/:workerId/saida',
    async (request) =>
      changeHistory(request.params.workerId, (history) =>
        Employments.dismiss(history, dayOf(request.body.day, 'da saída')),
      ),
  );

  /** A readmissão abre um vínculo novo, e os antigos ficam como estavam. */
  app.post<{ Params: { workerId: string }; Body: { day?: string } }>(
    '/funcionarios/:workerId/readmissao',
    async (request) =>
      changeHistory(request.params.workerId, (history) =>
        Employments.readmit(history, dayOf(request.body.day, 'da readmissão')),
      ),
  );

  /**
   * Transferir para outra obra a partir de um dia. O trecho atual termina na
   * véspera, e não há dia no meio: não é saída, e não custa a gratificação.
   */
  app.post<{
    Params: { workerId: string };
    Body: { siteId?: string; day?: string };
  }>('/funcionarios/:workerId/transferencia', async (request) => {
    const destination = await repository.site(request.body.siteId ?? '');
    if (!destination.active) {
      throw new DomainError(
        `A obra ${destination.name} está inativa: reative-a antes de transferir alguém para ela.`,
      );
    }
    return changeHistory(request.params.workerId, (history) =>
      Employments.transfer(
        history,
        destination.id,
        dayOf(request.body.day, 'da transferência'),
      ),
    );
  });

  /** Corrigir as datas do último vínculo. Saída `null` desfaz a saída. */
  app.put<{
    Params: { workerId: string };
    Body: { start?: string; end?: string | null };
  }>('/funcionarios/:workerId/vinculo', async (request) =>
    changeHistory(request.params.workerId, (history) =>
      Employments.correctLast(history, {
        start: dayOf(request.body.start, 'da admissão'),
        end:
          request.body.end === null || request.body.end === undefined
            ? undefined
            : dayOf(request.body.end, 'da saída'),
      }),
    ),
  );

  /** Registrar um adiantamento pelo valor cheio. As parcelas vêm depois. */
  app.post<{
    Params: { workerId: string };
    Body: { totalCents?: number };
  }>('/funcionarios/:workerId/adiantamentos', async (request, reply) => {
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
  });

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

  /**
   * Fechar a quinzena: é a revisão da empresa inteira, e é o ato que congela a
   * base de remuneração. Fechar é da empresa, e por isso não leva obra no
   * endereço.
   */
  app.post<{ Params: { periodId: string } }>(
    '/periodos/:periodId/fechamento',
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
    async (request) => {
      const record = await repository.period(request.params.periodId);
      Periods.refuseUnarchiving(record.archivedOn !== undefined);
      await repository.unarchivePeriod(record.id);
      return { id: record.id, archivedOn: null };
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

/** O que veio do formulário da obra, no vocabulário do domínio. */
function detailsOf(
  body: Partial<Record<keyof SiteDetails, string>>,
): SiteDetails {
  return {
    name: body.name ?? '',
    location: body.location ?? '',
    sheetType: sheetTypeOf(body.sheetType),
    attendanceControl: attendanceControlOf(body.attendanceControl),
    footer: body.footer ?? '',
  };
}

function sheetTypeOf(value: string | undefined): SheetType {
  if (value === 'SEMANAL' || value === 'DIARIA' || value === 'NENHUMA') {
    return value;
  }
  throw new DomainError(
    value === undefined
      ? 'Informe o tipo de folha da obra: semanal, diária ou sem folha.'
      : `"${value}" não é um tipo de folha: são semanal, diária ou sem folha.`,
  );
}

function attendanceControlOf(value: string | undefined): AttendanceControl {
  if (value === 'INTERNO_DIARIO' || value === 'ENCARREGADO_PERIODICO') {
    return value;
  }
  throw new DomainError(
    value === undefined
      ? 'Informe como a frequência da obra chega: apurada no dia ou informada pelo encarregado.'
      : `"${value}" não é um controle de frequência: são apurada no dia ou informada pelo encarregado.`,
  );
}

/** O que chega do formulário do funcionário. Todo campo é opcional: o que
 * não vem fica como estava. */
interface RegistrationBody {
  readonly name?: string;
  readonly role?: string;
  readonly bond?: string;
  readonly notes?: string;
  readonly regime?: string;
  /** `null` é ausente, e não zero; não vir é manter. */
  readonly dailyWageCents?: number | null;
  readonly allowanceCents?: number;
}

/** O ponto de partida de quem ainda não existe: nada preenchido. */
const EMPTY_REGISTRATION: WorkerRegistration = {
  name: '',
  role: '',
  bond: 'NAO_INFORMADO',
  notes: '',
  regime: 'PROPRIO',
  dailyWage: undefined,
  allowance: Money.ZERO,
};

function registrationOf(
  body: RegistrationBody,
  current: WorkerRegistration,
): WorkerRegistration {
  return {
    name: body.name ?? current.name,
    role: body.role ?? current.role,
    bond: body.bond === undefined ? current.bond : bondOf(body.bond),
    notes: body.notes ?? current.notes,
    regime: body.regime === undefined ? current.regime : regimeOf(body.regime),
    dailyWage:
      body.dailyWageCents === undefined
        ? current.dailyWage
        : body.dailyWageCents === null
          ? undefined
          : centsOf(body.dailyWageCents, 'A diária'),
    allowance:
      body.allowanceCents === undefined
        ? current.allowance
        : centsOf(body.allowanceCents, 'O auxílio'),
  };
}

function bondOf(value: string): Bond {
  if (
    value === 'COM_CARTEIRA' ||
    value === 'SEM_CARTEIRA' ||
    value === 'TERCEIRIZADO' ||
    value === 'DIARISTA' ||
    value === 'NAO_INFORMADO'
  ) {
    return value;
  }
  throw new DomainError(
    `"${value}" não é um vínculo: são com carteira, sem carteira, terceirizado, diarista ou não informado.`,
  );
}

/**
 * O logo que veio do formulário, como data URL.
 *
 * Não vir é manter o que estava; `null` é tirar. PNG ou JPEG, porque são os
 * que o PDF sabe embutir, e com tamanho limitado — um logo é um símbolo, não
 * uma fotografia.
 */
function logoOf(
  value: string | null | undefined,
): { readonly bytes: Uint8Array; readonly type: string } | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;

  const match = /^data:(image\/png|image\/jpeg);base64,(.+)$/.exec(value);
  if (match === null || match[1] === undefined || match[2] === undefined) {
    throw new DomainError(
      'O logo precisa ser uma imagem PNG ou JPEG. Escolha outro arquivo.',
    );
  }

  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.byteLength > 300_000) {
    throw new DomainError(
      `O logo tem ${Math.round(bytes.byteLength / 1000)} KB e o limite é 300 KB. Um logo é um símbolo, não uma fotografia.`,
    );
  }
  return { bytes, type: match[1] };
}

function dayOf(value: string | undefined, subject: string): WorkDate {
  if (value === undefined || value === '') {
    throw new DomainError(`Informe a data ${subject}.`);
  }
  return WorkDates.workDate(value);
}

function regimeOf(
  value: string | undefined,
): 'PROPRIO' | 'SEM_GRATIFICACAO' | 'FORA_DO_CALCULO' {
  if (value === 'SEM_GRATIFICACAO') return 'SEM_GRATIFICACAO';
  if (value === 'FORA_DO_CALCULO') return 'FORA_DO_CALCULO';
  if (value === undefined || value === 'PROPRIO') return 'PROPRIO';
  throw new DomainError(
    `"${value}" não é um regime: são próprio, sem gratificação ou fora do cálculo.`,
  );
}

function centsOf(value: number | undefined, subject: string): Cents {
  if (value === undefined || !Number.isInteger(value) || value < 0) {
    throw new DomainError(
      `${subject} precisa ser um valor em centavos, inteiro e não negativo.`,
    );
  }
  return Money.cents(value);
}

function kindOf(
  value: string | undefined,
): 'WORKED' | 'HALF_DAY' | 'SICK_NOTE' | 'ABSENCE' {
  if (value === 'SICK_NOTE') return 'SICK_NOTE';
  if (value === 'ABSENCE') return 'ABSENCE';
  if (value === 'HALF_DAY') return 'HALF_DAY';
  if (value === undefined || value === 'WORKED') return 'WORKED';
  throw new DomainError(
    `"${value}" não é um lançamento: são falta, meia diária, atestado ou dia trabalhado.`,
  );
}

/** As folhas, como o recibo: abertas no navegador, para conferir e imprimir. */
async function sendSheets(
  reply: FastifyReply,
  name: string,
  sheets: ReadonlyArray<ReturnType<typeof Timesheets.weeklySheet>>,
): Promise<Buffer> {
  const bytes = await timesheetsPdf(sheets);
  void reply
    .type('application/pdf')
    .header('Content-Disposition', `inline; filename="${name}.pdf"`);
  return Buffer.from(bytes);
}

/** `inline` e não `attachment`: quem confere quer ver antes de salvar. */
async function sendPdf(
  reply: FastifyReply,
  filename: string,
  receipts: readonly Receipt[],
  logo?: { readonly bytes: Uint8Array; readonly type: string },
): Promise<Buffer> {
  const bytes = await receiptsPdf(receipts, logo);
  void reply
    .type('application/pdf')
    .header('Content-Disposition', `inline; filename="${filename}"`);
  return Buffer.from(bytes);
}

/** O mês escrito como AAAA-MM, validado pelo calendário do domínio. */
function monthFrom(
  text: string | undefined,
): ReturnType<typeof FoodBaskets.month> {
  const match = /^(\d{4})-(\d{2})$/.exec(text ?? '');
  if (match === null) {
    throw new DomainError('Informe o mês no formato AAAA-MM, como 2026-08.');
  }
  return FoodBaskets.month(Number(match[1]), Number(match[2]));
}

const SOURCES = ['MANUAL', 'FOLHA_ASSINADA', 'ENCARREGADO', 'AJUSTE'] as const;

/** De onde veio a informação — sem ela, é o próprio escritório: manual. */
function sourceOf(value: string | undefined): (typeof SOURCES)[number] {
  if (value === undefined || value === '') return 'MANUAL';
  const found = SOURCES.find((each) => each === value);
  if (found === undefined) {
    throw new DomainError(
      `Fonte "${value}" não existe: use manual, folha assinada, encarregado ou ajuste.`,
    );
  }
  return found;
}

const CHECKPOINT_KINDS = [
  'QUINTA_PRIMEIRA_SEMANA',
  'QUINTA_SEGUNDA_SEMANA',
  'FECHAMENTO_QUINZENA',
  'AJUSTE_MANUAL',
  'OUTRO',
] as const;

function checkpointKindOf(
  value: string | undefined,
): (typeof CHECKPOINT_KINDS)[number] {
  const found = CHECKPOINT_KINDS.find((each) => each === value);
  if (found === undefined) {
    throw new DomainError(
      'Informe o tipo do checkpoint: quinta da primeira semana, quinta da segunda semana, fechamento da quinzena, ajuste manual ou outro.',
    );
  }
  return found;
}

const CHECKPOINT_STATUSES = ['PENDENTE', 'CONFERIDO', 'DESCARTADO'] as const;

function checkpointStatusOf(
  value: string | undefined,
): (typeof CHECKPOINT_STATUSES)[number] {
  const found = CHECKPOINT_STATUSES.find((each) => each === value);
  if (found === undefined) {
    throw new DomainError(
      'A situação de um checkpoint é pendente, conferido ou descartado.',
    );
  }
  return found;
}

const LEAVE_KINDS = ['AFASTADO', 'FERIAS', 'SUMIDO'] as const;

function leaveKindOf(value: string | undefined): (typeof LEAVE_KINDS)[number] {
  const found = LEAVE_KINDS.find((each) => each === value);
  if (found === undefined) {
    throw new DomainError('Informe o tipo: afastado, férias ou sumido.');
  }
  return found;
}
