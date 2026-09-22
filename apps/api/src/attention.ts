import type {
  Attention,
  AttentionGroup,
  ReportLine,
} from '@portagentecontrole/domain';
import { WorkDates } from '@portagentecontrole/domain';

/**
 * O que cada motivo do quadro de atenção quer dizer, em português — uma
 * tabela só, para o relatório do fechamento em PDF e para a coluna lateral da
 * apuração dizerem a mesma coisa.
 */
export const REASONS: Readonly<Record<Attention, string>> = {
  GRATIFICACAO_PERDIDA: 'gratificação perdida',
  ENTROU_NO_MEIO: 'entrou no meio da quinzena',
  SAIU_NO_MEIO: 'saiu no meio da quinzena',
  TROCOU_DE_OBRA: 'trocou de obra',
  SEM_DIARIA: 'sem valor de diária',
  FORA_DO_CALCULO: 'fora do cálculo',
  ADIANTAMENTO_EM_ABERTO: 'adiantamento em aberto',
  AFASTADO: 'afastado',
  FERIAS: 'de férias',
  SUMIDO: 'sumido, sem informação',
};

/** O que houve no dia que custou a gratificação, numa palavra. */
export const FORFEITED_BY: Readonly<
  Record<'ABSENT' | 'HALF_DAY' | 'SUMIDO', string>
> = {
  ABSENT: 'falta',
  HALF_DAY: 'meia diária',
  SUMIDO: 'sumiço',
};

/**
 * Uma linha do quadro de atenção numa frase: os motivos, e, quando a
 * gratificação foi perdida, o dia que a custou — "Gratificação perdida —
 * falta em 25/08 · adiantamento em aberto".
 */
export function attentionText(line: ReportLine): string {
  const text = line.attention
    .map((reason) =>
      reason === 'GRATIFICACAO_PERDIDA' && line.forfeitedOn !== undefined
        ? `${REASONS[reason]} — ${FORFEITED_BY[line.forfeitedOn.status]} em ${WorkDates.format(line.forfeitedOn.day).slice(0, 5)}`
        : REASONS[reason],
    )
    .join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Um grupo do quadro de atenção da empresa, como o painel o mostra: o motivo,
 * quantos, e os dois primeiros nomes — "Charlie Fulano, Foxtrote Beltrano e
 * mais 4". A lista inteira está no relatório do fechamento.
 */
export function attentionGroup(group: AttentionGroup): {
  readonly reason: Attention;
  readonly label: string;
  readonly count: number;
  readonly names: string;
} {
  const names = group.people.map((each) => each.workerName);
  const label = REASONS[group.reason];
  return {
    reason: group.reason,
    label: label.charAt(0).toUpperCase() + label.slice(1),
    count: names.length,
    names:
      names.length <= 2
        ? names.join(' e ')
        : `${names.slice(0, 2).join(', ')} e mais ${String(names.length - 2)}`,
  };
}
