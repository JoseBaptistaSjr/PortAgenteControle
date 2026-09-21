import { useCallback, useEffect, useId, useState } from 'react';
import { api } from '../api.js';
import { AdvancesPanel } from './AdvancesPanel.js';
import {
  LEGEND,
  canRecord,
  nextChoice,
  previousChoice,
  statusDetail,
  statusMark,
  statusTitle,
} from '../labels.js';
import type {
  AdvanceView,
  Breakdown,
  CalculationView,
  DayTally,
  PeriodTallyView,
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
}: {
  readonly periodId: string;
  readonly siteId: string;
  readonly onError: (message: string) => void;
  readonly onClosed: () => void;
  readonly onReceipt: (workerId: string) => void;
}): React.JSX.Element {
  const [view, setView] = useState<PeriodTallyView | undefined>();
  // A ajuda é a legenda da grade: quem usa leitor de tela a ouve ao entrar
  // na tabela, e não só se por acaso passar pelo parágrafo antes.
  const helpId = useId();
  const legendId = useId();
  const [calculation, setCalculation] = useState<CalculationView | undefined>();
  const [advances, setAdvances] = useState<readonly AdvanceView[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const tally = await api.tally(periodId, siteId);
      setView(tally);
      setAdvances(await api.advances(periodId, siteId));
      // A conta aparece sempre: aberta, é prévia e diz isso; fechada, é a que
      // vale.
      setCalculation(await api.calculation(periodId, siteId));
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [periodId, siteId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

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

  /** Um passo no ciclo do dia: para a frente, ou para trás. */
  const record = async (
    workerId: string,
    day: string,
    backwards = false,
  ): Promise<void> => {
    const worker = view.workers.find((each) => each.id === workerId);
    const cell = worker?.tally.days.find((each) => each.day === day);
    if (cell === undefined) return;

    setBusy(true);
    try {
      await api.record(
        periodId,
        siteId,
        workerId,
        day,
        backwards ? previousChoice(cell) : nextChoice(cell),
      );
      await load();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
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
      <h2>{view.period.site}</h2>
      <p className="periodo">
        {view.period.start} a {view.period.end} ·{' '}
        {closed
          ? archived
            ? `fechada e arquivada em ${view.period.archivedOn ?? ''}`
            : 'fechada'
          : open
            ? 'em apuração'
            : 'não aberta'}{' '}
        · hoje é {view.today}
      </p>

      {open && (
        <p className="ajuda" id={helpId}>
          Dia útil sem lançamento vale presença. Clique num dia para registrar a
          exceção — falta → falta abonada → atestado → meia diária → meia
          abonada → volta a presente. <strong>Clique direito</strong> (ou
          Shift+clique) volta um passo. No teclado, Tab chega ao dia,{' '}
          <kbd>Enter</kbd> anda e <kbd>Shift</kbd>+<kbd>Enter</kbd> volta. Dia
          que ainda não chegou não se lança. Uma falta zera a gratificação da
          quinzena inteira; abonada, não. O dia abonado paga a diária só a quem
          é do regime próprio com carteira — sem a gratificação dele —; para os
          demais, é um dia a menos. <strong>Os valores são prévia</strong>:
          lançamentos, cadastro e cobranças podem mudar até você fechar a
          quinzena.
        </p>
      )}

      <Legend id={legendId} />

      <div className="rolagem">
        <table aria-describedby={open ? `${helpId} ${legendId}` : legendId}>
          <thead>
            <tr>
              <th scope="col">Funcionário</th>
              {days.map((day) => (
                <th key={day.day} scope="col" title={day.formatted}>
                  {day.formatted.slice(0, 2)}
                </th>
              ))}
              <th scope="col">Diárias</th>
              <th
                scope="col"
                title="Faltas e meias diárias — o que zera a gratificação"
              >
                Descontos
              </th>
              <th scope="col">Pendentes</th>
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
                <td colSpan={calculation !== undefined ? 5 : 4} />
              </tr>
            )}
          </thead>
          <tbody>
            {view.workers.map((worker) => {
              const wage = calculation?.workers.find(
                (each) => each.id === worker.id,
              );
              return (
                <tr key={worker.id}>
                  <th scope="row">{worker.name}</th>
                  {worker.tally.days.map((day) => {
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
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        <button
                          type="button"
                          disabled={!editable || busy}
                          title={statusDetail(day)}
                          aria-label={`${worker.name}, ${statusTitle(day)}`}
                          // Clique anda para a frente; clique direito, ou
                          // Shift+clique, volta um passo — o clique errado
                          // se desfaz sem dar a volta inteira no ciclo.
                          onClick={(event) =>
                            void record(worker.id, day.day, event.shiftKey)
                          }
                          onContextMenu={(event) => {
                            event.preventDefault();
                            if (editable && !busy) {
                              void record(worker.id, day.day, true);
                            }
                          }}
                          // No teclado não há clique direito: Shift+Enter é
                          // o "volta um passo". Tratado aqui, e o clique que o
                          // navegador faria do Enter não sai — nem todo
                          // navegador diz a esse clique que o Shift estava
                          // apertado, e ele andaria para a frente.
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' && event.shiftKey) {
                              event.preventDefault();
                              if (editable && !busy) {
                                void record(worker.id, day.day, true);
                              }
                            }
                          }}
                        >
                          {statusMark(day)}
                        </button>
                      </td>
                    );
                  })}
                  <td className="numero">{worker.tally.workedDays}</td>
                  <td className="numero">
                    {worker.tally.absentDays + worker.tally.partialDays}
                    {worker.tally.waivedDays > 0 && (
                      <span className="abonadas">
                        {' '}
                        ({worker.tally.waivedDays} abonada
                        {worker.tally.waivedDays > 1 ? 's' : ''})
                      </span>
                    )}
                  </td>
                  <td className="numero">{worker.tally.pendingDays}</td>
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
                        <button
                          type="button"
                          onClick={() => onReceipt(worker.id)}
                          title={receiptTitle(wage?.breakdown ?? undefined)}
                        >
                          {wage?.breakdown?.toReceive.formatted ?? '—'}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <AdvancesPanel
        periodId={periodId}
        advances={advances}
        workers={view.workers}
        editable={open}
        onChanged={() => void load()}
        onError={onError}
      />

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
          <button
            type="button"
            className="fechar"
            disabled={busy}
            onClick={() => void changeStatus(api.close)}
          >
            Fechar quinzena
          </button>
        </>
      )}
      {closed && (
        <>
          <p className="ajuda">
            Quinzena fechada: os valores estão congelados e o recibo pode ser
            emitido. Clique no valor a receber, ou baixe{' '}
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
          {archived ? (
            <>
              <p className="ajuda">
                Arquivada: fora da lista do dia a dia, e fechada em tudo. Para
                corrigir, desarquive antes — a correção acontece à vista.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void changeStatus(api.unarchive)}
              >
                Desarquivar
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="reabrir"
                disabled={busy}
                onClick={reopen}
              >
                Reabrir quinzena
              </button>{' '}
              <button
                type="button"
                disabled={busy}
                onClick={() => void changeStatus(api.archive)}
              >
                Arquivar
              </button>
            </>
          )}
        </>
      )}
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
