import { DomainError } from './errors.js';
import type { SiteId, WorkerId } from './ids.js';
import type { Cents } from './money.js';
import type { WageRegime } from './wage-base.js';
import { wageBase } from './wage-base.js';

/**
 * A person working on a site.
 *
 * One site each. Moving people between sites comes with admission and
 * dismissal, because a move without a date takes the whole fortnight along.
 */
export interface Worker {
  readonly id: WorkerId;
  readonly name: string;
  readonly siteId: SiteId;
}

export function worker(id: WorkerId, name: string, siteId: SiteId): Worker {
  const trimmed = name.trim();
  if (trimmed === '') {
    throw new DomainError('Nome do funcionário não pode ser vazio.');
  }
  return { id, name: trimmed, siteId };
}

/**
 * The tie a person has with the company.
 *
 * It is not how the person is paid — that is `WageRegime`, an axis of its own.
 * It decides who is eligible to the cesta básica, and nothing in the tally.
 */
export type Bond =
  | 'COM_CARTEIRA'
  | 'SEM_CARTEIRA'
  | 'TERCEIRIZADO'
  | 'DIARISTA'
  | 'NAO_INFORMADO';

/** What the office fills in about a person: who they are, and the values in
 * force today that closing copies into the fortnight. */
export interface WorkerRegistration {
  readonly name: string;
  readonly role: string;
  readonly bond: Bond;
  readonly notes: string;
  readonly regime: WageRegime;
  /** Absent is not zero — see `WageBase.dailyWage`. */
  readonly dailyWage: Cents | undefined;
  readonly allowance: Cents;
}

export function registration(input: WorkerRegistration): WorkerRegistration {
  const name = input.name.trim();
  if (name === '') {
    throw new DomainError('Nome do funcionário não pode ser vazio.');
  }
  const role = input.role.trim();
  if (role === '') {
    throw new DomainError('Função do funcionário não pode ser vazia.');
  }
  // O mesmo construtor da base: diária e auxílio negativos são recusados num
  // lugar só.
  wageBase(input.dailyWage, undefined, input.allowance, input.regime);
  requireDailyWageToBeCalculated(input.regime, input.dailyWage);
  return { ...input, name, role, notes: input.notes.trim() };
}

/**
 * Whoever is calculated needs a daily wage.
 *
 * Without it the fortnight does not close — the calculation refuses rather
 * than estimate — and it is better refused here, where it can be fixed, than
 * at closing. Leaving the wage absent is the ordinary state only for somebody
 * outside the calculation.
 */
export function requireDailyWageToBeCalculated(
  regime: WageRegime,
  dailyWage: Cents | undefined,
): void {
  if (dailyWage === undefined && regime !== 'FORA_DO_CALCULO') {
    throw new DomainError(
      'Quem entra no cálculo precisa de valor de diária: sem ele a quinzena não fecha. Deixe sem diária só quem está fora do cálculo.',
    );
  }
}

/**
 * Two people with the same name on the same site are one person typed twice.
 *
 * Compared without surrounding spaces and without case. `self` is the person
 * being edited, who may keep their own name.
 */
export function refuseDuplicateName(
  name: string,
  siteName: string,
  colleagues: readonly { readonly id: string; readonly name: string }[],
  self?: string,
): void {
  const wanted = comparable(name);
  const clash = colleagues.find(
    (other) => other.id !== self && comparable(other.name) === wanted,
  );
  if (clash !== undefined) {
    throw new DomainError(
      `Já existe um funcionário com o nome "${clash.name}" na obra ${siteName}.`,
    );
  }
}

function comparable(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
}
