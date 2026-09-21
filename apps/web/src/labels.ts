import type {
  AttendanceControl,
  Bond,
  DayStatus,
  DayTally,
  SheetType,
} from './types.js';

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
  HALF_DAY: { long: 'Meia diária', short: '◐' },
  SICK_NOTE: { long: 'Atestado', short: 'A' },
  ABSENT: { long: 'Falta', short: '—' },
  PENDING: { long: 'Ainda não chegou', short: '' },
  WEEKEND: { long: 'Fim de semana', short: '·' },
  BEFORE_ADMISSION: { long: 'Antes da admissão', short: '' },
  AFTER_DEPARTURE: { long: 'Depois da saída', short: '' },
  // Os períodos fora do trabalho: letras, e não símbolo, para se lerem sem
  // legenda numa grade cheia.
  AFASTADO: { long: 'Afastado', short: 'Af' },
  FERIAS: { long: 'Férias', short: 'Fé' },
  SUMIDO: { long: 'Sumido, sem informação', short: 'S?' },
};

export function statusLabel(status: DayStatus): string {
  return LABELS[status].long;
}

/**
 * A falta abonada continua sendo falta, mas não pode parecer a mesma coisa:
 * uma custa a gratificação da quinzena e a outra não.
 */
const WAIVED_ABSENCE_MARK = '⊘';

function markOf(status: DayStatus, waived: boolean): string {
  if (status === 'ABSENT' && waived) return WAIVED_ABSENCE_MARK;
  return LABELS[status].short;
}

/** A whole day shows filled, half a day shows hollow. */
export function statusMark(day: DayTally): string {
  return markOf(day.status, day.waived);
}

export interface LegendEntry {
  readonly status: DayStatus;
  readonly waived: boolean;
  /** O dia valeu em outra obra: o símbolo fica, apagado. */
  readonly elsewhere: boolean;
  /** O que a célula mostra — vazio quando é o fundo que diz. */
  readonly mark: string;
  readonly meaning: string;
}

/**
 * A legenda da grade: o que cada símbolo quer dizer.
 *
 * Sai da mesma tabela que desenha a grade, e não de uma cópia dela: um estado
 * novo com símbolo novo aparece aqui sem ninguém lembrar. A ordem é a de
 * quem lê — o comum primeiro, o que custa dinheiro logo depois.
 */
export const LEGEND: readonly LegendEntry[] = (
  [
    ['WORKED', false],
    ['WORKED', false, true],
    ['ABSENT', false],
    ['ABSENT', true],
    ['HALF_DAY', false],
    ['HALF_DAY', true],
    ['SICK_NOTE', false],
    ['WEEKEND', false],
    ['AFASTADO', false],
    ['FERIAS', false],
    ['SUMIDO', false],
    ['PENDING', false],
    ['BEFORE_ADMISSION', false],
  ] as const
).map(
  ([status, waived, elsewhere = false]: readonly [
    DayStatus,
    boolean,
    boolean?,
  ]) => ({
    status,
    waived,
    elsewhere,
    mark: markOf(status, waived),
    meaning: elsewhere
      ? 'Em outra obra'
      : status === 'BEFORE_ADMISSION'
        ? 'Fora do vínculo'
        : waived
          ? `${LABELS[status].long} abonada`
          : LABELS[status].long,
  }),
);

/**
 * What a day says when it is the default rather than something recorded.
 *
 * A present day and a day somebody typed in look the same on purpose — the
 * grid is about what happened, not about who wrote it down — but the tooltip
 * says which, because "nobody wrote anything" is the ordinary case and the
 * reader should know that is what they are looking at.
 */
export function statusDetail(day: DayTally): string {
  if (day.elsewhere) return `${statusTitle(day)} — em outra obra`;
  if (day.status === 'WORKED' && !day.weekend) {
    return `${day.formatted} — Presente (nada foi lançado)`;
  }
  return statusTitle(day);
}

export function statusTitle(day: DayTally): string {
  if (day.waived) {
    return `${day.formatted} — ${statusLabel(day.status)} abonada (não zera a gratificação)`;
  }
  if (day.forfeits) {
    return `${day.formatted} — ${statusLabel(day.status)} (zera a gratificação da quinzena)`;
  }
  return `${day.formatted} — ${statusLabel(day.status)}`;
}

/**
 * The next thing a click means.
 *
 * Recording is the most repeated action on this screen, so a day cycles rather
 * than opening a menu. The cycle starts from **presence**, because presence is
 * what an empty workday already is: falta, atestado, meia diária, and back to
 * nothing recorded. Only the exception is ever written down, so going round
 * the last step deletes the entry instead of writing another one.
 *
 * A weekend is its own small cycle. Nothing is expected there, so the only
 * lançamento that means anything is saying a shift happened — and a click
 * must never be able to put a falta on a Saturday, which would cost the
 * bonus of the whole fortnight for a day nobody was due to work.
 */
export type EntryChoice =
  | 'FULL'
  | 'HALF_DAY'
  | 'HALF_DAY_WAIVED'
  | 'SICK_NOTE'
  | 'ABSENCE'
  | 'ABSENCE_WAIVED'
  | 'NONE';

export function nextChoice(day: DayTally): EntryChoice {
  if (day.weekend) return day.status === 'WORKED' ? 'NONE' : 'FULL';
  // Num dia de férias, afastamento ou sumiço, a exceção provável é a pessoa
  // ter vindo trabalhar: o primeiro clique lança isso, e o ciclo segue o de
  // sempre — ao fechar a volta, o dia retorna ao estado do período.
  if (
    day.status === 'AFASTADO' ||
    day.status === 'FERIAS' ||
    day.status === 'SUMIDO'
  ) {
    return 'FULL';
  }
  // O abono vem logo depois do que ele abona, nos dois casos, porque é esse o
  // gesto de quem acabou de lançar um feriado.
  if (day.status === 'ABSENT') {
    return day.waived ? 'SICK_NOTE' : 'ABSENCE_WAIVED';
  }
  if (day.status === 'SICK_NOTE') return 'HALF_DAY';
  if (day.status === 'HALF_DAY') {
    return day.waived ? 'NONE' : 'HALF_DAY_WAIVED';
  }
  return 'ABSENCE';
}

/**
 * O mesmo ciclo, andando para trás: o clique errado se desfaz com um gesto só,
 * em vez de dar a volta inteira. Falta abonada volta a falta, falta volta a
 * presente, e presente volta à meia abonada, que é o fim do ciclo.
 *
 * No fim de semana o ciclo tem dois passos, então para trás é o mesmo que para
 * a frente — e continua sem poder pôr falta num sábado.
 */
export function previousChoice(day: DayTally): EntryChoice {
  if (day.weekend) return nextChoice(day);
  if (day.status === 'ABSENT') return day.waived ? 'ABSENCE' : 'NONE';
  if (day.status === 'SICK_NOTE') return 'ABSENCE_WAIVED';
  if (day.status === 'HALF_DAY') {
    return day.waived ? 'HALF_DAY' : 'SICK_NOTE';
  }
  return 'HALF_DAY_WAIVED';
}

/** The decisions the screen must not get wrong, so they live here and are
 * tested: a closed period accepts nothing, a day nobody could have looked at
 * is not a day to record, and neither is a day the person did not belong. */
export function canRecord(
  periodStatus: 'NOT_OPENED' | 'OPEN' | 'CLOSED',
  day: DayTally,
  today: string,
): boolean {
  if (periodStatus !== 'OPEN') return false;
  if (day.status === 'BEFORE_ADMISSION' || day.status === 'AFTER_DEPARTURE') {
    return false;
  }
  // Cada obra lança os dias em que a pessoa estava nela.
  if (day.elsewhere) return false;
  return day.day <= today;
}

/** Os tipos de folha, na ordem em que o formulário os oferece. */
export const SHEET_TYPES: ReadonlyArray<{
  readonly value: SheetType;
  readonly label: string;
}> = [
  { value: 'SEMANAL', label: 'semanal' },
  { value: 'DIARIA', label: 'diária' },
  { value: 'NENHUMA', label: 'sem folha' },
];

/** Como a frequência chega ao escritório. */
export const ATTENDANCE_CONTROLS: ReadonlyArray<{
  readonly value: AttendanceControl;
  readonly label: string;
}> = [
  { value: 'ENCARREGADO_PERIODICO', label: 'informada pelo encarregado' },
  { value: 'INTERNO_DIARIO', label: 'apurada no dia' },
];

/** O vínculo, na ordem em que o formulário o oferece. */
export const BONDS: ReadonlyArray<{
  readonly value: Bond;
  readonly label: string;
}> = [
  { value: 'NAO_INFORMADO', label: 'não informado' },
  { value: 'COM_CARTEIRA', label: 'com carteira' },
  { value: 'SEM_CARTEIRA', label: 'sem carteira' },
  { value: 'TERCEIRIZADO', label: 'terceirizado' },
  { value: 'DIARISTA', label: 'diarista' },
];
