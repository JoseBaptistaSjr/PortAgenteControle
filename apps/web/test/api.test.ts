import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/api.js';

/**
 * O pedido como sai para o servidor — cabeçalho incluído.
 *
 * O servidor recusa "Content-Type: application/json" com corpo vazio. A tela
 * mandava esse cabeçalho em todo pedido, e todo botão sem corpo — abrir,
 * fechar e reabrir fechamento, desativar obra, apagar — parava com um erro
 * que ninguém entendia. Os testes de tela não viam, porque o servidor deles é
 * de mentira: este confere o pedido em si.
 */
const sent: Array<{ url: string; init: RequestInit | undefined }> = [];

/**
 * O corpo que a tela manda é sempre texto JSON. O tipo do `fetch` admite
 * muito mais — `Blob`, `FormData`, um fluxo —, e um `String()` em qualquer um
 * deles viraria "[object Object]" sem ninguém notar.
 */
function jsonSent(body: BodyInit | null | undefined): unknown {
  if (typeof body !== 'string') {
    throw new Error(`O corpo enviado não é texto JSON: ${typeof body}.`);
  }
  return JSON.parse(body);
}

function stub(): void {
  sent.length = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      sent.push({ url, init });
      return new Response(JSON.stringify({ ok: true }));
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const contentType = (init: RequestInit | undefined): string | null =>
  new Headers(init?.headers).get('Content-Type');

describe('o pedido que a tela manda', () => {
  it('sem corpo, não diz que manda JSON', async () => {
    stub();
    await api.openPeriod('quinzena-1');
    await api.close('quinzena-1');
    await api.reopen('quinzena-1');
    await api.deactivateSite('obra-1');
    await api.deleteReminder('lembrete-1');

    expect(sent).toHaveLength(5);
    for (const each of sent) {
      expect(each.init?.body, each.url).toBeUndefined();
      expect(contentType(each.init), each.url).toBeNull();
    }
  });

  it('com corpo, diz que é JSON', async () => {
    stub();
    await api.addReminder('2026-09-18', 'Reunião');

    expect(contentType(sent[0]?.init)).toBe('application/json');
    expect(jsonSent(sent[0]?.init?.body)).toEqual({
      day: '2026-09-18',
      text: 'Reunião',
    });
  });
});
