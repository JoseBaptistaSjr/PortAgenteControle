import type { FastifyInstance } from 'fastify';
import { Money, WorkDates } from '@portagentecontrole/domain';
import type { HistoryRecord, Repository } from './repository.js';

/**
 * O histórico de alterações: toda escrita que deu certo deixa uma linha.
 *
 * Quem grava é o servidor, num gancho, e não cada rota — uma rota que
 * precisasse lembrar de gravar seria a rota que um dia esquece. E toda rota de
 * escrita precisa de um rótulo aqui: a que nascer sem ele **impede o servidor
 * de subir**, com a mensagem dizendo qual é. É assim que nenhuma escapa.
 *
 * O "quem" não existe: a instância real é de uma pessoa, na rede do escritório,
 * sem login (ADR 0003, revisto no ADR 0013). O histórico diz o quê e quando.
 */

/** O que cada escrita quer dizer, como se lê na tela. */
export const ACTIONS: Readonly<Record<string, string>> = {
  'PUT /empresa': 'Alterou os dados da empresa',
  'POST /obras': 'Cadastrou uma obra',
  'PATCH /obras/:siteId': 'Alterou uma obra',
  'POST /obras/:siteId/desativacao': 'Desativou uma obra',
  'POST /obras/:siteId/reativacao': 'Reativou uma obra',
  'POST /obras/:siteId/funcionarios': 'Cadastrou um funcionário',
  'PATCH /funcionarios/:workerId': 'Alterou o cadastro de um funcionário',
  'POST /funcionarios/:workerId/saida': 'Registrou a saída de um funcionário',
  'POST /funcionarios/:workerId/readmissao': 'Readmitiu um funcionário',
  'POST /funcionarios/:workerId/transferencia':
    'Transferiu um funcionário de obra',
  'PUT /funcionarios/:workerId/vinculo': 'Corrigiu as datas de um vínculo',
  'POST /funcionarios/:workerId/adiantamentos': 'Registrou um adiantamento',
  'POST /periodos': 'Criou um fechamento',
  'POST /periodos/:periodId/abertura': 'Abriu um fechamento',
  'POST /periodos/:periodId/fechamento': 'Fechou a quinzena',
  'POST /periodos/:periodId/reabertura': 'Reabriu a quinzena',
  'POST /periodos/:periodId/arquivamento': 'Arquivou um fechamento',
  'POST /periodos/:periodId/desarquivamento': 'Desarquivou um fechamento',
  'POST /periodos/:periodId/obras/:siteId/lancamentos': 'Lançou um dia',
  'DELETE /periodos/:periodId/obras/:siteId/lancamentos/:workerId/:day':
    'Apagou o lançamento de um dia',
  'POST /periodos/:periodId/obras/:siteId/abono-do-dia':
    'Abonou o dia da obra inteira',
  'DELETE /periodos/:periodId/obras/:siteId/abono-do-dia/:day':
    'Desfez o abono do dia da obra',
  'PUT /periodos/:periodId/funcionarios/:workerId/observacao':
    'Escreveu a observação da quinzena',
  'POST /periodos/:periodId/adiantamentos/:advanceId/parcela':
    'Cobrou uma parcela de adiantamento',
  'DELETE /periodos/:periodId/adiantamentos/:advanceId/parcela':
    'Deixou de cobrar a parcela de adiantamento',
  'PUT /obras/:siteId/apelidos': 'Trocou os apelidos de uma obra',
  'PUT /funcionarios/:workerId/apelidos':
    'Trocou os apelidos de um funcionário',
  'POST /funcionarios/:workerId/movimentacoes':
    'Registrou uma movimentação temporária',
  'DELETE /funcionarios/:workerId/movimentacoes/:movementId':
    'Apagou uma movimentação temporária',
  'POST /obras/:siteId/checkpoints': 'Registrou um checkpoint de encarregado',
  'PUT /obras/:siteId/checkpoints/:checkpointId/situacao':
    'Mudou a situação de um checkpoint',
  'DELETE /obras/:siteId/checkpoints/:checkpointId':
    'Apagou um checkpoint de encarregado',
  'POST /funcionarios/:workerId/situacoes':
    'Marcou afastamento, férias ou sumiço',
  'PUT /funcionarios/:workerId/situacoes/:leaveId/fim':
    'Deu fim a um afastamento, férias ou sumiço',
  'DELETE /funcionarios/:workerId/situacoes/:leaveId':
    'Apagou um afastamento, férias ou sumiço',
  'POST /lembretes': 'Anotou um lembrete',
  'PUT /lembretes/:reminderId/concluido': 'Marcou um lembrete',
  'DELETE /lembretes/:reminderId': 'Apagou um lembrete',
};

const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** O que se guarda do corpo: tudo, menos o que só pesaria. */
function bodyOf(body: unknown): unknown {
  if (typeof body !== 'object' || body === null) return body ?? null;
  return Object.fromEntries(
    Object.entries(body).map(([key, value]) =>
      // O logo vai como data URL, e o histórico não precisa da imagem para
      // dizer que ela mudou.
      key === 'logo' && typeof value === 'string'
        ? [key, '[imagem]']
        : [key, value],
    ),
  );
}

/**
 * Liga o histórico ao servidor. Precisa vir **antes** das rotas: é ao ser
 * registrada que cada rota é conferida.
 *
 * Devolve as rotas de escrita que viu, para o teste conferir que elas e os
 * rótulos batem um a um — sem rótulo sobrando de rota que já não existe.
 */
export function registerHistory(
  app: FastifyInstance,
  repository: Pick<Repository, 'recordHistory'>,
): ReadonlySet<string> {
  const seen = new Set<string>();
  app.addHook('onRoute', (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    for (const method of methods) {
      if (!WRITES.has(method)) continue;
      const action = `${method} ${route.url}`;
      seen.add(action);
      if (ACTIONS[action] === undefined) {
        throw new Error(
          `A rota de escrita ${action} não tem rótulo no histórico (apps/api/src/history.ts): toda escrita deixa registro, e esta ficaria sem.`,
        );
      }
    }
  });

  // Antes de a resposta sair, e só quando deu certo: uma escrita recusada não
  // mudou nada, e não tem o que registrar.
  app.addHook('onSend', async (request, reply, payload) => {
    if (!WRITES.has(request.method) || reply.statusCode >= 400) return payload;
    const action = `${request.method} ${request.routeOptions.url ?? request.url}`;
    try {
      await repository.recordHistory({
        action,
        label: ACTIONS[action] ?? action,
        params: (request.params ?? {}) as Record<string, unknown>,
        body: bodyOf(request.body),
      });
    } catch (error) {
      // A escrita já aconteceu: responder erro agora diria que não. O que
      // falhou foi o registro, e isso vai para o log do servidor.
      request.log.error({ err: error, action }, 'histórico não gravado');
    }
    return payload;
  });

  return seen;
}

/** O nome de cada campo, como se lê; o que não está aqui sai como veio. */
export const FIELDS: Readonly<Record<string, string>> = {
  periodId: 'fechamento',
  siteId: 'obra',
  workerId: 'funcionário',
  advanceId: 'adiantamento',
  reminderId: 'lembrete',
  movementId: 'movimentação',
  checkpointId: 'checkpoint',
  leaveId: 'período',
  toSiteId: 'destino',
  day: 'dia',
  kind: 'tipo',
  waived: 'abonado',
  name: 'nome',
  city: 'cidade',
  logo: 'logo',
  location: 'local',
  sheetType: 'folha',
  attendanceControl: 'frequência',
  footer: 'rodapé',
  role: 'função',
  bond: 'vínculo',
  notes: 'observações',
  regime: 'regime',
  dailyWageCents: 'diária',
  allowanceCents: 'auxílio',
  amountCents: 'valor',
  totalCents: 'valor',
  admittedOn: 'admissão',
  start: 'início',
  end: 'fim',
  id: 'identificador',
  text: 'texto',
  done: 'concluído',
  nicknames: 'apelidos',
  reason: 'motivo',
  reportedBy: 'quem informou',
  source: 'fonte',
  collectedOn: 'coleta',
  coversFrom: 'cobre de',
  coversTo: 'até',
  receivedBy: 'quem recebeu',
  summary: 'resumo',
  status: 'situação',
  note: 'observação',
};

const KINDS: Readonly<Record<string, string>> = {
  MANUAL: 'manual',
  FOLHA_ASSINADA: 'folha assinada',
  ENCARREGADO: 'encarregado',
  AJUSTE: 'ajuste',
  QUINTA_PRIMEIRA_SEMANA: 'quinta da primeira semana',
  QUINTA_SEGUNDA_SEMANA: 'quinta da segunda semana',
  FECHAMENTO_QUINZENA: 'fechamento da quinzena',
  AJUSTE_MANUAL: 'ajuste manual',
  OUTRO: 'outro',
  PENDENTE: 'pendente',
  CONFERIDO: 'conferido',
  DESCARTADO: 'descartado',
  AFASTADO: 'afastado',
  FERIAS: 'férias',
  SUMIDO: 'sumido',
  ABSENCE: 'falta',
  HALF_DAY: 'meia diária',
  SICK_NOTE: 'atestado',
  WORKED: 'trabalhou',
};

/**
 * O que uma linha do histórico diz, em pedaços legíveis: "dia: 21/08/2026",
 * "valor: R$ 150,00". Os parâmetros do endereço primeiro, depois o corpo.
 */
export function details(
  record: Pick<HistoryRecord, 'params' | 'body'>,
): readonly string[] {
  // Numa ordem fixa, a mesma em toda linha — fechamento, obra, funcionário,
  // dia… —, e não na ordem em que o endereço ou o corpo vieram.
  const order = Object.keys(FIELDS);
  const rank = (key: string): number =>
    order.includes(key) ? order.indexOf(key) : order.length;
  const entries = [
    ...Object.entries(asObject(record.params)),
    ...Object.entries(asObject(record.body)),
  ].sort(([a], [b]) => rank(a) - rank(b));
  return entries.map(
    ([key, value]) => `${FIELDS[key] ?? key}: ${valueOf(key, value)}`,
  );
}

export function asObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function valueOf(key: string, value: unknown): string {
  if (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return 'sem valor';
  }
  if (typeof value === 'boolean') return value ? 'sim' : 'não';
  if (Array.isArray(value) && value.every((each) => typeof each === 'string')) {
    return value.length === 0 ? 'nenhum' : value.join(', ');
  }
  if (key.endsWith('Cents') && typeof value === 'number') {
    return Money.format(Money.cents(value));
  }
  if (typeof value === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return WorkDates.format(WorkDates.workDate(value));
    }
    return KINDS[value] ?? value;
  }
  return JSON.stringify(value);
}

/**
 * A mesma linha, em uma frase curta, para quem olha uma obra: "Lançou um dia —
 * Alfa Fulano, 21/08, falta abonada". O funcionário sai pelo nome, e não pelo
 * identificador, e só o que diz o que aconteceu entra: pessoa, dia, lançamento
 * e valor.
 */
export function brief(
  record: Pick<HistoryRecord, 'label' | 'params' | 'body'>,
  nameOf: (
    record: Pick<HistoryRecord, 'params' | 'body'>,
  ) => string | undefined,
): string {
  const body = asObject(record.body);
  const day = text(asObject(record.params)['day']) ?? text(body['day']);
  const kind = text(body['kind']);
  const amount = body['amountCents'] ?? body['totalCents'];
  const parts = [
    nameOf(record),
    day === undefined ? undefined : valueOf('day', day).slice(0, 5),
    kind === undefined
      ? undefined
      : `${valueOf('kind', kind)}${body['waived'] === true ? ' abonada' : ''}`,
    typeof amount === 'number' ? valueOf('amountCents', amount) : undefined,
  ].filter((part): part is string => part !== undefined);
  return parts.length === 0
    ? record.label
    : `${record.label} — ${parts.join(', ')}`;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}
