import type { Timesheet } from '@portagentecontrole/domain';
import { WorkDates } from '@portagentecontrole/domain';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PDFFont, PDFPage } from 'pdf-lib';
import { toWinAnsi, wrap } from './layout.js';

/**
 * A folha de ponto como papel: linhas, quadros e espaço para assinar.
 *
 * Nada é decidido aqui — quem entra na folha e em que dias é o domínio que
 * diz. Este arquivo mede e desenha, e a única regra dele é caber na página:
 * quando não cabe mais gente, começa outra folha com o mesmo cabeçalho, porque
 * uma folha sem cabeçalho não diz de que obra é.
 */

const A4 = { width: 595.28, height: 841.89 } as const;
const MARGIN = 40;
const INK = rgb(0.11, 0.11, 0.11);
const FADED = rgb(0.42, 0.4, 0.37);
const RULE = rgb(0.6, 0.58, 0.55);

/** Nomes curtos dos dias, na ordem em que a semana é impressa. */
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;

interface Fonts {
  readonly regular: PDFFont;
  readonly bold: PDFFont;
}

/** Uma folha por obra, na ordem em que foram entregues. */
export async function timesheetsPdf(
  sheets: readonly Timesheet[],
): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.setTitle('Folhas de ponto');
  document.setProducer('PortAgenteControle');
  document.setCreator('PortAgenteControle');

  const fonts: Fonts = {
    regular: await document.embedFont(StandardFonts.Helvetica),
    bold: await document.embedFont(StandardFonts.HelveticaBold),
  };

  for (const sheet of sheets) {
    draw(document, fonts, sheet);
  }

  return document.save();
}

function draw(document: PDFDocument, fonts: Fonts, sheet: Timesheet): void {
  const width = A4.width - MARGIN * 2;
  const blockHeight = sheet.kind === 'SEMANAL' ? 86 : 30;

  let page = document.addPage([A4.width, A4.height]);
  let y = header(page, fonts, sheet, width);

  for (const line of sheet.lines) {
    if (y - blockHeight < MARGIN + 30) {
      footer(page, fonts, sheet);
      page = document.addPage([A4.width, A4.height]);
      y = header(page, fonts, sheet, width);
    }
    y =
      sheet.kind === 'SEMANAL'
        ? weeklyBlock(page, fonts, sheet, line, y, width)
        : dailyRow(page, fonts, line, y, width);
  }

  footer(page, fonts, sheet);
}

/** O cabeçalho, que se repete em toda página: sem ele a folha não diz de onde é. */
function header(
  page: PDFPage,
  fonts: Fonts,
  sheet: Timesheet,
  width: number,
): number {
  const title =
    sheet.kind === 'SEMANAL'
      ? 'FOLHA DE PONTO SEMANAL'
      : 'FOLHA DE PONTO DIÁRIA';
  let y = A4.height - MARGIN;

  const titleWidth = fonts.bold.widthOfTextAtSize(toWinAnsi(title), 14);
  write(page, fonts.bold, title, MARGIN + (width - titleWidth) / 2, y, 14);
  y -= 24;

  write(page, fonts.bold, `Obra: ${sheet.siteName}`, MARGIN, y, 11);
  y -= 15;
  write(page, fonts.regular, `Local: ${sheet.location}`, MARGIN, y, 9);

  const first = sheet.days[0];
  const last = sheet.days[sheet.days.length - 1];
  /* c8 ignore next 3 -- o domínio recusa folha sem dia antes de chegar aqui */
  if (first === undefined || last === undefined) {
    throw new Error('A folha chegou sem dias para imprimir.');
  }
  const when =
    sheet.kind === 'SEMANAL'
      ? `Semana de ${WorkDates.format(first)} a ${WorkDates.format(last)}`
      : `Dia ${WorkDates.format(first)}`;
  write(
    page,
    fonts.regular,
    when,
    A4.width - MARGIN - fonts.regular.widthOfTextAtSize(toWinAnsi(when), 9),
    y,
    9,
  );
  y -= 12;
  rule(page, MARGIN, y, width);

  if (sheet.kind === 'DIARIA') {
    y -= 14;
    write(page, fonts.bold, 'Funcionário', MARGIN + 4, y, 8);
    write(page, fonts.bold, 'Função', MARGIN + width * 0.4, y, 8);
    write(page, fonts.bold, 'Assinatura', MARGIN + width * 0.62, y, 8);
    y -= 6;
    rule(page, MARGIN, y, width);
  }

  return y - 10;
}

/**
 * Um bloco por pessoa, com uma célula por dia útil da semana.
 *
 * Três dias por linha: é o que cabe na largura da folha sem deixar a célula
 * estreita demais para caber uma assinatura.
 */
function weeklyBlock(
  page: PDFPage,
  fonts: Fonts,
  sheet: Timesheet,
  line: { readonly workerName: string; readonly role: string },
  top: number,
  width: number,
): number {
  let y = top;
  write(page, fonts.bold, line.workerName, MARGIN + 4, y - 10, 9);
  write(
    page,
    fonts.regular,
    line.role,
    MARGIN + 8 + fonts.bold.widthOfTextAtSize(toWinAnsi(line.workerName), 9),
    y - 10,
    8,
    FADED,
  );
  y -= 16;

  const cell = width / 3;
  sheet.days.forEach((day, index) => {
    const column = index % 3;
    const row = Math.floor(index / 3);
    const x = MARGIN + column * cell;
    const cellTop = y - row * 32;
    box(page, x, cellTop - 30, cell, 30);
    const parts = WorkDates.partsOf(day);
    write(
      page,
      fonts.regular,
      `${WEEKDAYS[WorkDates.dayOfWeek(day)] ?? ''} ${String(parts.day).padStart(2, '0')}/${String(parts.month).padStart(2, '0')}`,
      x + 3,
      cellTop - 10,
      7,
      FADED,
    );
  });

  return y - 32 * Math.ceil(sheet.days.length / 3) - 8;
}

/** Uma linha por pessoa: nome, função e o resto da largura para assinar. */
function dailyRow(
  page: PDFPage,
  fonts: Fonts,
  line: { readonly workerName: string; readonly role: string },
  top: number,
  width: number,
): number {
  write(page, fonts.regular, line.workerName, MARGIN + 4, top - 12, 9);
  write(page, fonts.regular, line.role, MARGIN + width * 0.4, top - 12, 9);
  rule(page, MARGIN, top - 20, width, RULE);
  return top - 30;
}

/** O rodapé é da obra, e é a última coisa da folha. */
function footer(page: PDFPage, fonts: Fonts, sheet: Timesheet): void {
  if (sheet.footer === '') return;
  let y = MARGIN + 12;
  for (const line of wrap(sheet.footer, A4.width - MARGIN * 2, (text) =>
    fonts.regular.widthOfTextAtSize(toWinAnsi(text), 7),
  )) {
    write(page, fonts.regular, line, MARGIN, y, 7, FADED);
    y -= 9;
  }
}

function write(
  page: PDFPage,
  font: PDFFont,
  text: string,
  x: number,
  y: number,
  size: number,
  color = INK,
): void {
  page.drawText(toWinAnsi(text), { x, y, size, font, color });
}

function rule(
  page: PDFPage,
  x: number,
  y: number,
  width: number,
  color = INK,
): void {
  page.drawLine({
    start: { x, y },
    end: { x: x + width, y },
    thickness: 0.7,
    color,
  });
}

function box(
  page: PDFPage,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  page.drawRectangle({
    x,
    y,
    width,
    height,
    borderColor: RULE,
    borderWidth: 0.7,
  });
}
