import { DomainError } from './errors.js';

declare const siteIdBrand: unique symbol;
declare const workerIdBrand: unique symbol;

/** A construction site. */
export type SiteId = string & { readonly [siteIdBrand]: 'SiteId' };

/** A person working on a site. */
export type WorkerId = string & { readonly [workerIdBrand]: 'WorkerId' };

export function siteId(value: string): SiteId {
  return identifier(value, 'obra') as SiteId;
}

export function workerId(value: string): WorkerId {
  return identifier(value, 'funcionário') as WorkerId;
}

function identifier(value: string, subject: string): string {
  const trimmed = value.trim();
  if (trimmed === '') {
    throw new DomainError(`Identificador de ${subject} não pode ser vazio.`);
  }
  return trimmed;
}
