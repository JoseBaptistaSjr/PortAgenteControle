import { DomainError } from './errors.js';
import type { SiteId } from './ids.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';

/**
 * Where a period stands: whether entries are accepted, and whether it is
 * settled.
 *
 * `NOT_OPENED` — nobody has started recording in this period yet.
 * `OPEN`       — entries are being recorded, and everything can still change:
 *                the grid, the registration it is priced by, the instalments.
 *                What it adds up to is a preview.
 * `CLOSED`     — settled. Closing is the review of the whole company, and it
 *                is what freezes the wage bases, so the history does not
 *                change when someone gets a raise. A closed period can be
 *                reopened to correct it, and keeps its frozen bases when it is.
 *                See ADR 0014.
 */
export type PeriodStatus = 'NOT_OPENED' | 'OPEN' | 'CLOSED';

/**
 * A closing period — a stretch of dates the office works by.
 *
 * It belongs to **the company**, not to a site: the dates are chosen once and
 * every site is tallied inside them, and closing settles all of them at once.
 * The grid of one site inside it is `SitePeriod` below.
 *
 * There is no calendar built in. A fortnight can start on the 31st of August
 * and end on the 11th of September — the period is the operator's, not the
 * month's.
 */
export interface Period {
  readonly start: WorkDate;
  readonly end: WorkDate;
  readonly status: PeriodStatus;
}

export function period(
  start: WorkDate,
  end: WorkDate,
  status: PeriodStatus,
): Period {
  if (WorkDates.isAfter(start, end)) {
    throw new DomainError(
      `O período começa em ${WorkDates.format(start)} e termina em ${WorkDates.format(end)}, que é antes.`,
    );
  }
  return { start, end, status };
}

/**
 * The company's period as one site sees it.
 *
 * The dates and the status are the company's: every site is tallied inside
 * the same fortnight, and closing settles all of them at once. What is the
 * site's own is the grid — and a receipt has to say which site it came from.
 */
export interface SitePeriod {
  readonly period: Period;
  readonly siteId: SiteId;
}

export function sitePeriod(subject: Period, siteId: SiteId): SitePeriod {
  return { period: subject, siteId };
}

/** Every day the period covers, first to last, both included. */
export function daysOf(subject: Period): readonly WorkDate[] {
  return WorkDates.range(subject.start, subject.end);
}

export function covers(subject: Period, day: WorkDate): boolean {
  return (
    !WorkDates.isBefore(day, subject.start) &&
    !WorkDates.isAfter(day, subject.end)
  );
}

/**
 * Se um trecho — de um vínculo, de uma movimentação, de um afastamento —
 * toca a quinzena em ao menos um dia. Sem fim é em aberto: vai até hoje e
 * além.
 */
export function overlaps(
  subject: Period,
  start: WorkDate,
  end: WorkDate | undefined,
): boolean {
  return (
    !WorkDates.isAfter(start, subject.end) &&
    (end === undefined || !WorkDates.isBefore(end, subject.start))
  );
}

/**
 * Quantos dias úteis faltam até a quinzena poder fechar: os de segunda a
 * sexta, depois de hoje e até o último dia dela.
 *
 * É a medida que a tela mostra e a que a recusa de fechar diz — uma só, para
 * as duas não darem números diferentes para a mesma pergunta. Feriado não
 * entra: ele é um abono da obra, e não um dia a menos no calendário.
 */
/** Os dias úteis da quinzena inteira — de segunda a sexta, feriado incluído. */
export function workdays(subject: Period): number {
  return daysOf(subject).filter((day) => !WorkDates.isWeekend(day)).length;
}

export function workdaysLeft(subject: Period, today: WorkDate): number {
  if (!WorkDates.isBefore(today, subject.end)) return 0;
  return WorkDates.range(WorkDates.nextDay(today), subject.end).filter(
    (day) => !WorkDates.isWeekend(day),
  ).length;
}

/**
 * Refuses to close a period whose last day has not come yet.
 *
 * Closing freezes the fortnight, and a day still ahead is a day nobody can
 * have looked at: it tallies as pending and pays nothing. Closing early would
 * leave those days unpaid for good — so the period closes from its last day
 * on, and the refusal says how many working days are left.
 */
export function refuseClosingBeforeTheEnd(
  subject: Period,
  today: WorkDate,
): void {
  if (!WorkDates.isBefore(today, subject.end)) return;

  const left = workdaysLeft(subject, today);
  const end = WorkDates.format(subject.end);
  throw new DomainError(
    left === 0
      ? `A quinzena termina em ${end}: os dias úteis já passaram, mas ela só fecha a partir do último dia.`
      : `A quinzena termina em ${end}: ${left === 1 ? 'falta 1 dia útil' : `faltam ${left} dias úteis`}. Feche a partir do último dia, para nenhum dia ficar sem pagar.`,
  );
}

/**
 * Refuses to archive anything but a closed period that is not archived yet.
 *
 * Archiving only takes the period off the day-to-day list: it stays closed in
 * every other respect — frozen bases, final receipts, entries refused. So only
 * a closed one can go, and an open one would be a fortnight still being
 * worked on disappearing from view. See ADR 0018.
 */
export function refuseArchiving(subject: Period, archived: boolean): void {
  if (archived) {
    throw new DomainError('Este fechamento já está arquivado.');
  }
  if (subject.status !== 'CLOSED') {
    throw new DomainError(
      'Só se arquiva fechamento fechado: feche a quinzena antes de tirá-la da lista.',
    );
  }
}

export function refuseUnarchiving(archived: boolean): void {
  if (!archived) {
    throw new DomainError('Este fechamento não está arquivado.');
  }
}

/**
 * Refuses to reopen an archived period.
 *
 * Reopening is for correcting, and a correction happens in view: the period
 * comes back to the list first, and is reopened from there. Otherwise it would
 * be open and out of sight — the one state nobody would ever find.
 */
export function refuseReopeningArchived(archived: boolean): void {
  if (archived) {
    throw new DomainError(
      'Este fechamento está arquivado: desarquive antes de reabrir, para a correção acontecer à vista.',
    );
  }
}
