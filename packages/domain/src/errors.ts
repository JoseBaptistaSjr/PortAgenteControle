/**
 * Raised when input violates a business rule.
 *
 * Messages are written in Brazilian Portuguese because they are meant to reach
 * the person using the system, not the developer reading the stack trace.
 */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainError';
  }
}
