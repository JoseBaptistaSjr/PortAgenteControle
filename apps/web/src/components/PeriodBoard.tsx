import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { api } from '../api.js';
import { toHash } from '../route.js';
import { AdvancesPanel } from './AdvancesPanel.js';
import { DayMenu } from './DayMenu.js';
import { PersonSheet } from './PersonSheet.js';
import { RecentChanges } from './RecentChanges.js';
import { SiteAttention } from './SiteAttention.js';
import { SiteHeader } from './SiteHeader.js';
import {
  LEGEND,
  canRecord,
  dayOptions,
  optionForKey,
  statusDetail,
  statusMark,
  statusTitle,
} from '../labels.js';
import type { EntryChoice } from '../labels.js';
import type {
  AdvanceView,
  Breakdown,
  CalculationView,
  DayTally,
  PeriodTallyView,
  SiteChange,
  SiteSummaryView,
} from '../types.js';

/**
 * Recording, the preview of what it adds up to, and closing, on one screen.
 *
 * The fortnight is lived here: exceptions are recorded as they happen, the
 * values follow along as a preview, and closing at the end is the review that
 * makes them final. Every day of the period is a cell, and a click records it.
 */
/** O aviso de antes de reabrir: reabrir é para corrigir, e tem consequência. */
/** O que abonar o dia muda, dito antes de mudar. */
function waiveWarning(day: string): string {
  return `Abonar ${day} para toda a obra? Quem não tem lançamento fica com falta abonada, e falta ou meia diária ficam abonadas. Atestado e trabalho lançado não mudam. Dá para desfazer depois.`;
}

function unwaiveWarning(day: string): string {
  return `Desfazer o abono de ${day}? Volta exatamente o que havia antes do gesto. O que foi lançado à mão depois fica como está.`;
}

/**
 * Se alguém da coluna tem o dia abonado. Só então o desfazer aparece — o que
 * ele desfaz de fato é decidido pela API, que sabe o que foi do gesto.
 */
function columnHasWaiver(view: PeriodTallyView, day: string): boolean {
  return view.workers.some((worker) =>
    worker.tally.days.some((each) => each.day === day && each.waived),
  );
}

const REOPEN_WARNING =
  'Reabrir a quinzena permite corrigir lançamentos e cobranças. Os recibos já emitidos podem deixar de bater com o sistema. A diária congelada no fechamento continua valendo. Reabrir?';

/**
 * O que o valor a receber tem a dizer além do número.
 *
 * A gratificação perdida e o saldo de adiantamento são as duas coisas que
 * mudam o total sem aparecer nele, e quem confere precisa saber que existem
 * antes de abrir o recibo.
 */
function receiptTitle(breakdown: Breakdown | undefined): string {
  const notes: string[] = [];
  if (breakdown?.bonusForfeited === true) {
    notes.push('gratificação perdida por falta ou meia diária no período');
  }
  if (breakdown !== undefined && breakdown.advanceBalance.cents > 0) {
    notes.push(
      `ainda faltam ${breakdown.advanceBalance.formatted} do adiantamento`,
    );
  }
  return notes.length === 0 ? 'Ver recibo' : `Ver recibo — ${notes.join('; ')}`;
}

export function PeriodBoard({
  periodId,
  siteId,
  onError,
  onClosed,
  onReceipt,
  workerId,
  onSheet,
}: {
  readonly periodId: string;
  readonly siteId: string;
  readonly onError: (message: string) => void;
  readonly onClosed: () => void;
  readonly onReceipt: (workerId: string) => void;
  /** A pessoa cuja ficha está aberta, quando há uma. */
  readonly workerId?: string | undefined;
  /** Abre a ficha de uma pessoa, ou a fecha com `undefined`. */
  readonly onSheet: (workerId: string | undefined) => void;
}): React.JSX.Element {
  const [view, setView] = useState<PeriodTallyView | undefined>();
  // A ajuda é a legenda da grade: quem usa leitor de tela a ouve ao entrar
  // na tabela, e não só se por acaso passar pelo parágrafo antes.
  const helpId = useId();
  const legendId = useId();
  const [calculation, setCalculation] = useState<CalculationView | undefined>();
  const [summary, setSummary] = useState<SiteSummaryView | undefined>();
  const [changes, setChanges] = useState<readonly SiteChange[] | undefined>();
  const [advances, setAdvances] = useState<readonly AdvanceView[]>([]);
  const [busy, setBusy] = useState(false);
  // O dia que o teclado segura: só ele entra na ordem do Tab, e as setas o
  // movem — a grade não vira cento e tantas paradas de Tab.
  const [focus, setFocus] = useState({ row: 0, col: 0 });
  const [menu, setMenu] = useState<
    | {
        readonly row: number;
        readonly col: number;
        readonly top: number;
        readonly left: number;
      }
    | undefined
  >();

  const load = useCallback(async () => {
    try {
      const tally = await api.tally(periodId, siteId);
      setView(tally);
      setAdvances(await api.advances(periodId, siteId));
      // A conta aparece sempre: aberta, é prévia e diz isso; fechada, é a que
      // vale.
      setCalculation(await api.calculation(periodId, siteId));
      setSummary(await api.summary(periodId, siteId));
      setChanges(await api.siteChanges(periodId, siteId));
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [periodId, siteId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  // A ficha fechou: o foco volta ao nome de quem estava nela, e não ao começo
  // da página — quem lê pessoa por pessoa continua de onde parou.
  const sheetWas = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (workerId === undefined && sheetWas.current !== undefined) {
      document
        .querySelector<HTMLElement>(`[data-ficha="${sheetWas.current}"]`)
        ?.focus();
    }
    sheetWas.current = workerId;
  }, [workerId]);

  if (view === undefined) {
    return <p>Carregando apuração…</p>;
  }

  const days = view.workers[0]?.tally.days ?? [];
  const open = view.period.status === 'OPEN';
  const closed = view.period.status === 'CLOSED';
  const archived = view.period.archivedOn !== null;

  /**
   * O recado da quinzena sobre uma pessoa.
   *
   * Grava ao sair do campo, e só quando mudou: é texto livre, e um pedido por
   * tecla digitada seria um pedido por tecla digitada.
   */
  const saveNote = async (workerId: string, text: string): Promise<void> => {
    setBusy(true);
    try {
      await api.saveNote(periodId, workerId, text);
      await load();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  /**
   * O feriado: abonar o dia da obra inteira num gesto, e desfazer do mesmo
   * jeito. O aviso diz o que muda antes de mudar.
   */
  const waiveDay = async (day: DayTally): Promise<void> => {
    if (!window.confirm(waiveWarning(day.formatted))) return;
    setBusy(true);
    try {
      await api.waiveDay(periodId, siteId, day.day);
      await load();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const unwaiveDay = async (day: DayTally): Promise<void> => {
    if (!window.confirm(unwaiveWarning(day.formatted))) return;
    setBusy(true);
    try {
      const { changed } = await api.unwaiveDay(periodId, siteId, day.day);
      await load();
      if (changed === 0) {
        window.alert(
          `Nada a desfazer em ${day.formatted}: os abonos deste dia foram lançados um a um, e desfazem-se um a um.`,
        );
      }
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  /** O dia de uma célula da grade, pela linha e pela coluna. */
  const cellAt = (row: number, col: number) => {
    const worker = view.workers[row];
    const day = worker?.tally.days[col];
    return worker === undefined || day === undefined
      ? undefined
      : { worker, day };
  };

  const focusCell = (row: number, col: number): void => {
    document
      .querySelector<HTMLElement>(`[data-dia="${String(row)}-${String(col)}"]`)
      ?.focus();
  };

  /** Lança a escolha no dia, relê a grade e devolve o foco ao dia. */
  const record = async (
    row: number,
    col: number,
    choice: EntryChoice,
  ): Promise<void> => {
    const cell = cellAt(row, col);
    if (cell === undefined) return;
    setMenu(undefined);
    setBusy(true);
    try {
      await api.record(periodId, siteId, cell.worker.id, cell.day.day, choice);
      await load();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
      focusCell(row, col);
    }
  };

  const openMenu = (row: number, col: number, element: HTMLElement): void => {
    const box = element.getBoundingClientRect();
    // Abaixo do dia, ou acima quando embaixo não cabe: o aviso do fim do
    // menu é o que não pode ficar cortado.
    const height = 360;
    const below = box.bottom + 4 + height <= window.innerHeight;
    setMenu({
      row,
      col,
      top: below ? box.bottom + 4 : Math.max(8, box.top - 4 - height),
      // O menu não pode sair pela direita da janela.
      left: Math.max(8, Math.min(box.left, window.innerWidth - 320)),
    });
  };

  /** O teclado na grade: setas andam, letras lançam, Enter abre o menu. */
  const cellKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    row: number,
    col: number,
    editable: boolean,
  ): void => {
    const moves: Readonly<Record<string, readonly [number, number]>> = {
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
    };
    const move = moves[event.key];
    if (move !== undefined) {
      event.preventDefault();
      const lastRow = view.workers.length - 1;
      const lastCol = days.length - 1;
      focusCell(
        Math.min(lastRow, Math.max(0, row + move[0])),
        Math.min(lastCol, Math.max(0, col + move[1])),
      );
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      focusCell(row, event.key === 'Home' ? 0 : days.length - 1);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (editable && !busy) openMenu(row, col, event.currentTarget);
      return;
    }
    const cell = cellAt(row, col);
    const option =
      cell === undefined ? undefined : optionForKey(cell.day, event.key);
    if (option !== undefined && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      if (editable && !busy) void record(row, col, option.choice);
    }
  };

  /** Fechar e reabrir mudam a quinzena da empresa inteira, então o painel
   * de obras também precisa saber. */
  const changeStatus = async (
    action: (periodId: string) => Promise<unknown>,
  ): Promise<void> => {
    setBusy(true);
    try {
      await action(periodId);
      await load();
      onClosed();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const reopen = (): void => {
    if (!window.confirm(REOPEN_WARNING)) return;
    void changeStatus(api.reopen);
  };

  return (
    <section aria-label="Apuração">
      <SiteHeader
        siteName={view.period.site}
        status={view.period.status}
        archivedOn={view.period.archivedOn}
        summary={summary}
        links={{
          receipts: api.receiptsPdfUrl(periodId, siteId),
          closingReport: api.closingReportUrl(periodId),
          wageReport: api.wageReportUrl(periodId, siteId),
        }}
        busy={busy}
        onClose={() => void changeStatus(api.close)}
        onReopen={reopen}
        onArchive={() => void changeStatus(api.archive)}
        onUnarchive={() => void changeStatus(api.unarchive)}
      />

      {/* A grade à esquerda e, ao lado, a coluna da obra — que desce para
          baixo da grade quando a tela não tem largura para as duas. */}
      <div className="apuracao-corpo">
        <div className="apuracao-principal">
          {open && (
            <p className="ajuda" id={helpId}>
              Dia útil sem lançamento vale presença. Clique num dia para
              escolher o lançamento — ou, no teclado, use as letras direto:{' '}
              <kbd>P</kbd> presente, <kbd>F</kbd> falta, <kbd>B</kbd> falta
              abonada, <kbd>A</kbd> atestado, <kbd>M</kbd> meia diária,{' '}
              <kbd>N</kbd> meia abonada. As setas andam pela grade,{' '}
              <kbd>Enter</kbd> abre o menu do dia e <kbd>Esc</kbd> o fecha. Dia
              que ainda não chegou não se lança. Uma falta zera a gratificação
              da quinzena inteira; abonada, não. O dia abonado paga a diária só
              a quem é do regime próprio com carteira — sem a gratificação dele
              —; para os demais, é um dia a menos.{' '}
              <strong>Os valores são prévia</strong>: lançamentos, cadastro e
              cobranças podem mudar até você fechar a quinzena.
            </p>
          )}

          <Legend id={legendId} />

          {menu !== undefined &&
            (() => {
              const cell = cellAt(menu.row, menu.col);
              if (cell === undefined) return null;
              return (
                <DayMenu
                  title={cell.worker.name}
                  subtitle={weekdayOf(cell.day.day, cell.day.formatted)}
                  options={dayOptions(cell.day)}
                  anchor={{ top: menu.top, left: menu.left }}
                  onChoose={(choice) => void record(menu.row, menu.col, choice)}
                  onClose={() => {
                    setMenu(undefined);
                    focusCell(menu.row, menu.col);
                  }}
                />
              );
            })()}

          <div className="rolagem">
            <table aria-describedby={open ? `${helpId} ${legendId}` : legendId}>
              <thead>
                <tr>
                  <th scope="col">Funcionário</th>
                  {days.map((day) => (
                    <th
                      key={day.day}
                      scope="col"
                      title={day.formatted}
                      className={dayColumnClass(day, view.today)}
                      aria-current={day.day === view.today ? 'date' : undefined}
                    >
                      <span className="dia-numero">
                        {day.formatted.slice(0, 2)}
                      </span>
                      <span className="dia-semana" aria-hidden="true">
                        {WEEKDAY_INITIALS[weekdayIndex(day.day)]}
                      </span>
                    </th>
                  ))}
                  <th scope="col">Diárias</th>
                  <th
                    scope="col"
                    title="Faltas lançadas; entre parênteses, quantas foram abonadas"
                  >
                    Faltas
                  </th>
                  <th
                    scope="col"
                    title="O que o sistema não modela: empréstimo, acordo, a explicação de uma falta"
                  >
                    Observação
                  </th>
                  {calculation !== undefined && (
                    <th scope="col">
                      A receber
                      {calculation.period.provisional && (
                        <span className="previa"> (prévia)</span>
                      )}
                    </th>
                  )}
                </tr>
                {open && (
                  <tr className="abono-do-dia">
                    <th scope="row">Feriado</th>
                    {days.map((day) => (
                      <td key={day.day}>
                        {!day.weekend && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              title={`Abonar ${day.formatted} para toda a obra`}
                              aria-label={`Abonar ${day.formatted} para toda a obra`}
                              onClick={() => void waiveDay(day)}
                            >
                              ab
                            </button>
                            {columnHasWaiver(view, day.day) && (
                              <button
                                type="button"
                                disabled={busy}
                                title={`Desfazer o abono de ${day.formatted}`}
                                aria-label={`Desfazer o abono de ${day.formatted}`}
                                onClick={() => void unwaiveDay(day)}
                              >
                                ↺
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    ))}
                    <td colSpan={calculation !== undefined ? 4 : 3} />
                  </tr>
                )}
              </thead>
              <tbody>
                {view.workers.map((worker, row) => {
                  const wage = calculation?.workers.find(
                    (each) => each.id === worker.id,
                  );
                  return (
                    <tr key={worker.id}>
                      <th scope="row">
                        <button
                          type="button"
                          className="nome-pessoa"
                          data-ficha={worker.id}
                          title="Abrir a ficha"
                          onClick={() => onSheet(worker.id)}
                        >
                          {worker.name}
                        </button>
                      </th>
                      {worker.tally.days.map((day, col) => {
                        const editable = canRecord(
                          view.period.status,
                          day,
                          view.today,
                        );
                        return (
                          <td
                            key={day.day}
                            className={[
                              'dia',
                              `dia-${day.status.toLowerCase()}`,
                              day.waived ? 'dia-abonado' : '',
                              day.elsewhere ? 'dia-em-outra-obra' : '',
                              day.day === view.today ? 'coluna-hoje' : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                          >
                            <button
                              type="button"
                              data-dia={`${String(row)}-${String(col)}`}
                              // Desabilitado por aria, e não por `disabled`: o dia
                              // que não aceita lançamento continua lendo-se e
                              // continua no caminho das setas.
                              aria-disabled={!editable || busy}
                              tabIndex={
                                focus.row === row && focus.col === col ? 0 : -1
                              }
                              aria-haspopup={editable ? 'menu' : undefined}
                              aria-expanded={
                                menu?.row === row && menu.col === col
                                  ? true
                                  : undefined
                              }
                              title={statusDetail(day)}
                              aria-label={`${worker.name}, ${statusTitle(day)}`}
                              onFocus={() => setFocus({ row, col })}
                              onClick={(event) => {
                                if (editable && !busy) {
                                  openMenu(row, col, event.currentTarget);
                                }
                              }}
                              onKeyDown={(event) =>
                                cellKeyDown(event, row, col, editable)
                              }
                            >
                              {statusMark(day)}
                            </button>
                          </td>
                        );
                      })}
                      <td className="numero">{worker.tally.workedDays}</td>
                      <td className="numero">
                        {worker.tally.absentDays === 0
                          ? '—'
                          : worker.tally.absentDays}
                        {worker.tally.waivedDays > 0 && (
                          <span className="abonadas">
                            {' '}
                            ({worker.tally.waivedDays} abonada
                            {worker.tally.waivedDays > 1 ? 's' : ''})
                          </span>
                        )}
                      </td>
                      <td>
                        <Note
                          // Recarregar traz o texto gravado; remontar o campo evita
                          // que ele guarde o que o domínio acabou de arrumar.
                          key={worker.note}
                          note={worker.note}
                          label={`Observação de ${worker.name}`}
                          editable={open && !busy}
                          onSave={(text) => void saveNote(worker.id, text)}
                        />
                      </td>
                      {calculation !== undefined && (
                        <td className="numero">
                          {wage?.paidAt !== undefined ? (
                            // Transferida no meio da quinzena: a conta é uma só, e
                            // sai na obra onde a quinzena terminou.
                            <span
                              className="fora-do-calculo"
                              title={`Transferida nesta quinzena: a conta e o recibo saem na obra ${wage.paidAt}.`}
                            >
                              paga em {wage.paidAt}
                            </span>
                          ) : wage?.breakdown?.outOfCalculation === true ? (
                            // Fora do cálculo aparece marcado, e não some nem vira
                            // R$ 0,00: zero afirmaria que a pessoa não tem nada a
                            // receber, e o que se sabe é que ninguém fez a conta.
                            <span
                              className="fora-do-calculo"
                              title="Fora do cálculo neste período: a presença foi apurada, a remuneração não é calculada aqui, e não há recibo a emitir."
                            >
                              fora do cálculo
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onReceipt(worker.id)}
                                title={receiptTitle(
                                  wage?.breakdown ?? undefined,
                                )}
                              >
                                {wage?.breakdown?.toReceive.formatted ?? '—'}
                              </button>
                              <BonusNote wage={wage} />
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              {summary !== undefined && (
                // Os totais vêm do resumo da API — os mesmos do topo e dos
                // relatórios. A tela não soma as linhas.
                <tfoot>
                  <tr className="total-da-obra">
                    <th scope="row">Total da obra</th>
                    <td colSpan={days.length} className="total-resumo">
                      {totalLine(summary)}
                    </td>
                    <td className="numero">{summary.workedDays}</td>
                    <td className="numero">{summary.absentDays}</td>
                    <td />
                    {calculation !== undefined && (
                      <td className="numero">{summary.toReceive.formatted}</td>
                    )}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {open && (
            <>
              <p className="ajuda">
                Clique no valor a receber para ver o recibo, ou baixe{' '}
                <a
                  href={api.receiptsPdfUrl(periodId, siteId)}
                  target="_blank"
                  rel="noreferrer"
                >
                  o maço de recibos da obra em PDF
                </a>{' '}
                — os dois saem marcados como prévia enquanto a quinzena estiver
                aberta. Antes de fechar, vale olhar{' '}
                <a
                  href={api.closingReportUrl(periodId)}
                  target="_blank"
                  rel="noreferrer"
                >
                  o relatório do fechamento
                </a>
                : ele mostra a quinzena inteira, obra por obra, com um quadro de
                atenção. A conta de cada pessoa sai no{' '}
                <a
                  href={api.wageReportUrl(periodId, siteId)}
                  target="_blank"
                  rel="noreferrer"
                >
                  relatório de remuneração da obra
                </a>{' '}
                ou{' '}
                <a
                  href={api.wageReportUrl(periodId)}
                  target="_blank"
                  rel="noreferrer"
                >
                  da empresa inteira
                </a>
                , também como prévia.
              </p>
            </>
          )}
          {closed && (
            <>
              <p className="ajuda">
                Quinzena fechada: os valores estão congelados e o recibo pode
                ser emitido. Clique no valor a receber, ou baixe{' '}
                <a
                  href={api.receiptsPdfUrl(periodId, siteId)}
                  target="_blank"
                  rel="noreferrer"
                >
                  o maço de recibos da obra em PDF
                </a>{' '}
                e{' '}
                <a
                  href={api.closingReportUrl(periodId)}
                  target="_blank"
                  rel="noreferrer"
                >
                  o relatório do fechamento
                </a>
                . A conta de cada pessoa está no{' '}
                <a
                  href={api.wageReportUrl(periodId, siteId)}
                  target="_blank"
                  rel="noreferrer"
                >
                  relatório de remuneração da obra
                </a>{' '}
                e no{' '}
                <a
                  href={api.wageReportUrl(periodId)}
                  target="_blank"
                  rel="noreferrer"
                >
                  da empresa inteira
                </a>
                .
              </p>
              {archived && (
                <p className="ajuda">
                  Arquivada: fora da lista do dia a dia, e fechada em tudo. Para
                  corrigir, desarquive antes — a correção acontece à vista.
                </p>
              )}
            </>
          )}
        </div>
        <aside className="apuracao-lateral" aria-label="Coluna da obra">
          {summary !== undefined && (
            <SiteAttention attention={summary.attention} />
          )}
          <AdvancesPanel
            periodId={periodId}
            advances={advances}
            workers={view.workers}
            editable={open}
            onChanged={() => void load()}
            onError={onError}
          />
          {changes !== undefined && <RecentChanges changes={changes} />}
        </aside>
      </div>

      {workerId !== undefined &&
        (() => {
          const index = view.workers.findIndex((each) => each.id === workerId);
          const worker = view.workers[index];
          if (worker === undefined) return null;
          const wage = calculation?.workers.find(
            (each) => each.id === workerId,
          );
          // Recibo só há quando a conta foi feita aqui: nem fora do cálculo,
          // nem de quem é pago em outra obra.
          const receipt =
            wage?.breakdown !== undefined &&
            wage.breakdown !== null &&
            !wage.breakdown.outOfCalculation &&
            wage.paidAt === undefined;
          const neighbour = (step: number): (() => void) | undefined => {
            const next = view.workers[index + step];
            return next === undefined ? undefined : () => onSheet(next.id);
          };
          return (
            <PersonSheet
              periodId={periodId}
              worker={worker}
              wage={wage}
              siteName={view.period.site}
              dates={`${view.period.start.split('-').reverse().join('/')} a ${view.period.end.split('-').reverse().join('/')}`}
              provisional={!closed}
              today={view.today}
              position={index + 1}
              count={view.workers.length}
              registrationHref={toHash({ name: 'registration', siteId })}
              onPrevious={neighbour(-1)}
              onNext={neighbour(1)}
              onReceipt={receipt ? () => onReceipt(worker.id) : undefined}
              onSaveNote={
                open ? (text) => void saveNote(worker.id, text) : undefined
              }
              onClose={() => onSheet(undefined)}
              onError={onError}
            />
          );
        })()}
    </section>
  );
}

/** O campo da observação: grava ao sair, e só se o texto mudou. */
function Note({
  note,
  label,
  editable,
  onSave,
}: {
  readonly note: string;
  readonly label: string;
  readonly editable: boolean;
  readonly onSave: (text: string) => void;
}): React.JSX.Element {
  const [text, setText] = useState(note);

  return (
    <input
      type="text"
      className="observacao"
      aria-label={label}
      value={text}
      disabled={!editable}
      placeholder={editable ? 'sem observação' : ''}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        if (text !== note) onSave(text);
      }}
    />
  );
}

/**
 * O que cada símbolo da grade quer dizer, desenhado com as mesmas classes da
 * célula — a mesma cor, o mesmo fundo, o mesmo tracejado do abono. Aparece
 * também na quinzena fechada: quem só lê precisa dela tanto quanto quem lança.
 */
function Legend({ id }: { readonly id: string }): React.JSX.Element {
  return (
    <ul className="legenda" id={id} aria-label="Legenda da grade">
      {LEGEND.map((entry) => (
        <li key={entry.meaning}>
          <span
            className={[
              'dia',
              `dia-${entry.status.toLowerCase()}`,
              entry.waived ? 'dia-abonado' : '',
              entry.elsewhere ? 'dia-em-outra-obra' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-hidden="true"
          >
            <span className="marca">{entry.mark}</span>
          </span>{' '}
          {entry.meaning}
        </li>
      ))}
    </ul>
  );
}

const WEEKDAYS = [
  'domingo',
  'segunda',
  'terça',
  'quarta',
  'quinta',
  'sexta',
  'sábado',
];

/** "terça, 25/08" — o dia como se fala, a partir da data sem fuso. */
function weekdayOf(day: string, formatted: string): string {
  return `${WEEKDAYS[weekdayIndex(day)] ?? ''}, ${formatted.slice(0, 5)}`;
}

const WEEKDAY_INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** 0 é domingo — a partir da data sem fuso. */
function weekdayIndex(day: string): number {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, date ?? 1)).getUTCDay();
}

function dayColumnClass(day: DayTally, today: string): string | undefined {
  const classes = [
    day.day === today ? 'coluna-hoje' : '',
    day.weekend ? 'coluna-fim-de-semana' : '',
  ].filter(Boolean);
  return classes.length === 0 ? undefined : classes.join(' ');
}

/** A linha de total da obra, em palavras — os números do resumo da API. */
function totalLine(summary: SiteSummaryView): string {
  const count = (n: number, one: string, many: string): string =>
    `${String(n)} ${n === 1 ? one : many}`;
  return [
    `${count(summary.absentDays, 'falta', 'faltas')}${
      summary.waivedDays > 0
        ? ` (${count(summary.waivedDays, 'abonada', 'abonadas')})`
        : ''
    }`,
    summary.partialDays > 0
      ? count(summary.partialDays, 'meia diária', 'meias diárias')
      : '',
    summary.sickNoteDays > 0
      ? count(summary.sickNoteDays, 'atestado', 'atestados')
      : '',
    summary.workdaysLeft > 0
      ? count(summary.workdaysLeft, 'dia por vir', 'dias por vir')
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * O que aconteceu com a gratificação de quem tem conta nesta obra. Zero de
 * gratificação tem duas leituras — perdida por uma falta, ou que nunca existiu
 * no regime —, e a grade diz qual.
 */
function BonusNote({
  wage,
}: {
  readonly wage: CalculationView['workers'][number] | undefined;
}): React.JSX.Element | null {
  const breakdown = wage?.breakdown;
  if (wage === undefined || breakdown === null || breakdown === undefined) {
    return null;
  }
  if (breakdown.bonusForfeited) {
    return <span className="gratificacao perdida">perdeu a gratificação</span>;
  }
  if (wage.regime === 'SEM_GRATIFICACAO') {
    return <span className="gratificacao">sem gratificação no regime</span>;
  }
  return breakdown.bonus.cents > 0 ? (
    <span className="gratificacao com">com gratificação</span>
  ) : null;
}
