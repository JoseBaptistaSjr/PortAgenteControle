import type {
  AdvanceView,
  RegistrationView,
  CalculationView,
  CompanyView,
  PeriodTallyView,
  ReceiptView,
  SiteDetails,
  SiteSummaryView,
  SiteSummary,
  CompanyDashboard,
  CompanyPeriod,
  HistoryLine,
  PersonView,
  SiteChange,
  AgendaView,
  FoundView,
  CheckpointKind,
  CheckpointStatus,
  CheckpointView,
  MovementSource,
  LeaveKind,
  WhereaboutsView,
  SiteDetailView,
  ReminderView,
  SiteView,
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
  // Toda escrita vai como JSON, mesmo a que não tem nada a dizer: a API recusa
  // escrita em outro formato, porque é assim que uma página aberta no mesmo
  // navegador deixa de conseguir escrever nela (ADR 0024). O botão sem corpo —
  // abrir, fechar, apagar — manda `{}`: "é JSON" com corpo vazio o servidor
  // também recusa, e foi o que parava todos eles uma vez.
  const method = (init?.method ?? 'GET').toUpperCase();
  const body = init?.body ?? (method === 'GET' ? null : '{}');
  const headers = new Headers(init?.headers);
  if (body !== null) headers.set('Content-Type', 'application/json');
  const response = await fetch(`/api${path}`, { ...init, body, headers });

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

/** O cadastro de uma pessoa, como a API o recebe. Diária `null` é ausente. */
export interface RegistrationValues {
  readonly name: string;
  readonly role: string;
  readonly bond: string;
  readonly notes: string;
  readonly regime: string;
  readonly dailyWageCents: number | null;
  readonly allowanceCents: number;
}

/** Data escolhida vira parâmetro; vazia, a API decide com o relógio dela. */
function query(name: string, value: string): string {
  return value === '' ? '' : `?${name}=${value}`;
}

/** O que o ciclo da tela quer dizer, no vocabulário da API. */
function kindOf(choice: EntryChoice): string {
  if (choice === 'SICK_NOTE') return 'SICK_NOTE';
  if (choice === 'ABSENCE' || choice === 'ABSENCE_WAIVED') return 'ABSENCE';
  if (choice === 'HALF_DAY' || choice === 'HALF_DAY_WAIVED') return 'HALF_DAY';
  return 'WORKED';
}

export const api = {
  sites: () => request<readonly SiteSummary[]>('/obras'),

  /** A agenda de um mês; sem mês, o de hoje. */
  agenda: (month?: string) =>
    request<AgendaView>(`/lembretes${query('mes', month ?? '')}`),

  addReminder: (day: string, text: string) =>
    request<ReminderView>('/lembretes', {
      method: 'POST',
      body: JSON.stringify({ day, text }),
    }),

  /** Concluir, ou voltar atrás: concluir não apaga. */
  markReminder: (id: string, done: boolean) =>
    request<{ id: string; done: boolean }>(`/lembretes/${id}/concluido`, {
      method: 'PUT',
      body: JSON.stringify({ done }),
    }),

  deleteReminder: (id: string) =>
    request<{ ok: boolean }>(`/lembretes/${id}`, { method: 'DELETE' }),

  /** O histórico, do mais recente; `before` é o id da última linha já lida. */
  history: (limit: number, before?: number) =>
    request<readonly HistoryLine[]>(
      `/historico?limite=${limit}${before === undefined ? '' : `&antes=${before}`}`,
    ),

  /** Todos os fechamentos da empresa, os arquivados inclusive. */
  periods: () => request<readonly CompanyPeriod[]>('/periodos'),

  /** O painel da empresa: a quinzena em apuração e o que pede atenção. */
  dashboard: () => request<CompanyDashboard>('/painel'),

  /** A empresa que emite o recibo. */
  company: () => request<CompanyView>('/empresa'),

  /** Gravar a empresa. `logo` ausente mantém o que está; `null` tira. */
  saveCompany: (values: {
    readonly name: string;
    readonly city: string;
    readonly logo?: string | null;
  }) =>
    request<CompanyView>('/empresa', {
      method: 'PUT',
      body: JSON.stringify(values),
    }),

  /** O logo, por endereço — é imagem, e quem exibe é o navegador. */
  companyLogoUrl: () => '/api/empresa/logo',

  site: (siteId: string) => request<SiteDetailView>(`/obras/${siteId}`),

  /** Trocar os apelidos de uma obra ou de uma pessoa, de uma vez. */
  setSiteNicknames: (siteId: string, nicknames: readonly string[]) =>
    request<{ nicknames: readonly string[] }>(`/obras/${siteId}/apelidos`, {
      method: 'PUT',
      body: JSON.stringify({ nicknames }),
    }),

  setWorkerNicknames: (workerId: string, nicknames: readonly string[]) =>
    request<{ nicknames: readonly string[] }>(
      `/funcionarios/${workerId}/apelidos`,
      { method: 'PUT', body: JSON.stringify({ nicknames }) },
    ),

  /** Os checkpoints do encarregado de uma obra, da coleta mais recente. */
  checkpoints: (siteId: string) =>
    request<readonly CheckpointView[]>(`/obras/${siteId}/checkpoints`),

  addCheckpoint: (
    siteId: string,
    checkpoint: {
      readonly collectedOn: string;
      readonly kind: CheckpointKind;
      readonly coversFrom: string;
      readonly coversTo: string;
      readonly reportedBy: string;
      readonly receivedBy: string;
      readonly summary: string;
      readonly notes: string;
    },
  ) =>
    request<{ id: string }>(`/obras/${siteId}/checkpoints`, {
      method: 'POST',
      body: JSON.stringify(checkpoint),
    }),

  setCheckpointStatus: (siteId: string, id: string, status: CheckpointStatus) =>
    request<{ id: string }>(`/obras/${siteId}/checkpoints/${id}/situacao`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  deleteCheckpoint: (siteId: string, id: string) =>
    request<{ ok: boolean }>(`/obras/${siteId}/checkpoints/${id}`, {
      method: 'DELETE',
    }),

  /** Afastado, de férias ou sumido: um período, com o fim em aberto ou não. */
  addLeave: (
    workerId: string,
    leave: {
      readonly kind: LeaveKind;
      readonly start: string;
      readonly end: string;
      readonly note: string;
    },
  ) =>
    request<{ id: string }>(`/funcionarios/${workerId}/situacoes`, {
      method: 'POST',
      body: JSON.stringify(leave),
    }),

  endLeave: (workerId: string, leaveId: string, end: string) =>
    request<{ id: string }>(
      `/funcionarios/${workerId}/situacoes/${leaveId}/fim`,
      { method: 'PUT', body: JSON.stringify({ end }) },
    ),

  deleteLeave: (workerId: string, leaveId: string) =>
    request<{ ok: boolean }>(`/funcionarios/${workerId}/situacoes/${leaveId}`, {
      method: 'DELETE',
    }),

  /** Onde a pessoa esteve: vínculo e movimentações temporárias. */
  /** Onde a pessoa esteve; com a quinzena, só o que toca nela. */
  whereabouts: (workerId: string, periodId?: string) =>
    request<WhereaboutsView>(
      `/funcionarios/${workerId}/onde-esteve${periodId === undefined ? '' : `?periodo=${periodId}`}`,
    ),

  /** Registro, e só registro: não muda a obra, a grade nem o pagamento. */
  addMovement: (
    workerId: string,
    movement: {
      readonly toSiteId: string;
      readonly start: string;
      readonly end: string;
      readonly reason: string;
      readonly reportedBy: string;
      readonly source: MovementSource;
    },
  ) =>
    request<{ id: string }>(`/funcionarios/${workerId}/movimentacoes`, {
      method: 'POST',
      body: JSON.stringify(movement),
    }),

  deleteMovement: (workerId: string, movementId: string) =>
    request<{ ok: boolean }>(
      `/funcionarios/${workerId}/movimentacoes/${movementId}`,
      { method: 'DELETE' },
    ),

  /** Obra ou pessoa pelo nome, ou como é chamada. */
  search: (text: string) =>
    request<readonly FoundView[]>(`/busca?q=${encodeURIComponent(text)}`),

  /** Cadastrar uma obra. O identificador sai do nome, na API. */
  createSite: (details: SiteDetails) =>
    request<SiteView>('/obras', {
      method: 'POST',
      body: JSON.stringify(details),
    }),

  updateSite: (siteId: string, details: SiteDetails) =>
    request<SiteView>(`/obras/${siteId}`, {
      method: 'PATCH',
      body: JSON.stringify(details),
    }),

  /** Tira a obra do painel sem apagar nada. Obra com gente cadastrada recusa. */
  deactivateSite: (siteId: string) =>
    request<SiteView>(`/obras/${siteId}/desativacao`, { method: 'POST' }),

  reactivateSite: (siteId: string) =>
    request<SiteView>(`/obras/${siteId}/reativacao`, { method: 'POST' }),

  tally: (periodId: string, siteId: string) =>
    request<PeriodTallyView>(`/periodos/${periodId}/obras/${siteId}/apuracao`),

  /** Os números da obra na quinzena, para o topo da apuração. */
  /** As últimas alterações da obra na quinzena, da mais recente. */
  siteChanges: (periodId: string, siteId: string) =>
    request<readonly SiteChange[]>(
      `/periodos/${periodId}/obras/${siteId}/historico?limite=5`,
    ),

  summary: (periodId: string, siteId: string) =>
    request<SiteSummaryView>(`/periodos/${periodId}/obras/${siteId}/resumo`),

  calculation: (periodId: string, siteId: string) =>
    request<CalculationView>(`/periodos/${periodId}/obras/${siteId}/calculo`),

  receipt: (periodId: string, siteId: string, workerId: string) =>
    request<ReceiptView>(
      `/periodos/${periodId}/obras/${siteId}/funcionarios/${workerId}/recibo`,
    ),

  record: (
    periodId: string,
    siteId: string,
    workerId: string,
    day: string,
    choice: EntryChoice,
  ) => {
    const base = `/periodos/${periodId}/obras/${siteId}/lancamentos`;
    if (choice === 'NONE') {
      return request<{ ok: boolean }>(`${base}/${workerId}/${day}`, {
        method: 'DELETE',
      });
    }
    return request<{ ok: boolean }>(base, {
      method: 'POST',
      body: JSON.stringify({
        workerId,
        day,
        kind: kindOf(choice),
        waived:
          choice === 'ABSENCE_WAIVED' || choice === 'HALF_DAY_WAIVED'
            ? true
            : undefined,
      }),
    });
  },

  /**
   * As folhas de ponto, por endereço — como o recibo, quem exibe é o
   * navegador. Sem data, a API usa a semana de hoje, ou hoje.
   */
  weeklySheetUrl: (siteId: string, week: string) =>
    `/api/obras/${siteId}/folha-semanal.pdf${query('semana', week)}`,

  dailySheetUrl: (siteId: string, day: string) =>
    `/api/obras/${siteId}/folha-diaria.pdf${query('dia', day)}`,

  weekOfDailySheetsUrl: (siteId: string, week: string) =>
    `/api/obras/${siteId}/folhas-da-semana.pdf${query('semana', week)}`,

  allWeeklySheetsUrl: (week: string) =>
    `/api/folhas-semanais.pdf${query('semana', week)}`,

  allDailySheetsUrl: (day: string) =>
    `/api/folhas-diarias.pdf${query('dia', day)}`,

  /** O fechamento mensal (AAAA-MM), da empresa ou de uma obra. */
  monthlyUrl: (month: string, siteId?: string) =>
    `/api/fechamento-mensal.pdf${query('mes', month)}${
      siteId === undefined ? '' : `&obra=${encodeURIComponent(siteId)}`
    }`,

  /** A cesta básica do mês (AAAA-MM), da empresa ou de uma obra. */
  basketUrl: (month: string, siteId?: string) =>
    `/api/cesta-basica.pdf${query('mes', month)}${
      siteId === undefined ? '' : `&obra=${encodeURIComponent(siteId)}`
    }`,

  /** Endereço, não requisição: o PDF é aberto pelo navegador, que sabe
   * exibi-lo melhor do que qualquer coisa que a tela fizesse com os bytes. */
  receiptsPdfUrl: (periodId: string, siteId: string) =>
    `/api/periodos/${periodId}/obras/${siteId}/recibos.pdf`,

  receiptPdfUrl: (periodId: string, siteId: string, workerId: string) =>
    `/api/periodos/${periodId}/obras/${siteId}/funcionarios/${workerId}/recibo.pdf`,

  /**
   * Os recibos manuais: o valor digitado, sem apuração por trás. Não grava
   * nada, e por isso é endereço, como os outros documentos — cada linha é
   * `pessoa:salário:gratificação`, em centavos, e o vazio fica vazio.
   */
  manualReceiptsUrl: (
    day: string,
    lines: ReadonlyArray<{
      readonly workerId: string;
      readonly amountCents: number | null;
      readonly bonusCents: number | null;
    }>,
  ) =>
    `/api/recibos-manuais.pdf?dia=${day}&linhas=${lines
      .map((line) =>
        [
          encodeURIComponent(line.workerId),
          line.amountCents ?? '',
          line.bonusCents ?? '',
        ].join(':'),
      )
      .join(',')}`,

  /** Todas as pessoas da empresa, com a obra de cada uma. */
  people: () => request<readonly PersonView[]>('/funcionarios'),

  registration: (siteId: string) =>
    request<readonly RegistrationView[]>(`/obras/${siteId}/funcionarios`),

  /** Cadastrar alguém numa obra. A admissão é obrigatória. */
  createWorker: (
    siteId: string,
    values: RegistrationValues,
    admittedOn: string,
  ) =>
    request<RegistrationView>(`/obras/${siteId}/funcionarios`, {
      method: 'POST',
      body: JSON.stringify({ ...values, admittedOn }),
    }),

  /** Corrigir as datas do último vínculo. Saída `null` é vínculo aberto — e
   * preencher a saída é registrar que a pessoa saiu. */
  correctEmployment: (workerId: string, start: string, end: string | null) =>
    request<RegistrationView>(`/funcionarios/${workerId}/vinculo`, {
      method: 'PUT',
      body: JSON.stringify({ start, end }),
    }),

  /** Transferir para outra obra a partir de um dia. Não é saída. */
  transfer: (workerId: string, siteId: string, day: string) =>
    request<RegistrationView>(`/funcionarios/${workerId}/transferencia`, {
      method: 'POST',
      body: JSON.stringify({ siteId, day }),
    }),

  /** Readmitir: abre um vínculo novo, e os antigos ficam como estavam. */
  readmit: (workerId: string, day: string) =>
    request<RegistrationView>(`/funcionarios/${workerId}/readmissao`, {
      method: 'POST',
      body: JSON.stringify({ day }),
    }),

  /** Mudar o cadastro. Vale para a quinzena aberta e dali para a frente — a
   * quinzena fechada não se move. */
  updateRegistration: (workerId: string, values: RegistrationValues) =>
    request<{ ok: boolean }>(`/funcionarios/${workerId}`, {
      method: 'PATCH',
      body: JSON.stringify(values),
    }),

  advances: (periodId: string, siteId: string) =>
    request<readonly AdvanceView[]>(
      `/periodos/${periodId}/obras/${siteId}/adiantamentos`,
    ),

  /** Registrar um adiantamento pelo valor cheio. As parcelas vêm depois. */
  recordAdvance: (workerId: string, totalCents: number) =>
    request<{ id: string }>(`/funcionarios/${workerId}/adiantamentos`, {
      method: 'POST',
      body: JSON.stringify({ totalCents }),
    }),

  /** Cobrar uma parcela neste fechamento, ou trocar a que estava cobrada. */
  chargeInstalment: (
    periodId: string,
    advanceId: string,
    amountCents: number,
  ) =>
    request<{ ok: boolean }>(
      `/periodos/${periodId}/adiantamentos/${advanceId}/parcela`,
      { method: 'POST', body: JSON.stringify({ amountCents }) },
    ),

  /** Abonar o dia de uma obra inteira — o feriado. */
  waiveDay: (periodId: string, siteId: string, day: string) =>
    request<{ changed: number }>(
      `/periodos/${periodId}/obras/${siteId}/abono-do-dia`,
      { method: 'POST', body: JSON.stringify({ day }) },
    ),

  /** Desfazer o abono do dia: volta exatamente o que havia antes do gesto. */
  unwaiveDay: (periodId: string, siteId: string, day: string) =>
    request<{ changed: number }>(
      `/periodos/${periodId}/obras/${siteId}/abono-do-dia/${day}`,
      { method: 'DELETE' },
    ),

  /** Descobrar: este fechamento volta a não descontar nada. */
  dropInstalment: (periodId: string, advanceId: string) =>
    request<{ ok: boolean }>(
      `/periodos/${periodId}/adiantamentos/${advanceId}/parcela`,
      { method: 'DELETE' },
    ),

  /** O relatório do fechamento, da empresa inteira, em PDF. */
  closingReportUrl: (periodId: string) =>
    `/api/periodos/${periodId}/relatorio-fechamento.pdf`,

  /** O relatório de remuneração em PDF: de uma obra, ou da empresa inteira. */
  wageReportUrl: (periodId: string, siteId?: string) =>
    `/api/periodos/${periodId}/relatorio-remuneracao.pdf${
      siteId === undefined ? '' : `?obra=${encodeURIComponent(siteId)}`
    }`,

  /** A observação do período. Texto vazio apaga o recado. */
  saveNote: (periodId: string, workerId: string, text: string) =>
    request<{ text: string }>(
      `/periodos/${periodId}/funcionarios/${workerId}/observacao`,
      { method: 'PUT', body: JSON.stringify({ text }) },
    ),

  /** Criar um fechamento com as datas escolhidas. Ele nasce não aberto. */
  createPeriod: (start: string, end: string) =>
    request<{ id: string; status: string }>('/periodos', {
      method: 'POST',
      body: JSON.stringify({ start, end }),
    }),

  /** Abrir o fechamento: daqui em diante ele recebe lançamento. */
  openPeriod: (periodId: string) =>
    request<{ id: string; status: string }>(`/periodos/${periodId}/abertura`, {
      method: 'POST',
    }),

  /** Fechar é a revisão da empresa inteira, e por isso não leva obra. É o
   * ato que congela a base. */
  close: (periodId: string) =>
    request<{ id: string; status: string }>(
      `/periodos/${periodId}/fechamento`,
      { method: 'POST' },
    ),

  /** Reabrir para corrigir. A diária congelada no fechamento continua valendo. */
  reopen: (periodId: string) =>
    request<{ id: string; status: string }>(
      `/periodos/${periodId}/reabertura`,
      { method: 'POST' },
    ),

  /** Tirar da lista do dia a dia, e trazer de volta. Continua fechado. */
  archive: (periodId: string) =>
    request<{ id: string; archivedOn: string | null }>(
      `/periodos/${periodId}/arquivamento`,
      { method: 'POST' },
    ),

  unarchive: (periodId: string) =>
    request<{ id: string; archivedOn: string | null }>(
      `/periodos/${periodId}/desarquivamento`,
      { method: 'POST' },
    ),
};
