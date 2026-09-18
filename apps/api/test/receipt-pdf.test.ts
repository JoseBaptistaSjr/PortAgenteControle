import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import type { Receipt } from '@portagentecontrole/domain';
import { Money, WorkDates } from '@portagentecontrole/domain';
import { inventedLogo } from '../seed/logo.js';
import { receiptsPdf } from '../src/pdf/receipt-pdf.js';

const receipt = (worker: string, withAdvance = false): Receipt =>
  ({
    companyName: 'Construtora Exemplo Ltda',
    place: 'CIDADE INVENTADA, 20/08/2026',
    workerName: worker,
    siteName: 'Obra Rua Inventada',
    start: WorkDates.workDate('2026-08-01'),
    end: WorkDates.workDate('2026-08-15'),
    lines: [
      { label: 'Diárias (10,5 × R$ 137,55)', amount: Money.brl(1444, 28) },
      { label: 'Gratificação (9,5 × R$ 10,00)', amount: Money.brl(95) },
    ],
    gross: Money.brl(1539, 28),
    ...(withAdvance ? { advance: Money.brl(300) } : {}),
    total: withAdvance ? Money.brl(1239, 28) : Money.brl(1539, 28),
    totalInWords: 'mil duzentos e trinta e nove reais e vinte e oito centavos',
    statement:
      'Recebi de Obra Rua Inventada a importância de R$ 1.239,28 (mil duzentos e trinta e nove reais e vinte e oito centavos), referente às diárias apuradas no período de 01/08/2026 a 15/08/2026, pelo que firmo o presente recibo.',
    notice:
      'Documento de conferência: apuração de diárias, sem encargos, tributos ou retenções. Não substitui folha de pagamento nem documento legal.',
  }) satisfies Receipt;

const pageCount = async (bytes: Uint8Array): Promise<number> =>
  (await PDFDocument.load(bytes)).getPageCount();

describe('the receipt as a sheet', () => {
  it('writes a real PDF', async () => {
    const bytes = await receiptsPdf([receipt('Alfa Fulano')]);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(bytes.byteLength).toBeGreaterThan(500);
  });

  it('gives each person a page of their own, in the order handed over', async () => {
    // Um maço por obra, uma folha por pessoa: é assim que são assinados.
    const bytes = await receiptsPdf([
      receipt('Alfa Fulano'),
      receipt('Bravo Beltrano', true),
      receipt('Charlie Sicrano'),
    ]);
    expect(await pageCount(bytes)).toBe(3);
  });

  it('writes Portuguese without choking on the accents', async () => {
    // As fontes padrão do PDF falam WinAnsi, que cobre acento, cedilha e o
    // sinal de multiplicação. Se não cobrissem, isto lançaria em vez de gerar.
    await expect(
      receiptsPdf([receipt('Índia Sicrano')]),
    ).resolves.toBeInstanceOf(Uint8Array);
  });

  it('puts the preview warning on the sheet of a fortnight still open', async () => {
    // O texto do aviso é o do domínio; aqui o que se afirma é que a folha sai
    // com ele, sem estourar a fonte nem a página.
    const bytes = await receiptsPdf([
      {
        ...receipt('Alfa Fulano'),
        provisional:
          'PRÉVIA — a quinzena ainda está aberta e os valores podem mudar até o fechamento.',
      },
    ]);
    expect(await pageCount(bytes)).toBe(1);
  });

  it('imprime o logo da empresa quando há um', async () => {
    // O logo é embutido uma vez e usado nas páginas; sem ele, a folha sai
    // igual, e continua sendo recibo.
    const logo = inventedLogo();
    const comLogo = await receiptsPdf([receipt('Alfa Fulano')], {
      bytes: logo,
      type: 'image/png',
    });
    const semLogo = await receiptsPdf([receipt('Alfa Fulano')]);

    expect(await pageCount(comLogo)).toBe(1);
    expect(comLogo.byteLength).toBeGreaterThan(semLogo.byteLength);
  });

  it('says there is nothing to sign instead of handing over an empty file', async () => {
    const bytes = await receiptsPdf([]);
    expect(await pageCount(bytes)).toBe(1);
  });
});
