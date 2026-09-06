import { DomainError } from './errors.js';
import type { SiteId } from './ids.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';

/**
 * Where a period stands: whether entries are accepted, and whether it is
 * settled.
 *
 * `NOT_OPENED` — nobody has started recording in this period yet.
 * `OPEN`       — entries are being recorded.
 * `CLOSED`     — settled; the wage bases are frozen and the history does not
 *                change when someone gets a raise.
 */
export type PeriodStatus = 'NOT_OPENED' | 'OPEN' | 'CLOSED';

/**
 * A closing period — a stretch of dates the office works by.
 *
 * It belongs to **the company**, not to a site: the dates are chosen once and
 * every site is tallied inside them. What happens site by site is the
 * checking, and that is `SitePeriod` below.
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
 * The dates come from the company; the checking is the site's own. Two sites
 * inside the same fortnight can be in opposite states — one already read and
 * paying its empty days as presence, the other still untouched — and that is
 * the ordinary case, not an edge one: the office goes through the sites one
 * at a time.
 *
 * Everything that reads a grid or prices it works with this, never with the
 * bare period: the dates alone do not say what an empty day means.
 */
export interface SitePeriod {
  readonly period: Period;
  readonly siteId: SiteId;
  /**
   * Whether somebody has gone over this site in this period and declared it
   * checked.
   *
   * Before it, a workday with nothing recorded means *"nobody has looked at
   * this yet"*. After it, it means *"I looked, and the ordinary happened"* —
   * presence. Reading silence as presence without this act would invent
   * worked days for a site nobody ever opened, and pay them.
   */
  readonly conferred: boolean;
}

export function sitePeriod(
  subject: Period,
  siteId: SiteId,
  conferred = false,
): SitePeriod {
  // Checking comes before settling, always: a site settled without being
  // read would have been paid on a grid nobody looked at.
  if (subject.status === 'CLOSED' && !conferred) {
    throw new DomainError(
      'Um período fechado foi necessariamente conferido: confira a obra antes de fechar.',
    );
  }
  return { period: subject, siteId, conferred };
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
