import { DomainError } from './errors.js';

/**
 * A observação do período: texto livre por pessoa e por fechamento.
 *
 * É onde mora o que o sistema não modela — empréstimo, salário-família, acordo
 * pontual, a explicação de uma falta (`dominio.md` §9). Uma por par: não é
 * histórico, é o recado daquela quinzena.
 *
 * Texto vazio não é observação em branco, é observação nenhuma: quem apaga o
 * campo está dizendo que não há recado, e o sistema apaga a linha.
 */
export const NOTE_LIMIT = 500;

export function periodNote(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, ' ');
  if (trimmed.length > NOTE_LIMIT) {
    throw new DomainError(
      `A observação tem ${trimmed.length} caracteres e o limite é ${NOTE_LIMIT}: ela é um recado, e o que precisa de mais espaço que isso precisa de outro lugar.`,
    );
  }
  return trimmed;
}
