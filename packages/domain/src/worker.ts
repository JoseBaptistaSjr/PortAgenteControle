import { DomainError } from './errors.js';
import type { SiteId, WorkerId } from './ids.js';

/**
 * A person working on a site.
 *
 * One site each: moving people between sites is out of scope by decision, so
 * there is no allocation to model here.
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
