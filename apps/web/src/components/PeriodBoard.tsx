import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { canRecord, nextChoice, statusMark, statusTitle } from '../labels.js';
import type { CalculationView, PeriodTallyView } from '../types.js';

/**
 * Recording and checking on one screen.
 *
 * They are not two screens on purpose: splitting them would force checking
 * before recording, which is the wrong order — whoever is tallying has nothing
 * to check yet. Every day of the period is a cell, and a click records it.
 */
export function PeriodBoard({
  periodId,
  onError,
  onClosed,
  onReceipt,
}: {
  readonly periodId: string;
  readonly onError: (message: string) => void;
  readonly onClosed: () => void;
  readonly onReceipt: (workerId: string) => void;
}): React.JSX.Element {
  const [view, setView] = useState<PeriodTallyView | undefined>();
  const [calculation, setCalculation] = useState<CalculationView | undefined>();
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const tally = await api.tally(periodId);
      setView(tally);
      setCalculation(
        tally.period.status === 'CLOSED'
          ? await api.calculation(periodId)
          : undefined,
      );
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [periodId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  if (view === undefined) {
    return <p>Carregando apuração…</p>;
  }

  const days = view.workers[0]?.tally.days ?? [];
  const open = view.period.status === 'OPEN';

  const record = async (workerId: string, day: string): Promise<void> => {
    const worker = view.workers.find((each) => each.id === workerId);
    const cell = worker?.tally.days.find((each) => each.day === day);
    if (cell === undefined) return;

    setBusy(true);
    try {
      await api.record(periodId, workerId, day, nextChoice(cell));
      await load();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const close = async (): Promise<void> => {
    setBusy(true);
    try {
      await api.close(periodId);
      await load();
      onClosed();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Apuração">
      <h2>{view.period.site}</h2>
      <p className="periodo">
        {view.period.start} a {view.period.end} ·{' '}
        {open ? 'em apuração' : 'fechada'} · hoje é {view.today}
      </p>

      {open && (
        <p className="ajuda">
          Clique num dia para lançar: cheia → meia → atestado → sem lançamento.
          Dia que ainda não chegou não se lança.
        </p>
      )}

      <div className="rolagem">
        <table>
          <thead>
            <tr>
              <th scope="col">Funcionário</th>
              {days.map((day) => (
                <th key={day.day} scope="col" title={day.formatted}>
                  {day.formatted.slice(0, 2)}
                </th>
              ))}
              <th scope="col">Diárias</th>
              <th scope="col">Faltas</th>
              <th scope="col">Pendentes</th>
              {calculation !== undefined && <th scope="col">A receber</th>}
            </tr>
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
                        className={`dia dia-${day.status.toLowerCase()}`}
                      >
                        <button
                          type="button"
                          disabled={!editable || busy}
                          title={statusTitle(day)}
                          aria-label={`${worker.name}, ${statusTitle(day)}`}
                          onClick={() => void record(worker.id, day.day)}
                        >
                          {statusMark(day)}
                        </button>
                      </td>
                    );
                  })}
                  <td className="numero">{worker.tally.workedDays}</td>
                  <td className="numero">{worker.tally.absentDays}</td>
                  <td className="numero">{worker.tally.pendingDays}</td>
                  {calculation !== undefined && (
                    <td className="numero">
                      <button
                        type="button"
                        onClick={() => onReceipt(worker.id)}
                        title={
                          wage?.breakdown.bonusForfeited === true
                            ? 'Ver recibo — gratificação perdida por falta no período'
                            : 'Ver recibo'
                        }
                      >
                        {wage?.breakdown.toReceive.formatted ?? '—'}
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {open && (
        <button
          type="button"
          className="fechar"
          disabled={busy}
          onClick={() => void close()}
        >
          Fechar período
        </button>
      )}
      {!open && (
        <p className="ajuda">
          Período fechado: os valores estão congelados e o recibo pode ser
          emitido. Clique no valor a receber, ou baixe{' '}
          <a
            href={api.receiptsPdfUrl(periodId)}
            target="_blank"
            rel="noreferrer"
          >
            o maço de recibos da obra em PDF
          </a>
          .
        </p>
      )}
    </section>
  );
}
