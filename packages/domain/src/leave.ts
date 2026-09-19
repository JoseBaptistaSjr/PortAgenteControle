import type { EmploymentHistory } from './employment.js';
import * as Employments from './employment.js';
import { DomainError } from './errors.js';
import type { Period } from './period.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';

/**
 * Um período em que a pessoa não está trabalhando — decisão do dono do produto
 * em 2026-09-19.
 *
 * `AFASTADO` — afastada (doença, INSS): não paga a diária, não zera a
 *              gratificação, tira a cesta do mês.
 * `FERIAS`   — de férias: não paga a diária — férias de carteira se pagam na
 *              folha oficial, fora deste sistema —, não zera a gratificação e
 *              não tira a cesta.
 * `SUMIDO`   — sumiu, sem informação: não paga, **zera a gratificação** como a
 *              falta, e tira a cesta. Continua sumido até alguém decidir.
 *
 * Existe porque o dia útil sem lançamento vale presença: quem some e ninguém
 * lança continuaria sendo pago como presente. O período preenche os dias
 * **sem lançamento**; o que foi lançado à mão num dia continua valendo — nada
 * lançado some por baixo de um período.
 */
export type LeaveKind = 'AFASTADO' | 'FERIAS' | 'SUMIDO';

export interface Leave {
  readonly kind: LeaveKind;
  readonly start: WorkDate;
  /** Em aberto enquanto ninguém sabe quando termina. */
  readonly end: WorkDate | undefined;
  readonly note: string;
}

const NOTE_LIMIT = 200;

/**
 * Um período novo, conferido contra o vínculo e os que já existem.
 *
 * Começa num dia em que a pessoa tinha vínculo, não termina antes de começar e
 * não se sobrepõe a outro da mesma pessoa — ninguém está de férias e sumido no
 * mesmo dia.
 */
export function leave(
  request: Leave,
  history: EmploymentHistory,
  existing: readonly Leave[],
): Leave {
  if (
    request.end !== undefined &&
    WorkDates.isBefore(request.end, request.start)
  ) {
    throw new DomainError(
      `O período termina em ${WorkDates.format(request.end)}, antes de começar em ${WorkDates.format(request.start)}.`,
    );
  }
  if (Employments.standingOn(history, request.start) !== 'EMPLOYED') {
    throw new DomainError(
      `Em ${WorkDates.format(request.start)} a pessoa não tinha vínculo: não há o que marcar.`,
    );
  }
  const overlapping = existing.find((other) => overlap(other, request));
  if (overlapping !== undefined) {
    throw new DomainError(
      `Já há um período de ${LABELS[overlapping.kind]} desde ${WorkDates.format(overlapping.start)}${
        overlapping.end === undefined
          ? ', em aberto'
          : ` até ${WorkDates.format(overlapping.end)}`
      }: dois períodos da mesma pessoa não se sobrepõem.`,
    );
  }
  const note = request.note.trim().replace(/\s+/g, ' ');
  if (note.length > NOTE_LIMIT) {
    throw new DomainError(
      `A observação tem ${note.length} caracteres e o limite é ${NOTE_LIMIT}.`,
    );
  }
  return { kind: request.kind, start: request.start, end: request.end, note };
}

/**
 * Recusa o período que alcança uma quinzena fechada. Ele mudaria os dias dela
 * — e o valor —, depois de fechada: reabra a quinzena, como para mudar as
 * datas do vínculo.
 */
export function refuseReachingClosed(
  subject: Pick<Leave, 'start' | 'end'>,
  closed: readonly Period[],
): void {
  const reached = closed.find(
    (period) =>
      !WorkDates.isAfter(subject.start, period.end) &&
      (subject.end === undefined ||
        !WorkDates.isBefore(subject.end, period.start)),
  );
  if (reached !== undefined) {
    throw new DomainError(
      `O período alcança a quinzena de ${WorkDates.format(reached.start)} a ${WorkDates.format(reached.end)}, que está fechada: reabra-a para mudar os dias dela.`,
    );
  }
}

/** O estado da pessoa num dia, se algum período o cobre. */
export function leaveOn(
  leaves: readonly Leave[],
  day: WorkDate,
): LeaveKind | undefined {
  return leaves.find((each) => covers(each, day))?.kind;
}

function covers(subject: Leave, day: WorkDate): boolean {
  return (
    !WorkDates.isBefore(day, subject.start) &&
    (subject.end === undefined || !WorkDates.isAfter(day, subject.end))
  );
}

function overlap(
  a: Pick<Leave, 'start' | 'end'>,
  b: Pick<Leave, 'start' | 'end'>,
): boolean {
  return (
    (a.end === undefined || !WorkDates.isBefore(a.end, b.start)) &&
    (b.end === undefined || !WorkDates.isBefore(b.end, a.start))
  );
}

/** Como cada estado se diz numa frase. */
export const LABELS: Readonly<Record<LeaveKind, string>> = {
  AFASTADO: 'afastamento',
  FERIAS: 'férias',
  SUMIDO: 'sumiço, sem informação',
};
