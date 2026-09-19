import type {
  BasketLine,
  BasketReason,
  BasketReport,
  BasketSection,
  WorkDate,
} from '@portagentecontrole/domain';
import { WorkDates } from '@portagentecontrole/domain';
import type { PDFDocument } from 'pdf-lib';
import type { Fonts } from './report-sheet.js';
import {
  FADED,
  MARGIN,
  RULE,
  ReportSheet,
  WARNING,
  openReport,
} from './report-sheet.js';

/**
 * A lista da cesta básica, como papel.
 *
 * Quem recebe e quem não recebe vêm decididos do domínio; aqui se escreve o
 * motivo de cada um por extenso, com os dias, para que a pergunta "por que eu
 * não?" tenha resposta no próprio papel.
 */

/** O nome do mês, como se escreve num cabeçalho: "agosto". */
export const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

/** Três nomes por linha na lista de quem recebe: é uma lista para ticar. */
const NAME_COLUMNS = 3;
const NAME_SHARE = 0.3;

export async function basketPdf(
  report: BasketReport,
  companyName: string,
): Promise<Uint8Array> {
  const { document, fonts } = await openReport('Cesta básica');

  const sheet = new Sheet(document, fonts, report, companyName);
  sheet.summary();
  for (const section of report.sections) sheet.section(section);
  sheet.rules();

  return document.save();
}

class Sheet extends ReportSheet {
  constructor(
    document: PDFDocument,
    fonts: Fonts,
    private readonly report: BasketReport,
    companyName: string,
  ) {
    super(document, fonts, {
      title: 'CESTA BÁSICA',
      subtitle: `${companyName} · ${MONTHS[report.month.month - 1] ?? ''} de ${report.month.year} · ${WorkDates.format(report.period.start)} a ${WorkDates.format(report.period.end)}`,
    });
  }

  summary(): void {
    this.room(40);
    const { eligible, notEligible } = this.report;
    this.write(
      `${eligible} recebe${eligible === 1 ? '' : 'm'} · ${notEligible} não recebe${notEligible === 1 ? '' : 'm'}`,
      MARGIN,
      11,
      true,
    );
    this.y -= 22;
  }

  section(section: BasketSection): void {
    this.room(60);
    this.write(section.siteName, MARGIN, 11, true);
    this.y -= 6;
    this.rule(RULE);
    this.y -= 13;

    this.write(`Recebem (${section.eligible.length})`, MARGIN, 9, true);
    this.y -= 13;
    if (section.eligible.length === 0) {
      this.write('Ninguém nesta obra.', MARGIN + 8, 8, false, FADED);
      this.y -= 12;
    }
    const column = (this.width - 8) / NAME_COLUMNS;
    for (let at = 0; at < section.eligible.length; at += NAME_COLUMNS) {
      this.room(12);
      section.eligible.slice(at, at + NAME_COLUMNS).forEach((line, index) => {
        this.write(line.workerName, MARGIN + 8 + index * column, 8);
      });
      this.y -= 12;
    }

    if (section.notEligible.length > 0) {
      this.y -= 6;
      this.write(
        `Não recebem (${section.notEligible.length})`,
        MARGIN,
        9,
        true,
        WARNING,
      );
      this.y -= 13;
      for (const line of section.notEligible) this.refused(line);
    }
    this.y -= 12;
  }

  /** As regras no pé, para o papel se explicar sem o sistema ao lado. */
  rules(): void {
    const text =
      'Recebe quem tem carteira assinada e passou o mês sem falta, meia diária nem atestado. Falta e meia diária abonadas não tiram a cesta. Não recebe quem foi admitido depois do dia 10 nem quem saiu antes do fim do mês. Dia sem registro nenhum não pune: a regra vale para o que foi lançado.';
    const parts = this.paragraph(text, this.width);
    this.room(parts.length * 10 + 8);
    this.rule(RULE);
    this.y -= 12;
    for (const part of parts) {
      this.write(part, MARGIN, 8, false, FADED);
      this.y -= 10;
    }
  }

  private refused(line: BasketLine): void {
    const indent = MARGIN + 8;
    const reasonsX = indent + this.width * NAME_SHARE;
    const reasons = this.paragraph(
      describe(line),
      MARGIN + this.width - reasonsX,
    );
    this.room(Math.max(1, reasons.length) * 11 + 2);

    const top = this.y;
    this.write(line.workerName, indent, 8);
    for (const part of reasons) {
      this.write(part, reasonsX, 8, false, WARNING);
      this.y -= 11;
    }
    this.y = top - Math.max(12, reasons.length * 11 + 1);
  }
}

/**
 * Todos os motivos de uma pessoa, por extenso e com os dias. É a redação da
 * cesta em todo papel que a mostra: o fechamento mensal a usa também.
 */
export function describe(line: BasketLine): string {
  return line.reasons.map((reason) => reasonText(reason, line)).join(' · ');
}

function reasonText(reason: BasketReason, line: BasketLine): string {
  switch (reason) {
    case 'VINCULO':
      return 'sem carteira assinada';
    case 'ADMISSAO_RECENTE':
      return `admitido em ${days([line.admission])}, depois do dia 10`;
    case 'SAIU_NO_MES':
      return `saiu em ${days(line.departure === undefined ? [] : [line.departure])}`;
    case 'FALTA':
      return `falta em ${days(line.absences)}`;
    case 'MEIA_DIARIA':
      return `meia diária em ${days(line.halfDays)}`;
    case 'ATESTADO':
      return `atestado em ${days(line.sickNotes)}`;
    case 'AFASTADO':
      return `afastado em ${days(line.away)}`;
    case 'SUMIDO':
      return `sumido em ${days(line.missing)}`;
  }
}

/** Os dias no formato curto: o mês está no cabeçalho. */
function days(dates: readonly WorkDate[]): string {
  return dates.map((date) => WorkDates.format(date).slice(0, 5)).join(', ');
}
