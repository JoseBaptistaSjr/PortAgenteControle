import type { Receipt } from '@portagentecontrole/domain';
import { Money, WorkDates } from '@portagentecontrole/domain';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PDFFont, PDFPage } from 'pdf-lib';
import { toWinAnsi, wrap } from './layout.js';

/**
 * The receipt as a sheet to be signed.
 *
 * Everything printed here was decided somewhere else: the amounts by the
 * calculation, the words by the domain. This file only measures and places —
 * if it ever starts computing a total, the number on the paper stops being the
 * number the tests cover.
 */

const A4 = { width: 595.28, height: 841.89 } as const;
const MARGIN = 56;
const LINE = 15;
const INK = rgb(0.11, 0.11, 0.11);
const FADED = rgb(0.42, 0.4, 0.37);
/** O aviso de prévia é a primeira coisa da folha, e não pode passar por rodapé. */
const WARNING = rgb(0.62, 0.16, 0.12);

interface Fonts {
  readonly regular: PDFFont;
  readonly bold: PDFFont;
}

/** One receipt per page, in the order they were handed over. */
export async function receiptsPdf(
  receipts: readonly Receipt[],
  logo?: { readonly bytes: Uint8Array; readonly type: string },
): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.setTitle('Recibos de diárias');
  document.setProducer('PortAgenteControle');
  document.setCreator('PortAgenteControle');

  const fonts: Fonts = {
    regular: await document.embedFont(StandardFonts.Helvetica),
    bold: await document.embedFont(StandardFonts.HelveticaBold),
  };

  if (receipts.length === 0) {
    drawEmptyNotice(document.addPage([A4.width, A4.height]), fonts);
  }

  // O logo é embutido uma vez e reaproveitado em todas as páginas: o mesmo
  // símbolo, e não uma cópia por recibo.
  const mark =
    logo === undefined
      ? undefined
      : logo.type === 'image/png'
        ? await document.embedPng(logo.bytes)
        : await document.embedJpg(logo.bytes);

  for (const receipt of receipts) {
    drawReceipt(document.addPage([A4.width, A4.height]), fonts, receipt, mark);
  }

  return document.save();
}

function drawReceipt(
  page: PDFPage,
  fonts: Fonts,
  receipt: Receipt,
  logo?: { readonly width: number; readonly height: number },
): void {
  const right = A4.width - MARGIN;
  const width = right - MARGIN;
  let y = A4.height - MARGIN;

  const write = (
    text: string,
    options: {
      readonly size?: number;
      readonly bold?: boolean;
      readonly color?: ReturnType<typeof rgb>;
      readonly at?: number;
    } = {},
  ): void => {
    page.drawText(toWinAnsi(text), {
      x: options.at ?? MARGIN,
      y,
      size: options.size ?? 11,
      font: options.bold === true ? fonts.bold : fonts.regular,
      color: options.color ?? INK,
    });
  };

  const rightAlign = (text: string, size = 11, bold = false): number => {
    const font = bold ? fonts.bold : fonts.regular;
    return right - font.widthOfTextAtSize(toWinAnsi(text), size);
  };

  if (receipt.provisional !== undefined) {
    for (const line of wrap(receipt.provisional, width, (text) =>
      fonts.bold.widthOfTextAtSize(toWinAnsi(text), 11),
    )) {
      write(line, { bold: true, color: WARNING });
      y -= LINE;
    }
    y -= LINE * 0.6;
  }

  write('RECIBO DE DIÁRIAS', { size: 15, bold: true });
  if (logo !== undefined) {
    // Altura fixa, largura pela proporção: logo esticado é logo estragado.
    const height = 34;
    const width = (logo.width / logo.height) * height;
    page.drawImage(logo as Parameters<typeof page.drawImage>[0], {
      x: right - width,
      y: y - 10,
      width,
      height,
    });
  }
  y -= LINE;
  write(receipt.companyName, { size: 10, color: FADED });
  y -= LINE * 1.4;

  write(`Obra: ${receipt.siteName}`);
  y -= LINE;
  write(`Funcionário: ${receipt.workerName}`, { bold: true });
  y -= LINE;
  write(
    `Período: ${WorkDates.format(receipt.start)} a ${WorkDates.format(receipt.end)}`,
  );
  y -= LINE * 1.6;

  for (const line of receipt.lines) {
    write(line.label);
    write(Money.format(line.amount), {
      at: rightAlign(Money.format(line.amount)),
    });
    y -= LINE;
  }

  y -= 4;
  rule(page, y + 10);

  write('Total bruto');
  write(Money.format(receipt.gross), {
    at: rightAlign(Money.format(receipt.gross)),
  });
  y -= LINE;

  if (receipt.advance !== undefined) {
    const advance = `-${Money.format(receipt.advance)}`;
    write('Adiantamento');
    write(advance, { at: rightAlign(advance) });
    y -= LINE;
  }

  const total = Money.format(receipt.total);
  write('A receber', { bold: true, size: 12 });
  write(total, { at: rightAlign(total, 12, true), bold: true, size: 12 });
  y -= LINE * 1.8;

  // O extenso vem pronto do domínio: aqui ele é copiado, nunca escrito.
  for (const line of wrap(receipt.totalInWords, width, (text) =>
    fonts.bold.widthOfTextAtSize(toWinAnsi(text), 11),
  )) {
    write(line, { bold: true });
    y -= LINE;
  }
  y -= LINE * 0.6;

  for (const line of wrap(receipt.statement, width, (text) =>
    fonts.regular.widthOfTextAtSize(toWinAnsi(text), 11),
  )) {
    write(line);
    y -= LINE;
  }

  y -= LINE * 1.4;
  write(receipt.place);

  y -= LINE * 2.4;
  rule(page, y + 10);
  write(receipt.workerName, { size: 10 });
  y -= LINE;
  write('Assinatura', { size: 9, color: FADED });

  y = MARGIN + LINE;
  rule(page, y + 12);
  for (const line of wrap(receipt.notice, width, (text) =>
    fonts.regular.widthOfTextAtSize(toWinAnsi(text), 8),
  )) {
    write(line, { size: 8, color: FADED });
    y -= LINE * 0.75;
  }
}

function drawEmptyNotice(page: PDFPage, fonts: Fonts): void {
  page.drawText('Nenhum recibo a emitir neste período.', {
    x: MARGIN,
    y: A4.height - MARGIN,
    size: 12,
    font: fonts.regular,
    color: INK,
  });
}

function rule(page: PDFPage, y: number): void {
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: A4.width - MARGIN, y },
    thickness: 0.6,
    color: FADED,
  });
}
