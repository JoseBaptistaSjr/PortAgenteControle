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

export function previousDay(date: WorkDate): WorkDate {
  const { year, month, day } = partsOf(date);
  if (day > 1) return of(year, month, day - 1);
  if (month > 1) return of(year, month - 1, daysInMonth(year, month - 1));
  return of(year - 1, 12, 31);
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

/**
 * Day of the week, `0` for Sunday through `6` for Saturday.
 *
 * Sakamoto's method, arithmetic only. `Date` would answer this in one call and
 * is kept out for the reason at the top of this module: it carries an instant,
 * and an instant belongs to a timezone. A day of work does not.
 */
const MONTH_OFFSETS = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4] as const;

export function dayOfWeek(date: WorkDate): number {
  const { month, day } = partsOf(date);
  // March is treated as the first month, so leap day lands at the year's end.
  const year = month < 3 ? partsOf(date).year - 1 : partsOf(date).year;
  const leaps =
    Math.floor(year / 4) - Math.floor(year / 100) + Math.floor(year / 400);
  return (year + leaps + (MONTH_OFFSETS[month - 1] ?? 0) + day) % 7;
}

/**
 * Saturday or Sunday.
 *
 * A weekend day is not a workday, so nothing is expected on it — which is why
 * the tally does not read it as an absence. Work recorded on one still counts:
 * a Saturday shift is a real thing on a building site, and the entry says so.
 */
export function isWeekend(date: WorkDate): boolean {
  const weekday = dayOfWeek(date);
  return weekday === 0 || weekday === 6;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  const shortMonths = [4, 6, 9, 11];
  return shortMonths.includes(month) ? 30 : 31;
}
