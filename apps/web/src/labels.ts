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
  PENDING: { long: 'Ninguém conferiu ainda', short: '' },
  WEEKEND: { long: 'Fim de semana', short: '·' },
};

export function statusLabel(status: DayStatus): string {
  return LABELS[status].long;
}

/** A whole day shows filled, half a day shows hollow. */
export function statusMark(day: DayTally): string {
  if (day.status === 'WORKED') return day.halfDays === 1 ? '◐' : '●';
  // A falta abonada continua sendo falta, mas não pode parecer a mesma coisa:
  // uma custa a gratificação da quinzena e a outra não.
  if (day.status === 'ABSENT' && day.waived) return '⊘';
  return LABELS[day.status].short;
}

/**
 * What a day says when it is the default rather than something recorded.
 *
 * A present day and a day somebody typed in look the same on purpose — the
 * grid is about what happened, not about who wrote it down — but the tooltip
 * says which, because "nobody wrote anything" is the ordinary case and the
 * reader should know that is what they are looking at.
 */
export function statusDetail(day: DayTally, conferred: boolean): string {
  if (day.status === 'WORKED' && day.halfDays === 2 && conferred) {
    return `${day.formatted} — Presente (nada foi lançado, e a obra está conferida)`;
  }
  return statusTitle(day);
}

export function statusTitle(day: DayTally): string {
  if (day.status === 'ABSENT' && day.waived) {
    return `${day.formatted} — Falta abonada (não zera a gratificação)`;
  }
  const amount =
    day.status === 'WORKED' && day.halfDays === 1 ? ' (meia diária)' : '';
  return `${day.formatted} — ${statusLabel(day.status)}${amount}`;
}

/**
 * The next thing a click means.
 *
 * Recording is the most repeated action on this screen, so a day cycles rather
 * than opening a menu. The cycle starts from **presence**, because presence is
 * what a checked day already is: falta, atestado, meia diária, and back to
 * nothing recorded. Only the exception is ever written down, so going round
 * the last step deletes the entry instead of writing another one.
 *
 * A weekend is its own small cycle. Nothing is expected there, so the only
 * lançamento that means anything is saying a shift happened — and a click
 * must never be able to put a falta on a Saturday, which would cost the
 * bonus of the whole fortnight for a day nobody was due to work.
 */
export type EntryChoice =
  'FULL' | 'HALF' | 'SICK_NOTE' | 'ABSENCE' | 'ABSENCE_WAIVED' | 'NONE';

export function nextChoice(day: DayTally): EntryChoice {
  if (day.weekend) return day.status === 'WORKED' ? 'NONE' : 'FULL';
  // O abono vem logo depois da falta porque é dela que ele fala, e porque é
  // esse o gesto de quem acabou de lançar um feriado.
  if (day.status === 'ABSENT') {
    return day.waived ? 'SICK_NOTE' : 'ABSENCE_WAIVED';
  }
  if (day.status === 'SICK_NOTE') return 'HALF';
  if (day.status === 'WORKED' && day.halfDays === 1) return 'NONE';
  return 'ABSENCE';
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
