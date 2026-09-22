import type { DayTally, ForfeitedOn, PeriodTally } from './attendance.js';
import * as Attendance from './attendance.js';
import type { EmploymentHistory } from './employment.js';
import * as Employments from './employment.js';
import type { Cents } from './money.js';
import * as Money from './money.js';
import type { Period } from './period.js';
import * as Periods from './period.js';
import type { SiteId, WorkerId } from './ids.js';
import type { WageBase } from './wage-base.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';
import type { HalfDays } from './worked-days.js';
import * as WorkedDays from './worked-days.js';

/**
 * O relatório do fechamento: a quinzena inteira numa folha, obra por obra.
 *
 * Não calcula dinheiro — para isso existe o cálculo, e o recibo. Aqui se lê o
 * que **aconteceu**: quem faltou, quem trouxe atestado, quem entrou ou saiu no
 * meio, e o que o escritório anotou. É o papel que se olha antes de fechar.
 */
export interface ClosingReport {
  readonly period: Period;
  readonly sections: readonly ReportSection[];
  readonly totals: ReportTotals;
  /** O que merece um olhar antes de fechar, em ordem de obra e nome. */
  readonly attention: readonly AttentionItem[];
}

export interface ReportSection {
  readonly siteName: string;
  readonly lines: readonly ReportLine[];
  readonly totals: ReportTotals;
  /** A presença da obra dia a dia, do primeiro ao último dia da quinzena. */
  readonly daily: readonly DailyPresence[];
}

/**
 * Um dia da obra: quantas diárias ela apurou nele, em meias — só dos dias
 * passados nela —, e se é fim de semana ou ainda não chegou.
 */
export interface DailyPresence {
  readonly day: WorkDate;
  readonly workedHalfDays: HalfDays;
  readonly weekend: boolean;
  readonly pending: boolean;
}

export interface ReportLine {
  /** Quem trocou de obra tem uma linha em cada: é por aqui que se sabe. */
  readonly workerId: WorkerId;
  readonly workerName: string;
  /** Diárias apuradas, no formato do sistema: `10`, `9,5`. */
  readonly workedDays: string;
  readonly absentDays: number;
  readonly waivedDays: number;
  readonly sickNoteDays: number;
  readonly partialDays: number;
  readonly note: string;
  readonly attention: readonly Attention[];
  /**
   * O primeiro dia que zerou a gratificação desta pessoa na quinzena, e o que
   * foi — falta, meia diária ou sumiço. É o que o escritório vai querer ver
   * primeiro: "perdeu a gratificação" sem dizer onde manda procurar na grade.
   * Só existe quando a gratificação foi perdida.
   */
  readonly forfeitedOn: ForfeitedOn | undefined;
}

export interface ReportTotals {
  readonly people: number;
  /** As diárias apuradas na obra, em meias — só os dias passados nela. */
  readonly workedHalfDays: HalfDays;
  readonly absentDays: number;
  readonly waivedDays: number;
  readonly sickNoteDays: number;
  readonly partialDays: number;
  readonly notes: number;
  /**
   * O que falta dos adiantamentos de quem está aqui. Na empresa, cada pessoa
   * conta uma vez: quem trocou de obra traz o mesmo saldo nas duas.
   */
  readonly advanceBalance: Cents;
}

/**
 * Por que uma linha pede atenção.
 *
 * Sai de fato, e não de palavra: o sistema sabe quem perdeu a gratificação e
 * quem entrou no meio da quinzena, e não precisa adivinhar isso lendo o texto
 * da observação.
 */
export type Attention =
  | 'GRATIFICACAO_PERDIDA'
  | 'ENTROU_NO_MEIO'
  | 'SAIU_NO_MEIO'
  | 'TROCOU_DE_OBRA'
  | 'SEM_DIARIA'
  | 'FORA_DO_CALCULO'
  | 'ADIANTAMENTO_EM_ABERTO'
  | 'AFASTADO'
  | 'FERIAS'
  | 'SUMIDO';

export interface AttentionItem {
  readonly workerId: WorkerId;
  readonly siteName: string;
  readonly workerName: string;
  readonly reasons: readonly Attention[];
  readonly note: string;
}

/** Uma pessoa numa obra, com o que o relatório precisa saber dela. */
export interface ReportPerson {
  /** Quem trocou de obra aparece nas duas: a empresa conta a pessoa uma vez. */
  readonly workerId: WorkerId;
  readonly name: string;
  readonly tally: PeriodTally;
  readonly base: WageBase;
  readonly history: EmploymentHistory;
  /** O que ainda falta do adiantamento, derivado como em todo lugar. */
  readonly advanceBalance: Cents;
  readonly note: string;
}

export interface ReportSite {
  readonly siteId: SiteId;
  readonly siteName: string;
  readonly people: readonly ReportPerson[];
}

export function closingReport(
  period: Period,
  sites: readonly ReportSite[],
): ClosingReport {
  const sections = sites.map((site) => section(period, site));
  const attention = sections.flatMap((each) =>
    each.lines
      .filter((line) => line.attention.length > 0)
      .map((line) => ({
        workerId: line.workerId,
        siteName: each.siteName,
        workerName: line.workerName,
        reasons: line.attention,
        note: line.note,
      })),
  );

  return {
    period,
    sections,
    totals: {
      ...sum(sections.map((each) => each.totals)),
      people: new Set(
        sites.flatMap((each) => each.people.map((person) => person.workerId)),
      ).size,
      advanceBalance: Money.sum([
        ...new Map(
          sites.flatMap((each) =>
            each.people.map(
              (person) => [person.workerId, person.advanceBalance] as const,
            ),
          ),
        ).values(),
      ]),
    },
    attention,
  };
}

function section(period: Period, site: ReportSite): ReportSection {
  const lines = site.people.map((person) => line(period, site, person));
  return {
    siteName: site.siteName,
    lines,
    daily: dailyOf(period, site.people),
    totals: {
      people: lines.length,
      workedHalfDays: WorkedDays.sum(
        site.people.flatMap((person) =>
          person.tally.days
            .filter((day) => !day.elsewhere)
            .map((day) => day.halfDays),
        ),
      ),
      absentDays: count(lines, (each) => each.absentDays),
      waivedDays: count(lines, (each) => each.waivedDays),
      sickNoteDays: count(lines, (each) => each.sickNoteDays),
      partialDays: count(lines, (each) => each.partialDays),
      notes: lines.filter((each) => each.note !== '').length,
      advanceBalance: Money.sum(
        site.people.map((person) => person.advanceBalance),
      ),
    },
  };
}

function line(
  period: Period,
  site: ReportSite,
  person: ReportPerson,
): ReportLine {
  // Só os dias passados nesta obra. A apuração de cada obra traz a quinzena
  // inteira da pessoa, com os dias da outra obra marcados — somá-los aqui
  // contaria a mesma falta nas duas obras, e duas vezes na empresa.
  const own = person.tally.days.filter((day) => !day.elsewhere);
  const attention = reasonsFor(period, site.siteId, person);
  return {
    workerId: person.workerId,
    workerName: person.name,
    workedDays: WorkedDays.format(
      WorkedDays.sum(own.map((day) => day.halfDays)),
    ),
    absentDays: countOf(own, (day) => day.status === 'ABSENT'),
    waivedDays: countOf(own, (day) => day.waived),
    sickNoteDays: countOf(own, (day) => day.status === 'SICK_NOTE'),
    partialDays: countOf(own, (day) => day.status === 'HALF_DAY'),
    note: person.note,
    attention,
    forfeitedOn: attention.includes('GRATIFICACAO_PERDIDA')
      ? Attendance.forfeitedOn(own)
      : undefined,
  };
}

function dailyOf(
  period: Period,
  people: readonly ReportPerson[],
): readonly DailyPresence[] {
  return Periods.daysOf(period).map((date) => {
    const that = people.flatMap((person) =>
      person.tally.days.filter(
        (each) => WorkDates.compare(each.date, date) === 0,
      ),
    );
    return {
      day: date,
      workedHalfDays: WorkedDays.sum(
        that.filter((each) => !each.elsewhere).map((each) => each.halfDays),
      ),
      weekend: WorkDates.isWeekend(date),
      // O dia que ainda não chegou é o mesmo para todos; quem está fora do
      // vínculo ou afastado nele não o faz parecer apurado.
      pending: that.some((each) => each.status === 'PENDING'),
    };
  });
}

function reasonsFor(
  period: Period,
  site: SiteId,
  person: ReportPerson,
): readonly Attention[] {
  const reasons: Attention[] = [];
  const inside = (day: WorkDate | undefined): boolean =>
    day !== undefined &&
    !WorkDates.isBefore(day, period.start) &&
    !WorkDates.isAfter(day, period.end);

  if (person.base.regime === 'FORA_DO_CALCULO') {
    reasons.push('FORA_DO_CALCULO');
  } else if (person.base.dailyWage === undefined) {
    reasons.push('SEM_DIARIA');
  } else if (
    person.base.regime === 'PROPRIO' &&
    person.tally.forfeitingDays > 0
  ) {
    reasons.push('GRATIFICACAO_PERDIDA');
  }

  const stretches = person.history;
  const first = stretches[0];
  const last = stretches[stretches.length - 1];
  // Entrou no meio: a admissão caiu dentro da quinzena, e não antes dela.
  if (inside(first?.start) && first?.siteId === site) {
    reasons.push('ENTROU_NO_MEIO');
  }
  if (inside(last?.end)) reasons.push('SAIU_NO_MEIO');

  const sites = new Set(
    stretches
      .filter(
        (stretch) =>
          !WorkDates.isAfter(stretch.start, period.end) &&
          (stretch.end === undefined ||
            !WorkDates.isBefore(stretch.end, period.start)),
      )
      .map((stretch) => stretch.siteId),
  );
  if (sites.size > 1) reasons.push('TROCOU_DE_OBRA');

  if (
    !Money.isZero(person.advanceBalance) &&
    !Money.isNegative(person.advanceBalance)
  ) {
    reasons.push('ADIANTAMENTO_EM_ABERTO');
  }

  // Quem esteve fora do trabalho na quinzena. O sumido principalmente: ele
  // continua sumido até alguém decidir, e é aqui que alguém vai ver.
  for (const kind of ['AFASTADO', 'FERIAS', 'SUMIDO'] as const) {
    if (person.tally.days.some((day) => day.status === kind)) {
      reasons.push(kind);
    }
  }

  return reasons;
}

/** Quem está na obra no relatório: quem passou por ela em algum dia. */
export function belongsToReport(
  history: EmploymentHistory,
  site: SiteId,
  period: Period,
): boolean {
  return Employments.presentAt(history, site, period);
}

function countOf(
  days: readonly DayTally[],
  matches: (day: DayTally) => boolean,
): number {
  return days.filter(matches).length;
}

function count(
  lines: readonly ReportLine[],
  of: (line: ReportLine) => number,
): number {
  return lines.reduce((total, line) => total + of(line), 0);
}

function sum(totals: readonly ReportTotals[]): ReportTotals {
  return {
    people: totals.reduce((all, each) => all + each.people, 0),
    workedHalfDays: WorkedDays.sum(totals.map((each) => each.workedHalfDays)),
    absentDays: totals.reduce((all, each) => all + each.absentDays, 0),
    waivedDays: totals.reduce((all, each) => all + each.waivedDays, 0),
    sickNoteDays: totals.reduce((all, each) => all + each.sickNoteDays, 0),
    partialDays: totals.reduce((all, each) => all + each.partialDays, 0),
    notes: totals.reduce((all, each) => all + each.notes, 0),
    advanceBalance: Money.sum(totals.map((each) => each.advanceBalance)),
  };
}
