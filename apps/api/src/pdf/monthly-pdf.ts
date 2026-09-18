import type {
  MonthlyLine,
  MonthlyReport,
  MonthlySection,
  MonthlyTotals,
} from '@portagentecontrole/domain';
import { WorkDates } from '@portagentecontrole/domain';
import type { PDFDocument } from 'pdf-lib';
import { MONTHS, describe } from './basket-pdf.js';
import type { Fonts } from './report-sheet.js';
import {
  FADED,
  INK,
  MARGIN,
  RULE,
  ReportSheet,
  WARNING,
  openReport,
} from './report-sheet.js';

/**
 * O fechamento mensal, como papel.
 *
 * As contagens, as observações e a cesta vêm prontas do domínio. Este arquivo
 * mede, escreve e vira a página.
 */

/** A última coluna manda na altura da linha, e por isso tem nome. */
const BASKET_COLUMN = { label: 'Cesta básica', share: 0.36 } as const;

const COLUMNS = [
  { label: 'Funcionário', share: 0.25 },
  { label: 'Diárias', share: 0.08 },
  { label: 'Faltas', share: 0.07 },
  { label: 'Abonos', share: 0.08 },
  { label: 'Atestados', share: 0.09 },
  { label: 'Meias', share: 0.07 },
  BASKET_COLUMN,
] as const;

/** Respiro à direita de cada número, para ele não encostar no que vem depois. */
const GUTTER = 8;

export async function monthlyPdf(
  report: MonthlyReport,
  companyName: string,
): Promise<Uint8Array> {
  const { document, fonts } = await openReport('Fechamento mensal');

  const sheet = new Sheet(document, fonts, report, companyName);
  sheet.summary();
  for (const section of report.sections) sheet.section(section);

  return document.save();
}

class Sheet extends ReportSheet {
  constructor(
    document: PDFDocument,
    fonts: Fonts,
    private readonly report: MonthlyReport,
    companyName: string,
  ) {
    super(document, fonts, {
      title: 'FECHAMENTO MENSAL',
      subtitle: `${companyName} · ${MONTHS[report.month.month - 1] ?? ''} de ${report.month.year} · ${WorkDates.format(report.period.start)} a ${WorkDates.format(report.period.end)}`,
    });
  }

  summary(): void {
    this.room(40);
    this.write('Resumo do mês', MARGIN, 11, true);
    this.y -= 14;
    this.write(totalsLine(this.report.totals), MARGIN, 9);
    this.y -= 8;
    this.rule();
    this.y -= 12;
  }

  section(section: MonthlySection): void {
    this.room(70);
    this.write(section.siteName, MARGIN, 11, true);
    this.y -= 14;
    this.columns();

    for (const line of section.lines) this.line(line);

    this.y -= 2;
    this.rule();
    this.y -= 11;
    this.write(totalsLine(section.totals), MARGIN, 8, false, FADED);
    this.y -= 18;
  }

  private columns(): void {
    let x = MARGIN;
    COLUMNS.forEach((column, index) => {
      const width = this.width * column.share;
      if (index === 0 || column === BASKET_COLUMN) {
        this.write(
          column.label,
          column === BASKET_COLUMN ? x + GUTTER : x,
          8,
          true,
          FADED,
        );
      } else {
        this.writeRight(column.label, x + width - GUTTER, 8, true, FADED);
      }
      x += width;
    });
    this.y -= 4;
    this.rule(RULE);
    this.y -= 12;
  }

  private line(line: MonthlyLine): void {
    const receives = line.basket.reasons.length === 0;
    const basket = this.paragraph(
      receives ? 'recebe' : `não recebe: ${describe(line.basket)}`,
      this.width * BASKET_COLUMN.share - GUTTER,
    );
    // As observações vão embaixo da linha, com a quinzena de cada uma: são o
    // que o sistema não modela, e é no fim do mês que alguém as procura.
    const notes = line.notes.flatMap((note) =>
      this.paragraph(
        `${WorkDates.format(note.period.start).slice(0, 5)} a ${WorkDates.format(note.period.end).slice(0, 5)}: ${note.text}`,
        this.width - 16,
      ),
    );
    this.room(3 + basket.length * 11 + notes.length * 10);

    const top = this.y;
    const values = [
      line.workerName,
      line.workedDays,
      String(line.absentDays),
      String(line.waivedDays),
      String(line.sickNoteDays),
      String(line.partialDays),
    ];
    let x = MARGIN;
    COLUMNS.forEach((column, index) => {
      const width = this.width * column.share;
      if (column === BASKET_COLUMN) {
        for (const part of basket) {
          this.write(part, x + GUTTER, 8, false, receives ? INK : WARNING);
          this.y -= 11;
        }
        this.y = top;
      } else if (index === 0) {
        this.write(values[index] ?? '', x, 8, false, receives ? INK : WARNING);
      } else {
        this.writeRight(values[index] ?? '', x + width - GUTTER, 8);
      }
      x += width;
    });

    this.y = top - Math.max(13, basket.length * 11 + 2);
    for (const part of notes) {
      this.write(part, MARGIN + 16, 7, false, FADED);
      this.y -= 10;
    }
    if (notes.length > 0) this.y -= 3;
  }
}

function totalsLine(totals: MonthlyTotals): string {
  return [
    plural(totals.people, 'pessoa', 'pessoas'),
    plural(totals.absentDays, 'falta', 'faltas'),
    plural(totals.sickNoteDays, 'atestado', 'atestados'),
    plural(totals.partialDays, 'meia diária', 'meias diárias'),
    // O abono conta à parte porque vale para falta e para meia diária.
    plural(totals.waivedDays, 'abonado', 'abonados'),
    plural(totals.notes, 'observação', 'observações'),
    `${totals.basketEligible} com cesta`,
  ].join(' · ');
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
