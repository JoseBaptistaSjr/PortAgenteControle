import type { EmploymentHistory } from './employment.js';
import * as Employments from './employment.js';
import { DomainError } from './errors.js';
import type { SiteId } from './ids.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';

/**
 * Uma movimentação temporária: a pessoa passou uns dias em outra obra e voltou.
 *
 * É **registro, e só registro** — decisão do dono do produto, como no sistema
 * original. A obra do cadastro não muda, a grade não muda e a quinzena é paga
 * onde sempre foi. Quando a mudança é para valer, existe a troca de obra, que
 * muda o vínculo (ADR 0016). Aqui fica escrito onde a pessoa esteve, de quando a
 * quando, e por quê — a pergunta que aparece depois, e que ninguém lembra.
 */

/**
 * De onde veio a informação. "Planilha" existia no original e não veio: a
 * análise de planilha não foi portada.
 */
export type MovementSource =
  'MANUAL' | 'FOLHA_ASSINADA' | 'ENCARREGADO' | 'AJUSTE';

export interface Movement {
  readonly from: SiteId;
  readonly to: SiteId;
  readonly start: WorkDate;
  /** Temporária tem fim: sem ele, é troca de obra, e não movimentação. */
  readonly end: WorkDate;
  readonly reason: string;
  readonly reportedBy: string;
  readonly source: MovementSource;
}

/** O que se pede para registrar uma: a origem é o vínculo que diz. */
export interface MovementRequest {
  readonly to: SiteId;
  readonly start: WorkDate;
  readonly end: WorkDate;
  readonly reason: string;
  readonly reportedBy: string;
  readonly source: MovementSource;
}

const TEXT_LIMIT = 200;

/**
 * Registra uma movimentação, conferida contra o vínculo e as que já existem.
 *
 * A origem não se digita: é a obra em que o vínculo põe a pessoa no primeiro
 * dia, e ela precisa estar lá em **todos** os dias do intervalo — uma
 * movimentação que atravessa uma saída ou uma troca de obra não descreve nada
 * que tenha acontecido. Duas movimentações da mesma pessoa não se sobrepõem:
 * ninguém esteve em duas obras emprestado no mesmo dia.
 */
export function movement(
  request: MovementRequest,
  history: EmploymentHistory,
  existing: readonly Movement[],
): Movement {
  if (WorkDates.isBefore(request.end, request.start)) {
    throw new DomainError(
      `A movimentação termina em ${WorkDates.format(request.end)}, antes de começar em ${WorkDates.format(request.start)}.`,
    );
  }

  const from = Employments.siteOn(history, request.start);
  if (from === undefined) {
    throw new DomainError(
      `Em ${WorkDates.format(request.start)} a pessoa não tinha vínculo: não há de onde ter saído.`,
    );
  }
  for (const day of WorkDates.range(request.start, request.end)) {
    if (Employments.siteOn(history, day) !== from) {
      throw new DomainError(
        `Em ${WorkDates.format(day)} o vínculo não põe a pessoa na mesma obra do começo: uma movimentação temporária cabe dentro de um trecho do vínculo. Para mudar de obra de verdade, use a troca de obra.`,
      );
    }
  }
  if (request.to === from) {
    throw new DomainError(
      'A obra de destino é a mesma em que a pessoa já está: não há movimentação.',
    );
  }

  const overlapping = existing.find(
    (other) =>
      !WorkDates.isAfter(other.start, request.end) &&
      !WorkDates.isBefore(other.end, request.start),
  );
  if (overlapping !== undefined) {
    throw new DomainError(
      `Já há uma movimentação de ${WorkDates.format(overlapping.start)} a ${WorkDates.format(overlapping.end)}: ninguém esteve emprestado em duas obras no mesmo dia.`,
    );
  }

  return {
    from,
    to: request.to,
    start: request.start,
    end: request.end,
    reason: text(request.reason, 'O motivo'),
    reportedBy: text(request.reportedBy, 'Quem informou'),
    source: request.source,
  };
}

function text(value: string, subject: string): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed.length > TEXT_LIMIT) {
    throw new DomainError(
      `${subject} tem ${trimmed.length} caracteres e o limite é ${TEXT_LIMIT}.`,
    );
  }
  return trimmed;
}

/**
 * Um pedaço da história de onde a pessoa esteve, do mais antigo ao mais novo.
 *
 * A movimentação vem inteira, com o que tiver a mais — o identificador que a
 * tela usa para apagá-la, por exemplo.
 */
export type Whereabout<M extends Movement = Movement> =
  | {
      readonly kind: 'VINCULO';
      readonly site: SiteId;
      readonly start: WorkDate;
      /** Aberto: é onde ela está hoje. */
      readonly end: WorkDate | undefined;
    }
  | ({ readonly kind: 'TEMPORARIA' } & M);

/**
 * Onde a pessoa esteve: os trechos do vínculo e as movimentações temporárias,
 * numa linha só, pela data de começo. A temporária vem depois do trecho em que
 * cabe, que começou antes dela.
 */
export function whereabouts<M extends Movement>(
  history: EmploymentHistory,
  movements: readonly M[],
): readonly Whereabout<M>[] {
  const all: Whereabout<M>[] = [
    ...history.map((stretch): Whereabout<M> => ({
      kind: 'VINCULO',
      site: stretch.siteId,
      start: stretch.start,
      end: stretch.end,
    })),
    ...movements.map((each): Whereabout<M> => ({
      kind: 'TEMPORARIA',
      ...each,
    })),
  ];
  return all.sort(
    (a, b) =>
      WorkDates.compare(a.start, b.start) ||
      (a.kind === b.kind ? 0 : a.kind === 'VINCULO' ? -1 : 1),
  );
}
