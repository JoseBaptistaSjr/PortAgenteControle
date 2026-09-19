import type {
  Cents,
  PeriodTally,
  WageReport,
  WageReportLine,
  WageReportSection,
  WageReportTotals,
} from '@portagentecontrole/domain';
import { Money, WorkDates, WorkedDays } from '@portagentecontrole/domain';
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
 * O relatório de remuneração, como papel.
 *
 * Nenhum número nasce aqui: cada valor vem do cálculo que o domínio fez, o
 * mesmo da tela e do recibo. Este arquivo só escolhe onde escrever.
 */

const COLUMNS = [
  { label: 'Funcionário', share: 0.2 },
  { label: 'Dias', share: 0.06 },
  { label: 'Diária', share: 0.09 },
  { label: 'Salário', share: 0.1 },
  { label: 'Gratif.', share: 0.09 },
  { label: 'Auxílio', share: 0.09 },
  { label: 'Bruto', share: 0.11 },
  { label: 'Desconto', share: 0.12 },
  { label: 'A receber', share: 0.14 },
] as const;

/** Respiro à direita de cada número, para ele não encostar no que vem depois. */
const GUTTER = 6;

export async function wageReportPdf(
  report: WageReport,
  companyName: string,
): Promise<Uint8Array> {
  const { document, fonts } = await openReport('Relatório de remuneração');

  const sheet = new Sheet(document, fonts, report, companyName);
  for (const section of report.sections) sheet.section(section);
  // Uma seção só — uma obra pedida, ou uma empresa de uma obra — já tem o
  // total dela no pé: um "total da empresa" igual a ele seria repetição, e
  // no relatório de uma obra, mentira.
  if (report.sections.length > 1) sheet.company(report.totals);
  sheet.boundary();

  return document.save();
}

class Sheet extends ReportSheet {
  constructor(
    document: PDFDocument,
    fonts: Fonts,
    report: WageReport,
    companyName: string,
  ) {
    super(document, fonts, {
      title: 'RELATÓRIO DE REMUNERAÇÃO',
      subtitle: `${companyName} · ${WorkDates.format(report.period.start)} a ${WorkDates.format(report.period.end)} · valores em R$`,
      // Aberta, a quinzena ainda muda: o papel diz isso em toda página, para
      // uma folha solta não passar por conta fechada.
      ...(report.provisional
        ? {
            warning:
              'PRÉVIA — quinzena em aberto: os valores mudam até o fechamento',
          }
        : {}),
    });
  }

  section(section: WageReportSection): void {
    this.room(70);
    this.write(section.siteName, MARGIN, 11, true);
    this.y -= 14;
    this.columns();

    for (const line of section.lines) this.line(line);

    this.y -= 1;
    this.rule();
    this.y -= 11;
    this.cells(
      ['Total da obra', '', '', ...moneyCells(section.totals)],
      true,
      INK,
    );
    this.y -= 11;
    this.write(countsLine(section.totals), MARGIN, 8, false, FADED);
    this.y -= 20;
  }

  company(totals: WageReportTotals): void {
    this.room(120);
    this.write('Total da empresa', MARGIN, 11, true);
    this.y -= 13;
    this.write(countsLine(totals), MARGIN, 8, false, FADED);
    this.y -= 14;

    const rows: readonly (readonly [string, Cents, boolean?])[] = [
      ['Salário', totals.wages],
      ['Gratificação', totals.bonus],
      ['Auxílio', totals.allowance],
      ['Bruto', totals.gross, true],
      ['Descontos (adiantamento)', Money.subtract(Money.ZERO, totals.advance)],
      ['A receber', totals.toReceive, true],
    ];
    const right = MARGIN + 260;
    for (const [label, value, strong] of rows) {
      this.write(label, MARGIN, 9, strong === true);
      this.writeRight(Money.format(value), right, 9, strong === true);
      this.y -= 13;
    }
    this.y -= 8;
  }

  /** O que este número não é — dito no papel, e não subentendido. */
  boundary(): void {
    const text =
      'Cálculo bruto, para conferência humana: não inclui encargos, tributos, folha de pagamento oficial nem rescisão. Salário-família e empréstimo não são calculados aqui — quando existem, estão na observação do período.';
    const parts = this.paragraph(text, this.width);
    this.room(parts.length * 10 + 6);
    this.rule(RULE);
    this.y -= 12;
    for (const part of parts) {
      this.write(part, MARGIN, 8, false, FADED);
      this.y -= 10;
    }
  }

  private columns(): void {
    let x = MARGIN;
    COLUMNS.forEach((column, index) => {
      const width = this.width * column.share;
      if (index === 0) this.write(column.label, x, 8, true, FADED);
      else this.writeRight(column.label, x + width - GUTTER, 8, true, FADED);
      x += width;
    });
    this.y -= 4;
    this.rule(RULE);
    this.y -= 12;
  }

  private line(line: WageReportLine): void {
    this.room(26);
    if (line.kind !== 'CALCULATED') {
      this.write(line.workerName, MARGIN, 8, false, WARNING);
      this.write(
        outOfTable(line),
        MARGIN + this.width * (COLUMNS[0].share + 0.02),
        8,
        false,
        line.kind === 'MISSING_WAGE' ? WARNING : FADED,
      );
      this.y -= 14;
      return;
    }

    const { breakdown } = line;
    this.cells(
      [
        line.workerName,
        WorkedDays.format(breakdown.paidHalfDays),
        plain(line.dailyWage),
        plain(breakdown.wages),
        plain(breakdown.bonus),
        plain(breakdown.allowance),
        plain(breakdown.gross),
        Money.isZero(breakdown.advance)
          ? '—'
          : plain(Money.subtract(Money.ZERO, breakdown.advance)),
        plain(breakdown.toReceive),
      ],
      false,
      breakdown.bonusForfeited ? WARNING : INK,
    );
    this.y -= 9;
    // A composição dos dias, e o porquê de uma gratificação zerada: um zero
    // sem motivo faria alguém procurar erro onde há regra.
    this.write(
      [
        daysDetail(line.tally),
        // O dia abonado que foi pago — só regime próprio com carteira: sem
        // dizer, "Dias" maior que os dias trabalhados parece erro de conta.
        ...(breakdown.waivedPaidHalfDays > 0
          ? [`${WorkedDays.format(breakdown.waivedPaidHalfDays)} de abono pago`]
          : []),
        ...(breakdown.bonusForfeited ? ['gratificação perdida'] : []),
        ...(line.regime === 'SEM_GRATIFICACAO'
          ? ['sem gratificação no regime']
          : []),
      ].join(' · '),
      MARGIN + 6,
      7,
      false,
      breakdown.bonusForfeited ? WARNING : FADED,
    );
    this.y -= 13;
  }

  /** Uma linha de tabela: a primeira célula à esquerda, o resto alinhado à direita. */
  private cells(
    values: readonly string[],
    bold: boolean,
    nameColor: typeof INK,
  ): void {
    let x = MARGIN;
    COLUMNS.forEach((column, index) => {
      const width = this.width * column.share;
      const value = values[index] ?? '';
      if (index === 0) this.write(value, x, 8, bold, nameColor);
      else this.writeRight(value, x + width - GUTTER, 8, bold);
      x += width;
    });
  }
}

/** O valor sem o "R$": a moeda está dita no cabeçalho, e a coluna não cabe. */
function plain(value: Cents): string {
  return Money.format(value).replace('R$ ', '');
}

function moneyCells(totals: WageReportTotals): readonly string[] {
  return [
    plain(totals.wages),
    plain(totals.bonus),
    plain(totals.allowance),
    plain(totals.gross),
    plain(Money.subtract(Money.ZERO, totals.advance)),
    plain(totals.toReceive),
  ];
}

function outOfTable(line: Exclude<WageReportLine, { kind: 'CALCULATED' }>) {
  switch (line.kind) {
    case 'OUT_OF_CALCULATION':
      return 'fora do cálculo — presença apurada, remuneração não calculada';
    case 'MISSING_WAGE':
      return 'sem valor de diária — preencha o cadastro e gere de novo';
    case 'PAID_ELSEWHERE':
      return `paga na obra ${line.paidAt}, onde a quinzena terminou`;
  }
}

function daysDetail(tally: PeriodTally): string {
  const parts = [plural(tally.fullWorkedDays, 'dia cheio', 'dias cheios')];
  if (tally.sickNoteDays > 0) {
    parts.push(plural(tally.sickNoteDays, 'atestado', 'atestados'));
  }
  if (tally.partialDays > 0) {
    parts.push(plural(tally.partialDays, 'meia diária', 'meias diárias'));
  }
  if (tally.absentDays > 0) {
    parts.push(plural(tally.absentDays, 'falta', 'faltas'));
  }
  if (tally.waivedDays > 0) {
    parts.push(plural(tally.waivedDays, 'abonado', 'abonados'));
  }
  return parts.join(' · ');
}

function countsLine(totals: WageReportTotals): string {
  const parts = [
    plural(totals.people, 'pessoa', 'pessoas'),
    plural(totals.calculated, 'calculada', 'calculadas'),
  ];
  if (totals.outOfCalculation > 0) {
    parts.push(`${totals.outOfCalculation} fora do cálculo`);
  }
  if (totals.missingWage > 0) {
    parts.push(`${totals.missingWage} sem diária`);
  }
  if (totals.paidElsewhere > 0) {
    parts.push(
      `${totals.paidElsewhere} paga${totals.paidElsewhere === 1 ? '' : 's'} em outra obra`,
    );
  }
  return parts.join(' · ');
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
