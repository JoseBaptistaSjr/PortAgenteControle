import type {
  CalculationView,
  PeriodTallyView,
  ReceiptView,
  SiteSummary,
} from './types.js';
import type { EntryChoice } from './labels.js';

/**
 * The only place that talks to the API.
 *
 * The error message that reaches the screen is the one the domain wrote, in
 * Portuguese: the API answers a broken rule with `{ erro }`, and repeating it
 * verbatim is better than inventing a friendlier sentence that says less.
 */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message =
      typeof body === 'object' && body !== null && 'erro' in body
        ? String((body as { erro: unknown }).erro)
        : 'Não foi possível falar com o servidor.';
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export const api = {
  sites: () => request<readonly SiteSummary[]>('/obras'),

  tally: (periodId: string) =>
    request<PeriodTallyView>(`/periodos/${periodId}/apuracao`),

  calculation: (periodId: string) =>
    request<CalculationView>(`/periodos/${periodId}/calculo`),

  receipt: (periodId: string, workerId: string) =>
    request<ReceiptView>(
      `/periodos/${periodId}/funcionarios/${workerId}/recibo`,
    ),

  record: (
    periodId: string,
    workerId: string,
    day: string,
    choice: EntryChoice,
  ) => {
    if (choice === 'NONE') {
      return request<{ ok: boolean }>(
        `/periodos/${periodId}/lancamentos/${workerId}/${day}`,
        { method: 'DELETE' },
      );
    }
    return request<{ ok: boolean }>(`/periodos/${periodId}/lancamentos`, {
      method: 'POST',
      body: JSON.stringify({
        workerId,
        day,
        kind:
          choice === 'SICK_NOTE' || choice === 'ABSENCE' ? choice : 'WORKED',
        amount: choice === 'HALF' ? 'HALF' : undefined,
      }),
    });
  },

  /** Endereço, não requisição: o PDF é aberto pelo navegador, que sabe
   * exibi-lo melhor do que qualquer coisa que a tela fizesse com os bytes. */
  receiptsPdfUrl: (periodId: string) => `/api/periodos/${periodId}/recibos.pdf`,

  receiptPdfUrl: (periodId: string, workerId: string) =>
    `/api/periodos/${periodId}/funcionarios/${workerId}/recibo.pdf`,

  /** Conferir a obra: o ato que faz o dia vazio passar a significar presença. */
  confer: (periodId: string) =>
    request<{ id: string; conferred: boolean }>(
      `/periodos/${periodId}/conferencia`,
      { method: 'POST' },
    ),

  close: (periodId: string) =>
    request<{ id: string; status: string }>(
      `/periodos/${periodId}/fechamento`,
      { method: 'POST' },
    ),
};
