import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import type { Receipt } from '@portagentecontrole/domain';
import { Money, WorkDates } from '@portagentecontrole/domain';
import { inventedLogo } from '../seed/logo.js';
import { pack, receiptsPdf } from '../src/pdf/receipt-pdf.js';
import type { PrintedReceipt } from '../src/pdf/receipt-pdf.js';

const receipt = (
  worker: string,
  withAdvance = false,
  withLogo = true,
): Receipt =>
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
      'RECEBI DE CONSTRUTORA EXEMPLO LTDA O VALOR DE R$ 1.444,28 (MIL QUATROCENTOS E QUARENTA E QUATRO REAIS E VINTE E OITO CENTAVOS) REFERENTE A 10,5 DIÁRIAS ENTRE OS DIAS 01/08/2026 A 15/08/2026. E O VALOR DE R$ 95,00 (NOVENTA E CINCO REAIS) COMO GRATIFICAÇÃO. RESULTANDO NO TOTAL DE R$ 1.539,28 (MIL QUINHENTOS E TRINTA E NOVE REAIS E VINTE E OITO CENTAVOS).',
    withLogo,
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

  it('põe três recibos por folha, na ordem em que vieram', async () => {
    // O recibo de papel que este substitui cabe três numa A4: uma folha por
    // pessoa gastava o triplo de papel para dizer a mesma coisa.
    const bytes = await receiptsPdf(
      [
        receipt('Alfa Fulano'),
        receipt('Bravo Beltrano', true),
        receipt('Charlie Sicrano'),
      ],
      { bytes: inventedLogo(), type: 'image/png' },
    );
    expect(await pageCount(bytes)).toBe(1);

    const four = await receiptsPdf(
      [
        receipt('Alfa Fulano'),
        receipt('Bravo Beltrano'),
        receipt('Charlie Sicrano'),
        receipt('Delta Fulano'),
      ],
      { bytes: inventedLogo(), type: 'image/png' },
    );
    expect(await pageCount(four)).toBe(2);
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

  it('imprime o logo só no recibo de quem o leva', async () => {
    // O logo é embutido uma vez e usado nos recibos do regime próprio; quem
    // não leva sai sem ele, e continua sendo recibo.
    const logo = { bytes: inventedLogo(), type: 'image/png' };
    const comLogo = await receiptsPdf([receipt('Alfa Fulano')], logo);
    const semLogo = await receiptsPdf([receipt('Alfa Fulano')]);
    const quemNaoLeva = await receiptsPdf(
      [receipt('Alfa Fulano', false, false)],
      logo,
    );

    expect(await pageCount(comLogo)).toBe(1);
    expect(comLogo.byteLength).toBeGreaterThan(semLogo.byteLength);
    expect(quemNaoLeva.byteLength).toBeLessThan(comLogo.byteLength);
  });

  it('imprime o recibo manual três por folha, sem o aviso no pé', async () => {
    // O recibo manual não vem da apuração: não diz que é documento de
    // conferência, e a folha sai sem rodapé.
    const manual = (worker: string): PrintedReceipt => ({
      workerName: worker,
      total: Money.brl(1200),
      statement: 'RECEBI O VALOR DE R$ 1.200,00 (MIL E DUZENTOS REAIS).',
      place: 'CIDADE INVENTADA, 09/10/2026.',
    });
    const three = ['Alfa Fulano', 'Bravo Beltrano', 'Charlie Sicrano'];

    const semAviso = await receiptsPdf(three.map(manual));
    const comAviso = await receiptsPdf(
      three.map((each) => ({ ...manual(each), notice: receipt(each).notice })),
    );

    expect(await pageCount(semAviso)).toBe(1);
    expect(semAviso.byteLength).toBeLessThan(comAviso.byteLength);
  });

  it('says there is nothing to sign instead of handing over an empty file', async () => {
    const bytes = await receiptsPdf([]);
    expect(await pageCount(bytes)).toBe(1);
  });
});

describe('onde cada recibo cai', () => {
  it('enche a folha e passa para a próxima', () => {
    expect(pack([200, 200, 200, 200], 700, 30)).toEqual([0, 0, 0, 1]);
  });

  it('nunca parte um recibo entre duas folhas', () => {
    // O terceiro cabia pela metade no que sobrou: vai inteiro para a próxima.
    expect(pack([300, 300, 300], 700, 30)).toEqual([0, 0, 1]);
  });

  it('põe na folha, sozinho, o recibo maior que ela', () => {
    expect(pack([800, 100], 700, 30)).toEqual([0, 1]);
  });
});
