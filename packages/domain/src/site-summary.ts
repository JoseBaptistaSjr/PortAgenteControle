import type {
  DailyPresence,
  ReportLine,
  ReportSection,
} from './closing-report.js';
import type { Cents } from './money.js';
import * as Money from './money.js';
import type { WageReportSection } from './wage-report.js';
import type { HalfDays } from './worked-days.js';
import * as WorkedDays from './worked-days.js';

/**
 * Os números de uma obra na quinzena, como o topo da apuração os mostra.
 *
 * Não é uma conta nova: junta a seção da obra no relatório de fechamento — o
 * que aconteceu — e a do relatório de remuneração — o dinheiro. Por isso o
 * topo da tela, o papel do fechamento e o papel da remuneração dão os mesmos
 * números: são a mesma conta, lida de três lugares.
 */
export interface SiteSummary {
  readonly people: number;
  /** Com a conta feita, nesta obra. */
  readonly calculated: number;
  readonly outOfCalculation: number;
  /** No cálculo, mas sem valor de diária: a conta não sai. */
  readonly missingWage: number;
  /** Transferidas, pagas na obra onde a quinzena terminou. */
  readonly paidElsewhere: number;
  readonly workedHalfDays: HalfDays;
  readonly sickNoteDays: number;
  readonly absentDays: number;
  readonly waivedDays: number;
  readonly partialDays: number;
  /** Quantas pessoas perderam a gratificação da quinzena. */
  readonly bonusForfeited: number;
  readonly toReceive: Cents;
  readonly advance: Cents;
  /** Quem pede um olhar antes de fechar — as linhas do quadro de atenção. */
  readonly attention: readonly ReportLine[];
  /** A presença dia a dia — vazia para a obra sem ninguém na quinzena. */
  readonly daily: readonly DailyPresence[];
}

/**
 * A obra sem ninguém na quinzena não tem seção nos relatórios, e o resumo dela
 * é zero em tudo — e não um erro: a tela ainda abre.
 */
export function siteSummary(
  happened: ReportSection | undefined,
  money: WageReportSection | undefined,
): SiteSummary {
  return {
    people: money?.totals.people ?? happened?.totals.people ?? 0,
    calculated: money?.totals.calculated ?? 0,
    outOfCalculation: money?.totals.outOfCalculation ?? 0,
    missingWage: money?.totals.missingWage ?? 0,
    paidElsewhere: money?.totals.paidElsewhere ?? 0,
    workedHalfDays: happened?.totals.workedHalfDays ?? WorkedDays.NONE,
    sickNoteDays: happened?.totals.sickNoteDays ?? 0,
    absentDays: happened?.totals.absentDays ?? 0,
    waivedDays: happened?.totals.waivedDays ?? 0,
    partialDays: happened?.totals.partialDays ?? 0,
    // Do quadro de atenção, e não recontado: é a mesma lista que o relatório
    // do fechamento imprime, e a coluna lateral da apuração vai mostrar.
    bonusForfeited: (happened?.lines ?? []).filter((line) =>
      line.attention.includes('GRATIFICACAO_PERDIDA'),
    ).length,
    toReceive: money?.totals.toReceive ?? Money.ZERO,
    advance: money?.totals.advance ?? Money.ZERO,
    attention: (happened?.lines ?? []).filter(
      (line) => line.attention.length > 0,
    ),
    daily: happened?.daily ?? [],
  };
}
