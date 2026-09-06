import type { DayStatus, DayTally } from './types.js';

/**
 * What each state of a day is called on screen, and how it is written short.
 *
 * Pure on purpose: this is the only reasoning the web does on its own, so it is
 * the only part with tests of its own. Everything else it shows comes decided
 * from the API.
 */
const LABELS: Record<
  DayStatus,
  { readonly long: string; readonly short: string }
> = {
  WORKED: { long: 'Trabalhou', short: '●' },
  SICK_NOTE: { long: 'Atestado', short: 'A' },
  ABSENT: { long: 'Falta', short: '—' },
  PENDING: { long: 'Ninguém lançou ainda', short: '' },
  WEEKEND: { long: 'Fim de semana', short: '·' },
};

export function statusLabel(status: DayStatus): string {
  return LABELS[status].long;
}

/** A whole day shows filled, half a day shows hollow. */
export function statusMark(day: DayTally): string {
  if (day.status === 'WORKED') return day.halfDays === 1 ? '◐' : '●';
  return LABELS[day.status].short;
}

export function statusTitle(day: DayTally): string {
  const amount =
    day.status === 'WORKED' && day.halfDays === 1 ? ' (meia diária)' : '';
  return `${day.formatted} — ${statusLabel(day.status)}${amount}`;
}

/**
 * The next thing a click means.
 *
 * Recording is the most repeated action on this screen, so a day cycles rather
 * than opening a menu: whole day, half day, sick note, nothing.
 */
export type EntryChoice = 'FULL' | 'HALF' | 'SICK_NOTE' | 'NONE';

export function nextChoice(day: DayTally): EntryChoice {
  if (day.status === 'WORKED') return day.halfDays === 2 ? 'HALF' : 'SICK_NOTE';
  if (day.status === 'SICK_NOTE') return 'NONE';
  return 'FULL';
}

/** Two decisions the screen must not get wrong, so they live here and are
 * tested: a closed period accepts nothing, and a day nobody could have looked
 * at is not a day to record. */
export function canRecord(
  periodStatus: 'NOT_OPENED' | 'OPEN' | 'CLOSED',
  day: DayTally,
  today: string,
): boolean {
  if (periodStatus !== 'OPEN') return false;
  return day.day <= today;
}
