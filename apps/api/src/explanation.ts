import type {
  PeriodTally,
  WageBase,
  WageBreakdown,
} from '@portagentecontrole/domain';
import { Money, WorkDates, WorkedDays } from '@portagentecontrole/domain';
import { FORFEITED_BY } from './attention.js';
import { WEEKDAYS } from './weekdays.js';

/** Como a conta de uma pessoa chega ao valor, em frases — a ficha as mostra. */
export interface ExplanationView {
  /** "7,5 × R$ 157,95 — 5,5 trabalhadas + 2 de atestado". */
  readonly wages: string;
  /** Só quando a diária arredondou meio centavo. */
  readonly rounding: string | null;
  /** O que houve com a gratificação: a conta, perdida em que dia, ou nenhuma. */
  readonly bonus: string;
  readonly bonusLost: boolean;
}

/**
 * A conta de uma pessoa aberta em frases, para quem confere à mão.
 *
 * Os números são os do cálculo; aqui só se escreve. Fora do cálculo não há
 * conta a explicar, e o resultado é `null` — como a própria conta.
 */
export function explanation(
  base: WageBase,
  tally: PeriodTally,
  breakdown: WageBreakdown,
): ExplanationView | null {
  if (breakdown.outOfCalculation || base.dailyWage === undefined) return null;

  const paidFor = [
    `${WorkedDays.format(breakdown.workedHalfDays)} trabalhadas`,
    breakdown.sickNoteDays > 0
      ? `${String(breakdown.sickNoteDays)} de atestado`
      : '',
    breakdown.waivedPaidHalfDays > 0
      ? `${WorkedDays.format(breakdown.waivedPaidHalfDays)} de abono`
      : '',
  ].filter(Boolean);

  return {
    wages: `${WorkedDays.format(breakdown.paidHalfDays)} × ${Money.format(base.dailyWage)} — ${paidFor.join(' + ')}`,
    // O meio centavo que subiu: a conta exata é o valor pago menos meio
    // centavo, e se escreve com a terceira casa.
    rounding: breakdown.roundedHalfCent
      ? `A conta dá ${Money.format(Money.subtract(breakdown.wages, Money.cents(1)))}5. Meio centavo arredonda para cima — ADR 0002.`
      : null,
    bonus: bonusText(base, tally, breakdown),
    bonusLost: breakdown.bonusForfeited,
  };
}

function bonusText(
  base: WageBase,
  tally: PeriodTally,
  breakdown: WageBreakdown,
): string {
  if (base.regime === 'SEM_GRATIFICACAO') return 'Sem gratificação no regime';
  const lost = breakdown.forfeitedOn;
  if (breakdown.bonusForfeited) {
    return lost === undefined
      ? 'Perdida'
      : `Perdida — ${FORFEITED_BY[lost.status]} em ${WEEKDAYS[WorkDates.dayOfWeek(lost.day)] ?? ''}, ${WorkDates.format(lost.day).slice(0, 5)}`;
  }
  // Por dia inteiro trabalhado: nem o atestado nem a meia diária entram.
  return `${String(tally.fullWorkedDays)} × ${Money.format(base.bonusPerDay)} — dias inteiros trabalhados`;
}
