import type {
  Attention,
  ClosingReport,
  ReportLine,
  ReportSection,
  ReportTotals,
} from '@portagentecontrole/domain';
import { WorkDates } from '@portagentecontrole/domain';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PDFFont, PDFPage } from 'pdf-lib';
import { toWinAnsi, wrap } from './layout.js';

/**
 * O relatório do fechamento, como papel.
 *
 * Nada é decidido aqui: as contagens e o quadro de atenção vêm do domínio.
 * Este arquivo mede, escreve e vira a página.
 */

const A4 = { width: 595.28, height: 841.89 } as const;
const MARGIN = 40;
const INK = rgb(0.11, 0.11, 0.11);
const FADED = rgb(0.42, 0.4, 0.37);
const RULE = rgb(0.6, 0.58, 0.55);
const WARNING = rgb(0.62, 0.16, 0.12);

/** O que cada motivo do quadro de atenção quer dizer, em português. */
const REASONS: Record<Attention, string> = {
  GRATIFICACAO_PERDIDA: 'gratificação perdida',
  ENTROU_NO_MEIO: 'entrou no meio da quinzena',
  SAIU_NO_MEIO: 'saiu no meio da quinzena',
  TROCOU_DE_OBRA: 'trocou de obra',
  SEM_DIARIA: 'sem valor de diária',
  FORA_DO_CALCULO: 'fora do cálculo',
  ADIANTAMENTO_EM_ABERTO: 'adiantamento em aberto',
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

interface Fonts {
  readonly regular: PDFFont;
  readonly bold: PDFFont;
}

export async function closingReportPdf(
  report: ClosingReport,
  companyName: string,
): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.setTitle('Relatório de fechamento');
  document.setProducer('PortAgenteControle');
  document.setCreator('PortAgenteControle');

  const fonts: Fonts = {
    regular: await document.embedFont(StandardFonts.Helvetica),
    bold: await document.embedFont(StandardFonts.HelveticaBold),
  };

  const sheet = new Sheet(document, fonts, report, companyName);
  sheet.summary();
  for (const section of report.sections) sheet.section(section);
  sheet.attention();

  return document.save();
}

/** A folha que se escreve de cima para baixo, virando a página quando acaba. */
class Sheet {
  private page: PDFPage;
  private y = 0;
  private readonly width = A4.width - MARGIN * 2;

  constructor(
    private readonly document: PDFDocument,
    private readonly fonts: Fonts,
    private readonly report: ClosingReport,
    private readonly companyName: string,
  ) {
    this.page = document.addPage([A4.width, A4.height]);
    this.y = this.header();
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

  /** O cabeçalho, repetido em toda página: uma folha solta tem de se explicar. */
  private header(): number {
    let y = A4.height - MARGIN;
    const title = 'RELATÓRIO DE FECHAMENTO';
    const width = this.fonts.bold.widthOfTextAtSize(toWinAnsi(title), 14);
    this.page.drawText(toWinAnsi(title), {
      x: MARGIN + (this.width - width) / 2,
      y,
      size: 14,
      font: this.fonts.bold,
      color: INK,
    });
    y -= 18;

    const when = `${WorkDates.format(this.report.period.start)} a ${WorkDates.format(this.report.period.end)}`;
    const subtitle = `${this.companyName} · ${when}`;
    const subtitleWidth = this.fonts.regular.widthOfTextAtSize(
      toWinAnsi(subtitle),
      9,
    );
    this.page.drawText(toWinAnsi(subtitle), {
      x: MARGIN + (this.width - subtitleWidth) / 2,
      y,
      size: 9,
      font: this.fonts.regular,
      color: FADED,
    });
    y -= 14;
    this.page.drawLine({
      start: { x: MARGIN, y },
      end: { x: MARGIN + this.width, y },
      thickness: 0.7,
      color: INK,
    });
    return y - 16;
  }

  private columns(): void {
    let x = MARGIN;
    for (const column of COLUMNS) {
      const width = this.width * column.share;
      this.write(
        column.label,
        column.align === 'right'
          ? x + width - GUTTER - this.textWidth(column.label, 8, true)
          : x,
        8,
        true,
        FADED,
      );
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
        this.y = top;
        for (const part of note) {
          this.write(part, x + GUTTER, 8, false, color);
          this.y -= 11;
        }
        this.y = top;
      } else {
        this.write(
          value,
          column.align === 'right'
            ? x + width - GUTTER - this.textWidth(value, 8)
            : x,
          8,
          false,
          color,
        );
      }
      x += width;
    });
    this.y = top - Math.max(13, note.length * 11 + 2);
  }

  private paragraph(text: string, width: number): readonly string[] {
    if (text === '') return [];
    return wrap(text, width, (part) =>
      this.fonts.regular.widthOfTextAtSize(toWinAnsi(part), 8),
    );
  }

  /** Vira a página quando o que vem não cabe, e reescreve o cabeçalho. */
  private room(needed: number): void {
    if (this.y - needed > MARGIN) return;
    this.page = this.document.addPage([A4.width, A4.height]);
    this.y = this.header();
  }

  private write(
    text: string,
    x: number,
    size: number,
    bold = false,
    color = INK,
  ): void {
    this.page.drawText(toWinAnsi(text), {
      x,
      y: this.y,
      size,
      font: bold ? this.fonts.bold : this.fonts.regular,
      color,
    });
  }

  private textWidth(text: string, size: number, bold = false): number {
    const font = bold ? this.fonts.bold : this.fonts.regular;
    return font.widthOfTextAtSize(toWinAnsi(text), size);
  }

  private rule(color = INK): void {
    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: MARGIN + this.width, y: this.y },
      thickness: 0.7,
      color,
    });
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
