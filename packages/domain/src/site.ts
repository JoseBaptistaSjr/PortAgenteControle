import { DomainError } from './errors.js';
import type { SiteId } from './ids.js';

/** A construction site. Registration holds only what the tally needs. */
export interface Site {
  readonly id: SiteId;
  readonly name: string;
}

export function site(id: SiteId, name: string): Site {
  const trimmed = name.trim();
  if (trimmed === '') {
    throw new DomainError('Nome da obra não pode ser vazio.');
  }
  return { id, name: trimmed };
}
