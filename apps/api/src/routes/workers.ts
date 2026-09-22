import type { FastifyInstance } from 'fastify';
import type {
  EmploymentHistory,
  WorkerRegistration,
} from '@portagentecontrole/domain';
import {
  DomainError,
  Employments,
  Money,
  Nicknames,
  WorkDates,
  Workers,
} from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import * as present from '../presenter.js';
import { uniqueSlug } from '../slug.js';
import { dayOf, centsOf, regimeOf, bondOf } from './parsing.js';
import { body, TEXT_OR_NULL, INTEGER_OR_NULL, TEXT, INTEGER } from './body.js';

/**
 * As pessoas: cadastro, vínculo, transferência e busca.
 */
export function registerWorkers(
  app: FastifyInstance,
  repository: Repository,
): void {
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
   * Todas as pessoas da empresa, com a obra de agora — ou a última, para quem
   * saiu — e se ainda está no vínculo. É a tela de Pessoas; o cadastro de
   * cada uma continua na obra dela.
   */
  app.get('/funcionarios', async () => {
    const names = new Map<string, string>(
      (await repository.sites()).map((each) => [each.id, each.name] as const),
    );
    return (await repository.registrations()).map((person) => {
      const open = Employments.openStretch(person.history);
      const last = person.history[person.history.length - 1];
      return {
        ...present.registration(person),
        siteName: names.get(person.siteId) ?? person.siteId,
        employed: open !== undefined,
        leftOn:
          open === undefined && last?.end !== undefined
            ? WorkDates.format(last.end)
            : null,
      };
    });
  });

  /** O cadastro de quem trabalha numa obra. */
  app.get<{ Params: { siteId: string } }>(
    '/obras/:siteId/funcionarios',
    async (request) => {
      const people = await repository.registrationOfSite(request.params.siteId);
      return people.map((person) => present.registration(person));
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
  }>(
    '/obras/:siteId/funcionarios',
    body({
      name: TEXT,
      role: TEXT,
      bond: TEXT,
      notes: TEXT,
      regime: TEXT,
      dailyWageCents: INTEGER_OR_NULL,
      allowanceCents: INTEGER,
      admittedOn: TEXT,
    }),
    async (request, reply) => {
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
    },
  );

  /**
   * Mudar o cadastro de alguém.
   *
   * O que não vem no corpo fica como está. Vale para a quinzena aberta e dali
   * para a frente: as quinzenas já fechadas guardam a cópia que congelaram, e
   * mudar aqui não reescreve recibo assinado.
   */
  app.patch<{ Params: { workerId: string }; Body: RegistrationBody }>(
    '/funcionarios/:workerId',
    body({
      name: TEXT,
      role: TEXT,
      bond: TEXT,
      notes: TEXT,
      regime: TEXT,
      dailyWageCents: INTEGER_OR_NULL,
      allowanceCents: INTEGER,
    }),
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
    body({ day: TEXT }),
    async (request) =>
      changeHistory(request.params.workerId, (history) =>
        Employments.dismiss(history, dayOf(request.body.day, 'da saída')),
      ),
  );

  /** A readmissão abre um vínculo novo, e os antigos ficam como estavam. */
  app.post<{ Params: { workerId: string }; Body: { day?: string } }>(
    '/funcionarios/:workerId/readmissao',
    body({ day: TEXT }),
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
  }>(
    '/funcionarios/:workerId/transferencia',
    body({ siteId: TEXT, day: TEXT }),
    async (request) => {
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
    },
  );

  /** Corrigir as datas do último vínculo. Saída `null` desfaz a saída. */
  app.put<{
    Params: { workerId: string };
    Body: { start?: string; end?: string | null };
  }>(
    '/funcionarios/:workerId/vinculo',
    body({ start: TEXT, end: TEXT_OR_NULL }),
    async (request) =>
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
