import { DomainError } from './errors.js';

/**
 * Um lembrete da agenda do escritório: o que o sistema **não** sabe.
 *
 * Reunião com encarregado, vencimento de contrato, entrega combinada — nada que
 * saia de um cadastro. O calendário não mostra falta, atestado nem fechamento:
 * isso o sistema já responde nas telas próprias, e uma segunda leitura dos
 * mesmos dados é uma chance de as duas discordarem (decisão do dono do produto
 * no sistema original, mantida aqui).
 *
 * Vários por dia, ao contrário da observação do período. E concluir não apaga:
 * compromisso cumprido é histórico útil. Apagar é para o que foi anotado errado.
 */
export const REMINDER_LIMIT = 200;

/** O texto de um lembrete, arrumado — ou a recusa, dizendo por quê. */
export function reminderText(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, ' ');
  if (trimmed === '') {
    throw new DomainError(
      'Lembrete vazio não é lembrete: escreva o que é para lembrar. Para tirar um lembrete da agenda, apague-o.',
    );
  }
  if (trimmed.length > REMINDER_LIMIT) {
    throw new DomainError(
      `O lembrete tem ${trimmed.length} caracteres e o limite é ${REMINDER_LIMIT}: um lembrete é uma linha de agenda.`,
    );
  }
  return trimmed;
}
