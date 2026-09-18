import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import type {
  CheckpointKind,
  CheckpointStatus,
  CheckpointView,
} from '../types.js';

const KINDS: ReadonlyArray<{
  readonly value: CheckpointKind;
  readonly label: string;
}> = [
  { value: 'QUINTA_PRIMEIRA_SEMANA', label: 'quinta da 1ª semana' },
  { value: 'QUINTA_SEGUNDA_SEMANA', label: 'quinta da 2ª semana' },
  { value: 'FECHAMENTO_QUINZENA', label: 'fechamento da quinzena' },
  { value: 'AJUSTE_MANUAL', label: 'ajuste manual' },
  { value: 'OUTRO', label: 'outro' },
];

const KIND_LABEL = Object.fromEntries(
  KINDS.map((each) => [each.value, each.label]),
) as Record<CheckpointKind, string>;

const STATUSES: ReadonlyArray<{
  readonly value: CheckpointStatus;
  readonly label: string;
}> = [
  { value: 'PENDENTE', label: 'pendente' },
  { value: 'CONFERIDO', label: 'conferido' },
  { value: 'DESCARTADO', label: 'descartado' },
];

/**
 * Os checkpoints do encarregado desta obra: cada coleta de informação, com
 * quem informou, quem recebeu, o período e o que foi dito.
 *
 * Registro, como no sistema original: nada aqui lança dia nem calcula valor.
 * A situação diz se a informação já foi conferida; o que não serviu se
 * descarta, e apagar é para o que foi registrado errado.
 */
export function CheckpointsPanel({
  siteId,
  onError,
}: {
  readonly siteId: string;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [list, setList] = useState<readonly CheckpointView[] | undefined>();
  const [collectedOn, setCollectedOn] = useState('');
  const [kind, setKind] = useState<CheckpointKind>('QUINTA_PRIMEIRA_SEMANA');
  const [coversFrom, setCoversFrom] = useState('');
  const [coversTo, setCoversTo] = useState('');
  const [reportedBy, setReportedBy] = useState('');
  const [receivedBy, setReceivedBy] = useState('');
  const [summary, setSummary] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await api.checkpoints(siteId));
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [siteId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    try {
      await action();
      await load();
      return true;
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const register = async (): Promise<void> => {
    const done = await act(() =>
      api.addCheckpoint(siteId, {
        collectedOn,
        kind,
        coversFrom,
        coversTo,
        reportedBy,
        receivedBy,
        summary,
        notes,
      }),
    );
    if (done) {
      setSummary('');
      setNotes('');
    }
  };

  return (
    <section className="checkpoints" aria-label="Checkpoints do encarregado">
      <h2>Checkpoints do encarregado</h2>
      <p className="ajuda">
        Cada coleta de informação desta obra: quem informou, quem recebeu, que
        dias cobre e o que foi dito. É registro — não lança dia nem calcula
        valor.
      </p>

      {list === undefined ? (
        <p>Carregando…</p>
      ) : list.length === 0 ? (
        <p className="ajuda">Nenhuma coleta registrada nesta obra.</p>
      ) : (
        <table className="historico">
          <thead>
            <tr>
              <th scope="col">Coleta</th>
              <th scope="col">Cobre</th>
              <th scope="col">O que foi dito</th>
              <th scope="col">Situação</th>
              <th scope="col" />
            </tr>
          </thead>
          <tbody>
            {list.map((each) => (
              <tr key={each.id}>
                <td>
                  {each.collectedOnFormatted}
                  <span className="detalhes"> · {KIND_LABEL[each.kind]}</span>
                </td>
                <td>{each.covers}</td>
                <td>
                  {each.summary}
                  <div className="detalhes">
                    {[
                      `informado por ${each.reportedBy}`,
                      `recebido por ${each.receivedBy}`,
                      each.notes,
                    ]
                      .filter((part) => part !== '')
                      .join(' · ')}
                  </div>
                </td>
                <td>
                  <select
                    aria-label={`Situação do checkpoint de ${each.collectedOnFormatted}`}
                    value={each.status}
                    disabled={busy}
                    onChange={(e) =>
                      void act(() =>
                        api.setCheckpointStatus(
                          siteId,
                          each.id,
                          e.target.value as CheckpointStatus,
                        ),
                      )
                    }
                  >
                    {STATUSES.map((status) => (
                      <option key={status.value} value={status.value}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Apagar o checkpoint de ${each.collectedOnFormatted}? Apagar é para o que foi registrado errado; o que não serviu se descarta.`,
                        )
                      ) {
                        return;
                      }
                      void act(() => api.deleteCheckpoint(siteId, each.id));
                    }}
                  >
                    apagar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <form
        className="formulario-obra"
        aria-label="Registrar checkpoint"
        onSubmit={(event) => {
          event.preventDefault();
          void register();
        }}
      >
        <label>
          Coleta em
          <input
            type="date"
            value={collectedOn}
            onChange={(e) => setCollectedOn(e.target.value)}
          />
        </label>
        <label>
          Tipo
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as CheckpointKind)}
          >
            {KINDS.map((each) => (
              <option key={each.value} value={each.value}>
                {each.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Cobre de
          <input
            type="date"
            value={coversFrom}
            onChange={(e) => setCoversFrom(e.target.value)}
          />
        </label>
        <label>
          até
          <input
            type="date"
            value={coversTo}
            onChange={(e) => setCoversTo(e.target.value)}
          />
        </label>
        <label>
          Quem informou
          <input
            type="text"
            maxLength={200}
            value={reportedBy}
            onChange={(e) => setReportedBy(e.target.value)}
          />
        </label>
        <label>
          Quem recebeu
          <input
            type="text"
            maxLength={200}
            value={receivedBy}
            onChange={(e) => setReceivedBy(e.target.value)}
          />
        </label>
        <label>
          Resumo
          <input
            type="text"
            className="largo"
            maxLength={500}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
        </label>
        <label>
          Observações
          <input
            type="text"
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <button
          type="submit"
          disabled={
            busy || collectedOn === '' || coversFrom === '' || coversTo === ''
          }
        >
          Registrar
        </button>
      </form>
    </section>
  );
}
