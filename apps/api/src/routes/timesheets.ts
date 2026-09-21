import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import type { WorkDate } from '@portagentecontrole/domain';
import { DomainError, Timesheets, WorkDates } from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import { timesheetsPdf } from '../pdf/timesheet-pdf.js';

/**
 * As folhas de presença para imprimir e colher assinatura.
 */
export function registerTimesheets(
  app: FastifyInstance,
  repository: Repository,
  clock: Clock,
): void {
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
