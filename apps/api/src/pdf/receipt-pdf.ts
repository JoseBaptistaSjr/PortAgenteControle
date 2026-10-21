import type { Receipt } from '@portagentecontrole/domain';
import { Money } from '@portagentecontrole/domain';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PDFFont, PDFImage, PDFPage } from 'pdf-lib';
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
const TOP = A4.height - 40;
/** O aviso de conferência mora aqui embaixo, uma vez por folha. */
const FOOTER = 40 + 30;
/** O espaço em branco entre um recibo e o próximo, onde a tesoura passa. */
const GAP = 34;
const TEXT_SIZE = 10;
const LINE = 13;
const LOGO_HEIGHT = 32;
const SIGNATURE_WIDTH = 220;
const INK = rgb(0.11, 0.11, 0.11);
const FADED = rgb(0.42, 0.4, 0.37);
/** O aviso de prévia é a primeira coisa do recibo, e não pode passar por rodapé. */
const WARNING = rgb(0.62, 0.16, 0.12);

interface Fonts {
  readonly regular: PDFFont;
  readonly bold: PDFFont;
}

/**
 * O que vai para o papel. O recibo calculado tem tudo; o manual não tem logo,
 * prévia nem aviso de conferência — só o valor, a praça e a assinatura.
 */
export type PrintedReceipt = Pick<
  Receipt,
  'total' | 'statement' | 'place' | 'workerName'
> &
  Partial<Pick<Receipt, 'withLogo' | 'provisional' | 'notice'>>;

/** Um recibo já medido: a altura que ocupa e como se desenha a partir do topo. */
interface Block {
  readonly height: number;
  /** O aviso do pé da folha. Ausente, a folha sai sem rodapé. */
  readonly notice: string | undefined;
  readonly draw: (page: PDFPage, top: number) => void;
}

/**
 * Receipts one after the other, as many to a sheet as fit — três, no caso
 * comum, como o recibo de papel que este substitui.
 */
export async function receiptsPdf(
  receipts: readonly PrintedReceipt[],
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

  // O logo é embutido uma vez e reaproveitado em todos os recibos que o
  // levam — e nem é embutido quando nenhum leva.
  const mark =
    logo === undefined || !receipts.some((each) => each.withLogo === true)
      ? undefined
      : logo.type === 'image/png'
        ? await document.embedPng(logo.bytes)
        : await document.embedJpg(logo.bytes);

  const blocks = receipts.map((receipt) =>
    receiptBlock(fonts, receipt, receipt.withLogo === true ? mark : undefined),
  );
  const sheets = pack(
    blocks.map((block) => block.height),
    TOP - FOOTER,
    GAP,
  );

  let page: PDFPage | undefined;
  let top = TOP;
  blocks.forEach((block, index) => {
    if (page === undefined || sheets[index] !== sheets[index - 1]) {
      page = document.addPage([A4.width, A4.height]);
      if (block.notice !== undefined) drawNotice(page, fonts, block.notice);
      top = TOP;
    }
    block.draw(page, top);
    top -= block.height + GAP;
  });

  return document.save();
}

/**
 * Em que folha cai cada recibo, pela altura de cada um.
 *
 * Um recibo nunca é partido entre duas folhas: o que não cabe inteiro no que
 * sobrou vai para a próxima. Um papel assinado pela metade não é recibo.
 */
export function pack(
  heights: readonly number[],
  available: number,
  gap: number,
): readonly number[] {
  const sheets: number[] = [];
  let sheet = 0;
  let used = 0;
  for (const height of heights) {
    const needed = used === 0 ? height : used + gap + height;
    if (used !== 0 && needed > available) {
      sheet += 1;
      used = height;
    } else {
      used = needed;
    }
    sheets.push(sheet);
  }
  return sheets;
}

/** Mede o recibo e guarda o desenho para quando se souber onde ele cai. */
function receiptBlock(
  fonts: Fonts,
  receipt: PrintedReceipt,
  logo: PDFImage | undefined,
): Block {
  const width = A4.width - MARGIN * 2;
  const steps: Array<(page: PDFPage, top: number) => void> = [];
  let offset = 0;

  const line = (
    text: string,
    options: {
      readonly bold?: boolean;
      readonly size?: number;
      readonly color?: ReturnType<typeof rgb>;
      readonly centered?: boolean;
    } = {},
  ): void => {
    const font = options.bold === true ? fonts.bold : fonts.regular;
    const size = options.size ?? TEXT_SIZE;
    const encoded = toWinAnsi(text);
    const x =
      options.centered === true
        ? (A4.width - font.widthOfTextAtSize(encoded, size)) / 2
        : MARGIN;
    const at = offset + size;
    steps.push((page, top) =>
      page.drawText(encoded, {
        x,
        y: top - at,
        size,
        font,
        color: options.color ?? INK,
      }),
    );
    offset += LINE;
  };

  const paragraph = (
    text: string,
    options: {
      readonly bold?: boolean;
      readonly color?: ReturnType<typeof rgb>;
    },
  ): void => {
    const font = options.bold === true ? fonts.bold : fonts.regular;
    for (const each of wrap(text, width, (candidate) =>
      font.widthOfTextAtSize(toWinAnsi(candidate), TEXT_SIZE),
    )) {
      line(each, options);
    }
  };

  if (logo !== undefined) {
    // Altura fixa, largura pela proporção: logo esticado é logo estragado.
    const logoWidth = (logo.width / logo.height) * LOGO_HEIGHT;
    steps.push((page, top) =>
      page.drawImage(logo, {
        x: (A4.width - logoWidth) / 2,
        y: top - LOGO_HEIGHT,
        width: logoWidth,
        height: LOGO_HEIGHT,
      }),
    );
    offset += LOGO_HEIGHT + 8;
  }

  line('RECIBO', { bold: true, centered: true });
  line(Money.format(receipt.total), { bold: true, centered: true });
  offset += 6;

  if (receipt.provisional !== undefined) {
    paragraph(receipt.provisional, { bold: true, color: WARNING });
    offset += 4;
  }

  // O texto e o extenso vêm prontos do domínio: aqui eles são copiados, nunca
  // escritos.
  paragraph(receipt.statement, {});
  offset += 4;
  line(receipt.place);

  offset += 26;
  const signatureAt = offset;
  steps.push((page, top) =>
    page.drawLine({
      start: { x: (A4.width - SIGNATURE_WIDTH) / 2, y: top - signatureAt },
      end: { x: (A4.width + SIGNATURE_WIDTH) / 2, y: top - signatureAt },
      thickness: 0.6,
      color: INK,
    }),
  );
  offset += 3;
  line(receipt.workerName.toLocaleUpperCase('pt-BR'), {
    bold: true,
    centered: true,
  });

  return {
    height: offset,
    notice: receipt.notice,
    draw: (page, top) => {
      for (const step of steps) step(page, top);
    },
  };
}

/** O aviso de que o papel é de conferência, no pé da folha. */
function drawNotice(page: PDFPage, fonts: Fonts, notice: string): void {
  const size = 7.5;
  let y = 40 + 12;
  for (const each of wrap(notice, A4.width - MARGIN * 2, (text) =>
    fonts.regular.widthOfTextAtSize(toWinAnsi(text), size),
  )) {
    page.drawText(toWinAnsi(each), {
      x: MARGIN,
      y,
      size,
      font: fonts.regular,
      color: FADED,
    });
    y -= size + 2;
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
