import { DomainError } from './errors.js';
import type { SiteId } from './ids.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';

/**
 * Where a period stands, which is what decides the meaning of a day with
 * nothing recorded.
 *
 * `NOT_OPENED` — nobody has started tallying this period yet.
 * `OPEN`       — being tallied right now.
 * `CLOSED`     — tallied and settled; the wage base is frozen and the history
 *                does not change when someone gets a raise.
 */
export type PeriodStatus = 'NOT_OPENED' | 'OPEN' | 'CLOSED';

export interface Period {
  readonly siteId: SiteId;
  readonly start: WorkDate;
  readonly end: WorkDate;
  readonly status: PeriodStatus;
}

export function period(
  siteId: SiteId,
  start: WorkDate,
  end: WorkDate,
  status: PeriodStatus,
): Period {
  if (WorkDates.isAfter(start, end)) {
    throw new DomainError(
      `O período começa em ${WorkDates.format(start)} e termina em ${WorkDates.format(end)}, que é antes.`,
    );
  }
  return { siteId, start, end, status };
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
