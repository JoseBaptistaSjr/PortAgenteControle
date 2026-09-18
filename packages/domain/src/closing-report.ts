import type { PeriodTally } from './attendance.js';
import type { EmploymentHistory } from './employment.js';
import * as Employments from './employment.js';
import type { Cents } from './money.js';
import * as Money from './money.js';
import type { Period } from './period.js';
import type { SiteId } from './ids.js';
import type { WageBase } from './wage-base.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';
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
}

export interface ReportLine {
  readonly workerName: string;
  /** Diárias apuradas, no formato do sistema: `10`, `9,5`. */
  readonly workedDays: string;
  readonly absentDays: number;
  readonly waivedDays: number;
  readonly sickNoteDays: number;
  readonly partialDays: number;
  readonly note: string;
  readonly attention: readonly Attention[];
}

export interface ReportTotals {
  readonly people: number;
  readonly absentDays: number;
  readonly waivedDays: number;
  readonly sickNoteDays: number;
  readonly partialDays: number;
  readonly notes: number;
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
  | 'ADIANTAMENTO_EM_ABERTO';

export interface AttentionItem {
  readonly siteName: string;
  readonly workerName: string;
  readonly reasons: readonly Attention[];
  readonly note: string;
}

/** Uma pessoa numa obra, com o que o relatório precisa saber dela. */
export interface ReportPerson {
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
        siteName: each.siteName,
        workerName: line.workerName,
        reasons: line.attention,
        note: line.note,
      })),
  );

  return {
    period,
    sections,
    totals: sum(sections.map((each) => each.totals)),
    attention,
  };
}

function section(period: Period, site: ReportSite): ReportSection {
  const lines = site.people.map((person) => line(period, site, person));
  return {
    siteName: site.siteName,
    lines,
    totals: {
      people: lines.length,
      absentDays: count(lines, (each) => each.absentDays),
      waivedDays: count(lines, (each) => each.waivedDays),
      sickNoteDays: count(lines, (each) => each.sickNoteDays),
      partialDays: count(lines, (each) => each.partialDays),
      notes: lines.filter((each) => each.note !== '').length,
    },
  };
}

function line(
  period: Period,
  site: ReportSite,
  person: ReportPerson,
): ReportLine {
  return {
    workerName: person.name,
    workedDays: WorkedDays.format(person.tally.workedHalfDays),
    absentDays: person.tally.absentDays,
    waivedDays: person.tally.waivedDays,
    sickNoteDays: person.tally.sickNoteDays,
    partialDays: person.tally.partialDays,
    note: person.note,
    attention: reasonsFor(period, site.siteId, person),
  };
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

function count(
  lines: readonly ReportLine[],
  of: (line: ReportLine) => number,
): number {
  return lines.reduce((total, line) => total + of(line), 0);
}

function sum(totals: readonly ReportTotals[]): ReportTotals {
  return {
    people: totals.reduce((all, each) => all + each.people, 0),
    absentDays: totals.reduce((all, each) => all + each.absentDays, 0),
    waivedDays: totals.reduce((all, each) => all + each.waivedDays, 0),
    sickNoteDays: totals.reduce((all, each) => all + each.sickNoteDays, 0),
    partialDays: totals.reduce((all, each) => all + each.partialDays, 0),
    notes: totals.reduce((all, each) => all + each.notes, 0),
  };
}
