// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App } from '../src/App.js';

/**
 * The screen against a stubbed API.
 *
 * What is being checked here is not the domain — that is tested where it lives
 * — but that the screen shows what the tally decided and refuses what the tally
 * would refuse.
 */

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

const DAYS = [
  {
    day: '2026-08-16',
    formatted: '16/08/2026',
    status: 'ABSENT',
    halfDays: 0,
    weekend: false,
    waived: false,
    forfeits: false,
  },
  {
    day: '2026-08-17',
    formatted: '17/08/2026',
    status: 'WORKED',
    halfDays: 2,
    weekend: false,
    waived: false,
    forfeits: false,
  },
  {
    day: '2026-08-18',
    formatted: '18/08/2026',
    status: 'HALF_DAY',
    halfDays: 1,
    weekend: false,
    waived: false,
    forfeits: true,
  },
  {
    day: '2026-08-19',
    formatted: '19/08/2026',
    status: 'SICK_NOTE',
    halfDays: 0,
    weekend: false,
    waived: false,
    forfeits: false,
  },
  {
    day: '2026-08-27',
    formatted: '27/08/2026',
    status: 'PENDING',
    halfDays: 0,
    weekend: false,
    waived: false,
    forfeits: false,
  },
];

/** O mesmo fechamento, o mesmo intervalo, nas duas obras: é da empresa. */
const PERIOD = {
  id: 'quinzena-2',
  start: '2026-08-16',
  end: '2026-08-31',
  formatted: '16/08/2026 a 31/08/2026',
  status: 'OPEN',
};

const SITE_FIELDS = {
  location: 'Rua Inventada, 120',
  sheetType: 'SEMANAL',
  attendanceControl: 'ENCARREGADO_PERIODICO',
  footer: '',
  active: true,
  nicknames: ['a da esquina'],
};

const SITES = [
  {
    id: 'obra-1',
    name: 'Obra Rua Inventada',
    ...SITE_FIELDS,
    periods: [PERIOD],
  },
  {
    id: 'obra-2',
    name: 'Obra Travessa Fictícia',
    ...SITE_FIELDS,
    periods: [PERIOD],
  },
];

/** A agenda de agosto, como a API manda: um concluído e um por vir. */
const AGENDA = {
  month: '2026-08',
  today: '2026-08-26',
  reminders: [
    {
      id: 'lembrete-1',
      day: '2026-08-24',
      formatted: '24/08/2026',
      text: 'Levar as folhas assinadas.',
      done: true,
    },
    {
      id: 'lembrete-2',
      day: '2026-08-28',
      formatted: '28/08/2026',
      text: 'Reunião com o encarregado.',
      done: false,
    },
  ],
};

/** Duas linhas do histórico, a mais recente primeiro, como a API manda. */
/** A lista de pessoas da empresa: duas trabalhando e uma que saiu. */
const PEOPLE = [
  {
    id: 'func-01',
    siteId: 'obra-1',
    siteName: 'Obra Rua Inventada',
    name: 'Alfa Fulano',
    role: 'Pedreiro',
    bond: 'COM_CARTEIRA',
    notes: '',
    regime: 'PROPRIO',
    dailyWage: { cents: 16350, formatted: 'R$ 163,50' },
    allowance: { cents: 0, formatted: 'R$ 0,00' },
    nicknames: ['Alfinha'],
    employments: [{ siteId: 'obra-1', start: '2026-01-05', end: null }],
    employed: true,
    leftOn: null,
  },
  {
    id: 'func-02',
    siteId: 'obra-2',
    siteName: 'Obra Travessa Fictícia',
    name: 'Bravo Beltrano',
    role: 'Servente',
    bond: 'SEM_CARTEIRA',
    notes: '',
    regime: 'SEM_GRATIFICACAO',
    dailyWage: null,
    allowance: { cents: 0, formatted: 'R$ 0,00' },
    nicknames: [],
    employments: [{ siteId: 'obra-2', start: '2026-01-05', end: null }],
    employed: true,
    leftOn: null,
  },
  {
    id: 'func-03',
    siteId: 'obra-1',
    siteName: 'Obra Rua Inventada',
    name: 'Charlie Sicrano',
    role: 'Servente',
    bond: 'DIARISTA',
    notes: '',
    regime: 'PROPRIO',
    dailyWage: { cents: 12000, formatted: 'R$ 120,00' },
    allowance: { cents: 0, formatted: 'R$ 0,00' },
    nicknames: [],
    employments: [{ siteId: 'obra-1', start: '2026-01-05', end: '2026-08-20' }],
    employed: false,
    leftOn: '20/08/2026',
  },
];

/** O painel da empresa, como a API manda: tudo pronto. */
const DASHBOARD_DEFAULT = {
  period: {
    id: 'quinzena-2',
    title: '16 a 31 de agosto',
    dates: '16/08/2026 a 31/08/2026',
    status: 'OPEN',
  },
  alsoOpen: 0,
  today: '26/08/2026',
  workdays: 11,
  workdaysPassed: 8,
  workdaysLeft: 3,
  closableFrom: '31/08/2026',
  closableNow: false,
  people: 19,
  toReceive: { cents: 1676123, formatted: 'R$ 16.761,23' },
  advanceBalance: { cents: 56000, formatted: 'R$ 560,00' },
  attention: [
    {
      reason: 'GRATIFICACAO_PERDIDA',
      label: 'Gratificação perdida',
      count: 6,
      names: 'Charlie Fulano, Foxtrote Beltrano e mais 4',
    },
    {
      reason: 'ENTROU_NO_MEIO',
      label: 'Entrou no meio da quinzena',
      count: 1,
      names: 'Quilo Fulano',
    },
  ],
  // Só a primeira obra tem números: a segunda ficou sem ninguém.
  sites: [
    {
      siteId: 'obra-1',
      people: 7,
      absentDays: 2,
      sickNoteDays: 1,
      toReceive: { cents: 620440, formatted: 'R$ 6.204,40' },
      daily: [
        {
          day: '2026-08-22',
          formatted: '22/08',
          workedDays: '0',
          halfDays: 0,
          weekend: true,
          pending: false,
          today: false,
        },
        {
          day: '2026-08-26',
          formatted: '26/08',
          workedDays: '6,5',
          halfDays: 13,
          weekend: false,
          pending: false,
          today: true,
        },
        {
          day: '2026-08-27',
          formatted: '27/08',
          workedDays: '0',
          halfDays: 0,
          weekend: false,
          pending: true,
          today: false,
        },
      ],
    },
    {
      siteId: 'obra-2',
      people: 0,
      absentDays: 0,
      sickNoteDays: 0,
      toReceive: { cents: 0, formatted: 'R$ 0,00' },
      daily: [],
    },
  ],
};
let dashboard: Record<string, unknown> = DASHBOARD_DEFAULT;

/** As últimas alterações da obra, como a API as manda: a frase pronta. */
const SITE_CHANGES_DEFAULT = [
  {
    id: 7,
    at: '2026-08-26T12:14:00.000Z',
    text: 'Lançou um dia — Alfa Fulano, 25/08, falta',
  },
  {
    id: 6,
    at: '2026-08-25T20:02:00.000Z',
    text: 'Escreveu a observação da quinzena — Alfa Fulano',
  },
];
let siteChanges: readonly unknown[] = SITE_CHANGES_DEFAULT;

const HISTORY = [
  {
    id: 2,
    at: '2026-08-26T14:05:00.000Z',
    label: 'Fechou a quinzena',
    details: ['fechamento: quinzena-1'],
  },
  {
    id: 1,
    at: '2026-08-26T13:00:00.000Z',
    label: 'Lançou um dia',
    details: ['fechamento: quinzena-2', 'dia: 21/08/2026', 'tipo: atestado'],
  },
];

/** As coletas do encarregado de uma obra: uma conferida, uma pendente. */
const CHECKPOINTS = [
  {
    id: 'checkpoint-2',
    collectedOn: '2026-08-27',
    collectedOnFormatted: '27/08/2026',
    kind: 'QUINTA_SEGUNDA_SEMANA',
    covers: '21/08/2026 a 27/08/2026',
    reportedBy: 'Encarregado',
    receivedBy: 'Escritório',
    summary: 'Uma falta na segunda.',
    notes: 'Confirmar o atestado.',
    status: 'PENDENTE',
  },
  {
    id: 'checkpoint-1',
    collectedOn: '2026-08-20',
    collectedOnFormatted: '20/08/2026',
    kind: 'QUINTA_PRIMEIRA_SEMANA',
    covers: '16/08/2026 a 20/08/2026',
    reportedBy: 'Encarregado',
    receivedBy: 'Escritório',
    summary: 'Semana sem falta.',
    notes: '',
    status: 'CONFERIDO',
  },
];

/** Onde a Alfa esteve: o vínculo, e dois dias emprestada à outra obra. */
const WHEREABOUTS = {
  worker: { id: 'func-01', name: 'Alfa Fulano', siteId: 'obra-1' },
  leaves: [
    {
      id: 'situacao-1',
      kind: 'SUMIDO',
      start: '2026-08-24',
      end: null,
      formatted: 'desde 24/08/2026, em aberto',
      note: 'Não aparece desde segunda.',
    },
  ],
  whereabouts: [
    {
      kind: 'VINCULO',
      site: 'Obra Rua Inventada',
      start: '2026-01-05',
      end: null,
      formatted: '05/01/2026 a hoje',
    },
    {
      kind: 'TEMPORARIA',
      id: 'movimentacao-1',
      from: 'Obra Rua Inventada',
      site: 'Obra Travessa Fictícia',
      start: '2026-08-10',
      end: '2026-08-11',
      formatted: '10/08/2026 a 11/08/2026',
      reason: 'Reforço na concretagem.',
      reportedBy: 'Encarregado',
      source: 'ENCARREGADO',
    },
  ],
};

/** O que a busca acha para "alf": a pessoa, pelo apelido. */
const FOUND = [
  {
    kind: 'WORKER',
    id: 'func-01',
    name: 'Alfa Fulano',
    matchedBy: 'Alfinha',
    siteId: 'obra-1',
  },
];

/** A lista inteira da empresa: a quinzena em uso e uma arquivada. */
const COMPANY_PERIODS = [
  { ...PERIOD, archivedOn: null },
  {
    id: 'quinzena-0',
    start: '2026-07-16',
    end: '2026-07-31',
    formatted: '16/07/2026 a 31/07/2026',
    status: 'CLOSED',
    archivedOn: '2026-08-20',
  },
];

const TALLY = {
  period: {
    id: 'quinzena-2',
    site: 'Obra Rua Inventada',
    siteId: 'obra-1',
    start: '2026-08-16',
    end: '2026-08-31',
    status: 'OPEN',
    archivedOn: null,
  },
  today: '2026-08-26',
  workers: [
    {
      id: 'func-01',
      name: 'Alfa Fulano',
      note: 'Empréstimo em folha.',
      tally: {
        days: DAYS,
        workedDays: '1,5',
        sickNoteDays: 1,
        fullWorkedDays: 1,
        absentDays: 1,
        partialDays: 1,
        waivedDays: 0,
        forfeitingDays: 2,
        pendingDays: 1,
        weekendDays: 0,
      },
    },
  ],
};

const CALCULATION = {
  period: { id: 'quinzena-2', site: 'Obra Rua Inventada', provisional: true },
  workers: [
    {
      id: 'func-01',
      name: 'Alfa Fulano',
      regime: 'PROPRIO',
      dailyWage: { cents: 13755, formatted: 'R$ 137,55' },
      breakdown: {
        outOfCalculation: false,
        workedDays: '1,5',
        paidDays: '2,5',
        sickNoteDays: 1,
        wages: { cents: 34388, formatted: 'R$ 343,88' },
        bonus: { cents: 0, formatted: 'R$ 0,00' },
        // Uma falta e uma meia diária: a gratificação da quinzena se foi.
        bonusForfeited: true,
        allowance: { cents: 0, formatted: 'R$ 0,00' },
        gross: { cents: 34388, formatted: 'R$ 343,88' },
        advance: { cents: 0, formatted: 'R$ 0,00' },
        advanceBalance: { cents: 0, formatted: 'R$ 0,00' },
        toReceive: { cents: 34388, formatted: 'R$ 343,88' },
      },
      explanation: {
        wages: '2,5 × R$ 137,55 — 1,5 trabalhadas + 1 de atestado',
        rounding:
          'A conta dá R$ 343,875. Meio centavo arredonda para cima — ADR 0002.',
        bonus: 'Perdida — falta em dom, 16/08',
        bonusLost: true,
      },
    },
  ],
};

const ADVANCES = [
  {
    id: 'adiantamento-1',
    workerId: 'func-01',
    worker: 'Alfa Fulano',
    total: { cents: 60000, formatted: 'R$ 600,00' },
    before: { cents: 30000, formatted: 'R$ 300,00' },
    now: { cents: 0, formatted: 'R$ 0,00' },
    balance: { cents: 30000, formatted: 'R$ 300,00' },
  },
];

const REGISTRATION = [
  {
    id: 'func-01',
    name: 'Alfa Fulano',
    role: 'Pedreiro',
    bond: 'COM_CARTEIRA',
    notes: '',
    nicknames: ['Alfinha'],
    employments: [{ siteId: 'obra-1', start: '2026-01-05', end: null }],
    regime: 'PROPRIO',
    dailyWage: { cents: 16350, formatted: 'R$ 163,50' },
    allowance: { cents: 0, formatted: 'R$ 0,00' },
  },
  {
    id: 'func-02',
    name: 'Delta Beltrano',
    role: 'Servente',
    bond: 'TERCEIRIZADO',
    notes: '',
    nicknames: [],
    employments: [
      { siteId: 'obra-1', start: '2026-01-05', end: '2026-03-10' },
      { siteId: 'obra-1', start: '2026-04-01', end: '2026-08-07' },
    ],
    regime: 'FORA_DO_CALCULO',
    dailyWage: null,
    allowance: { cents: 5400, formatted: 'R$ 54,00' },
  },
];

const posted: Array<{ url: string; method: string; body: unknown }> = [];

/**
 * Os números da obra, como a API os manda — prontos. Um teste que precisa de
 * outro estado troca aqui, e o `beforeEach` devolve o padrão.
 */
const SUMMARY_DEFAULT = {
  dates: '16/08/2026 a 31/08/2026',
  today: '26/08/2026',
  people: 3,
  calculated: 2,
  outOfCalculation: 1,
  missingWage: 0,
  paidElsewhere: 0,
  workedDays: '17,5',
  sickNoteDays: 1,
  absentDays: 2,
  waivedDays: 1,
  partialDays: 1,
  bonusForfeited: 1,
  toReceive: { cents: 123456, formatted: 'R$ 1.234,56' },
  advance: { cents: 0, formatted: 'R$ 0,00' },
  workdaysLeft: 3,
  closableFrom: '31/08/2026',
  closableNow: false,
  attention: [
    {
      workerName: 'Alfa Fulano',
      text: 'Gratificação perdida — falta em 18/08',
      bonusLost: true,
    },
    {
      workerName: 'Bravo Beltrano',
      text: 'Fora do cálculo',
      bonusLost: false,
    },
  ],
};
let summary: Record<string, unknown> = SUMMARY_DEFAULT;

/**
 * O que o painel inteiro lê, e que todo stub atende igual: a agenda, a lista de
 * fechamentos e o histórico. Sem isto, cada stub precisaria saber de cada
 * pedaço novo da tela inicial.
 */
function shared(url: string): Response | undefined {
  const body =
    url === '/api/painel'
      ? dashboard
      : url === '/api/funcionarios'
        ? PEOPLE
        : url.startsWith('/api/lembretes')
          ? AGENDA
          : url === '/api/periodos'
            ? COMPANY_PERIODS
            : /^\/api\/periodos\/[^/]+\/obras\/[^/]+\/historico/.test(url)
              ? siteChanges
              : url.startsWith('/api/historico')
                ? HISTORY
                : url.startsWith('/api/busca')
                  ? FOUND
                  : /\/onde-esteve(\?|$)/.test(url)
                    ? WHEREABOUTS
                    : url.endsWith('/checkpoints')
                      ? CHECKPOINTS
                      : url.endsWith('/resumo')
                        ? summary
                        : undefined;
  return body === undefined ? undefined : new Response(JSON.stringify(body));
}

function stubFetch(overrides: Record<string, unknown> = {}): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'GET') {
        const common = shared(url);
        if (common !== undefined) return common;
      }
      const method = init?.method ?? 'GET';
      if (method !== 'GET') {
        posted.push({
          url,
          method,
          body: init?.body === undefined ? undefined : jsonSent(init.body),
        });
        return new Response(JSON.stringify({ ok: true }), { status: 201 });
      }

      const body =
        url === '/api/obras'
          ? SITES
          : url.endsWith('/apuracao')
            ? { ...TALLY, ...overrides }
            : url === '/api/obras/obra-1'
              ? { ...SITES[0], periods: undefined }
              : url.endsWith('/calculo')
                ? CALCULATION
                : url.endsWith('/adiantamentos')
                  ? ADVANCES
                  : url.endsWith('/funcionarios')
                    ? REGISTRATION
                    : {};
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
}

beforeEach(() => {
  summary = SUMMARY_DEFAULT;
  siteChanges = SITE_CHANGES_DEFAULT;
  dashboard = DASHBOARD_DEFAULT;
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
  it('lists each site with the company fortnights', async () => {
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: /Obra Rua Inventada/ }),
    ).toBeDefined();
    expect(
      screen.getByRole('heading', { name: /Obra Travessa Fictícia/ }),
    ).toBeDefined();
    // O mesmo intervalo aparece nas duas obras: as datas são da empresa.
    expect(screen.getAllByText('16/08/2026 a 31/08/2026')).toHaveLength(2);
  });

  it('oferece os papéis do mês da quinzena mais recente, da empresa ou de uma obra', async () => {
    render(<App />);
    const cesta = await screen.findByRole('link', { name: 'Cesta básica' });
    const mensal = screen.getByRole('link', { name: 'Fechamento mensal' });
    expect(cesta.getAttribute('href')).toBe(
      '/api/cesta-basica.pdf?mes=2026-08',
    );
    expect(mensal.getAttribute('href')).toBe(
      '/api/fechamento-mensal.pdf?mes=2026-08',
    );

    // A obra escolhida vale para os dois.
    fireEvent.change(screen.getByLabelText('Obra do mês'), {
      target: { value: 'obra-1' },
    });
    expect(cesta.getAttribute('href')).toBe(
      '/api/cesta-basica.pdf?mes=2026-08&obra=obra-1',
    );
    expect(mensal.getAttribute('href')).toBe(
      '/api/fechamento-mensal.pdf?mes=2026-08&obra=obra-1',
    );
  });

  it('opens the address with both keys, because neither alone is a screen', async () => {
    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();

    await waitFor(() => {
      expect(window.location.hash).toBe('#/periodo/quinzena-2/obra/obra-1');
    });
  });
});

describe('o cadastro de obra', () => {
  const stubSites = (sites: readonly unknown[]): void => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if ((init?.method ?? 'GET') === 'GET') {
          const common = shared(url);
          if (common !== undefined) return common;
        }
        const method = init?.method ?? 'GET';
        if (method !== 'GET') {
          posted.push({
            url,
            method,
            body: init?.body === undefined ? undefined : jsonSent(init.body),
          });
          return new Response(JSON.stringify({ ok: true }), { status: 201 });
        }
        return new Response(JSON.stringify(url === '/api/obras' ? sites : []));
      }),
    );
  };

  it('oferece cadastrar a primeira obra num banco vazio', async () => {
    // O banco real começa sem obra nenhuma: sem o formulário à vista, não
    // haveria como cadastrar a primeira.
    stubSites([]);
    render(<App />);
    expect(await screen.findByText('Nenhuma obra cadastrada.')).toBeDefined();

    const form = screen.getByRole('form', { name: 'Nova obra' });
    fireEvent.change(form.querySelectorAll('input')[0] as HTMLInputElement, {
      target: { value: 'Obra Rua Inventada' },
    });
    fireEvent.change(form.querySelectorAll('input')[1] as HTMLInputElement, {
      target: { value: 'Rua Inventada, 120' },
    });
    fireEvent.change(form.querySelectorAll('select')[0] as HTMLSelectElement, {
      target: { value: 'DIARIA' },
    });
    fireEvent.click(screen.getByText('Cadastrar obra'));

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.url).toBe('/api/obras');
    expect(posted[0]?.body).toEqual({
      name: 'Obra Rua Inventada',
      location: 'Rua Inventada, 120',
      sheetType: 'DIARIA',
      attendanceControl: 'ENCARREGADO_PERIODICO',
      footer: '',
    });
  });

  it('oferece a folha que cada obra usa, na data escolhida', async () => {
    // O tipo de folha é do canteiro: a semanal não aparece na obra que assina
    // por dia, e a obra sem folha não oferece nenhuma.
    stubSites([
      SITES[0],
      { ...SITES[1], sheetType: 'DIARIA' },
      {
        ...SITES[1],
        id: 'obra-3',
        name: 'Obra Avenida do Exemplo',
        sheetType: 'NENHUMA',
      },
    ]);
    render(<App />);
    await screen.findByRole('heading', { name: /Obra Rua Inventada/ });

    fireEvent.change(screen.getByLabelText(/Folhas de ponto da semana de/), {
      target: { value: '2026-08-24' },
    });

    const href = (label: string) =>
      (screen.getByText(label) as HTMLAnchorElement).getAttribute('href');
    expect(href('folha da semana')).toBe(
      '/api/obras/obra-1/folha-semanal.pdf?semana=2026-08-24',
    );
    expect(href('folha do dia')).toBe(
      '/api/obras/obra-2/folha-diaria.pdf?dia=2026-08-24',
    );
    expect(href('semana inteira')).toBe(
      '/api/obras/obra-2/folhas-da-semana.pdf?semana=2026-08-24',
    );
    expect(href('todas as semanais')).toBe(
      '/api/folhas-semanais.pdf?semana=2026-08-24',
    );
    // A obra sem folha não oferece link nenhum: são três obras e três links de
    // obra, todos das outras duas.
    expect(screen.getAllByText(/^folha/)).toHaveLength(2);
  });

  it('separa as obras inativas, sem os fechamentos delas no caminho', async () => {
    stubSites([SITES[0], { ...SITES[1], active: false }]);
    render(<App />);
    await screen.findByRole('heading', { name: /Obra Rua Inventada/ });

    const inativas = screen.getByRole('region', { name: 'Obras inativas' });
    expect(inativas.textContent).toContain('Obra Travessa Fictícia');
    // Só a obra ativa mostra a quinzena.
    expect(screen.getAllByText('16/08/2026 a 31/08/2026')).toHaveLength(1);
  });

  it('edita os dados da obra na tela de cadastro, e desativa por lá', async () => {
    window.location.hash = '#/obra/obra-1/cadastro';
    render(<App />);
    expect(await screen.findByText('Dados da obra')).toBeDefined();

    const form = screen.getByText('Salvar obra').closest('form');
    fireEvent.change(form?.querySelectorAll('input')[1] as HTMLInputElement, {
      target: { value: 'Rua Inventada, 200' },
    });
    fireEvent.click(screen.getByText('Salvar obra'));
    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]).toMatchObject({
      url: '/api/obras/obra-1',
      method: 'PATCH',
      body: { name: 'Obra Rua Inventada', location: 'Rua Inventada, 200' },
    });

    fireEvent.click(await screen.findByText('Desativar obra'));
    await waitFor(() => {
      expect(posted).toHaveLength(2);
    });
    expect(posted[1]?.url).toBe('/api/obras/obra-1/desativacao');
  });

  it('troca os apelidos da obra junto com os dados dela', async () => {
    window.location.hash = '#/obra/obra-1/cadastro';
    render(<App />);
    fireEvent.change(await screen.findByLabelText('Apelidos'), {
      target: { value: 'a da esquina, a grande' },
    });
    fireEvent.click(screen.getByText('Salvar obra'));
    await waitFor(() => {
      expect(posted).toHaveLength(2);
    });
    expect(posted[1]).toMatchObject({
      url: '/api/obras/obra-1/apelidos',
      method: 'PUT',
      body: { nicknames: ['a da esquina', 'a grande'] },
    });
  });
});

describe('criar e abrir um fechamento', () => {
  it('cria com as datas escolhidas, que são dois campos e não um mês', async () => {
    // O período é do operador, não do calendário: uma quinzena pode começar
    // em agosto e terminar em setembro.
    render(<App />);
    await screen.findByRole('heading', { name: /Obra Rua Inventada/ });

    // Criar um fechamento é de duas vezes por mês: fica atrás de um botão.
    expect(screen.queryByLabelText('De')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '+ Novo fechamento' }));
    const de = screen.getByLabelText('De') as HTMLInputElement;
    const ate = screen.getByLabelText('até') as HTMLInputElement;
    fireEvent.change(de, { target: { value: '2026-08-31' } });
    fireEvent.change(ate, { target: { value: '2026-09-11' } });
    fireEvent.click(screen.getByText('Criar fechamento'));

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.url).toBe('/api/periodos');
    expect(posted[0]?.body).toEqual({
      start: '2026-08-31',
      end: '2026-09-11',
    });
  });

  it('oferece abrir o que ainda não foi aberto, e só isso', async () => {
    stubFetch();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if ((init?.method ?? 'GET') === 'GET') {
          const common = shared(url);
          if (common !== undefined) return common;
        }
        const method = init?.method ?? 'GET';
        if (method !== 'GET') {
          posted.push({ url, method, body: undefined });
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
        if (url === '/api/obras')
          return new Response(
            JSON.stringify([
              {
                id: 'obra-1',
                name: 'Obra Rua Inventada',
                ...SITE_FIELDS,
                periods: [{ ...PERIOD, status: 'NOT_OPENED' }],
              },
            ]),
          );
        return new Response(JSON.stringify({}));
      }),
    );

    render(<App />);
    expect(await screen.findByText('não aberta')).toBeDefined();

    screen.getByText('Abrir').click();
    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.url).toContain('/abertura');
  });
});

describe('recording, on the screen where the fortnight is lived', () => {
  const openBoard = async (): Promise<void> => {
    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();
    await screen.findByText(/Hoje é 26\/08\/2026/);
  };

  it('abona o dia da obra inteira num gesto, depois de avisar', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    await openBoard();

    const abonar = screen.getByRole('button', {
      name: 'Abonar 17/08/2026 para toda a obra',
    });
    abonar.click();
    expect(String(confirm.mock.calls[0])).toMatch(/fica com falta abonada/);
    expect(posted).toHaveLength(0);

    confirm.mockReturnValue(true);
    abonar.click();
    await waitFor(() => {
      expect(posted[0]).toMatchObject({
        url: '/api/periodos/quinzena-2/obras/obra-1/abono-do-dia',
        method: 'POST',
        body: { day: '2026-08-17' },
      });
    });
    // Sem nenhum dia abonado na coluna, não há o que desfazer.
    expect(
      screen.queryByRole('button', { name: 'Desfazer o abono de 17/08/2026' }),
    ).toBeNull();
  });

  it('desfaz o abono do dia do mesmo jeito', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    stubFetch({
      workers: TALLY.workers.map((worker) => ({
        ...worker,
        tally: {
          ...worker.tally,
          days: worker.tally.days.map((day) =>
            day.day === '2026-08-16' ? { ...day, waived: true } : day,
          ),
        },
      })),
    });
    await openBoard();

    screen
      .getByRole('button', { name: 'Desfazer o abono de 16/08/2026' })
      .click();
    await waitFor(() => {
      expect(posted[0]).toMatchObject({
        url: '/api/periodos/quinzena-2/obras/obra-1/abono-do-dia/2026-08-16',
        method: 'DELETE',
      });
    });
  });

  it('shows every day of the period, recorded or not', async () => {
    await openBoard();
    expect(
      screen.getByLabelText('Alfa Fulano, 17/08/2026 — Trabalhou'),
    ).toBeDefined();
    expect(
      screen.getByLabelText(
        'Alfa Fulano, 18/08/2026 — Meia diária (zera a gratificação da quinzena)',
      ),
    ).toBeDefined();
    expect(
      screen.getByLabelText('Alfa Fulano, 16/08/2026 — Falta'),
    ).toBeDefined();
  });

  it('refuses to record a day that has not come', async () => {
    // 27/08 is after today. The tally calls it pending, and the screen must
    // not offer to turn it into anything — nem pelo clique, nem pela letra.
    await openBoard();
    const tomorrow = screen.getByLabelText(
      'Alfa Fulano, 27/08/2026 — Ainda não chegou',
    );
    // Continua lendo-se e no caminho das setas: por isso aria, e não disabled.
    expect(tomorrow.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(tomorrow);
    fireEvent.keyDown(tomorrow, { key: 'f' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(posted).toHaveLength(0);
  });

  /** O menu de um dia, depois do clique. */
  const menuOf = () => screen.getByRole('menu');

  it('um clique abre o menu do dia, com o que o dia já é marcado', async () => {
    await openBoard();
    fireEvent.click(
      screen.getByLabelText('Alfa Fulano, 17/08/2026 — Trabalhou'),
    );

    const menu = await screen.findByRole('menu', {
      name: 'Lançar Alfa Fulano, segunda, 17/08',
    });
    expect(
      within(menu)
        .getByRole('menuitemradio', { name: 'Presente' })
        .getAttribute('aria-checked'),
    ).toBe('true');
    // Abrir não lança nada.
    expect(posted).toHaveLength(0);

    fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'Falta' }));
    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.body).toEqual({
      workerId: 'func-01',
      day: '2026-08-17',
      kind: 'ABSENCE',
      waived: undefined,
    });
  });

  it('a letra lança direto, sem abrir menu nenhum', async () => {
    await openBoard();
    fireEvent.keyDown(
      screen.getByLabelText('Alfa Fulano, 17/08/2026 — Trabalhou'),
      { key: 'a' },
    );

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(posted[0]?.body).toMatchObject({ kind: 'SICK_NOTE' });
  });

  it('presente desfaz a falta: só a exceção se grava', async () => {
    await openBoard();
    fireEvent.keyDown(
      screen.getByLabelText('Alfa Fulano, 16/08/2026 — Falta'),
      {
        key: 'P',
      },
    );

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]).toMatchObject({
      method: 'DELETE',
      url: '/api/periodos/quinzena-2/obras/obra-1/lancamentos/func-01/2026-08-16',
    });
  });

  it('o menu diz o que a falta custa antes de ela ser escolhida', async () => {
    await openBoard();
    fireEvent.click(
      screen.getByLabelText('Alfa Fulano, 17/08/2026 — Trabalhou'),
    );
    await screen.findByRole('menu');

    // Da opção marcada (presente), uma seta para baixo chega à falta.
    fireEvent.keyDown(menuOf(), { key: 'ArrowDown' });
    expect(screen.getByRole('note').textContent).toBe(
      'Esta falta zera a gratificação da quinzena inteira. Abonada, não.',
    );
    expect(posted).toHaveLength(0);
  });

  it('Esc fecha o menu sem lançar, e o foco volta ao dia', async () => {
    await openBoard();
    const cell = screen.getByLabelText('Alfa Fulano, 17/08/2026 — Trabalhou');
    fireEvent.click(cell);
    await screen.findByRole('menu');

    fireEvent.keyDown(menuOf(), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(posted).toHaveLength(0);
    expect(document.activeElement).toBe(cell);
  });

  it('as setas andam pela grade, e só o dia em foco entra no Tab', async () => {
    await openBoard();
    const start = screen.getByLabelText('Alfa Fulano, 17/08/2026 — Trabalhou');
    start.focus();

    fireEvent.keyDown(start, { key: 'ArrowRight' });
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(
      /^Alfa Fulano, 18\/08\/2026/,
    );
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(start);
    expect(start.getAttribute('tabindex')).toBe('0');
    expect(
      document.querySelectorAll('td.dia button[tabindex="0"]'),
    ).toHaveLength(1);
  });

  /** O que o leitor de tela lê ao entrar na grade: cada id, na ordem. */
  const descriptionOfGrid = (): string =>
    (
      document
        .querySelector('table[aria-describedby]')
        ?.getAttribute('aria-describedby') ?? ''
    )
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join('\n');

  it('a ajuda descreve a grade, e diz como se usa pelo teclado', async () => {
    await openBoard();
    expect(descriptionOfGrid()).toMatch(/use as letras direto/);
    expect(descriptionOfGrid()).toMatch(/Esc o fecha/);
    expect(descriptionOfGrid()).toMatch(
      /Dia útil sem lançamento vale presença/,
    );
  });

  it('a legenda diz o que é cada símbolo que a grade mostra', async () => {
    // Um símbolo na grade sem explicação na legenda é um símbolo que só quem
    // escreveu o sistema entende.
    await openBoard();
    const legend = screen.getByRole('list', { name: 'Legenda da grade' });
    // A aparência inteira, e não só o caractere: o dia em outra obra tem o
    // mesmo "●" da presença, apagado — e comparar caracteres o deixou de fora
    // da primeira versão da legenda.
    const look = (cell: Element, mark: string): string =>
      [
        mark,
        cell.classList.contains('dia-abonado') ? 'abonado' : '',
        cell.classList.contains('dia-em-outra-obra') ? 'em outra obra' : '',
      ].join(' ');
    const explained = new Set(
      [...legend.querySelectorAll('.dia')].map((each) =>
        look(each, each.textContent ?? ''),
      ),
    );
    const shown = new Set(
      [...document.querySelectorAll('td.dia')]
        .map((each) => look(each, each.textContent ?? ''))
        .filter((each) => !each.startsWith(' ')),
    );

    expect(shown.size).toBeGreaterThan(0);
    for (const mark of shown) expect(explained, mark).toContain(mark);
    // E quem usa leitor de tela a ouve ao entrar na grade.
    expect(descriptionOfGrid()).toMatch(/Falta abonada/);
  });

  it('B abona a falta, e N abona a meia diária', async () => {
    // O gesto de quem lança um feriado: uma letra, sem passar pela falta.
    await openBoard();
    fireEvent.keyDown(
      screen.getByLabelText('Alfa Fulano, 16/08/2026 — Falta'),
      {
        key: 'b',
      },
    );
    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.body).toMatchObject({ kind: 'ABSENCE', waived: true });

    fireEvent.keyDown(
      await screen.findByLabelText(
        'Alfa Fulano, 18/08/2026 — Meia diária (zera a gratificação da quinzena)',
      ),
      { key: 'n' },
    );
    await waitFor(() => {
      expect(posted).toHaveLength(2);
    });
    expect(posted[1]?.body).toMatchObject({ kind: 'HALF_DAY', waived: true });
  });
});

describe('a observação do período', () => {
  const openBoard = async (): Promise<void> => {
    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();
    await screen.findByText(/Hoje é 26\/08\/2026/);
  };

  it('mostra o recado da quinzena e grava ao sair do campo', async () => {
    await openBoard();
    const campo = screen.getByLabelText(
      'Observação de Alfa Fulano',
    ) as HTMLInputElement;
    expect(campo.value).toBe('Empréstimo em folha.');

    fireEvent.change(campo, { target: { value: 'Acordo até o fim do mês.' } });
    fireEvent.blur(campo);

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]).toMatchObject({
      method: 'PUT',
      url: '/api/periodos/quinzena-2/funcionarios/func-01/observacao',
      body: { text: 'Acordo até o fim do mês.' },
    });
  });

  it('não grava quando o texto não mudou', async () => {
    // Sair do campo sem ter mexido não é escrever: um pedido por clique seria
    // um pedido por clique.
    await openBoard();
    fireEvent.blur(screen.getByLabelText('Observação de Alfa Fulano'));
    expect(posted).toHaveLength(0);
  });

  it('não deixa mexer na quinzena fechada', async () => {
    stubFetch({ period: { ...TALLY.period, status: 'CLOSED' } });
    await openBoard();
    expect(
      screen
        .getByLabelText('Observação de Alfa Fulano')
        .hasAttribute('disabled'),
    ).toBe(true);
  });
});

describe('o topo da apuração', () => {
  const openBoard = async (): Promise<void> => {
    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();
    await screen.findByText(/Hoje é 26\/08\/2026/);
  };

  it('mostra os números da obra como a API os manda, sem somar nada', async () => {
    await openBoard();
    const numbers = screen.getByLabelText('Os números da obra');
    const text = numbers?.textContent ?? '';
    expect(text).toContain('Pessoas3');
    expect(text).toContain('2 no cálculo · 1 fora');
    expect(text).toContain('Diárias apuradas17,5');
    expect(text).toContain('e 1 atestado');
    expect(text).toContain('Faltas2');
    expect(text).toContain('1 abonada · 1 meia diária');
    expect(text).toContain('Gratificação perdida1');
    expect(text).toContain('A receber (prévia)R$ 1.234,56');
    expect(text).toContain('sem adiantamento cobrado');
  });

  it('diz de onde se veio, e em que pé a quinzena está', async () => {
    await openBoard();
    expect(
      screen.getByRole('navigation', { name: 'Caminho' }).textContent,
    ).toBe('Obras / Obra Rua Inventada / 16/08/2026 a 31/08/2026');
    // "Obras" leva à tela de obras, e não ao painel.
    expect(
      within(screen.getByRole('navigation', { name: 'Caminho' }))
        .getByRole('link', { name: 'Obras' })
        .getAttribute('href'),
    ).toBe('#/obras');
    expect(screen.getByText('Em apuração · valores são prévia')).toBeDefined();
  });
});

describe('o painel da empresa', () => {
  it('mostra a quinzena da empresa com os números prontos da API', async () => {
    render(<App />);
    const fortnight = await screen.findByRole('region', {
      name: '16 a 31 de agosto',
    });
    expect(fortnight.textContent).toContain(
      'Hoje é 26/08/2026 · 8 de 11 dias úteis passados · 3 dias úteis até poder fechar',
    );
    const bar = within(fortnight).getByRole('progressbar', {
      name: 'Dias úteis passados da quinzena',
    });
    expect([bar.getAttribute('value'), bar.getAttribute('max')]).toEqual([
      '8',
      '11',
    ]);
    expect(
      [...fortnight.querySelectorAll('dl div')].map((each) => each.textContent),
    ).toEqual([
      'A receber (prévia)R$ 16.761,23',
      'Pessoas nas obras19',
      'Adiantamentos em abertoR$ 560,00',
    ]);
    expect(
      within(fortnight)
        .getByRole('link', { name: 'Relatório de fechamento' })
        .getAttribute('href'),
    ).toBe('/api/periodos/quinzena-2/relatorio-fechamento.pdf');
  });

  it('diz o que pede atenção antes de fechar, por motivo', async () => {
    render(<App />);
    const attention = await screen.findByRole('region', {
      name: 'Atenção antes de fechar',
    });
    expect(
      within(attention)
        .getAllByRole('listitem')
        .map((each) => each.textContent),
    ).toEqual([
      'Gratificação perdidaCharlie Fulano, Foxtrote Beltrano e mais 46',
      'Entrou no meio da quinzenaQuilo Fulano1',
    ]);
  });

  it('só fecha a quinzena quando ela libera, e fecha a da empresa', async () => {
    render(<App />);
    const waiting = (await screen.findByRole('button', {
      name: 'Fechar quinzena · libera em 31/08/2026',
    })) as HTMLButtonElement;
    expect(waiting.disabled).toBe(true);
    cleanup();

    dashboard = { ...DASHBOARD_DEFAULT, closableNow: true, workdaysLeft: 0 };
    render(<App />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Fechar quinzena' }),
    );
    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]).toMatchObject({
      url: '/api/periodos/quinzena-2/fechamento',
      method: 'POST',
    });
  });

  it('cada obra ativa é um cartão, com os números dela na quinzena', async () => {
    render(<App />);
    const card = await screen.findByRole('article', {
      name: 'Obra Rua Inventada',
    });
    expect(
      [...card.querySelectorAll('dl div')].map((each) => each.textContent),
    ).toEqual([
      'Pessoas7',
      'Faltas · atestados2 · 1',
      'A receber (prévia)R$ 6.204,40',
    ]);
    // Uma barra por dia, e cada uma diz o número — não só a altura.
    const bars = within(
      within(card).getByRole('list', { name: 'Presença dia a dia' }),
    ).getAllByRole('listitem');
    expect(bars.map((each) => each.getAttribute('aria-label'))).toEqual([
      '22/08: 0 diárias',
      '26/08: 6,5 diárias, hoje',
      '27/08: ainda não chegou',
    ]);
    expect(bars[1]?.getAttribute('aria-current')).toBe('date');

    // A obra sem ninguém na quinzena diz isso, e não mostra zeros.
    const empty = screen.getByRole('article', {
      name: 'Obra Travessa Fictícia',
    });
    expect(empty.textContent).toContain('Ninguém nesta obra na quinzena.');
    expect(empty.querySelector('dl')).toBeNull();
  });

  it('Apurar abre a quinzena em apuração daquela obra', async () => {
    render(<App />);
    const card = await screen.findByRole('article', {
      name: 'Obra Travessa Fictícia',
    });
    fireEvent.click(within(card).getByRole('button', { name: 'Apurar' }));
    await waitFor(() => {
      expect(window.location.hash).toBe('#/periodo/quinzena-2/obra/obra-2');
    });
  });

  it('sem quinzena aberta, diz isso', async () => {
    dashboard = { period: null };
    render(<App />);
    expect(
      await screen.findByText(/Nenhuma quinzena em apuração/),
    ).toBeDefined();
  });
});

describe('a coluna lateral da apuração', () => {
  const openBoard = async (): Promise<void> => {
    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();
    await screen.findByText(/Hoje é 26\/08\/2026/);
  };

  it('diz quem pede atenção, com a frase que a API monta', async () => {
    await openBoard();
    const column = screen.getByRole('complementary', {
      name: 'Coluna da obra',
    });
    const card = within(column).getByRole('region', {
      name: 'Atenção nesta obra',
    });
    const items = within(card).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Alfa FulanoGratificação perdida — falta em 18/08',
      'Bravo BeltranoFora do cálculo',
    ]);
    // Quem perdeu a gratificação vem marcado: é o que custa dinheiro.
    expect(items.map((item) => item.className)).toEqual(['perdeu', '']);
  });

  it('mostra as últimas alterações da obra, com a hora e a frase da API', async () => {
    await openBoard();
    const card = screen.getByRole('region', { name: 'Últimas alterações' });
    const items = within(card).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    // A hora é a do relógio de quem olha; a frase, a que a API montou.
    expect(items[0]?.textContent).toMatch(
      /^26\/08 \d{2}:14 · Lançou um dia — Alfa Fulano, 25\/08, falta$/,
    );
    expect(items[0]?.querySelector('time')?.getAttribute('dateTime')).toBe(
      '2026-08-26T12:14:00.000Z',
    );
    expect(
      within(card)
        .getByRole('link', { name: 'Ver o histórico completo' })
        .getAttribute('href'),
    ).toBe('#/historico');
    expect(
      screen.getByRole('complementary', { name: 'Coluna da obra' }),
    ).toContain(card);
  });

  it('e diz quando nada foi alterado ainda', async () => {
    siteChanges = [];
    await openBoard();
    expect(
      screen.getByText('Nada alterado nesta quinzena ainda.'),
    ).toBeDefined();
  });

  it('e diz que nada pede atenção, quando nada pede', async () => {
    summary = { ...SUMMARY_DEFAULT, attention: [] };
    await openBoard();
    expect(screen.getByText('Nada pede atenção nesta quinzena.')).toBeDefined();
  });
});

describe('a ficha da pessoa', () => {
  const openBoard = async (): Promise<void> => {
    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();
    await screen.findByText(/Hoje é 26\/08\/2026/);
  };
  const BRAVO = {
    ...TALLY.workers[0],
    id: 'func-02',
    name: 'Bravo Beltrano',
    note: '',
  };

  it('abre pelo nome na grade, ao lado dela, com o endereço próprio', async () => {
    await openBoard();
    fireEvent.click(screen.getByRole('button', { name: 'Alfa Fulano' }));

    const sheet = await screen.findByRole('dialog', { name: 'Alfa Fulano' });
    expect(window.location.hash).toBe(
      '#/periodo/quinzena-2/obra/obra-1/pessoa/func-01',
    );
    expect(sheet.textContent).toContain(
      'Quinzena 16/08/2026 a 31/08/2026 · prévia',
    );
    expect(sheet.textContent).toContain('Obra Rua Inventada · regime próprio');
    expect(sheet.textContent).toContain('1 de 1 na obra');
  });

  it('mostra os dias com uma palavra cada, e a linha do que houve', async () => {
    window.location.hash = '#/periodo/quinzena-2/obra/obra-1/pessoa/func-01';
    render(<App />);
    const sheet = await screen.findByRole('dialog', { name: 'Alfa Fulano' });
    const days = within(
      within(sheet).getByRole('region', { name: 'Os dias' }),
    ).getAllByRole('listitem');
    expect(days).toHaveLength(DAYS.length);
    expect(days[0]?.getAttribute('aria-label')).toBe('16/08/2026 — Falta');
    expect(days[0]?.textContent).toBe('16falta');
    expect(days[2]?.textContent).toBe('18meia');
    expect(
      within(sheet).getByText(
        /^1,5 trabalhadas · 1 atestado · 1 falta · 1 meia diária · 1 dia por vir$/,
      ),
    ).toBeDefined();
  });

  it('anda pelas pessoas da obra na ordem da grade', async () => {
    stubFetch({ workers: [TALLY.workers[0], BRAVO] });
    await openBoard();
    fireEvent.click(screen.getByRole('button', { name: 'Alfa Fulano' }));
    await screen.findByRole('dialog', { name: 'Alfa Fulano' });
    expect(
      (screen.getByRole('button', { name: '← Anterior' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Próxima →' }));
    const bravo = await screen.findByRole('dialog', { name: 'Bravo Beltrano' });
    expect(bravo.textContent).toContain('2 de 2 na obra');
    expect(window.location.hash).toBe(
      '#/periodo/quinzena-2/obra/obra-1/pessoa/func-02',
    );
    expect(
      (screen.getByRole('button', { name: 'Próxima →' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it('o Esc fecha, e o foco volta ao nome de quem estava na ficha', async () => {
    await openBoard();
    const name = screen.getByRole('button', { name: 'Alfa Fulano' });
    fireEvent.click(name);
    const sheet = await screen.findByRole('dialog', { name: 'Alfa Fulano' });

    fireEvent(sheet, new Event('cancel', { cancelable: true }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(window.location.hash).toBe('#/periodo/quinzena-2/obra/obra-1');
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Alfa Fulano' }),
    );
  });

  it('abre a conta linha por linha, com o arredondamento e o dia perdido', async () => {
    await openBoard();
    fireEvent.click(screen.getByRole('button', { name: 'Alfa Fulano' }));
    const sheet = await screen.findByRole('dialog', { name: 'Alfa Fulano' });
    const value = within(sheet).getByRole('region', {
      name: 'Como chega ao valor',
    });
    const lines = within(value).getAllByRole('listitem');
    expect(lines.map((line) => line.textContent)).toEqual([
      'Diárias pagasR$ 343,882,5 × R$ 137,55 — 1,5 trabalhadas + 1 de atestadoA conta dá R$ 343,875. Meio centavo arredonda para cima — ADR 0002.',
      'GratificaçãoR$ 0,00Perdida — falta em dom, 16/08',
      'AuxílioR$ 0,00',
      'Adiantamento cobrado aqui—',
    ]);
    // A perdida vem marcada: riscada, com o dia em vermelho.
    expect(lines[1]?.className).toBe('perdida');
    expect(value.textContent).toContain(
      'A receberR$ 343,88Prévia até a quinzena fechar',
    );
  });

  it('fora do cálculo, a ficha diz que não há conta, e não mostra R$ 0,00', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const common = shared(url);
        if (common !== undefined) return common;
        const body =
          url === '/api/obras'
            ? SITES
            : url.endsWith('/apuracao')
              ? TALLY
              : url.endsWith('/calculo')
                ? {
                    ...CALCULATION,
                    workers: [
                      {
                        ...CALCULATION.workers[0],
                        regime: 'FORA_DO_CALCULO',
                        breakdown: {
                          ...CALCULATION.workers[0]?.breakdown,
                          outOfCalculation: true,
                        },
                        explanation: null,
                      },
                    ],
                  }
                : [];
        return Promise.resolve(new Response(JSON.stringify(body)));
      }),
    );
    window.location.hash = '#/periodo/quinzena-2/obra/obra-1/pessoa/func-01';
    render(<App />);
    const sheet = await screen.findByRole('dialog', { name: 'Alfa Fulano' });
    const value = within(sheet).getByRole('region', {
      name: 'Como chega ao valor',
    });
    await waitFor(() => {
      expect(value.textContent).toContain('Fora do cálculo nesta quinzena');
    });
    expect(value.textContent).not.toContain('R$');
    // E sem recibo no rodapé.
    expect(
      within(sheet).queryByRole('button', { name: 'Ver recibo' }),
    ).toBeNull();
  });

  it('a observação se escreve na ficha, e grava ao sair do campo', async () => {
    await openBoard();
    fireEvent.click(screen.getByRole('button', { name: 'Alfa Fulano' }));
    const sheet = await screen.findByRole('dialog', { name: 'Alfa Fulano' });
    const note = within(sheet).getByRole('textbox', {
      name: 'Observação da quinzena',
    }) as HTMLTextAreaElement;
    expect(note.value).toBe('Empréstimo em folha.');
    expect(note.getAttribute('aria-describedby')).toBeTruthy();

    // Sair sem mudar não grava nada.
    fireEvent.blur(note);
    expect(posted).toHaveLength(0);

    fireEvent.change(note, { target: { value: 'Descontar em outubro.' } });
    fireEvent.blur(note);
    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]).toMatchObject({
      url: '/api/periodos/quinzena-2/funcionarios/func-01/observacao',
      method: 'PUT',
      body: { text: 'Descontar em outubro.' },
    });
  });

  it('na quinzena fechada, a observação só se lê', async () => {
    stubFetch({ period: { ...TALLY.period, status: 'CLOSED' } });
    window.location.hash = '#/periodo/quinzena-2/obra/obra-1/pessoa/func-01';
    render(<App />);
    const sheet = await screen.findByRole('dialog', { name: 'Alfa Fulano' });
    expect(
      (
        within(sheet).getByRole('textbox', {
          name: 'Observação da quinzena',
        }) as HTMLTextAreaElement
      ).readOnly,
    ).toBe(true);
  });

  it('diz onde a pessoa esteve na quinzena, pedindo só o que toca nela', async () => {
    await openBoard();
    fireEvent.click(screen.getByRole('button', { name: 'Alfa Fulano' }));
    const sheet = await screen.findByRole('dialog', { name: 'Alfa Fulano' });
    const where = within(sheet).getByRole('region', { name: 'Onde esteve' });
    const items = await within(where).findAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Obra Rua Inventada · 05/01/2026 a hoje',
      'Obra Travessa Fictícia, emprestada de Obra Rua Inventada · 10/08/2026 a 11/08/2026 · Reforço na concretagem.',
      'Sumido, sem informação · desde 24/08/2026, em aberto',
    ]);
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(
          ([url]) =>
            url === '/api/funcionarios/func-01/onde-esteve?periodo=quinzena-2',
        ),
    ).toBe(true);
    expect(
      within(where)
        .getByRole('link', { name: 'Ver tudo onde esteve' })
        .getAttribute('href'),
    ).toBe('#/funcionario/func-01/onde-esteve');
    expect(where.textContent).not.toContain('Sem movimentação');
  });

  it('o recibo e o cadastro saem do rodapé', async () => {
    await openBoard();
    fireEvent.click(screen.getByRole('button', { name: 'Alfa Fulano' }));
    const sheet = await screen.findByRole('dialog', { name: 'Alfa Fulano' });
    expect(
      within(sheet)
        .getByRole('link', { name: 'Cadastro' })
        .getAttribute('href'),
    ).toBe('#/obra/obra-1/cadastro');

    fireEvent.click(within(sheet).getByRole('button', { name: 'Ver recibo' }));
    await waitFor(() => {
      expect(window.location.hash).toBe(
        '#/periodo/quinzena-2/obra/obra-1/recibo/func-01',
      );
    });
  });
});

describe('a grade nova', () => {
  const openBoard = async (): Promise<void> => {
    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();
    await screen.findByText(/Hoje é 26\/08\/2026/);
  };

  it('cada dia diz a inicial da semana, e o de hoje vem marcado', async () => {
    // Hoje na grade: a quarta, 19/08. Os outros dias não vêm marcados.
    stubFetch({ today: '2026-08-19' });
    await openBoard();
    const hoje = screen.getByRole('columnheader', { name: /^19/ });
    expect(hoje.textContent).toBe('19Q');
    expect(hoje.getAttribute('aria-current')).toBe('date');
    const domingo = screen.getByRole('columnheader', { name: /^16/ });
    expect(domingo.textContent).toBe('16D');
    expect(domingo.getAttribute('aria-current')).toBeNull();
  });

  it('a coluna de faltas conta faltas, e os dias por vir saíram das linhas', async () => {
    // Alfa tem uma falta e uma meia diária: antes, "Descontos" dizia 2.
    await openBoard();
    expect(
      screen.queryByRole('columnheader', { name: 'Pendentes' }),
    ).toBeNull();
    expect(screen.getByRole('columnheader', { name: 'Faltas' })).toBeDefined();
    const grade = screen.getAllByRole('table')[0] as HTMLElement;
    const row = within(grade).getByRole('rowheader', { name: 'Alfa Fulano' })
      .parentElement as HTMLElement;
    const [diarias, faltas] = [...row.querySelectorAll('td.numero')];
    expect(diarias?.textContent).toBe('1,5');
    expect(faltas?.textContent).toBe('1');
  });

  it('o total da obra vem do resumo da API, e não da soma das linhas', async () => {
    await openBoard();
    const total = screen.getByRole('rowheader', { name: 'Total da obra' })
      .parentElement as HTMLElement;
    expect(total.textContent).toContain(
      '2 faltas (1 abonada) · 1 meia diária · 1 atestado · 3 dias por vir',
    );
    expect(total.textContent).toContain('17,5');
    expect(total.textContent).toContain('R$ 1.234,56');
  });

  it('a receber diz o que houve com a gratificação', async () => {
    await openBoard();
    expect(screen.getByText('perdeu a gratificação')).toBeDefined();
  });
});

describe('fechar é a revisão, e reabrir é para corrigir', () => {
  const openBoard = async (): Promise<void> => {
    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();
    await screen.findByText(/Hoje é 26\/08\/2026/);
  };

  it('mostra os valores como prévia enquanto a quinzena está aberta', async () => {
    // Nada de conferir obra antes: a conta aparece desde o começo, e diz que
    // ainda pode mudar.
    await openBoard();
    expect(screen.getByText(/Os valores são prévia/)).toBeDefined();
    expect(screen.getByText('(prévia)')).toBeDefined();
    expect(screen.getByTitle(/^Ver recibo/).textContent).toBe('R$ 343,88');
    expect(screen.queryByText('Conferir obra')).toBeNull();
  });

  it('antes do último dia, o botão diz quando libera — e não fecha', async () => {
    await openBoard();
    const fechar = screen.getByRole('button', { name: /Fechar quinzena/ });
    expect(fechar.textContent).toBe('Fechar quinzena · libera em 31/08/2026');
    expect(fechar.hasAttribute('disabled')).toBe(true);
    // A mesma medida que a API usa ao recusar: dias úteis.
    expect(screen.getByText(/faltam 3 dias úteis/)).toBeDefined();
  });

  it('fecha a quinzena com um clique, a partir do último dia', async () => {
    summary = {
      ...SUMMARY_DEFAULT,
      today: '31/08/2026',
      workdaysLeft: 0,
      closableNow: true,
    };
    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();
    await screen.findByText(/já pode fechar/);
    screen.getByRole('button', { name: 'Fechar quinzena' }).click();

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.method).toBe('POST');
    expect(posted[0]?.url).toContain('/fechamento');
  });

  it('só reabre depois de avisar, e não reabre se o aviso for recusado', async () => {
    stubFetch({ period: { ...TALLY.period, status: 'CLOSED' } });
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    await openBoard();

    screen.getByText('Reabrir quinzena').click();
    expect(confirm).toHaveBeenCalledOnce();
    expect(String(confirm.mock.calls[0])).toMatch(
      /recibos já emitidos podem deixar de bater/,
    );
    expect(posted).toHaveLength(0);

    confirm.mockReturnValue(true);
    screen.getByText('Reabrir quinzena').click();
    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.url).toContain('/reabertura');
  });

  it('fechada, oferece arquivar', async () => {
    stubFetch({ period: { ...TALLY.period, status: 'CLOSED' } });
    await openBoard();

    screen.getByRole('button', { name: 'Arquivar' }).click();
    await waitFor(() => {
      expect(posted[0]?.url).toBe('/api/periodos/quinzena-2/arquivamento');
    });
  });

  it('arquivada, não reabre: oferece desarquivar', async () => {
    stubFetch({
      period: { ...TALLY.period, status: 'CLOSED', archivedOn: '2026-08-20' },
    });
    await openBoard();

    expect(screen.getByText(/arquivada em 2026-08-20/)).toBeDefined();
    expect(screen.queryByText('Reabrir quinzena')).toBeNull();
    screen.getByRole('button', { name: 'Desarquivar' }).click();
    await waitFor(() => {
      expect(posted[0]?.url).toBe('/api/periodos/quinzena-2/desarquivamento');
    });
  });
});

describe('os checkpoints do encarregado', () => {
  it('mostra as coletas da obra e muda a situação de uma', async () => {
    window.location.hash = '#/obra/obra-1/cadastro';
    render(<App />);
    await screen.findByText('Uma falta na segunda.');
    expect(
      screen.getByText(
        'informado por Encarregado · recebido por Escritório · Confirmar o atestado.',
      ),
    ).toBeDefined();

    fireEvent.change(
      screen.getByLabelText('Situação do checkpoint de 27/08/2026'),
      { target: { value: 'CONFERIDO' } },
    );
    await waitFor(() => {
      expect(posted[0]).toMatchObject({
        url: '/api/obras/obra-1/checkpoints/checkpoint-2/situacao',
        method: 'PUT',
        body: { status: 'CONFERIDO' },
      });
    });
  });

  it('registra uma coleta nova', async () => {
    window.location.hash = '#/obra/obra-1/cadastro';
    render(<App />);
    const form = await screen.findByRole('form', {
      name: 'Registrar checkpoint',
    });
    const [coleta, de, ate, informou, recebeu, resumo] = Array.from(
      form.querySelectorAll('input'),
    );
    const set = (input: Element | undefined, value: string): void => {
      fireEvent.change(input as HTMLInputElement, { target: { value } });
    };
    set(coleta, '2026-08-28');
    set(de, '2026-08-16');
    set(ate, '2026-08-31');
    set(informou, 'Encarregado');
    set(recebeu, 'Escritório');
    set(resumo, 'Quinzena sem novidade.');
    fireEvent.change(form.querySelector('select') as HTMLSelectElement, {
      target: { value: 'FECHAMENTO_QUINZENA' },
    });
    (form.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    await waitFor(() => {
      expect(posted[0]).toMatchObject({
        url: '/api/obras/obra-1/checkpoints',
        method: 'POST',
        body: {
          collectedOn: '2026-08-28',
          kind: 'FECHAMENTO_QUINZENA',
          coversFrom: '2026-08-16',
          coversTo: '2026-08-31',
          reportedBy: 'Encarregado',
          receivedBy: 'Escritório',
          summary: 'Quinzena sem novidade.',
        },
      });
    });
  });
});

describe('onde a pessoa esteve', () => {
  it('mostra o vínculo e a temporária, com de onde saiu e a fonte', async () => {
    window.location.hash = '#/funcionario/func-01/onde-esteve';
    render(<App />);
    await screen.findByText('Onde Alfa Fulano esteve');
    expect(screen.getByText('onde está hoje')).toBeDefined();
    expect(
      screen.getByText(
        'saiu de Obra Rua Inventada · Reforço na concretagem. · informado por Encarregado · fonte: encarregado',
      ),
    ).toBeDefined();
  });

  it('registra uma temporária, e só apaga depois de avisar', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    window.location.hash = '#/funcionario/func-01/onde-esteve';
    render(<App />);
    const form = await screen.findByRole('form', {
      name: 'Registrar movimentação temporária',
    });
    const [para, fonte] = Array.from(form.querySelectorAll('select'));
    const [de, ate, motivo] = Array.from(form.querySelectorAll('input'));
    await waitFor(() => {
      expect(para?.textContent).toContain('Obra Travessa Fictícia');
    });
    fireEvent.change(para as HTMLSelectElement, {
      target: { value: 'obra-2' },
    });
    fireEvent.change(de as HTMLInputElement, {
      target: { value: '2026-08-18' },
    });
    fireEvent.change(ate as HTMLInputElement, {
      target: { value: '2026-08-19' },
    });
    fireEvent.change(motivo as HTMLInputElement, {
      target: { value: 'Concretagem' },
    });
    fireEvent.change(fonte as HTMLSelectElement, {
      target: { value: 'FOLHA_ASSINADA' },
    });
    screen.getByRole('button', { name: 'Registrar' }).click();
    await waitFor(() => {
      expect(posted[0]).toMatchObject({
        url: '/api/funcionarios/func-01/movimentacoes',
        method: 'POST',
        body: {
          toSiteId: 'obra-2',
          start: '2026-08-18',
          end: '2026-08-19',
          reason: 'Concretagem',
          source: 'FOLHA_ASSINADA',
        },
      });
    });

    // O primeiro "apagar" é o da movimentação; o segundo, o do período.
    screen.getAllByRole('button', { name: 'apagar' })[0]?.click();
    expect(String(confirm.mock.calls[0])).toMatch(/registrado errado/);
    expect(posted).toHaveLength(1);
  });

  it('marca sumido desde um dia, em aberto, e dá fim depois', async () => {
    window.location.hash = '#/funcionario/func-01/onde-esteve';
    render(<App />);
    expect(
      await screen.findByText('sumido (sem informação)', { selector: 'td' }),
    ).toBeDefined();

    const form = screen.getByRole('form', {
      name: 'Marcar afastado, férias ou sumido',
    });
    fireEvent.change(form.querySelector('select') as HTMLSelectElement, {
      target: { value: 'FERIAS' },
    });
    const [desde] = Array.from(form.querySelectorAll('input'));
    fireEvent.change(desde as HTMLInputElement, {
      target: { value: '2026-10-01' },
    });
    screen.getByRole('button', { name: 'Marcar' }).click();
    await waitFor(() => {
      expect(posted[0]).toMatchObject({
        url: '/api/funcionarios/func-01/situacoes',
        method: 'POST',
        body: { kind: 'FERIAS', start: '2026-10-01', end: '', note: '' },
      });
    });

    fireEvent.change(
      screen.getByLabelText('Fim de sumido (sem informação) desde 24/08/2026'),
      { target: { value: '2026-08-26' } },
    );
    screen.getByRole('button', { name: 'dar fim' }).click();
    await waitFor(() => {
      expect(posted[1]).toMatchObject({
        url: '/api/funcionarios/func-01/situacoes/situacao-1/fim',
        method: 'PUT',
        body: { end: '2026-08-26' },
      });
    });
  });

  it('abre a partir do cadastro da obra', async () => {
    window.location.hash = '#/obra/obra-1/cadastro';
    render(<App />);
    (await screen.findAllByRole('button', { name: 'onde esteve' }))[0]?.click();
    await waitFor(() => {
      expect(window.location.hash).toBe('#/funcionario/func-01/onde-esteve');
    });
  });
});

describe('a busca', () => {
  it('acha pelo apelido, diz por qual, e abre o cadastro da obra', async () => {
    render(<App />);
    fireEvent.change(await screen.findByLabelText('Buscar obra ou pessoa'), {
      target: { value: 'alf' },
    });
    const achado = await screen.findByRole('button', {
      name: /Alfa Fulano · pessoa · “Alfinha”/,
    });
    achado.click();
    await waitFor(() => {
      expect(window.location.hash).toBe('#/obra/obra-1/cadastro');
    });
  });

  it('uma letra só não pergunta nada', async () => {
    render(<App />);
    fireEvent.change(await screen.findByLabelText('Buscar obra ou pessoa'), {
      target: { value: 'a' },
    });
    expect(screen.queryByText(/Alfa Fulano ·/)).toBeNull();
  });
});

describe('a agenda', () => {
  it('mostra o mês com o que foi anotado, e o concluído continua lá', async () => {
    render(<App />);
    await screen.findByText('Agenda de Agosto de 2026');
    const concluido = screen.getByText('Levar as folhas assinadas.');
    expect(concluido.closest('li')?.className).toBe('feito');
    expect(screen.getByText('Reunião com o encarregado.')).toBeDefined();
    // Um ponto no dia 28, que tem um lembrete.
    expect(
      screen.getByRole('button', { name: 'Anotar em 28/08/2026' }).textContent,
    ).toBe('28•');
  });

  it('anota no dia clicado', async () => {
    render(<App />);
    (
      await screen.findByRole('button', { name: 'Anotar em 27/08/2026' })
    ).click();
    await waitFor(() => {
      expect((screen.getByLabelText('Dia') as HTMLInputElement).value).toBe(
        '2026-08-27',
      );
    });
    fireEvent.change(screen.getByLabelText('Lembrete'), {
      target: { value: 'Ligar para o fornecedor' },
    });
    screen.getByRole('button', { name: 'Anotar' }).click();
    await waitFor(() => {
      expect(posted[0]).toMatchObject({
        url: '/api/lembretes',
        method: 'POST',
        body: { day: '2026-08-27', text: 'Ligar para o fornecedor' },
      });
    });
  });

  it('conclui, e só apaga depois de avisar', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    render(<App />);
    await screen.findByText('Reunião com o encarregado.');

    screen.getByRole('button', { name: 'concluir' }).click();
    await waitFor(() => {
      expect(posted[0]).toMatchObject({
        url: '/api/lembretes/lembrete-2/concluido',
        method: 'PUT',
        body: { done: true },
      });
    });

    screen.getAllByRole('button', { name: 'apagar' })[1]?.click();
    expect(String(confirm.mock.calls[0])).toMatch(/anotado errado/);
    expect(posted).toHaveLength(1);
  });
});

describe('o menu do topo', () => {
  const menu = async (): Promise<HTMLElement> =>
    screen.findByRole('navigation', { name: 'Menu principal' });

  it('leva a cada tela por um endereço, e marca a tela atual', async () => {
    render(<App />);
    const nav = await menu();
    const links = within(nav).getAllByRole('link');
    expect(
      links.map((each) => [each.textContent, each.getAttribute('href')]),
    ).toEqual([
      ['Painel', '#/'],
      ['Obras', '#/obras'],
      ['Pessoas', '#/pessoas'],
      ['Fechamentos', '#/fechamentos'],
      ['Documentos', '#/documentos'],
      ['Histórico', '#/historico'],
    ]);
    expect(
      within(nav)
        .getByRole('link', { name: 'Painel' })
        .getAttribute('aria-current'),
    ).toBe('page');
  });

  it('a apuração fica em Obras, e a empresa tem botão à parte', async () => {
    window.location.hash = '#/periodo/quinzena-2/obra/obra-1';
    render(<App />);
    const nav = await menu();
    expect(
      within(nav)
        .getByRole('link', { name: 'Obras' })
        .getAttribute('aria-current'),
    ).toBe('page');
    expect(
      screen.getByRole('link', { name: 'Empresa' }).getAttribute('href'),
    ).toBe('#/empresa');
  });

  it('Obras, Fechamentos e Documentos têm tela própria', async () => {
    window.location.hash = '#/obras';
    render(<App />);
    expect(
      await screen.findByRole('article', { name: 'Obra Rua Inventada' }),
    ).toBeDefined();
    // Só as obras: o topo da quinzena e os documentos ficam no painel.
    expect(screen.queryByRole('region', { name: 'Documentos' })).toBeNull();
    cleanup();

    window.location.hash = '#/fechamentos';
    render(<App />);
    expect(
      await screen.findByRole('region', { name: 'Fechamentos' }),
    ).toBeDefined();
    cleanup();

    window.location.hash = '#/documentos';
    render(<App />);
    expect(
      await screen.findByRole('link', { name: 'Remuneração da empresa' }),
    ).toBeDefined();
  });
});

describe('os recibos manuais', () => {
  const open = async (): Promise<HTMLElement> => {
    window.location.hash = '#/documentos';
    render(<App />);
    const section = await screen.findByRole('region', {
      name: 'Recibos manuais',
    });
    await within(section).findByRole('table');
    return section;
  };
  const generate = (section: HTMLElement): HTMLElement | null =>
    within(section).queryByRole('link', { name: /Gerar PDF/ });

  it('lista quem trabalha na obra, sem quem saiu, e monta o PDF com o que se digitou', async () => {
    const section = await open();
    const rows = within(section).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.querySelector('th')?.textContent)).toEqual([
      'Alfa Fulano',
    ]);

    fireEvent.change(within(section).getByLabelText('Valor de Alfa Fulano'), {
      target: { value: '1.200,00' },
    });
    // Sem a data do recebimento, não há o que gerar.
    expect(generate(section)).toBeNull();
    fireEvent.change(within(section).getByLabelText('Data de recebimento'), {
      target: { value: '2026-10-09' },
    });
    expect(generate(section)?.textContent).toBe('Gerar PDF — 1 recibo');

    fireEvent.click(
      within(section).getByLabelText('Recibo de gratificação de Alfa Fulano'),
    );
    fireEvent.change(
      within(section).getByLabelText('Gratificação de Alfa Fulano'),
      { target: { value: '300' } },
    );

    const link = generate(section);
    expect(link?.textContent).toBe('Gerar PDF — 2 recibos');
    expect(link?.getAttribute('href')).toBe(
      '/api/recibos-manuais.pdf?dia=2026-10-09&linhas=func-01:120000:30000',
    );
  });

  it('só quem é do regime próprio tem a caixinha da gratificação', async () => {
    const section = await open();
    fireEvent.change(
      within(section).getByLabelText('Obra dos recibos manuais'),
      { target: { value: 'obra-2' } },
    );

    expect(within(section).getByText('Bravo Beltrano')).toBeDefined();
    expect(
      within(section).queryByLabelText(
        'Recibo de gratificação de Bravo Beltrano',
      ),
    ).toBeNull();
  });

  it('diz de quem é o valor que não se entendeu, e não gera o PDF', async () => {
    const section = await open();
    fireEvent.change(within(section).getByLabelText('Data de recebimento'), {
      target: { value: '2026-10-09' },
    });
    fireEvent.change(within(section).getByLabelText('Valor de Alfa Fulano'), {
      target: { value: 'mil' },
    });

    expect(within(section).getByRole('status').textContent).toMatch(
      /Valor de Alfa Fulano: "mil" não é um valor em reais/,
    );
    expect(generate(section)).toBeNull();

    fireEvent.change(within(section).getByLabelText('Valor de Alfa Fulano'), {
      target: { value: '0' },
    });
    expect(within(section).getByRole('status').textContent).toMatch(
      /maior que zero/,
    );
  });
});

describe('a tela de pessoas', () => {
  const open = async (): Promise<HTMLElement> => {
    window.location.hash = '#/pessoas';
    render(<App />);
    return screen.findByRole('region', { name: 'Pessoas' });
  };

  it('lista quem está trabalhando, com a obra, e recolhe quem saiu', async () => {
    const people = await open();
    expect(people.textContent).toContain('2 trabalhando · 1 saiu');
    const rows = within(people).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.querySelector('th')?.textContent)).toEqual([
      'Alfa FulanoAlfinha',
      'Bravo Beltrano',
    ]);
    expect(
      [...(rows[1]?.querySelectorAll('td') ?? [])]
        .slice(0, 5)
        .map((cell) => cell.textContent),
    ).toEqual([
      'Obra Travessa Fictícia',
      'Servente',
      'sem carteira',
      'sem gratificação',
      'sem diária',
    ]);
    expect(
      within(people).getByText('Saíram (1)').closest('details')?.textContent,
    ).toContain('Charlie Sicrano · Obra Rua Inventada · saiu em 20/08/2026');
  });

  it('leva à ficha na quinzena em apuração, ao cadastro e a onde esteve', async () => {
    const people = await open();
    const link = (name: string): string | null =>
      within(people).getByRole('link', { name }).getAttribute('href');
    expect(link('Ficha de Alfa Fulano')).toBe(
      '#/periodo/quinzena-2/obra/obra-1/pessoa/func-01',
    );
    expect(link('Cadastro de Bravo Beltrano')).toBe('#/obra/obra-2/cadastro');
    expect(link('Onde Alfa Fulano esteve')).toBe(
      '#/funcionario/func-01/onde-esteve',
    );
    // Quem saiu não tem ficha na quinzena em apuração.
    expect(
      within(people).queryByRole('link', { name: 'Ficha de Charlie Sicrano' }),
    ).toBeNull();
  });

  it('o filtro procura no nome, no apelido, na obra e na função', async () => {
    const people = await open();
    const names = (): readonly (string | null | undefined)[] =>
      within(people)
        .queryAllByRole('row')
        .slice(1)
        .map((row) => row.querySelector('th')?.textContent);
    const filter = within(people).getByRole('searchbox');

    fireEvent.change(filter, { target: { value: 'alfinha' } });
    expect(names()).toEqual(['Alfa FulanoAlfinha']);
    fireEvent.change(filter, { target: { value: 'travessa' } });
    expect(names()).toEqual(['Bravo Beltrano']);
    fireEvent.change(filter, { target: { value: 'ninguém' } });
    expect(
      within(people).getByText(
        'Ninguém trabalhando com esse nome, obra ou função.',
      ),
    ).toBeDefined();
  });
});

describe('o histórico de alterações', () => {
  it('abre pelo cabeçalho e mostra o que mudou, do mais recente', async () => {
    render(<App />);
    const menu = await screen.findByRole('navigation', {
      name: 'Menu principal',
    });
    fireEvent.click(within(menu).getByRole('link', { name: 'Histórico' }));

    await screen.findByText('Fechou a quinzena');
    expect(window.location.hash).toBe('#/historico');
    const linhas = screen.getAllByRole('row').slice(1);
    expect(linhas[0]?.textContent).toContain('Fechou a quinzena');
    expect(linhas[1]?.textContent).toContain(
      'fechamento: quinzena-2 · dia: 21/08/2026 · tipo: atestado',
    );
    // Página incompleta: não há mais antigas a pedir.
    expect(screen.queryByText('Mostrar mais antigas')).toBeNull();
  });
});

describe('os fechamentos e os documentos do painel', () => {
  it('lista os fechamentos em uso, com o que se faz com cada um', async () => {
    render(<App />);
    const card = await screen.findByRole('region', { name: 'Fechamentos' });
    const rows = await within(card).findAllByRole('listitem');
    // Só a quinzena em uso; a arquivada fica recolhida no pé.
    expect(rows[0]?.textContent).toContain('16/08 – 31/08/2026');
    expect(rows[0]?.textContent).toContain('Em apuração');
    expect(
      within(rows[0] as HTMLElement)
        .getByRole('link', { name: 'relatório de fechamento' })
        .getAttribute('href'),
    ).toBe('/api/periodos/quinzena-2/relatorio-fechamento.pdf');
  });

  it('a nova obra fica atrás de um botão quando já há obras', async () => {
    render(<App />);
    await screen.findByRole('heading', { name: /Obra Rua Inventada/ });
    expect(screen.queryByRole('form', { name: 'Nova obra' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '+ Nova obra' }));
    expect(screen.getByRole('form', { name: 'Nova obra' })).toBeDefined();
  });

  it('os documentos ficam na coluna ao lado, com a remuneração da quinzena', async () => {
    render(<App />);
    const column = await screen.findByRole('complementary', {
      name: 'Documentos e agenda',
    });
    const docs = within(column).getByRole('region', { name: 'Documentos' });
    expect(
      within(docs)
        .getByRole('link', { name: 'Remuneração da empresa' })
        .getAttribute('href'),
    ).toBe('/api/periodos/quinzena-2/relatorio-remuneracao.pdf');
    expect(
      within(docs).getByText('Prévia da quinzena em apuração'),
    ).toBeDefined();
  });
});

describe('os fechamentos arquivados', () => {
  it('ficam fora da lista do dia a dia, recolhidos, e abrem em cada obra', async () => {
    render(<App />);
    const lista = await screen.findByText('Arquivados (1)');
    expect(lista).toBeDefined();
    // Só o arquivado está ali; a quinzena em uso continua nas obras.
    expect(screen.getByText('16/07/2026 a 31/07/2026')).toBeDefined();

    const arquivados = lista.closest('details');
    const abrir = Array.from(arquivados?.querySelectorAll('button') ?? []).find(
      (each) => each.textContent === 'Obra Rua Inventada',
    );
    abrir?.click();
    await waitFor(() => {
      expect(window.location.hash).toBe('#/periodo/quinzena-0/obra/obra-1');
    });
  });
});

describe('a empresa que emite o recibo', () => {
  const stubCompany = (company: unknown): void => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if ((init?.method ?? 'GET') === 'GET') {
          const common = shared(url);
          if (common !== undefined) return common;
        }
        const method = init?.method ?? 'GET';
        if (method !== 'GET') {
          posted.push({
            url,
            method,
            body: init?.body === undefined ? undefined : jsonSent(init.body),
          });
          return new Response(JSON.stringify({ ok: true }));
        }
        return new Response(
          JSON.stringify(url === '/api/empresa' ? company : SITES),
        );
      }),
    );
  };

  it('salva nome e cidade, e diz que sem ela não sai recibo', async () => {
    stubCompany({ configured: false, name: '', city: '', hasLogo: false });
    window.location.hash = '#/empresa';
    render(<App />);
    await screen.findByText('Empresa que emite o recibo');
    expect(screen.getByText(/Sem este cadastro não sai/)).toBeDefined();

    fireEvent.change(screen.getByLabelText('Nome'), {
      target: { value: 'Construtora Exemplo Ltda' },
    });
    fireEvent.change(screen.getByLabelText('Cidade'), {
      target: { value: 'Cidade Inventada' },
    });
    fireEvent.click(screen.getByText('Salvar empresa'));

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]).toMatchObject({
      method: 'PUT',
      url: '/api/empresa',
      // Sem escolher arquivo, o logo que está não é tocado.
      body: { name: 'Construtora Exemplo Ltda', city: 'Cidade Inventada' },
    });
    expect(posted[0]?.body).not.toHaveProperty('logo');
  });

  it('tira o logo mandando ausência, e não um arquivo vazio', async () => {
    stubCompany({
      configured: true,
      name: 'Construtora Exemplo Ltda',
      city: 'Cidade Inventada',
      hasLogo: true,
    });
    window.location.hash = '#/empresa';
    render(<App />);
    await screen.findByText('Empresa que emite o recibo');

    fireEvent.click(screen.getByText('Tirar o logo'));
    fireEvent.click(screen.getByText('Salvar empresa'));

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.body).toMatchObject({ logo: null });
  });
});

describe('o recibo de uma quinzena aberta', () => {
  it('diz que é prévia antes de qualquer outra coisa', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              worker: 'Alfa Fulano',
              site: 'Obra Rua Inventada',
              lines: [],
              gross: { cents: 34388, formatted: 'R$ 343,88' },
              total: { cents: 34388, formatted: 'R$ 343,88' },
              totalInWords: 'trezentos e quarenta e três reais',
              statement: 'Recebi de Obra Rua Inventada…',
              company: 'Construtora Exemplo Ltda',
              place: 'CIDADE INVENTADA, 26/08/2026',
              notice: 'Documento de conferência.',
              provisional:
                'PRÉVIA — a quinzena ainda está aberta e os valores podem mudar até o fechamento.',
              text: '',
            }),
          ),
        ),
      ),
    );
    window.location.hash = '#/periodo/quinzena-2/obra/obra-1/recibo/func-01';
    render(<App />);

    expect((await screen.findByRole('note')).textContent).toMatch(/^PRÉVIA/);
  });
});

describe('o adiantamento, cobrado por decisão', () => {
  const openBoard = async (): Promise<void> => {
    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();
    await screen.findByText(/Hoje é 26\/08\/2026/);
  };

  it('mostra o que falta ao lado do que está sendo cobrado', async () => {
    // "Cobrado aqui" em R$ 0,00 com saldo em aberto é o caso que prova que
    // dever e ser descontado são coisas diferentes.
    await openBoard();
    await screen.findByText('Adiantamentos');

    expect(screen.getByText('R$ 600,00')).toBeDefined();
    expect(screen.getAllByText('R$ 300,00').length).toBeGreaterThan(0);
  });

  it('cada adiantamento é um cartão: o total, a barra e a conta em três números', async () => {
    await openBoard();
    const card = screen.getByRole('region', { name: 'Adiantamentos' });
    const item = within(card).getByRole('listitem');
    expect(within(item).getByText('Alfa Fulano')).toBeDefined();
    expect(within(item).getByText('R$ 600,00')).toBeDefined();
    // A barra é o que já saiu do total: R$ 300,00 de R$ 600,00.
    const bar = within(item).getByRole('progressbar', {
      name: 'Quanto já foi cobrado do adiantamento de Alfa Fulano',
    });
    expect([bar.getAttribute('value'), bar.getAttribute('max')]).toEqual([
      '30000',
      '60000',
    ]);
    expect(
      [...item.querySelectorAll('dt')].map((dt) => dt.textContent),
    ).toEqual(['Cobrado antes', 'Nesta quinzena', 'Falta']);
    expect(
      [...item.querySelectorAll('dd')].map((dd) => dd.textContent),
    ).toEqual(['R$ 300,00', 'R$ 0,00', 'R$ 300,00']);
    // E o cartão mora na coluna ao lado da grade.
    expect(
      screen.getByRole('complementary', { name: 'Coluna da obra' }),
    ).toContain(card);
  });

  it('o formulário de adiantar só aparece a pedido', async () => {
    await openBoard();
    const toggle = screen.getByRole('button', { name: '+ Adiantar' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('Adiantar a')).toBeNull();

    fireEvent.click(toggle);
    expect(screen.getByLabelText('Adiantar a')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Adiantar a')).toBeNull();
  });

  it('na quinzena fechada, o cartão só mostra: nem parcela, nem adiantar', async () => {
    stubFetch({ period: { ...TALLY.period, status: 'CLOSED' } });
    await openBoard();
    const card = screen.getByRole('region', { name: 'Adiantamentos' });
    expect(within(card).getByText('R$ 600,00')).toBeDefined();
    expect(within(card).queryByRole('textbox')).toBeNull();
    expect(within(card).queryByRole('button')).toBeNull();
  });

  it('cobra a parcela que o operador digitou, e não uma que ele não pediu', async () => {
    await openBoard();
    await screen.findByText('Adiantamentos');

    fireEvent.change(screen.getByLabelText('Parcela de Alfa Fulano'), {
      target: { value: '150,00' },
    });
    fireEvent.click(screen.getByText('Cobrar'));

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.url).toContain(
      '/periodos/quinzena-2/adiantamentos/adiantamento-1/parcela',
    );
    expect(posted[0]?.body).toEqual({ amountCents: 15000 });
  });

  it('registra um adiantamento pelo valor cheio', async () => {
    await openBoard();
    fireEvent.click(await screen.findByText('+ Adiantar'));
    fireEvent.change(screen.getByLabelText('Adiantar a'), {
      target: { value: 'func-01' },
    });
    fireEvent.change(screen.getByLabelText('R$'), {
      target: { value: '900' },
    });
    fireEvent.click(screen.getByText('Registrar adiantamento'));

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.url).toBe('/api/funcionarios/func-01/adiantamentos');
    expect(posted[0]?.body).toEqual({ totalCents: 90000 });
  });

  it('lê o separador de milhar como milhar, e não como vírgula', async () => {
    // "1.200" virava Number("1.200"), que é 1,2: o adiantamento de mil e
    // duzentos reais era gravado como R$ 1,20.
    await openBoard();
    fireEvent.click(await screen.findByText('+ Adiantar'));
    fireEvent.change(screen.getByLabelText('Adiantar a'), {
      target: { value: 'func-01' },
    });
    fireEvent.change(screen.getByLabelText('R$'), {
      target: { value: '1.200' },
    });
    fireEvent.click(screen.getByText('Registrar adiantamento'));

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.body).toEqual({ totalCents: 120000 });
  });
});

describe('quem foi transferido no meio da quinzena', () => {
  it('aparece na obra antiga dizendo onde é pago, sem recibo por aqui', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const common = shared(url);
        if (common !== undefined) return common;
        const body =
          url === '/api/obras'
            ? SITES
            : url.endsWith('/apuracao')
              ? TALLY
              : url.endsWith('/calculo')
                ? {
                    ...CALCULATION,
                    workers: [
                      {
                        id: 'func-01',
                        name: 'Alfa Fulano',
                        regime: 'PROPRIO',
                        dailyWage: null,
                        breakdown: null,
                        paidAt: 'Obra Travessa Fictícia',
                      },
                    ],
                  }
                : [];
        return Promise.resolve(new Response(JSON.stringify(body)));
      }),
    );
    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();

    expect(
      await screen.findByText('paga em Obra Travessa Fictícia'),
    ).toBeDefined();
    expect(screen.queryByTitle(/Ver recibo/)).toBeNull();
  });
});

describe('a closed period', () => {
  it('records nothing and offers the receipt instead', async () => {
    stubFetch({
      period: { ...TALLY.period, status: 'CLOSED' },
    });
    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();

    expect(await screen.findByText(/Quinzena fechada/)).toBeDefined();
    const cell = screen.getByLabelText('Alfa Fulano, 16/08/2026 — Falta');
    expect(cell.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(cell);
    expect(screen.queryByRole('menu')).toBeNull();

    // O valor a receber é o caminho para o recibo, e sai do cálculo.
    expect(screen.getByTitle(/^Ver recibo/).textContent).toBe('R$ 343,88');
  });
});

describe('o saldo do adiantamento', () => {
  it('avisa no valor a receber que ainda falta pagar', async () => {
    // O saldo muda o total das próximas quinzenas sem aparecer nesta. Quem
    // confere precisa saber que ele existe antes de abrir o recibo.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const common = shared(url);
        if (common !== undefined) return common;
        if (url === '/api/obras') return new Response(JSON.stringify(SITES));
        if (url.endsWith('/apuracao'))
          return new Response(
            JSON.stringify({
              ...TALLY,
              period: { ...TALLY.period, status: 'CLOSED' },
            }),
          );
        if (url.endsWith('/calculo'))
          return new Response(
            JSON.stringify({
              ...CALCULATION,
              workers: [
                {
                  ...CALCULATION.workers[0],
                  breakdown: {
                    ...CALCULATION.workers[0]?.breakdown,
                    advance: { cents: 12000, formatted: 'R$ 120,00' },
                    advanceBalance: { cents: 12000, formatted: 'R$ 120,00' },
                  },
                },
              ],
            }),
          );
        return new Response(JSON.stringify({}));
      }),
    );

    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();

    expect(
      await screen.findByTitle(
        'Ver recibo — gratificação perdida por falta ou meia diária no período; ainda faltam R$ 120,00 do adiantamento',
      ),
    ).toBeDefined();
  });
});

describe('quem está fora do cálculo', () => {
  it('aparece marcado, e não como R$ 0,00 nem em branco', async () => {
    // Zero afirmaria que a pessoa não tem nada a receber. O que o sistema sabe
    // é outra coisa: que ninguém fez a conta dela. E sumir com ela seria o
    // sistema esquecendo uma pessoa.
    stubFetch({
      period: { ...TALLY.period, status: 'CLOSED' },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const common = shared(url);
        if (common !== undefined) return common;
        if (url === '/api/obras') return new Response(JSON.stringify(SITES));
        if (url.endsWith('/apuracao'))
          return new Response(
            JSON.stringify({
              ...TALLY,
              period: { ...TALLY.period, status: 'CLOSED' },
            }),
          );
        if (url.endsWith('/calculo'))
          return new Response(
            JSON.stringify({
              ...CALCULATION,
              workers: [
                {
                  ...CALCULATION.workers[0],
                  regime: 'FORA_DO_CALCULO',
                  breakdown: {
                    ...CALCULATION.workers[0]?.breakdown,
                    outOfCalculation: true,
                    toReceive: { cents: 0, formatted: 'R$ 0,00' },
                  },
                },
              ],
            }),
          );
        return new Response(JSON.stringify({}));
      }),
    );

    render(<App />);
    (await screen.findAllByText('16/08/2026 a 31/08/2026'))[0]?.click();

    expect(await screen.findByText('fora do cálculo')).toBeDefined();
    // E não oferece recibo, porque não há recibo do outro lado.
    expect(screen.queryByTitle('Ver recibo')).toBeNull();
    // Mas a pessoa continua na grade.
    expect(
      screen.getByRole('rowheader', { name: 'Alfa Fulano' }),
    ).toBeDefined();
  });
});

describe('o cadastro de funcionários', () => {
  const openRegistration = async (): Promise<void> => {
    render(<App />);
    (await screen.findAllByText('cadastro'))[0]?.click();
    await screen.findByText('Funcionários');
  };

  it('avisa que mexer aqui não move quinzena já fechada', async () => {
    // É o motivo inteiro de a base ser congelada, e quem edita precisa saber
    // disso antes de editar, não depois.
    await openRegistration();
    expect(
      screen.getByText(/nenhuma quinzena já fechada se\s+move/),
    ).toBeDefined();
  });

  it('escreve dinheiro como o resto do sistema escreve', async () => {
    // O campo mostrava `163.5` — ponto, e sem os centavos — num sistema que
    // escreve R$ 163,50 em todo lugar. Um número escrito de dois jeitos ensina
    // quem lê a duvidar de qual dos dois é o certo.
    await openRegistration();

    expect(
      (screen.getByLabelText('Diária de Alfa Fulano') as HTMLInputElement)
        .value,
    ).toBe('163,50');
    expect(
      (screen.getByLabelText('Auxílio de Delta Beltrano') as HTMLInputElement)
        .value,
    ).toBe('54,00');
  });

  it('mostra diária ausente como ausente, e não como R$ 0,00', async () => {
    await openRegistration();
    const semDiaria = screen.getByLabelText(
      'Diária de Delta Beltrano',
    ) as HTMLInputElement;

    expect(semDiaria.value).toBe('');
    expect(semDiaria.placeholder).toBe('sem diária');
  });

  it('salva o que foi digitado, em centavos', async () => {
    await openRegistration();
    fireEvent.change(screen.getByLabelText('Diária de Alfa Fulano'), {
      target: { value: '250,00' },
    });
    fireEvent.click(screen.getAllByText('Salvar')[0] as HTMLElement);

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.method).toBe('PATCH');
    expect(posted[0]?.url).toBe('/api/funcionarios/func-01');
    expect(posted[0]?.body).toMatchObject({
      regime: 'PROPRIO',
      dailyWageCents: 25000,
    });
  });

  it('recusa valor que não entende, em vez de mandar ausente ou zero', async () => {
    // "1.200,00" virava NaN, e NaN virava auxílio zero sem ninguém ver.
    await openRegistration();
    fireEvent.change(screen.getByLabelText('Auxílio de Alfa Fulano'), {
      target: { value: '1.200,00' },
    });
    fireEvent.click(screen.getAllByText('Salvar')[0] as HTMLElement);
    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.body).toMatchObject({ allowanceCents: 120000 });

    fireEvent.change(screen.getByLabelText('Auxílio de Alfa Fulano'), {
      target: { value: 'mil' },
    });
    fireEvent.click(screen.getAllByText('Salvar')[0] as HTMLElement);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'O auxílio: "mil" não é um valor em reais.',
    );
    expect(posted).toHaveLength(1);
  });

  it('edita quem a pessoa é junto com o que ela recebe', async () => {
    await openRegistration();
    fireEvent.change(screen.getByLabelText('Função de Alfa Fulano'), {
      target: { value: 'Mestre de obras' },
    });
    fireEvent.change(screen.getByLabelText('Vínculo de Alfa Fulano'), {
      target: { value: 'SEM_CARTEIRA' },
    });
    fireEvent.click(screen.getAllByText('Salvar')[0] as HTMLElement);

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.body).toEqual({
      name: 'Alfa Fulano',
      role: 'Mestre de obras',
      bond: 'SEM_CARTEIRA',
      notes: '',
      regime: 'PROPRIO',
      dailyWageCents: 16350,
      allowanceCents: 0,
    });
  });

  it('cadastra alguém novo na obra, pela última linha', async () => {
    await openRegistration();
    fireEvent.change(screen.getByLabelText('Nome do novo funcionário'), {
      target: { value: 'Bravo Sicrano' },
    });
    fireEvent.change(screen.getByLabelText('Função do novo funcionário'), {
      target: { value: 'Carpinteiro' },
    });
    fireEvent.change(screen.getByLabelText('Diária do novo funcionário'), {
      target: { value: '180,00' },
    });
    fireEvent.change(screen.getByLabelText('Admissão do novo funcionário'), {
      target: { value: '2026-09-14' },
    });
    fireEvent.click(screen.getByText('Cadastrar'));

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.method).toBe('POST');
    expect(posted[0]?.url).toBe('/api/obras/obra-1/funcionarios');
    expect(posted[0]?.body).toMatchObject({
      admittedOn: '2026-09-14',
      name: 'Bravo Sicrano',
      role: 'Carpinteiro',
      bond: 'NAO_INFORMADO',
      regime: 'PROPRIO',
      dailyWageCents: 18000,
      allowanceCents: 0,
    });
  });

  it('registra a saída pela data, antes de salvar o resto', async () => {
    await openRegistration();
    fireEvent.change(screen.getByLabelText('Saída de Alfa Fulano'), {
      target: { value: '2026-08-21' },
    });
    fireEvent.click(screen.getAllByText('Salvar')[0] as HTMLElement);

    await waitFor(() => {
      expect(posted).toHaveLength(2);
    });
    expect(posted[0]).toMatchObject({
      method: 'PUT',
      url: '/api/funcionarios/func-01/vinculo',
      body: { start: '2026-01-05', end: '2026-08-21' },
    });
    expect(posted[1]?.method).toBe('PATCH');
  });

  it('troca os apelidos de alguém pela rota deles, só quando mudaram', async () => {
    await openRegistration();
    fireEvent.change(screen.getByLabelText('Apelidos de Alfa Fulano'), {
      target: { value: 'Alfinha, Alfa ' },
    });
    fireEvent.click(screen.getAllByText('Salvar')[0] as HTMLElement);

    await waitFor(() => {
      expect(posted).toHaveLength(2);
    });
    expect(posted[1]).toMatchObject({
      method: 'PUT',
      url: '/api/funcionarios/func-01/apelidos',
      body: { nicknames: ['Alfinha', 'Alfa'] },
    });
  });

  it('não mexe no vínculo quando as datas não mudaram', async () => {
    await openRegistration();
    fireEvent.click(screen.getAllByText('Salvar')[0] as HTMLElement);
    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.method).toBe('PATCH');
  });

  it('transfere para outra obra a partir de um dia, só quem está com vínculo aberto', async () => {
    await openRegistration();
    const form = screen.getByRole('form', {
      name: 'Transferir para outra obra',
    });
    const [quem, obra] = Array.from(form.querySelectorAll('select'));
    // Delta Beltrano já saiu: não há o que transferir.
    expect(quem?.textContent).not.toContain('Delta Beltrano');

    fireEvent.change(quem as HTMLSelectElement, {
      target: { value: 'func-01' },
    });
    fireEvent.change(obra as HTMLSelectElement, {
      target: { value: 'obra-2' },
    });
    fireEvent.change(form.querySelector('input') as HTMLInputElement, {
      target: { value: '2026-08-24' },
    });
    fireEvent.click(screen.getByText('Transferir', { selector: 'button' }));

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]).toMatchObject({
      method: 'POST',
      url: '/api/funcionarios/func-01/transferencia',
      body: { siteId: 'obra-2', day: '2026-08-24' },
    });
  });

  it('oferece readmitir só a quem já saiu', async () => {
    await openRegistration();
    expect(screen.queryByLabelText('Readmissão de Alfa Fulano')).toBeNull();

    fireEvent.change(screen.getByLabelText('Readmissão de Delta Beltrano'), {
      target: { value: '2026-09-01' },
    });
    fireEvent.click(screen.getByText('Readmitir'));
    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]).toMatchObject({
      method: 'POST',
      url: '/api/funcionarios/func-02/readmissao',
      body: { day: '2026-09-01' },
    });
  });

  it('salva a obra inteira de uma vez, e só as linhas alteradas', async () => {
    // O gesto de quem acabou de cadastrar uma obra e vai preencher diária e
    // admissão de todo mundo: uma pessoa por vez é onde o erro de digitação
    // entra.
    await openRegistration();
    expect(screen.getByText('Nada alterado').hasAttribute('disabled')).toBe(
      true,
    );

    fireEvent.change(screen.getByLabelText('Diária de Alfa Fulano'), {
      target: { value: '250,00' },
    });
    fireEvent.change(screen.getByLabelText('Função de Delta Beltrano'), {
      target: { value: 'Encarregado' },
    });
    fireEvent.click(screen.getByText('Salvar 2 linhas alteradas'));

    await waitFor(() => {
      expect(posted).toHaveLength(2);
    });
    // Duas linhas mudaram, duas requisições: a terceira pessoa não existe, e a
    // não alterada não é reenviada.
    expect(posted.map((each) => each.url)).toEqual([
      '/api/funcionarios/func-01',
      '/api/funcionarios/func-02',
    ]);
    expect(posted[0]?.body).toMatchObject({ dailyWageCents: 25000 });
    expect(posted[1]?.body).toMatchObject({ role: 'Encarregado' });
  });

  it('para na linha recusada, e diz de quem ela é', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if ((init?.method ?? 'GET') === 'GET') {
          const common = shared(url);
          if (common !== undefined) return common;
        }
        const method = init?.method ?? 'GET';
        if (method !== 'GET') {
          posted.push({ url, method, body: undefined });
          if (url === '/api/funcionarios/func-02') {
            return new Response(
              JSON.stringify({
                erro: 'Quem entra no cálculo precisa de valor de diária.',
              }),
              { status: 400 },
            );
          }
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
        const body =
          url === '/api/obras'
            ? SITES
            : url === '/api/obras/obra-1'
              ? { ...SITES[0], periods: undefined }
              : url.endsWith('/funcionarios')
                ? REGISTRATION
                : {};
        return new Response(JSON.stringify(body));
      }),
    );
    render(<App />);
    (await screen.findAllByText('cadastro'))[0]?.click();
    await screen.findByText('Funcionários');

    fireEvent.change(screen.getByLabelText('Diária de Alfa Fulano'), {
      target: { value: '250,00' },
    });
    fireEvent.change(screen.getByLabelText('Regime de Delta Beltrano'), {
      target: { value: 'PROPRIO' },
    });
    fireEvent.click(screen.getByText('Salvar 2 linhas alteradas'));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Delta Beltrano: Quem entra no cálculo precisa de valor de diária.',
    );
    // A primeira linha foi gravada; a recusada parou a fila.
    expect(posted.map((each) => each.url)).toEqual([
      '/api/funcionarios/func-01',
      '/api/funcionarios/func-02',
    ]);
  });

  it('manda ausente como ausente ao limpar o campo', async () => {
    // Campo vazio é `null`, e não zero: zero afirmaria que a pessoa ganha nada
    // por dia, que é outra coisa.
    await openRegistration();
    fireEvent.change(screen.getByLabelText('Diária de Alfa Fulano'), {
      target: { value: '' },
    });
    fireEvent.click(screen.getAllByText('Salvar')[0] as HTMLElement);

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.body).toMatchObject({ dailyWageCents: null });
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
