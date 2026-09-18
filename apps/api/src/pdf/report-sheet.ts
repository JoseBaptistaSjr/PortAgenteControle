import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PDFFont, PDFPage, RGB } from 'pdf-lib';
import { toWinAnsi, wrap } from './layout.js';

/**
 * The paper every printed report is written on.
 *
 * A4, written top-down, turning the page when what comes next does not fit —
 * and repeating the header on every page, because a loose sheet has to say
 * what it is. The reports decide what goes on it; this only measures, writes
 * and turns the page.
 */

export const A4 = { width: 595.28, height: 841.89 } as const;
export const MARGIN = 40;
export const INK = rgb(0.11, 0.11, 0.11);
export const FADED = rgb(0.42, 0.4, 0.37);
export const RULE = rgb(0.6, 0.58, 0.55);
export const WARNING = rgb(0.62, 0.16, 0.12);

export interface Fonts {
  readonly regular: PDFFont;
  readonly bold: PDFFont;
}

export interface Heading {
  readonly title: string;
  readonly subtitle: string;
  /** A line under the subtitle, in red: what the reader must not miss. */
  readonly warning?: string;
}

export async function openReport(
  title: string,
): Promise<{ document: PDFDocument; fonts: Fonts }> {
  const document = await PDFDocument.create();
  document.setTitle(title);
  document.setProducer('PortAgenteControle');
  document.setCreator('PortAgenteControle');
  return {
    document,
    fonts: {
      regular: await document.embedFont(StandardFonts.Helvetica),
      bold: await document.embedFont(StandardFonts.HelveticaBold),
    },
  };
}

export class ReportSheet {
  /** Where the next line is written. Going down the page means subtracting. */
  y = 0;
  readonly width = A4.width - MARGIN * 2;
  private page: PDFPage;

  constructor(
    private readonly document: PDFDocument,
    readonly fonts: Fonts,
    private readonly heading: Heading,
  ) {
    this.page = document.addPage([A4.width, A4.height]);
    this.y = this.header();
  }

  /** Turns the page when what comes next does not fit, and rewrites the header. */
  room(needed: number): void {
    if (this.y - needed > MARGIN) return;
    this.page = this.document.addPage([A4.width, A4.height]);
    this.y = this.header();
  }

  write(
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

  /** Writes text so that it ends at `right`: how columns of numbers line up. */
  writeRight(
    text: string,
    right: number,
    size: number,
    bold = false,
    color = INK,
  ): void {
    this.write(
      text,
      right - this.textWidth(text, size, bold),
      size,
      bold,
      color,
    );
  }

  textWidth(text: string, size: number, bold = false): number {
    const font = bold ? this.fonts.bold : this.fonts.regular;
    return font.widthOfTextAtSize(toWinAnsi(text), size);
  }

  /** A paragraph broken into lines that fit, at the report's body size. */
  paragraph(text: string, width: number, size = 8): readonly string[] {
    if (text === '') return [];
    return wrap(text, width, (part) =>
      this.fonts.regular.widthOfTextAtSize(toWinAnsi(part), size),
    );
  }

  rule(color: RGB = INK): void {
    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: MARGIN + this.width, y: this.y },
      thickness: 0.7,
      color,
    });
  }

  private header(): number {
    this.y = A4.height - MARGIN;
    this.centered(this.heading.title, 14, true, INK);
    this.y -= 18;
    this.centered(this.heading.subtitle, 9, false, FADED);
    if (this.heading.warning !== undefined) {
      this.y -= 13;
      this.centered(this.heading.warning, 9, true, WARNING);
    }
    this.y -= 14;
    this.rule();
    return this.y - 16;
  }

  private centered(
    text: string,
    size: number,
    bold: boolean,
    color: RGB,
  ): void {
    const x = MARGIN + (this.width - this.textWidth(text, size, bold)) / 2;
    this.write(text, x, size, bold, color);
  }
}
