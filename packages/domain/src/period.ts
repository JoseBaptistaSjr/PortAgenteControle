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
 * `CLOSED`     — settled; the wage base is frozen and the history does not
 *                change when someone gets a raise.
 *
 * What a day with nothing recorded *means* is decided by `conferred`, not by
 * this — see below.
 */
export type PeriodStatus = 'NOT_OPENED' | 'OPEN' | 'CLOSED';

export interface Period {
  readonly siteId: SiteId;
  readonly start: WorkDate;
  readonly end: WorkDate;
  readonly status: PeriodStatus;
  /**
   * Whether someone has gone over this period and declared it checked.
   *
   * This is the act the whole tally turns on. Before it, a workday with
   * nothing recorded means *"nobody has looked at this yet"*. After it, it
   * means *"I looked, and the ordinary happened"* — presence.
   *
   * Reading silence as presence without this act would invent worked days for
   * a site nobody ever opened, and pay them. Checking is what makes the
   * absence of data legible, and it is what authorises the default.
   */
  readonly conferred: boolean;
}

export function period(
  siteId: SiteId,
  start: WorkDate,
  end: WorkDate,
  status: PeriodStatus,
  conferred = false,
): Period {
  if (WorkDates.isAfter(start, end)) {
    throw new DomainError(
      `O período começa em ${WorkDates.format(start)} e termina em ${WorkDates.format(end)}, que é antes.`,
    );
  }
  // Checking comes before settling, always: a closed period that was never
  // checked would have been settled on days nobody read.
  if (status === 'CLOSED' && !conferred) {
    throw new DomainError(
      'Um período fechado foi necessariamente conferido: confira a obra antes de fechar.',
    );
  }
  return { siteId, start, end, status, conferred };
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
