import type { Attention, ClosingReport } from './closing-report.js';
import type { WorkerId } from './ids.js';
import type { Cents } from './money.js';
import type { WageReport } from './wage-report.js';

/**
 * A quinzena da empresa inteira, como o painel a mostra.
 *
 * Como o resumo da obra, não é conta nova: o relatório do fechamento diz
 * quantas pessoas, o saldo dos adiantamentos e o quadro de atenção; o de
 * remuneração, o dinheiro. O painel, os dois papéis e a apuração dão os
 * mesmos números porque leem a mesma conta.
 */
export interface CompanySummary {
  /** Cada pessoa uma vez, mesmo quem trocou de obra. */
  readonly people: number;
  readonly toReceive: Cents;
  /** O que ainda falta dos adiantamentos, depois do que esta quinzena cobra. */
  readonly advanceBalance: Cents;
  /** O quadro de atenção agrupado por motivo, na ordem de quem fecha. */
  readonly attention: readonly AttentionGroup[];
}

export interface AttentionGroup {
  readonly reason: Attention;
  readonly people: ReadonlyArray<{
    readonly workerId: WorkerId;
    readonly workerName: string;
    readonly siteName: string;
  }>;
}

/**
 * A ordem de quem fecha a quinzena: primeiro o que muda dinheiro — a
 * gratificação, a diária que falta, o sumiço —, depois o que muda quem está
 * na conta, e por último o que só pede um olhar.
 */
const ORDER: readonly Attention[] = [
  'GRATIFICACAO_PERDIDA',
  'SEM_DIARIA',
  'SUMIDO',
  'ADIANTAMENTO_EM_ABERTO',
  'ENTROU_NO_MEIO',
  'SAIU_NO_MEIO',
  'TROCOU_DE_OBRA',
  'AFASTADO',
  'FERIAS',
  'FORA_DO_CALCULO',
];

export function companySummary(
  happened: ClosingReport,
  money: WageReport,
): CompanySummary {
  return {
    people: happened.totals.people,
    toReceive: money.totals.toReceive,
    advanceBalance: happened.totals.advanceBalance,
    attention: ORDER.flatMap((reason) => {
      // Quem trocou de obra aparece nas duas seções: no grupo, uma vez só.
      const people = [
        ...new Map(
          happened.attention
            .filter((item) => item.reasons.includes(reason))
            .map((item) => [item.workerId, item] as const),
        ).values(),
      ].map((item) => ({
        workerId: item.workerId,
        workerName: item.workerName,
        siteName: item.siteName,
      }));
      return people.length === 0 ? [] : [{ reason, people }];
    }),
  };
}
