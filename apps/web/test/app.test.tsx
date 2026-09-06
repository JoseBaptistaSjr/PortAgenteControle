// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { App } from '../src/App.js';

/**
 * The screen against a stubbed API.
 *
 * What is being checked here is not the domain — that is tested where it lives
 * — but that the screen shows what the tally decided and refuses what the tally
 * would refuse.
 */

const DAYS = [
  { day: '2026-08-16', formatted: '16/08/2026', status: 'ABSENT', halfDays: 0 },
  { day: '2026-08-17', formatted: '17/08/2026', status: 'WORKED', halfDays: 2 },
  { day: '2026-08-18', formatted: '18/08/2026', status: 'WORKED', halfDays: 1 },
  {
    day: '2026-08-19',
    formatted: '19/08/2026',
    status: 'SICK_NOTE',
    halfDays: 0,
  },
  {
    day: '2026-08-27',
    formatted: '27/08/2026',
    status: 'PENDING',
    halfDays: 0,
  },
];

const SITES = [
  {
    id: 'obra-1',
    name: 'Obra Rua Inventada',
    periods: [
      {
        id: 'obra-1-quinzena-2',
        start: '2026-08-16',
        end: '2026-08-31',
        formatted: '16/08/2026 a 31/08/2026',
        status: 'OPEN',
      },
    ],
  },
];

const TALLY = {
  period: {
    id: 'obra-1-quinzena-2',
    site: 'Obra Rua Inventada',
    start: '2026-08-16',
    end: '2026-08-31',
    status: 'OPEN',
  },
  today: '2026-08-26',
  workers: [
    {
      id: 'func-01',
      name: 'Alfa Fulano',
      tally: {
        days: DAYS,
        workedDays: '1,5',
        sickNoteDays: 1,
        absentDays: 1,
        pendingDays: 1,
      },
    },
  ],
};

const CALCULATION = {
  period: { id: 'obra-1-quinzena-2', site: 'Obra Rua Inventada' },
  workers: [
    {
      id: 'func-01',
      name: 'Alfa Fulano',
      dailyWage: { cents: 13755, formatted: 'R$ 137,55' },
      breakdown: {
        workedDays: '1,5',
        paidDays: '2,5',
        sickNoteDays: 1,
        wages: { cents: 34388, formatted: 'R$ 343,88' },
        bonus: { cents: 0, formatted: 'R$ 0,00' },
        allowance: { cents: 0, formatted: 'R$ 0,00' },
        gross: { cents: 34388, formatted: 'R$ 343,88' },
        advance: { cents: 0, formatted: 'R$ 0,00' },
        toReceive: { cents: 34388, formatted: 'R$ 343,88' },
      },
    },
  ],
};

const posted: Array<{ url: string; method: string; body: unknown }> = [];

function stubFetch(overrides: Record<string, unknown> = {}): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method !== 'GET') {
        posted.push({
          url,
          method,
          body:
            init?.body === undefined
              ? undefined
              : JSON.parse(String(init.body)),
        });
        return new Response(JSON.stringify({ ok: true }), { status: 201 });
      }

      const body =
        url === '/api/obras'
          ? SITES
          : url.endsWith('/apuracao')
            ? { ...TALLY, ...overrides }
            : url.endsWith('/calculo')
              ? CALCULATION
              : {};
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
}

beforeEach(() => {
  posted.length = 0;
  // O endereço é estado global e sobrevive ao unmount: sem zerar, o teste
  // seguinte abriria na tela em que o anterior parou.
  window.location.hash = '';
  stubFetch();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the panel of sites', () => {
  it('lists each site with its fortnights', async () => {
    render(<App />);
    expect(await screen.findByText('Obra Rua Inventada')).toBeDefined();
    expect(screen.getByText('16/08/2026 a 31/08/2026')).toBeDefined();
    expect(screen.getByText('em apuração')).toBeDefined();
  });
});

describe('recording and checking, on the same screen', () => {
  const openBoard = async (): Promise<void> => {
    render(<App />);
    (await screen.findByText('16/08/2026 a 31/08/2026')).click();
    await screen.findByText(/hoje é 2026-08-26/);
  };

  it('shows every day of the period, recorded or not', async () => {
    await openBoard();
    expect(
      screen.getByLabelText('Alfa Fulano, 17/08/2026 — Trabalhou'),
    ).toBeDefined();
    expect(
      screen.getByLabelText(
        'Alfa Fulano, 18/08/2026 — Trabalhou (meia diária)',
      ),
    ).toBeDefined();
    expect(
      screen.getByLabelText('Alfa Fulano, 16/08/2026 — Falta'),
    ).toBeDefined();
  });

  it('refuses to record a day nobody could have looked at', async () => {
    // 27/08 is after today. The tally calls it pending, and the screen must
    // not offer to turn it into anything.
    await openBoard();
    const tomorrow = screen.getByLabelText(
      'Alfa Fulano, 27/08/2026 — Ninguém lançou ainda',
    );
    expect(tomorrow.hasAttribute('disabled')).toBe(true);
  });

  it('records a day with one click, and says what it recorded', async () => {
    await openBoard();
    screen.getByLabelText('Alfa Fulano, 16/08/2026 — Falta').click();

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.method).toBe('POST');
    expect(posted[0]?.body).toEqual({
      workerId: 'func-01',
      day: '2026-08-16',
      kind: 'WORKED',
      amount: 'FULL',
    });
  });

  it('turns a whole day into half a day on the next click', async () => {
    await openBoard();
    screen.getByLabelText('Alfa Fulano, 17/08/2026 — Trabalhou').click();

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.body).toMatchObject({ amount: 'HALF' });
  });

  it('undoes a sick note instead of leaving it stuck', async () => {
    await openBoard();
    screen.getByLabelText('Alfa Fulano, 19/08/2026 — Atestado').click();

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.method).toBe('DELETE');
    expect(posted[0]?.url).toContain('/lancamentos/func-01/2026-08-19');
  });
});

describe('a closed period', () => {
  it('records nothing and offers the receipt instead', async () => {
    stubFetch({
      period: { ...TALLY.period, status: 'CLOSED' },
    });
    render(<App />);
    (await screen.findByText('16/08/2026 a 31/08/2026')).click();

    expect(await screen.findByText(/Período fechado/)).toBeDefined();
    const cell = screen.getByLabelText('Alfa Fulano, 16/08/2026 — Falta');
    expect(cell.hasAttribute('disabled')).toBe(true);

    // O valor a receber é o caminho para o recibo, e sai do cálculo.
    expect(screen.getByTitle('Ver recibo').textContent).toBe('R$ 343,88');
  });
});

describe('when a rule is broken', () => {
  it('shows the sentence the domain wrote, not one of its own', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              erro: 'O período está fechado: não se lança em quinzena já apurada.',
            }),
            { status: 400 },
          ),
      ),
    );

    render(<App />);
    expect(
      await screen.findByText(
        'O período está fechado: não se lança em quinzena já apurada.',
      ),
    ).toBeDefined();
  });
});
