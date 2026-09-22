import type { FastifyInstance } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import type {
  DayTally,
  MonthlyNote,
  MonthlyPerson,
  Period,
  SiteSummary,
} from '@portagentecontrole/domain';
import {
  Advances,
  Attendance,
  ClosingReports,
  DomainError,
  FoodBaskets,
  MonthlyReports,
  WageReports,
  WorkDates,
  companySummary,
  siteSummary,
  workerId as buildWorkerId,
} from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import * as present from '../presenter.js';
import { basketPdf } from '../pdf/basket-pdf.js';
import { closingReportPdf } from '../pdf/closing-report-pdf.js';
import { monthlyPdf } from '../pdf/monthly-pdf.js';
import { wageReportPdf } from '../pdf/wage-report-pdf.js';
import { monthFrom } from './parsing.js';

/**
 * Os relatórios: fechamento, remuneração, mensal e cesta básica.
 */
export function registerReports(
  app: FastifyInstance,
  repository: Repository,
  clock: Clock,
): void {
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
    const sections = await closingSections(record.id, undefined);

    if (sections.length === 0) {
      throw new DomainError(
        'Nenhuma obra tem gente neste fechamento: não há relatório a imprimir.',
      );
    }

    return ClosingReports.closingReport(record.period, sections);
  };

  /** As obras do relatório do fechamento — todas, ou uma. Obra sem ninguém
   * na quinzena não entra. */
  const closingSections = async (
    periodId: string,
    onlySite: string | undefined,
  ): Promise<Parameters<typeof ClosingReports.closingReport>[1]> => {
    const sites = (await repository.sites()).filter(
      (each) => onlySite === undefined || each.id === onlySite,
    );
    const sections = [];

    for (const site of sites) {
      const sitePeriod = await repository.sitePeriod(periodId, site.id);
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
    return sections;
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
    const sections = await wageSections(record.id, onlySite);

    if (sections.length === 0) {
      throw new DomainError(
        'Ninguém trabalhou neste fechamento: não há remuneração a imprimir.',
      );
    }

    return WageReports.wageReport(record.period, sections);
  };

  /** As obras do relatório de remuneração — todas, ou uma. */
  const wageSections = async (
    periodId: string,
    onlySite: string | undefined,
  ): Promise<Parameters<typeof WageReports.wageReport>[1]> => {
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
      const sitePeriod = await repository.sitePeriod(periodId, site.id);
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
    return sections;
  };

  /**
   * Os números da obra na quinzena, para o topo da apuração.
   *
   * São as seções desta obra nos dois relatórios — o do fechamento e o da
   * remuneração —, juntas pelo domínio: a tela não soma nada, e o que ela
   * mostra bate com os papéis. Obra sem ninguém na quinzena tem resumo zero.
   */
  const siteSummaryOf = async (
    periodId: string,
    site: string,
  ): Promise<{ summary: SiteSummary; period: Period }> => {
    const record = await repository.sitePeriod(periodId, site);
    const period = record.sitePeriod.period;
    const happened = await closingSections(record.id, site);
    const money = await wageSections(record.id, site);
    return {
      period,
      summary: siteSummary(
        happened.length === 0
          ? undefined
          : ClosingReports.closingReport(period, happened).sections[0],
        money.length === 0
          ? undefined
          : WageReports.wageReport(period, money).sections[0],
      ),
    };
  };

  app.get<{ Params: { periodId: string; siteId: string } }>(
    '/periodos/:periodId/obras/:siteId/resumo',
    async (request) => {
      const { summary, period } = await siteSummaryOf(
        request.params.periodId,
        request.params.siteId,
      );
      return present.siteSummary(summary, period, clock.today());
    },
  );

  /**
   * O painel da empresa: a quinzena em apuração, os números dela e o que
   * pede atenção antes de fechar — os dois relatórios da empresa inteira,
   * juntos pelo domínio. Sem quinzena aberta, diz isso: `period` nulo.
   */
  app.get('/painel', async () => {
    const open = (await repository.periods()).filter(
      (each) => each.period.status === 'OPEN',
    );
    const current = open[0];
    if (current === undefined) return { period: null };
    const happened = ClosingReports.closingReport(
      current.period,
      await closingSections(current.id, undefined),
    );
    const money = WageReports.wageReport(
      current.period,
      await wageSections(current.id, undefined),
    );
    // Cada obra ativa, com os números dela na quinzena — o mesmo resumo do
    // topo da apuração, para o cartão bater com a tela que ele abre.
    const sites = [];
    for (const site of await repository.sites()) {
      if (!site.active) continue;
      const { summary } = await siteSummaryOf(current.id, site.id);
      sites.push(present.siteCard(site.id, summary, clock.today()));
    }
    return {
      ...present.companySummary(
        current,
        companySummary(happened, money),
        clock.today(),
        open.length - 1,
      ),
      sites,
    };
  });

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
}
