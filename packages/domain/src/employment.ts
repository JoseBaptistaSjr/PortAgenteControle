import { DomainError } from './errors.js';
import type { SiteId } from './ids.js';
import type { Period } from './period.js';
import * as Periods from './period.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';

/**
 * One stretch of a person's tie with the company, on one site: from the
 * admission — or the transfer —, and until the departure — or the next
 * transfer —, when there has been one.
 *
 * Both days are included. `end` is the **last day** the person belonged there
 * — a departure on the 10th means the 10th was still theirs.
 */
export interface Employment {
  readonly siteId: SiteId;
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

/** The site the person was on that day, if they belonged anywhere. */
export function siteOn(
  history: EmploymentHistory,
  day: WorkDate,
): SiteId | undefined {
  return history.find(
    (stretch) =>
      !WorkDates.isBefore(day, stretch.start) &&
      (stretch.end === undefined || !WorkDates.isAfter(day, stretch.end)),
  )?.siteId;
}

/** The site of the last stretch: where the person is, or was last. */
export function currentSite(history: EmploymentHistory): SiteId | undefined {
  return history[history.length - 1]?.siteId;
}

/** Whether the person was on this site on any day of the period. */
export function presentAt(
  history: EmploymentHistory,
  site: SiteId,
  period: Period,
): boolean {
  return overlaps(
    history.filter((stretch) => stretch.siteId === site),
    period,
  );
}

/**
 * The site that pays the person's fortnight: the one they were on the last
 * day they belonged inside it.
 *
 * A fortnight is one per person, even when it was spent on two sites. Each
 * site records its own days, and the pay comes out in a single receipt, where
 * the person ended the fortnight — the product owner's decision (ADR 0016).
 */
export function payingSite(
  history: EmploymentHistory,
  period: Period,
): SiteId | undefined {
  let paying: SiteId | undefined;
  for (const day of Periods.daysOf(period)) {
    paying = siteOn(history, day) ?? paying;
  }
  return paying;
}

/** The stretch still open, if there is one. */
export function openStretch(
  history: EmploymentHistory,
): Employment | undefined {
  const last = history[history.length - 1];
  return last !== undefined && last.end === undefined ? last : undefined;
}

/** The first admission. Nobody is registered without one. */
export function hire(day: WorkDate, site: SiteId): EmploymentHistory {
  return [{ siteId: site, start: day, end: undefined }];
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
  return [...history.slice(0, -1), { ...open, end: day }];
}

/**
 * A new stretch, after the last departure — on the site the person left, unless
 * another one is given.
 */
export function readmit(
  history: EmploymentHistory,
  day: WorkDate,
  site?: SiteId,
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
  const where = site ?? last?.siteId;
  if (where === undefined) {
    throw new DomainError('Informe a obra da readmissão.');
  }
  return [...history, { siteId: where, start: day, end: undefined }];
}

/**
 * Moving the person to another site, from a day on.
 *
 * The open stretch ends the day before and a new one starts on the day, on
 * the other site. There is no day in between: a transfer is not a departure,
 * and costs nothing.
 */
export function transfer(
  history: EmploymentHistory,
  site: SiteId,
  day: WorkDate,
): EmploymentHistory {
  const open = openStretch(history);
  if (open === undefined) {
    throw new DomainError(
      'Só se transfere quem está com vínculo aberto: readmita antes.',
    );
  }
  if (open.siteId === site) {
    throw new DomainError('A pessoa já está nesta obra.');
  }
  if (!WorkDates.isAfter(day, open.start)) {
    throw new DomainError(
      `A transferência precisa ser depois do começo na obra atual, em ${WorkDates.format(open.start)}.`,
    );
  }
  return [
    ...history.slice(0, -1),
    { ...open, end: WorkDates.previousDay(day) },
    { siteId: site, start: day, end: undefined },
  ];
}

/**
 * Correcting the dates of the last stretch — a typo in the admission, a
 * departure registered on the wrong day, or undoing a departure. The site
 * stays: moving is a transfer, not a correction.
 *
 * The earlier stretches are not touched: they are the history of fortnights
 * already lived. Except for one date: when the last stretch began with a
 * transfer, the one before ends the day before it, and correcting the transfer
 * day moves both — otherwise a gap would open between the two sites, and a
 * gap is a departure.
 */
export function correctLast(
  history: EmploymentHistory,
  dates: Pick<Employment, 'start' | 'end'>,
): EmploymentHistory {
  const last = history[history.length - 1];
  if (last === undefined) {
    throw new DomainError('Não há vínculo para corrigir.');
  }
  const corrected: Employment = { ...last, ...dates };
  if (
    corrected.end !== undefined &&
    WorkDates.isBefore(corrected.end, corrected.start)
  ) {
    throw new DomainError(
      `A saída (${WorkDates.format(corrected.end)}) não pode ser antes da admissão, em ${WorkDates.format(corrected.start)}.`,
    );
  }

  const previous = history[history.length - 2];
  if (previous?.end === undefined) {
    return [corrected];
  }

  // Emendado no anterior: foi uma transferência, e a emenda acompanha.
  if (WorkDates.previousDay(last.start) === previous.end) {
    if (!WorkDates.isAfter(corrected.start, previous.start)) {
      throw new DomainError(
        `A transferência precisa ser depois do começo na obra anterior, em ${WorkDates.format(previous.start)}.`,
      );
    }
    return [
      ...history.slice(0, -2),
      { ...previous, end: WorkDates.previousDay(corrected.start) },
      corrected,
    ];
  }

  if (!WorkDates.isAfter(corrected.start, previous.end)) {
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
      if (
        standingOn(before, day) !== standingOn(after, day) ||
        siteOn(before, day) !== siteOn(after, day)
      ) {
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
