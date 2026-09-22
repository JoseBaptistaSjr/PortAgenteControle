import type {
  AttendanceControl,
  Bond,
  DayStatus,
  DayTally,
  SheetType,
  Tally,
  WageRegime,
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
 * O que se pode lançar num dia — ADR 0026.
 *
 * O clique abre um menu com as opções, e cada opção tem uma letra que a lança
 * direto, sem abrir menu nenhum: quem lança o dia inteiro usa o teclado, quem
 * lança de vez em quando vê as opções escritas. Só a exceção se grava:
 * "presente" num dia útil é apagar o lançamento, porque o dia vazio já vale
 * presença (ADR 0005).
 */
export type EntryChoice =
  | 'FULL'
  | 'HALF_DAY'
  | 'HALF_DAY_WAIVED'
  | 'SICK_NOTE'
  | 'ABSENCE'
  | 'ABSENCE_WAIVED'
  | 'NONE';

export interface DayOption {
  readonly choice: EntryChoice;
  /** Como o dia fica depois: é o que desenha o símbolo com a cor da grade. */
  readonly status: DayStatus;
  readonly waived: boolean;
  /** A letra que lança esta opção direto — ou a tecla, no fim de semana. */
  readonly key: string;
  readonly label: string;
  readonly mark: string;
  /** O que esta opção custa, dito antes de escolher. */
  readonly warning: string;
  /** É o que o dia já é. */
  readonly current: boolean;
}

const WEEKDAY_OPTIONS: ReadonlyArray<{
  readonly choice: EntryChoice;
  readonly key: string;
  readonly status: DayStatus;
  readonly waived: boolean;
  readonly warning: string;
}> = [
  { choice: 'NONE', key: 'P', status: 'WORKED', waived: false, warning: '' },
  {
    choice: 'ABSENCE',
    key: 'F',
    status: 'ABSENT',
    waived: false,
    warning:
      'Esta falta zera a gratificação da quinzena inteira. Abonada, não.',
  },
  {
    choice: 'ABSENCE_WAIVED',
    key: 'B',
    status: 'ABSENT',
    waived: true,
    warning:
      'Abonada não zera a gratificação. A diária do dia, só quem é do regime próprio com carteira recebe.',
  },
  {
    choice: 'SICK_NOTE',
    key: 'A',
    status: 'SICK_NOTE',
    waived: false,
    warning:
      'Atestado paga a diária e não zera a gratificação — mas o dia não soma gratificação.',
  },
  {
    choice: 'HALF_DAY',
    key: 'M',
    status: 'HALF_DAY',
    waived: false,
    warning:
      'Meia diária também zera a gratificação da quinzena inteira. Abonada, não.',
  },
  {
    choice: 'HALF_DAY_WAIVED',
    key: 'N',
    status: 'HALF_DAY',
    waived: true,
    warning: 'Meia abonada não zera a gratificação.',
  },
];

const LEAVE: ReadonlySet<DayStatus> = new Set(['AFASTADO', 'FERIAS', 'SUMIDO']);

/**
 * As opções de um dia, na ordem do menu.
 *
 * No fim de semana só há duas: nada é esperado ali, e o menu não pode deixar
 * pôr falta num sábado — custaria a gratificação da quinzena inteira por um
 * dia que ninguém devia trabalhar. Num dia de afastamento, férias ou sumiço,
 * "presente" é lançar que a pessoa veio trabalhar: apagar devolveria o dia ao
 * período (ADR 0020).
 */
export function dayOptions(day: DayTally): readonly DayOption[] {
  if (day.weekend) {
    const worked = day.status === 'WORKED';
    return [
      {
        choice: 'FULL',
        status: 'WORKED',
        waived: false,
        key: 'P',
        label: 'Trabalhou',
        mark: markOf('WORKED', false),
        warning: '',
        current: worked,
      },
      {
        choice: 'NONE',
        status: 'WEEKEND',
        waived: false,
        key: 'Delete',
        label: 'Folga',
        mark: markOf('WEEKEND', false),
        warning: '',
        current: !worked,
      },
    ];
  }
  return WEEKDAY_OPTIONS.map((option) => ({
    choice:
      option.choice === 'NONE' && LEAVE.has(day.status)
        ? 'FULL'
        : option.choice,
    status: option.status,
    waived: option.waived,
    key: option.key,
    label:
      option.choice === 'NONE'
        ? 'Presente'
        : option.waived
          ? `${statusLabel(option.status)} abonada`
          : statusLabel(option.status),
    mark: markOf(option.status, option.waived),
    warning: option.warning,
    current: day.status === option.status && day.waived === option.waived,
  }));
}

/**
 * A opção que uma tecla lança, ou `undefined` se a tecla não é de lançamento.
 * Maiúscula ou minúscula, tanto faz; no fim de semana, Delete e Backspace
 * são a folga.
 */
export function optionForKey(
  day: DayTally,
  key: string,
): DayOption | undefined {
  const pressed = (key === 'Backspace' ? 'Delete' : key).toUpperCase();
  return dayOptions(day).find((option) => option.key.toUpperCase() === pressed);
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

/** O regime de cada pessoa, como o cadastro e a ficha o escrevem. */
export const REGIME_LABEL: Readonly<Record<WageRegime, string>> = {
  PROPRIO: 'próprio',
  SEM_GRATIFICACAO: 'sem gratificação',
  FORA_DO_CALCULO: 'fora do cálculo',
};

/**
 * O dia na ficha da pessoa, numa palavra curta abaixo do número: a grade usa
 * símbolo, a ficha tem espaço para escrever. Vazio quando o fundo já diz —
 * fim de semana, dia por vir, fora do vínculo.
 */
const WORDS: Record<DayStatus, string> = {
  WORKED: 'pres.',
  HALF_DAY: 'meia',
  SICK_NOTE: 'atest.',
  ABSENT: 'falta',
  PENDING: '',
  WEEKEND: '',
  BEFORE_ADMISSION: '',
  AFTER_DEPARTURE: '',
  AFASTADO: 'afast.',
  FERIAS: 'férias',
  SUMIDO: 'sumido',
};

export function dayWord(day: DayTally): string {
  if (day.elsewhere) return 'outra obra';
  if (day.waived) return day.status === 'ABSENT' ? 'abon.' : 'meia abon.';
  return WORDS[day.status];
}

/**
 * Os dias da pessoa numa linha: "5,5 trabalhadas · 2 atestados · 1 meia
 * diária · 3 dias por vir". Só o que aconteceu entra — zero atestado não se
 * escreve —, e os números vêm contados do domínio.
 */
export function daysLine(tally: Tally): string {
  const plural = (count: number, one: string, many: string): string =>
    `${String(count)} ${count === 1 ? one : many}`;
  return [
    `${tally.workedDays} trabalhadas`,
    tally.sickNoteDays > 0
      ? plural(tally.sickNoteDays, 'atestado', 'atestados')
      : '',
    tally.absentDays > 0 ? plural(tally.absentDays, 'falta', 'faltas') : '',
    tally.partialDays > 0
      ? plural(tally.partialDays, 'meia diária', 'meias diárias')
      : '',
    // Falta e meia diária abonadas juntas: o domínio as conta num número só.
    tally.waivedDays > 0 ? plural(tally.waivedDays, 'abonada', 'abonadas') : '',
    tally.pendingDays > 0
      ? plural(tally.pendingDays, 'dia por vir', 'dias por vir')
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
