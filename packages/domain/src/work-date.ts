import { DomainError } from './errors.js';

declare const workDateBrand: unique symbol;

/**
 * A day of work: no time, no timezone.
 *
 * The 30th of August is the 30th of August on every machine. Held as the ISO
 * text `YYYY-MM-DD`, which makes chronological order and alphabetical order the
 * same thing — comparing two days is comparing two strings, with no conversion
 * able to shift a day backwards over a timezone boundary.
 *
 * `Date` is deliberately absent from this module. It carries an instant in
 * time, and an instant belongs to a timezone.
 */
export type WorkDate = string & { readonly [workDateBrand]: 'WorkDate' };

export interface WorkDateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

const ISO_SHAPE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Builds a day from ISO text, rejecting anything that is not a real date. */
export function workDate(text: string): WorkDate {
  const match = ISO_SHAPE.exec(text);
  if (match === null) {
    throw new DomainError(
      `Data precisa estar no formato AAAA-MM-DD; recebido "${text}".`,
    );
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return of(year, month, day);
}

/** Builds a day from its parts, as a calendar shows them: month 1 is January. */
export function of(year: number, month: number, day: number): WorkDate {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    throw new DomainError(
      `Ano, mês e dia precisam ser números inteiros; recebido ${year}, ${month} e ${day}.`,
    );
  }
  if (month < 1 || month > 12) {
    throw new DomainError(`Mês precisa estar entre 1 e 12; recebido ${month}.`);
  }
  const limit = daysInMonth(year, month);
  if (day < 1 || day > limit) {
    throw new DomainError(
      `Dia precisa estar entre 1 e ${limit} para ${String(month).padStart(2, '0')}/${year}; recebido ${day}.`,
    );
  }
  const text = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return text as WorkDate;
}

export function partsOf(date: WorkDate): WorkDateParts {
  const match = ISO_SHAPE.exec(date);
  /* c8 ignore next 3 -- unreachable: a WorkDate can only be built validated */
  if (match === null) {
    throw new DomainError(`Data inválida: "${date}".`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/** Chronological order, which for ISO text is also alphabetical order. */
export function compare(a: WorkDate, b: WorkDate): -1 | 0 | 1 {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function isBefore(a: WorkDate, b: WorkDate): boolean {
  return a < b;
}

export function isAfter(a: WorkDate, b: WorkDate): boolean {
  return a > b;
}

/** Renders the day the way a receipt shows it: `30/08/2026`. */
export function format(date: WorkDate): string {
  const { year, month, day } = partsOf(date);
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}

/** The day right after this one, rolling over month and year. */
export function nextDay(date: WorkDate): WorkDate {
  const { year, month, day } = partsOf(date);
  if (day < daysInMonth(year, month)) return of(year, month, day + 1);
  if (month < 12) return of(year, month + 1, 1);
  return of(year + 1, 1, 1);
}

/**
 * Every day from `start` to `end`, both included.
 *
 * The tally walks days, not entries: a day with nothing recorded still has to
 * appear, because its absence is exactly what carries meaning.
 */
export function range(start: WorkDate, end: WorkDate): readonly WorkDate[] {
  if (isAfter(start, end)) {
    throw new DomainError(
      `O primeiro dia (${format(start)}) é depois do último (${format(end)}).`,
    );
  }
  const days: WorkDate[] = [];
  let current = start;
  while (isBefore(current, end)) {
    days.push(current);
    current = nextDay(current);
  }
  days.push(end);
  return days;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  const shortMonths = [4, 6, 9, 11];
  return shortMonths.includes(month) ? 30 : 31;
}
