import { DomainError } from './errors.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';

/**
 * Um checkpoint de encarregado: o registro de uma coleta de informação numa
 * obra — quem informou, quem recebeu, que período cobre e o que foi dito.
 *
 * Nas obras em que a frequência chega pelo encarregado, a informação vem de
 * terceiros, em momentos certos da quinzena, e pode chegar atrasada ou
 * corrigida. O checkpoint guarda cada coleta para que a pergunta "quem disse
 * isso, e quando?" tenha resposta. É **registro**: não lança dia, não calcula
 * valor, não fecha nada — como no sistema original.
 */

/** O momento da coleta, como o escritório os chama. */
export type CheckpointKind =
  | 'QUINTA_PRIMEIRA_SEMANA'
  | 'QUINTA_SEGUNDA_SEMANA'
  | 'FECHAMENTO_QUINZENA'
  | 'AJUSTE_MANUAL'
  | 'OUTRO';

/**
 * A situação da informação coletada. "Usado no fechamento" existia no original
 * e não veio: pertencia à conferência por obra, que saiu no ADR 0014 — fechar é
 * a revisão da empresa inteira, e não há mais o que marcar como usado.
 */
export type CheckpointStatus = 'PENDENTE' | 'CONFERIDO' | 'DESCARTADO';

export interface Checkpoint {
  readonly collectedOn: WorkDate;
  readonly kind: CheckpointKind;
  /** O período que a informação cobre, os dois dias incluídos. */
  readonly coversFrom: WorkDate;
  readonly coversTo: WorkDate;
  readonly reportedBy: string;
  readonly receivedBy: string;
  readonly summary: string;
  readonly notes: string;
  readonly status: CheckpointStatus;
}

export type CheckpointRequest = Omit<Checkpoint, 'status'>;

const SHORT_LIMIT = 200;
const SUMMARY_LIMIT = 500;

/**
 * Um checkpoint novo, conferido. Nasce pendente: a informação chegou, e ainda
 * não foi conferida.
 */
export function checkpoint(request: CheckpointRequest): Checkpoint {
  if (WorkDates.isBefore(request.coversTo, request.coversFrom)) {
    throw new DomainError(
      `O período coberto termina em ${WorkDates.format(request.coversTo)}, antes de começar em ${WorkDates.format(request.coversFrom)}.`,
    );
  }
  return {
    collectedOn: request.collectedOn,
    kind: request.kind,
    coversFrom: request.coversFrom,
    coversTo: request.coversTo,
    reportedBy: required(request.reportedBy, 'Quem informou', SHORT_LIMIT),
    receivedBy: required(request.receivedBy, 'Quem recebeu', SHORT_LIMIT),
    summary: required(request.summary, 'O resumo', SUMMARY_LIMIT),
    notes: limited(request.notes, 'As observações', SUMMARY_LIMIT),
    status: 'PENDENTE',
  };
}

function required(value: string, subject: string, limit: number): string {
  const text = limited(value, subject, limit);
  if (text === '') {
    throw new DomainError(
      `${subject} é obrigatório: um checkpoint sem isso não responde "quem disse, e o quê".`,
    );
  }
  return text;
}

function limited(value: string, subject: string, limit: number): string {
  const text = value.trim().replace(/\s+/g, ' ');
  if (text.length > limit) {
    throw new DomainError(
      `${subject} tem ${text.length} caracteres e o limite é ${limit}.`,
    );
  }
  return text;
}
