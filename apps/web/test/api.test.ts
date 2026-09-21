import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/api.js';

/**
 * O pedido como sai para o servidor — cabeçalho incluído.
 *
 * Duas recusas do servidor moldam o pedido, e as duas já pararam a tela:
 * "é JSON" com corpo vazio é recusado, e escrita que não chega em JSON também
 * (ADR 0024). Por isso o botão sem nada a dizer — abrir, fechar, apagar —
 * manda `{}`. Os testes de tela não veem isso, porque o servidor deles é de
 * mentira: este confere o pedido em si.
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
  it('a escrita sem nada a dizer manda {} como JSON', async () => {
    stub();
    await api.openPeriod('quinzena-1');
    await api.close('quinzena-1');
    await api.reopen('quinzena-1');
    await api.deactivateSite('obra-1');
    await api.deleteReminder('lembrete-1');

    expect(sent).toHaveLength(5);
    for (const each of sent) {
      expect(jsonSent(each.init?.body), each.url).toEqual({});
      expect(contentType(each.init), each.url).toBe('application/json');
    }
  });

  it('a leitura não manda corpo nem diz que manda', async () => {
    stub();
    await api.sites();

    expect(sent[0]?.init?.body ?? null).toBeNull();
    expect(contentType(sent[0]?.init)).toBeNull();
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
