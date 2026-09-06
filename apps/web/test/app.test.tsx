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
  {
    day: '2026-08-16',
    formatted: '16/08/2026',
    status: 'ABSENT',
    halfDays: 0,
    weekend: false,
  },
  {
    day: '2026-08-17',
    formatted: '17/08/2026',
    status: 'WORKED',
    halfDays: 2,
    weekend: false,
  },
  {
    day: '2026-08-18',
    formatted: '18/08/2026',
    status: 'WORKED',
    halfDays: 1,
    weekend: false,
  },
  {
    day: '2026-08-19',
    formatted: '19/08/2026',
    status: 'SICK_NOTE',
    halfDays: 0,
    weekend: false,
  },
  {
    day: '2026-08-27',
    formatted: '27/08/2026',
    status: 'PENDING',
    halfDays: 0,
    weekend: false,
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
        conferred: true,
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
    conferred: true,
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
        weekendDays: 0,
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
      'Alfa Fulano, 27/08/2026 — Ninguém conferiu ainda',
    );
    expect(tomorrow.hasAttribute('disabled')).toBe(true);
  });

  it('records the exception with one click, starting from presence', async () => {
    // The present day is the default, so the first click on it is the one
    // that says something departed from the ordinary.
    await openBoard();
    screen.getByLabelText('Alfa Fulano, 17/08/2026 — Trabalhou').click();

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.method).toBe('POST');
    expect(posted[0]?.body).toEqual({
      workerId: 'func-01',
      day: '2026-08-17',
      kind: 'ABSENCE',
      amount: undefined,
    });
  });

  it('turns a falta into a sick note on the next click', async () => {
    await openBoard();
    screen.getByLabelText('Alfa Fulano, 16/08/2026 — Falta').click();

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.body).toMatchObject({ kind: 'SICK_NOTE' });
  });

  it('undoes half a day instead of leaving it stuck', async () => {
    // The last step of the cycle deletes the entry, and the day goes back to
    // being present by default — which is a state of its own, not a blank.
    await openBoard();
    screen
      .getByLabelText('Alfa Fulano, 18/08/2026 — Trabalhou (meia diária)')
      .click();

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.method).toBe('DELETE');
    expect(posted[0]?.url).toContain('/lancamentos/func-01/2026-08-18');
  });
});

describe('the checking, which is what the empty day waits for', () => {
  const openUnchecked = async (): Promise<void> => {
    stubFetch({ period: { ...TALLY.period, conferred: false } });
    render(<App />);
    (await screen.findByText('16/08/2026 a 31/08/2026')).click();
    await screen.findByText(/hoje é 2026-08-26/);
  };

  it('says plainly that no empty day means anything yet', async () => {
    await openUnchecked();
    expect(screen.getByText(/Ninguém conferiu esta obra ainda/)).toBeDefined();
  });

  it('offers checking, and not closing, while the site is unchecked', async () => {
    // Closing before checking would settle a grid nobody read — and under the
    // present-by-default rule that grid pays.
    await openUnchecked();
    expect(screen.getByText('Conferir obra')).toBeDefined();
    expect(screen.queryByText('Fechar período')).toBeNull();
  });

  it('checks the site with one click', async () => {
    await openUnchecked();
    screen.getByText('Conferir obra').click();

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.method).toBe('POST');
    expect(posted[0]?.url).toContain('/conferencia');
  });

  it('offers closing once the site has been checked', async () => {
    stubFetch();
    render(<App />);
    (await screen.findByText('16/08/2026 a 31/08/2026')).click();
    await screen.findByText(/hoje é 2026-08-26/);

    expect(screen.getByText('Fechar período')).toBeDefined();
    expect(screen.queryByText('Conferir obra')).toBeNull();
  });
});

describe('a closed period', () => {
  it('records nothing and offers the receipt instead', async () => {
    stubFetch({
      period: { ...TALLY.period, status: 'CLOSED', conferred: true },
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
