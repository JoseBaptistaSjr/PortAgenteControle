import { DomainError } from './errors.js';
import type { SiteId } from './ids.js';

/**
 * Which attendance sheet the site prints.
 *
 * `SEMANAL` — one sheet for the week, a signature per day.
 * `DIARIA`  — one sheet per day.
 * `NENHUMA` — the site prints no sheet: attendance reaches the office some
 *             other way.
 */
export type SheetType = 'SEMANAL' | 'DIARIA' | 'NENHUMA';

/**
 * How attendance reaches the office.
 *
 * `INTERNO_DIARIO`        — tallied every day, at the site.
 * `ENCARREGADO_PERIODICO` — reported in a block by the foreman.
 *
 * It describes the source, and changes no rule of the tally: an empty workday
 * is presence either way.
 */
export type AttendanceControl = 'INTERNO_DIARIO' | 'ENCARREGADO_PERIODICO';

/** What the office fills in about a site. */
export interface SiteDetails {
  readonly name: string;
  readonly location: string;
  readonly sheetType: SheetType;
  readonly attendanceControl: AttendanceControl;
  /**
   * O que a obra manda escrever no pé da folha de ponto — um aviso, o nome de
   * quem confere, o que for. Pode ser vazio, e não aparece em nenhum outro
   * lugar do sistema.
   */
  readonly footer: string;
}

/** A construction site, as registered. */
export interface Site extends SiteDetails {
  readonly id: SiteId;
  /**
   * An inactive site leaves the panel and keeps everything it had: its
   * fortnights, its receipts, its history. Nothing is deleted.
   */
  readonly active: boolean;
}

export function site(id: SiteId, details: SiteDetails, active = true): Site {
  const name = details.name.trim();
  if (name === '') {
    throw new DomainError('Nome da obra não pode ser vazio.');
  }
  const location = details.location.trim();
  if (location === '') {
    throw new DomainError('Local da obra não pode ser vazio.');
  }
  return {
    id,
    name,
    location,
    sheetType: details.sheetType,
    attendanceControl: details.attendanceControl,
    footer: details.footer.trim(),
    active,
  };
}

/**
 * Two sites with the same name are one site typed twice.
 *
 * Compared without surrounding spaces and without case, which is how a person
 * reads a name. `self` is the site being renamed, which may of course keep its
 * own name.
 */
export function refuseDuplicateName(
  name: string,
  others: readonly Pick<Site, 'id' | 'name'>[],
  self?: SiteId,
): void {
  const wanted = comparable(name);
  const clash = others.find(
    (other) => other.id !== self && comparable(other.name) === wanted,
  );
  if (clash !== undefined) {
    throw new DomainError(`Já existe uma obra com o nome "${clash.name}".`);
  }
}

/**
 * Refuses to deactivate a site that still has people on it.
 *
 * An empty workday is presence. Taking the site off the panel while people are
 * still registered there would leave their presence running where nobody
 * looks — so the people leave the site first, and the site after.
 */
export function refuseDeactivating(subject: Site, workers: number): void {
  if (!subject.active) {
    throw new DomainError(`A obra ${subject.name} já está inativa.`);
  }
  if (workers > 0) {
    throw new DomainError(
      `A obra ${subject.name} ainda tem ${workers === 1 ? '1 funcionário cadastrado' : `${workers} funcionários cadastrados`}: desativada, a presença deles continuaria correndo numa obra que sai do painel. Tire os funcionários da obra antes de desativá-la.`,
    );
  }
}

export function refuseReactivating(subject: Site): void {
  if (subject.active) {
    throw new DomainError(`A obra ${subject.name} já está ativa.`);
  }
}

function comparable(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
}
