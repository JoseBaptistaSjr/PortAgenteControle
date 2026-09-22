import type {
  BasketLine,
  BasketReport,
  Cents,
  CompanySummary,
  DayTally,
  MonthlyReport,
  Period,
  PeriodTally,
  Receipt,
  SiteSummary,
  WageBreakdown,
  WageReport,
  WageReportLine,
  WageReportTotals,
  WorkDate,
} from '@portagentecontrole/domain';
import {
  Money,
  Periods,
  WorkDates,
  WorkedDays,
} from '@portagentecontrole/domain';
import { attentionGroup, attentionText } from './attention.js';
import { MONTHS } from './pdf/basket-pdf.js';
import type { RegistrationRecord } from './repository.js';

/**
 * Turns domain values into the shapes the wire carries.
 *
 * Money goes out as cents *and* as text: the number is what a client adds up,
 * the text is what a person reads, and formatting it in one place keeps every
 * screen from inventing its own way of writing money.
 */
export interface Amount {
  readonly cents: number;
  readonly formatted: string;
}

export function amount(value: Cents): Amount {
  return { cents: value, formatted: Money.format(value) };
}

export function day(tally: DayTally): Record<string, unknown> {
  return {
    day: tally.date,
    formatted: WorkDates.format(tally.date),
    status: tally.status,
    halfDays: tally.halfDays,
    waived: tally.waived,
    forfeits: tally.forfeits,
    // A tela precisa distinguir sábado de dia útil para saber o que um clique
    // significa, e quem sabe o que é fim de semana é o domínio, não ela.
    weekend: WorkDates.isWeekend(tally.date),
    // Dia passado em outra obra: conta para a pessoa, e é lançado por lá.
    elsewhere: tally.elsewhere,
  };
}

/** The dates of a period, in both shapes: the ISO one to compare and the
 * Brazilian one to read. */
export function period(subject: Period): Record<string, unknown> {
  return {
    start: subject.start,
    end: subject.end,
    formatted: `${WorkDates.format(subject.start)} a ${WorkDates.format(subject.end)}`,
    status: subject.status,
  };
}

export function tally(subject: PeriodTally): Record<string, unknown> {
  return {
    days: subject.days.map(day),
    workedDays: WorkedDays.format(subject.workedHalfDays),
    workedHalfDays: subject.workedHalfDays,
    sickNoteDays: subject.sickNoteDays,
    fullWorkedDays: subject.fullWorkedDays,
    absentDays: subject.absentDays,
    partialDays: subject.partialDays,
    waivedDays: subject.waivedDays,
    forfeitingDays: subject.forfeitingDays,
    pendingDays: subject.pendingDays,
    weekendDays: subject.weekendDays,
    outsideDays: subject.outsideDays,
    awayDays: subject.awayDays,
    vacationDays: subject.vacationDays,
    missingDays: subject.missingDays,
  };
}

export function breakdown(subject: WageBreakdown): Record<string, unknown> {
  return {
    // Quem está fora do cálculo aparece marcado, nunca omitido — e a tela só
    // consegue marcar se souber, então isto atravessa a fronteira.
    outOfCalculation: subject.outOfCalculation,
    workedDays: WorkedDays.format(subject.workedHalfDays),
    paidDays: WorkedDays.format(subject.paidHalfDays),
    // Quanto dos dias pagos é abono: só regime próprio com carteira recebe.
    waivedPaidDays: WorkedDays.format(subject.waivedPaidHalfDays),
    sickNoteDays: subject.sickNoteDays,
    wages: amount(subject.wages),
    bonus: amount(subject.bonus),
    bonusForfeited: subject.bonusForfeited,
    allowance: amount(subject.allowance),
    gross: amount(subject.gross),
    advance: amount(subject.advance),
    advanceBalance: amount(subject.advanceBalance),
    toReceive: amount(subject.toReceive),
  };
}

/** The monthly closing on the wire, with each person's basket inside. */
export function monthly(subject: MonthlyReport): Record<string, unknown> {
  return {
    month: `${subject.month.year}-${String(subject.month.month).padStart(2, '0')}`,
    period: period(subject.period),
    sections: subject.sections.map((section) => ({
      site: section.siteName,
      lines: section.lines.map((line) => ({
        name: line.workerName,
        workedDays: line.workedDays,
        absentDays: line.absentDays,
        waivedDays: line.waivedDays,
        sickNoteDays: line.sickNoteDays,
        partialDays: line.partialDays,
        notes: line.notes.map((note) => ({
          period: period(note.period),
          text: note.text,
        })),
        basket: basketLine(line.basket),
      })),
      totals: section.totals,
    })),
    // Só contagens: saem como estão.
    totals: subject.totals,
  };
}

/** The food basket on the wire: every date goes out in both shapes. */
export function basket(subject: BasketReport): Record<string, unknown> {
  return {
    month: `${subject.month.year}-${String(subject.month.month).padStart(2, '0')}`,
    period: period(subject.period),
    eligible: subject.eligible,
    notEligible: subject.notEligible,
    sections: subject.sections.map((section) => ({
      site: section.siteName,
      eligible: section.eligible.map(basketLine),
      notEligible: section.notEligible.map(basketLine),
    })),
  };
}

function basketLine(line: BasketLine): Record<string, unknown> {
  const dates = (days: readonly WorkDate[]) =>
    days.map((day) => ({ day, formatted: WorkDates.format(day) }));
  return {
    name: line.workerName,
    reasons: line.reasons,
    absences: dates(line.absences),
    halfDays: dates(line.halfDays),
    sickNotes: dates(line.sickNotes),
    admission: line.admission,
    departure: line.departure ?? null,
  };
}

/**
 * The wage report on the wire.
 *
 * Every calculated line carries the same `breakdown` shape as `/calculo`, so a
 * client can compare the two field by field — and the test does.
 */
export function wageReport(subject: WageReport): Record<string, unknown> {
  return {
    period: period(subject.period),
    provisional: subject.provisional,
    sections: subject.sections.map((section) => ({
      site: section.siteName,
      lines: section.lines.map(wageLine),
      totals: wageTotals(section.totals),
    })),
    totals: wageTotals(subject.totals),
  };
}

function wageLine(line: WageReportLine): Record<string, unknown> {
  switch (line.kind) {
    case 'CALCULATED':
      return {
        kind: line.kind,
        name: line.workerName,
        regime: line.regime,
        dailyWage: amount(line.dailyWage),
        fullWorkedDays: line.tally.fullWorkedDays,
        absentDays: line.tally.absentDays,
        partialDays: line.tally.partialDays,
        waivedDays: line.tally.waivedDays,
        breakdown: breakdown(line.breakdown),
      };
    case 'PAID_ELSEWHERE':
      return { kind: line.kind, name: line.workerName, paidAt: line.paidAt };
    case 'OUT_OF_CALCULATION':
    case 'MISSING_WAGE':
      return { kind: line.kind, name: line.workerName };
  }
}

function wageTotals(subject: WageReportTotals): Record<string, unknown> {
  return {
    people: subject.people,
    calculated: subject.calculated,
    outOfCalculation: subject.outOfCalculation,
    missingWage: subject.missingWage,
    paidElsewhere: subject.paidElsewhere,
    wages: amount(subject.wages),
    bonus: amount(subject.bonus),
    allowance: amount(subject.allowance),
    gross: amount(subject.gross),
    advance: amount(subject.advance),
    toReceive: amount(subject.toReceive),
  };
}

export function receipt(subject: Receipt): Record<string, unknown> {
  return {
    worker: subject.workerName,
    company: subject.companyName,
    site: subject.siteName,
    start: subject.start,
    end: subject.end,
    lines: subject.lines.map((line) => ({
      label: line.label,
      amount: amount(line.amount),
    })),
    gross: amount(subject.gross),
    ...(subject.advance === undefined
      ? {}
      : { advance: amount(subject.advance) }),
    total: amount(subject.total),
    totalInWords: subject.totalInWords,
    statement: subject.statement,
    place: subject.place,
    notice: subject.notice,
    ...(subject.provisional === undefined
      ? {}
      : { provisional: subject.provisional }),
  };
}

/**
 * O cadastro de uma pessoa, para a tela. Ausente atravessa como ausente: zero
 * aqui seria o sistema afirmando que a pessoa ganha nada por dia, que é outra
 * coisa.
 */
export function registration(subject: RegistrationRecord): {
  readonly id: string;
  readonly siteId: string;
  readonly name: string;
  readonly role: string;
  readonly bond: RegistrationRecord['bond'];
  readonly notes: string;
  readonly regime: RegistrationRecord['regime'];
  readonly dailyWage: ReturnType<typeof amount> | null;
  readonly allowance: ReturnType<typeof amount>;
  readonly nicknames: readonly string[];
  readonly employments: ReadonlyArray<{
    readonly siteId: string;
    readonly start: string;
    readonly end: string | null;
  }>;
} {
  return {
    id: subject.id,
    siteId: subject.siteId,
    name: subject.name,
    role: subject.role,
    bond: subject.bond,
    notes: subject.notes,
    regime: subject.regime,
    dailyWage:
      subject.dailyWage === undefined ? null : amount(subject.dailyWage),
    allowance: amount(subject.allowance),
    nicknames: subject.nicknames,
    employments: subject.history.map((stretch) => ({
      siteId: stretch.siteId,
      start: stretch.start,
      end: stretch.end ?? null,
    })),
  };
}

/**
 * Os números de uma obra na quinzena, e quanto falta para ela poder fechar.
 *
 * Os dias úteis que faltam são a mesma medida da recusa de fechar: a tela e a
 * API dão o mesmo número para a mesma pergunta.
 */
export function siteSummary(
  subject: SiteSummary,
  of: Period,
  today: WorkDate,
): Record<string, unknown> {
  return {
    dates: `${WorkDates.format(of.start)} a ${WorkDates.format(of.end)}`,
    today: WorkDates.format(today),
    people: subject.people,
    calculated: subject.calculated,
    outOfCalculation: subject.outOfCalculation,
    missingWage: subject.missingWage,
    paidElsewhere: subject.paidElsewhere,
    workedDays: WorkedDays.format(subject.workedHalfDays),
    sickNoteDays: subject.sickNoteDays,
    absentDays: subject.absentDays,
    waivedDays: subject.waivedDays,
    partialDays: subject.partialDays,
    bonusForfeited: subject.bonusForfeited,
    toReceive: amount(subject.toReceive),
    advance: amount(subject.advance),
    workdaysLeft: Periods.workdaysLeft(of, today),
    closableFrom: WorkDates.format(of.end),
    closableNow: !WorkDates.isBefore(today, of.end),
    attention: subject.attention.map((line) => ({
      workerName: line.workerName,
      text: attentionText(line),
      // A gratificação perdida é a que custa dinheiro: a tela a distingue.
      bonusLost: line.attention.includes('GRATIFICACAO_PERDIDA'),
    })),
  };
}

/**
 * A quinzena da empresa no painel: as datas, em que pé está, os números e o
 * quadro de atenção agrupado. `alsoOpen` diz quantas outras quinzenas estão
 * abertas ao mesmo tempo — o painel mostra a mais antiga, que é a que fecha
 * primeiro.
 */
export function companySummary(
  record: { readonly id: string; readonly period: Period },
  subject: CompanySummary,
  today: WorkDate,
  alsoOpen: number,
): Record<string, unknown> {
  const of = record.period;
  const workdays = Periods.workdays(of);
  const left = Periods.workdaysLeft(of, today);
  return {
    period: {
      id: record.id,
      title: fortnightTitle(of),
      dates: `${WorkDates.format(of.start)} a ${WorkDates.format(of.end)}`,
      status: of.status,
    },
    alsoOpen,
    today: WorkDates.format(today),
    workdays,
    workdaysPassed: workdays - left,
    workdaysLeft: left,
    closableFrom: WorkDates.format(of.end),
    closableNow: !WorkDates.isBefore(today, of.end),
    people: subject.people,
    toReceive: amount(subject.toReceive),
    advanceBalance: amount(subject.advanceBalance),
    attention: subject.attention.map(attentionGroup),
  };
}

/**
 * A quinzena por extenso, como o painel a titula: "16 a 31 de agosto", ou
 * "27 de agosto a 11 de setembro" quando vira o mês.
 */
export function fortnightTitle(of: Period): string {
  const start = WorkDates.partsOf(of.start);
  const end = WorkDates.partsOf(of.end);
  const month = (number: number): string => MONTHS[number - 1] ?? '';
  return start.month === end.month
    ? `${String(start.day)} a ${String(end.day)} de ${month(end.month)}`
    : `${String(start.day)} de ${month(start.month)} a ${String(end.day)} de ${month(end.month)}`;
}

/**
 * Uma obra no painel: os números do cartão e a presença dia a dia, para as
 * barras. A altura de cada barra é a tela que desenha; o número é daqui.
 */
export function siteCard(
  siteId: string,
  subject: SiteSummary,
  today: WorkDate,
): Record<string, unknown> {
  return {
    siteId,
    people: subject.people,
    absentDays: subject.absentDays,
    sickNoteDays: subject.sickNoteDays,
    toReceive: amount(subject.toReceive),
    daily: subject.daily.map((each) => ({
      day: each.day,
      formatted: WorkDates.format(each.day).slice(0, 5),
      workedDays: WorkedDays.format(each.workedHalfDays),
      halfDays: each.workedHalfDays,
      weekend: each.weekend,
      pending: each.pending,
      today: WorkDates.compare(each.day, today) === 0,
    })),
  };
}
