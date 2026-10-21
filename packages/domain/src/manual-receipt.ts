import * as Words from './amount-in-words.js';
import type { Company } from './company.js';
import { DomainError } from './errors.js';
import type { Cents } from './money.js';
import * as Money from './money.js';
import type { WageRegime } from './wage-base.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';

/**
 * O recibo manual: o valor que o escritório digita, e não o que a apuração
 * calculou.
 *
 * Não sabe de quinzena, diária nem adiantamento — por isso o papel não diz
 * período nem parcela, só o valor. O extenso continua saindo do número, nunca
 * digitado: é a única garantia do recibo calculado que vale aqui também.
 */
export interface ManualReceipt {
  readonly workerName: string;
  readonly total: Cents;
  readonly totalInWords: string;
  readonly statement: string;
  /** A praça e o dia do recebimento: "CIDADE INVENTADA, 09/10/2026.". */
  readonly place: string;
}

/** Uma pessoa da tabela: o regime vem do cadastro, os valores da tela. */
export interface ManualReceiptLine {
  readonly workerName: string;
  readonly regime: WageRegime;
  /** O recibo do salário. Ausente, sai só o da gratificação. */
  readonly amount?: Cents;
  /** O recibo da gratificação, em papel próprio. Só do regime próprio. */
  readonly bonus?: Cents;
}

export interface ManualReceiptInput {
  readonly company: Company;
  readonly receivedOn: WorkDate;
  readonly lines: readonly ManualReceiptLine[];
}

/**
 * Os recibos na ordem da tabela: de cada pessoa, o do salário e, logo depois,
 * o da gratificação — os dois papéis dela saem juntos para a assinatura.
 */
export function manualReceipts(
  input: ManualReceiptInput,
): readonly ManualReceipt[] {
  const place = `${input.company.city.toLocaleUpperCase('pt-BR')}, ${WorkDates.format(input.receivedOn)}.`;
  const receipts = input.lines.flatMap((line) =>
    amountsOf(line).map((amount) => ({
      workerName: line.workerName,
      total: amount,
      totalInWords: Words.spellAmount(amount),
      statement:
        `Recebi o valor de ${Money.format(amount)} (${Words.spellAmount(amount)}).`.toLocaleUpperCase(
          'pt-BR',
        ),
      place,
    })),
  );

  if (receipts.length === 0) {
    throw new DomainError(
      'Nenhum recibo a gerar: informe o valor de pelo menos uma pessoa.',
    );
  }
  return receipts;
}

function amountsOf(line: ManualReceiptLine): readonly Cents[] {
  const { workerName, amount, bonus } = line;
  if (amount === undefined && bonus === undefined) {
    throw new DomainError(`Informe o valor do recibo de ${workerName}.`);
  }
  if (amount !== undefined && !isPositive(amount)) {
    throw new DomainError(
      `O valor do recibo de ${workerName} precisa ser maior que zero.`,
    );
  }
  if (bonus !== undefined) {
    // Gratificação é do regime próprio, e é o cadastro que diz o regime — não
    // a tela, que só esconde a caixinha.
    if (line.regime !== 'PROPRIO') {
      throw new DomainError(
        `${workerName} não é do regime próprio: não tem recibo de gratificação.`,
      );
    }
    if (!isPositive(bonus)) {
      throw new DomainError(
        `O valor da gratificação de ${workerName} precisa ser maior que zero.`,
      );
    }
  }
  return [amount, bonus].filter((each) => each !== undefined);
}

function isPositive(value: Cents): boolean {
  return !Money.isZero(value) && !Money.isNegative(value);
}
