import type { FastifyInstance } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import type { SiteDetails } from '@portagentecontrole/domain';
import { Sites, site as buildSite, siteId } from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import * as present from '../presenter.js';
import { uniqueSlug } from '../slug.js';
import { sheetTypeOf, attendanceControlOf } from './parsing.js';
import { body, NO_BODY, TEXT } from './body.js';

/**
 * As obras: cadastro, edição, desativação e reativação.
 */
export function registerSites(
  app: FastifyInstance,
  repository: Repository,
  clock: Clock,
): void {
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
   * Cadastrar uma obra. O identificador sai do nome, para o endereço ser
   * legível, e não muda mais depois.
   */
  app.post<{ Body: Partial<Record<keyof SiteDetails, string>> }>(
    '/obras',
    body({
      name: TEXT,
      location: TEXT,
      sheetType: TEXT,
      attendanceControl: TEXT,
      footer: TEXT,
    }),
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
  }>(
    '/obras/:siteId',
    body({
      name: TEXT,
      location: TEXT,
      sheetType: TEXT,
      attendanceControl: TEXT,
      footer: TEXT,
    }),
    async (request) => {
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
    },
  );

  /**
   * Desativar tira a obra do painel e não apaga nada. Obra com gente cadastrada
   * não sai: a presença dessa gente continuaria correndo onde ninguém olha.
   */
  app.post<{ Params: { siteId: string } }>(
    '/obras/:siteId/desativacao',
    NO_BODY,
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
    NO_BODY,
    async (request) => {
      const current = await repository.site(request.params.siteId);
      Sites.refuseReactivating(current);
      await repository.setSiteActive(current.id, true);
      return { ...current, active: true };
    },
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
