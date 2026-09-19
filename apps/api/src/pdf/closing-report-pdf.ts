import type {
  Attention,
  ClosingReport,
  ReportLine,
  ReportSection,
  ReportTotals,
} from '@portagentecontrole/domain';
import { WorkDates } from '@portagentecontrole/domain';
import type { PDFDocument } from 'pdf-lib';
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
 * O relatório do fechamento, como papel.
 *
 * Nada é decidido aqui: as contagens e o quadro de atenção vêm do domínio.
 * Este arquivo mede, escreve e vira a página.
 */

/** O que cada motivo do quadro de atenção quer dizer, em português. */
const REASONS: Record<Attention, string> = {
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

/** A última coluna é a que manda na altura da linha, e por isso tem nome. */
const NOTE_COLUMN = {
  label: 'Observação',
  share: 0.35,
  align: 'left',
} as const;

/**
 * As colunas da tabela, com a fatia da largura que cada uma ocupa.
 *
 * "Abonos", e não "abonadas": meia diária também se abona, então o abono não
 * é um pedaço da coluna de faltas.
 */
const COLUMNS = [
  { label: 'Funcionário', share: 0.26, align: 'left' },
  { label: 'Diárias', share: 0.08, align: 'right' },
  { label: 'Faltas', share: 0.07, align: 'right' },
  { label: 'Abonos', share: 0.08, align: 'right' },
  { label: 'Atestados', share: 0.09, align: 'right' },
  { label: 'Meias', share: 0.07, align: 'right' },
  NOTE_COLUMN,
] as const;

/** Respiro à direita de cada número, para ele não encostar no que vem depois. */
const GUTTER = 8;

export async function closingReportPdf(
  report: ClosingReport,
  companyName: string,
): Promise<Uint8Array> {
  const { document, fonts } = await openReport('Relatório de fechamento');

  const sheet = new Sheet(document, fonts, report, companyName);
  sheet.summary();
  for (const section of report.sections) sheet.section(section);
  sheet.attention();

  return document.save();
}

class Sheet extends ReportSheet {
  constructor(
    document: PDFDocument,
    fonts: Fonts,
    private readonly report: ClosingReport,
    companyName: string,
  ) {
    super(document, fonts, {
      title: 'RELATÓRIO DE FECHAMENTO',
      subtitle: `${companyName} · ${WorkDates.format(report.period.start)} a ${WorkDates.format(report.period.end)}`,
    });
  }

  summary(): void {
    this.room(40);
    this.write('Resumo', MARGIN, 11, true);
    this.y -= 14;
    this.write(totalsLine(this.report.totals), MARGIN, 9);
    this.y -= 8;
    this.rule();
    this.y -= 12;
  }

  section(section: ReportSection): void {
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

  attention(): void {
    if (this.report.attention.length === 0) return;
    this.room(60);
    this.write('Quadro de atenção', MARGIN, 11, true, WARNING);
    this.y -= 14;

    for (const item of this.report.attention) {
      this.room(24);
      this.write(`${item.workerName} — ${item.siteName}`, MARGIN, 9, true);
      this.y -= 11;
      this.write(
        item.reasons.map((reason) => REASONS[reason]).join('; '),
        MARGIN + 8,
        8,
        false,
        WARNING,
      );
      this.y -= 11;
      for (const part of this.paragraph(item.note, this.width - 8)) {
        this.write(part, MARGIN + 8, 8, false, FADED);
        this.y -= 10;
      }
      this.y -= 4;
    }
  }

  private columns(): void {
    let x = MARGIN;
    for (const column of COLUMNS) {
      const width = this.width * column.share;
      if (column.align === 'right') {
        this.writeRight(column.label, x + width - GUTTER, 8, true, FADED);
      } else {
        this.write(column.label, x, 8, true, FADED);
      }
      x += width;
    }
    this.y -= 4;
    this.rule(RULE);
    this.y -= 12;
  }

  private line(line: ReportLine): void {
    const values = [
      line.workerName,
      line.workedDays,
      String(line.absentDays),
      String(line.waivedDays),
      String(line.sickNoteDays),
      String(line.partialDays),
      line.note,
    ];

    // A observação manda na altura da linha: ela é escrita inteira, quantas
    // linhas precisar. Cortar o texto seria esconder justamente o que alguém
    // digitou por não caber no sistema.
    const note = this.paragraph(
      line.note,
      this.width * NOTE_COLUMN.share - GUTTER,
    );
    this.room(3 + note.length * 11);

    const top = this.y;
    let x = MARGIN;
    COLUMNS.forEach((column, index) => {
      const width = this.width * column.share;
      const value = values[index] ?? '';
      const color = line.attention.length > 0 && index === 0 ? WARNING : INK;

      if (column === NOTE_COLUMN) {
        for (const part of note) {
          this.write(part, x + GUTTER, 8, false, color);
          this.y -= 11;
        }
        this.y = top;
      } else if (column.align === 'right') {
        this.writeRight(value, x + width - GUTTER, 8, false, color);
      } else {
        this.write(value, x, 8, false, color);
      }
      x += width;
    });
    this.y = top - Math.max(13, note.length * 11 + 2);
  }
}

function totalsLine(totals: ReportTotals): string {
  return [
    `${totals.people} pessoa${totals.people === 1 ? '' : 's'}`,
    `${totals.absentDays} falta${totals.absentDays === 1 ? '' : 's'}`,
    `${totals.sickNoteDays} atestado${totals.sickNoteDays === 1 ? '' : 's'}`,
    `${totals.partialDays} meia${totals.partialDays === 1 ? '' : 's'} diária${totals.partialDays === 1 ? '' : 's'}`,
    // O abono conta à parte porque vale para falta e para meia diária.
    `${totals.waivedDays} abonado${totals.waivedDays === 1 ? '' : 's'}`,
    `${totals.notes} observaç${totals.notes === 1 ? 'ão' : 'ões'}`,
  ].join(' · ');
}
