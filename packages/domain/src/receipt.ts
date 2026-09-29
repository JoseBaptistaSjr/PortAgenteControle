import * as Words from './amount-in-words.js';
import type { Company } from './company.js';
import { DomainError } from './errors.js';
import type { Cents } from './money.js';
import * as Money from './money.js';
import type { Period, SitePeriod } from './period.js';
import type { Site } from './site.js';
import type { WageBase } from './wage-base.js';
import type { WageBreakdown } from './wage.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';
import * as WorkedDays from './worked-days.js';
import type { Worker } from './worker.js';

/** One line of the receipt. Only the lines that apply are built. */
export interface ReceiptLine {
  readonly label: string;
  readonly amount: Cents;
}

export interface Receipt {
  /** Quem paga. O recibo é dado a ela, e por isso o nome dela abre o texto. */
  readonly companyName: string;
  readonly workerName: string;
  readonly siteName: string;
  readonly start: WorkDate;
  readonly end: WorkDate;
  /** Wages, bonus and allowance — each present only when it is not zero. */
  readonly lines: readonly ReceiptLine[];
  readonly gross: Cents;
  /** Present only when there was an advance to take off. */
  readonly advance?: Cents;
  readonly total: Cents;
  readonly totalInWords: string;
  readonly statement: string;
  /** A praça e a data: "CIDADE INVENTADA, 19/09/2026". */
  readonly place: string;
  /** Só o recibo de quem é do regime próprio leva a logo da empresa. */
  readonly withLogo: boolean;
  readonly notice: string;
  /**
   * Present while the period is still open: the figures are a preview and can
   * change until closing. The receipt says so on its face, because a preview
   * that looks final is the one that gets signed.
   */
  readonly provisional?: string;
}

export interface ReceiptInput {
  readonly company: Company;
  /** O dia em que o recibo é emitido — o que vai ao lado da praça. */
  readonly issuedOn: WorkDate;
  readonly worker: Worker;
  readonly site: Site;
  readonly period: SitePeriod;
  readonly base: WageBase;
  readonly breakdown: WageBreakdown;
}

/** What the receipt says about itself, so nobody mistakes it for payroll. */
const NOTICE =
  'Documento de conferência: apuração de diárias, sem encargos, tributos ou retenções. Não substitui folha de pagamento nem documento legal.';

/** What an open period's receipt says before anything else. */
const PROVISIONAL =
  'PRÉVIA — a quinzena ainda está aberta e os valores podem mudar até o fechamento.';

/**
 * The wording of the receipt, assembled from the calculation.
 *
 * The written amount comes from the figure, never beside it: when the two are
 * typed separately they eventually disagree, and it is the words that prevail
 * on a signed document.
 */
export function receipt(input: ReceiptInput): Receipt {
  const {
    company,
    issuedOn,
    worker,
    site,
    period: sitePeriod,
    base,
    breakdown,
  } = input;
  const period = sitePeriod.period;

  // Aberto, sai como prévia e diz isso na cara. Não aberto, não há o que
  // apurar: ninguém lançou nada ali ainda.
  if (period.status === 'NOT_OPENED') {
    throw new DomainError(
      'O fechamento ainda não foi aberto: não há apuração para virar recibo.',
    );
  }
  if (worker.siteId !== site.id) {
    throw new DomainError(
      `${worker.name} não está lotado na obra ${site.name}.`,
    );
  }
  if (sitePeriod.siteId !== site.id) {
    throw new DomainError(`O período apurado não é da obra ${site.name}.`);
  }
  // Quem não é calculável não vira recibo. Um papel com R$ 0,00 para assinar
  // afirmaria que a pessoa não tem nada a receber, e o que o sistema sabe é
  // outra coisa: que ninguém fez a conta dela.
  if (breakdown.outOfCalculation) {
    throw new DomainError(
      `${worker.name} está fora do cálculo neste período: a presença foi apurada, mas a remuneração não é calculada aqui, então não há recibo a emitir.`,
    );
  }
  if (Money.isNegative(breakdown.toReceive)) {
    throw new DomainError(
      `Não há recibo a assinar: o adiantamento de ${Money.format(breakdown.advance)} passa do total apurado no período, que ficou em ${Money.format(breakdown.gross)}.`,
    );
  }

  const total = breakdown.toReceive;

  return {
    companyName: company.name,
    workerName: worker.name,
    siteName: site.name,
    start: period.start,
    end: period.end,
    lines: linesOf(base, breakdown),
    gross: breakdown.gross,
    ...(Money.isZero(breakdown.advance) ? {} : { advance: breakdown.advance }),
    total,
    totalInWords: Words.spellAmount(total),
    statement: statementOf(company, period, breakdown),
    place: `${company.city.toLocaleUpperCase('pt-BR')}, ${WorkDates.format(issuedOn)}`,
    withLogo: base.regime === 'PROPRIO',
    notice: NOTICE,
    ...(period.status === 'OPEN' ? { provisional: PROVISIONAL } : {}),
  };
}

function linesOf(
  base: WageBase,
  breakdown: WageBreakdown,
): readonly ReceiptLine[] {
  const lines: ReceiptLine[] = [];

  // O recibo só existe depois do cálculo, e o cálculo recusa base sem diária:
  // chegar aqui sem ela é impossível, e o tipo é que ainda não sabe disso.
  if (breakdown.paidHalfDays > 0 && base.dailyWage !== undefined) {
    lines.push({
      // Quando o abono pagou algum dia, o papel diz quantos: um dia que
      // ninguém trabalhou, pago sem explicação, parece erro de conta.
      label: `Diárias (${WorkedDays.format(breakdown.paidHalfDays)} × ${Money.format(base.dailyWage)}${
        breakdown.waivedPaidHalfDays > 0
          ? `, ${WorkedDays.format(breakdown.waivedPaidHalfDays)} de abono`
          : ''
      })`,
      amount: breakdown.wages,
    });
  }
  if (!Money.isZero(breakdown.bonus)) {
    lines.push({
      // Os dias que a gratificação pagou, e não os trabalhados: a meia
      // diária conta nestes e não gera gratificação.
      label: `Gratificação (${String(breakdown.bonusDays)} × ${Money.format(base.bonusPerDay)})`,
      amount: breakdown.bonus,
    });
  }
  if (!Money.isZero(breakdown.allowance)) {
    lines.push({ label: 'Auxílio', amount: breakdown.allowance });
  }

  return lines;
}

/**
 * O texto que a pessoa assina — o esqueleto do `dominio.md` §8, em maiúsculas
 * como o recibo de papel que ele substitui.
 *
 * Quem paga é a empresa, e é o nome dela que abre a frase. Cada parcela vem
 * com o seu extenso; quando há mais de uma, ou adiantamento a descontar, o
 * total fecha o texto com o dele — é o extenso que vale, e o do total é o que
 * a pessoa leva.
 */
function statementOf(
  company: Company,
  period: Period,
  breakdown: WageBreakdown,
): string {
  const valued = (amount: Cents): string =>
    `${Money.format(amount)} (${Words.spellAmount(amount)})`;
  const days = `entre os dias ${WorkDates.format(period.start)} a ${WorkDates.format(period.end)}`;
  const count = WorkedDays.format(breakdown.paidHalfDays);

  const sentences = [
    breakdown.paidHalfDays > 0
      ? `Recebi de ${company.name} o valor de ${valued(breakdown.wages)} referente a ${count} ${count === '1' ? 'diária' : 'diárias'} ${days}.`
      : `Recebi de ${company.name} o valor de ${valued(breakdown.wages)} referente às diárias ${days}.`,
  ];
  if (!Money.isZero(breakdown.bonus)) {
    sentences.push(
      `E o valor de ${valued(breakdown.bonus)} como gratificação.`,
    );
  }
  if (!Money.isZero(breakdown.allowance)) {
    sentences.push(`E o valor de ${valued(breakdown.allowance)} como auxílio.`);
  }
  if (!Money.isZero(breakdown.advance)) {
    sentences.push(
      `E tive um desconto de ${valued(breakdown.advance)} referente a um adiantamento salarial.`,
    );
  }
  if (sentences.length > 1) {
    sentences.push(`Resultando no total de ${valued(breakdown.toReceive)}.`);
  }

  return sentences.join(' ').toLocaleUpperCase('pt-BR');
}

/** The receipt as plain text. The PDF of phase 4 renders this same content. */
export function render(subject: Receipt): string {
  const lines = [
    ...(subject.provisional === undefined ? [] : [subject.provisional, '']),
    'RECIBO DE DIÁRIAS',
    subject.companyName,
    '',
    `Obra: ${subject.siteName}`,
    `Funcionário: ${subject.workerName}`,
    `Período: ${WorkDates.format(subject.start)} a ${WorkDates.format(subject.end)}`,
    '',
  ];

  for (const line of subject.lines) {
    lines.push(`${line.label}: ${Money.format(line.amount)}`);
  }

  lines.push(`Total bruto: ${Money.format(subject.gross)}`);
  if (subject.advance !== undefined) {
    lines.push(`Adiantamento: -${Money.format(subject.advance)}`);
  }
  lines.push(
    '',
    subject.statement,
    '',
    subject.place,
    '',
    `${subject.workerName}`,
    'Assinatura: ______________________________',
    '',
    subject.notice,
  );

  return lines.join('\n');
}
