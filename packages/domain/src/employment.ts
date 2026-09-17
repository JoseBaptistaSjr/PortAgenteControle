import { DomainError } from './errors.js';
import type { Period } from './period.js';
import * as Periods from './period.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';

/**
 * One stretch of a person's tie with the company: from the admission, and
 * until the departure, when there has been one.
 *
 * Both days are included. `end` is the **last day** the person belonged — a
 * departure on the 10th means the 10th was still theirs.
 */
export interface Employment {
  readonly start: WorkDate;
  readonly end: WorkDate | undefined;
}

/**
 * Every stretch, oldest first, never overlapping, and only the last one open.
 *
 * It is a history and not a single pair of dates on purpose. A closed
 * fortnight is tallied again every time it is read, from its entries and from
 * these dates — so overwriting an admission to readmit someone would rewrite
 * the fortnights they had already been paid for. A readmission opens a new
 * stretch, and the old ones stay where they were.
 */
export type EmploymentHistory = readonly Employment[];

/**
 * Where a person stands on one day.
 *
 * `EMPLOYED`    — inside a stretch.
 * `NOT_YET`     — before the first admission. Nothing was expected: it pays
 *                 nothing and costs nothing.
 * `LEFT`        — after a departure, and not readmitted. It pays nothing, and on
 *                 a workday **it costs the bonus of the fortnight**: whoever
 *                 leaves partway did not show up for the whole of it (ADR 0015).
 */
export type Standing = 'EMPLOYED' | 'NOT_YET' | 'LEFT';

export function standingOn(
  history: EmploymentHistory,
  day: WorkDate,
): Standing {
  let left = false;
  for (const stretch of history) {
    if (WorkDates.isBefore(day, stretch.start)) break;
    if (stretch.end === undefined || !WorkDates.isAfter(day, stretch.end)) {
      return 'EMPLOYED';
    }
    left = true;
  }
  return left ? 'LEFT' : 'NOT_YET';
}

/** Whether the person belonged on any day of the period. */
export function overlaps(history: EmploymentHistory, period: Period): boolean {
  return history.some(
    (stretch) =>
      !WorkDates.isAfter(stretch.start, period.end) &&
      (stretch.end === undefined ||
        !WorkDates.isBefore(stretch.end, period.start)),
  );
}

/** The stretch still open, if there is one. */
export function openStretch(
  history: EmploymentHistory,
): Employment | undefined {
  const last = history[history.length - 1];
  return last !== undefined && last.end === undefined ? last : undefined;
}

/** The first admission. Nobody is registered without one. */
export function hire(day: WorkDate): EmploymentHistory {
  return [{ start: day, end: undefined }];
}

/** Closing the open stretch on its last day. */
export function dismiss(
  history: EmploymentHistory,
  day: WorkDate,
): EmploymentHistory {
  const open = openStretch(history);
  if (open === undefined) {
    const last = history[history.length - 1];
    throw new DomainError(
      last?.end === undefined
        ? 'Não há vínculo aberto para encerrar.'
        : `Esta pessoa já saiu em ${WorkDates.format(last.end)}.`,
    );
  }
  if (WorkDates.isBefore(day, open.start)) {
    throw new DomainError(
      `A saída (${WorkDates.format(day)}) não pode ser antes da admissão, em ${WorkDates.format(open.start)}.`,
    );
  }
  return [...history.slice(0, -1), { start: open.start, end: day }];
}

/** A new stretch, after the last departure. */
export function readmit(
  history: EmploymentHistory,
  day: WorkDate,
): EmploymentHistory {
  const last = history[history.length - 1];
  if (last !== undefined && last.end === undefined) {
    throw new DomainError(
      `Esta pessoa está com vínculo aberto desde ${WorkDates.format(last.start)}: não há o que readmitir.`,
    );
  }
  if (last?.end !== undefined && !WorkDates.isAfter(day, last.end)) {
    throw new DomainError(
      `A readmissão precisa ser depois da última saída, em ${WorkDates.format(last.end)}.`,
    );
  }
  return [...history, { start: day, end: undefined }];
}

/**
 * Correcting the dates of the last stretch — a typo in the admission, a
 * departure registered on the wrong day, or undoing a departure.
 *
 * The earlier stretches are not touched: they are the history of fortnights
 * already lived.
 */
export function correctLast(
  history: EmploymentHistory,
  corrected: Employment,
): EmploymentHistory {
  const previous = history[history.length - 2];
  if (history.length === 0) {
    throw new DomainError('Não há vínculo para corrigir.');
  }
  if (
    corrected.end !== undefined &&
    WorkDates.isBefore(corrected.end, corrected.start)
  ) {
    throw new DomainError(
      `A saída (${WorkDates.format(corrected.end)}) não pode ser antes da admissão, em ${WorkDates.format(corrected.start)}.`,
    );
  }
  if (
    previous?.end !== undefined &&
    !WorkDates.isAfter(corrected.start, previous.end)
  ) {
    throw new DomainError(
      `A admissão precisa ser depois da saída anterior, em ${WorkDates.format(previous.end)}.`,
    );
  }
  return [...history.slice(0, -1), corrected];
}

/**
 * Refuses a change of dates that would move a fortnight already closed.
 *
 * A closed fortnight is read again from these dates every time. Changing
 * whether somebody belonged on one of its days would change what it pays —
 * and a receipt already signed has to keep adding up. The fortnight is
 * reopened first, as with an entry.
 */
export function refuseMovingClosedDays(
  before: EmploymentHistory,
  after: EmploymentHistory,
  closed: readonly Period[],
): void {
  for (const period of closed) {
    for (const day of Periods.daysOf(period)) {
      if (standingOn(before, day) !== standingOn(after, day)) {
        throw new DomainError(
          `A mudança alcança o dia ${WorkDates.format(day)}, do fechamento de ${WorkDates.format(period.start)} a ${WorkDates.format(period.end)}, que está fechado: reabra-o para corrigir.`,
        );
      }
    }
  }
}

/**
 * Refuses dates that would leave a recorded day outside the tie.
 *
 * A sick note on a day the person no longer belonged would pay a day that was
 * not theirs. The entry goes first, and the dates after.
 */
export function refuseOrphanEntries(
  history: EmploymentHistory,
  recordedDays: readonly WorkDate[],
): void {
  const orphan = [...recordedDays]
    .sort(WorkDates.compare)
    .find((day) => standingOn(history, day) !== 'EMPLOYED');
  if (orphan !== undefined) {
    throw new DomainError(
      `Há lançamento em ${WorkDates.format(orphan)}, fora do vínculo que ficaria: apague o lançamento antes de mudar as datas.`,
    );
  }
}
