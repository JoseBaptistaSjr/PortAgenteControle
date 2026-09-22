import { useId, useState } from 'react';
import { api } from '../api.js';
import { toCents } from '../money-field.js';
import type { AdvanceView, WorkerTally } from '../types.js';

/**
 * Os adiantamentos da obra, vistos deste fechamento — um cartão na coluna
 * lateral da apuração.
 *
 * O que esta tela existe para deixar claro é que **cobrar é uma decisão**, e
 * não uma consequência de dever. Cada adiantamento mostra o total, o que já foi
 * cobrado antes, o que este fechamento cobra — que pode ser nada — e o que
 * ainda falta. O saldo vem derivado da API; não há campo de saldo em lugar
 * nenhum para esta tela ler ou escrever.
 */
export function AdvancesPanel({
  periodId,
  advances,
  workers,
  editable,
  onChanged,
  onError,
}: {
  readonly periodId: string;
  readonly advances: readonly AdvanceView[];
  readonly workers: readonly WorkerTally[];
  readonly editable: boolean;
  readonly onChanged: () => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [worker, setWorker] = useState('');
  const [total, setTotal] = useState('');
  const [amounts, setAmounts] = useState<Record<string, string>>({});

  const run = async (action: () => Promise<unknown>): Promise<void> => {
    setBusy(true);
    try {
      await action();
      onChanged();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const record = async (
    event: React.SubmitEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    await run(async () => {
      const cents = toCents(total, 'O adiantamento');
      if (cents === null || cents === 0) {
        throw new Error('Informe o valor do adiantamento em reais.');
      }
      await api.recordAdvance(worker, cents);
      setWorker('');
      setTotal('');
      setAdding(false);
    });
  };

  return (
    <section className="cartao adiantamentos" aria-labelledby={titleId}>
      <div className="cartao-topo">
        <h3 id={titleId}>Adiantamentos</h3>
        {editable && (
          <button
            type="button"
            aria-expanded={adding}
            onClick={() => setAdding(!adding)}
          >
            {adding ? 'Cancelar' : '+ Adiantar'}
          </button>
        )}
      </div>

      {editable && adding && (
        <form className="novo-adiantamento" onSubmit={(e) => void record(e)}>
          <label>
            Adiantar a
            <select
              value={worker}
              required
              autoFocus
              onChange={(e) => setWorker(e.target.value)}
            >
              <option value="">escolha</option>
              {workers.map((each) => (
                <option key={each.id} value={each.id}>
                  {each.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            R$
            <input
              type="text"
              inputMode="decimal"
              value={total}
              required
              placeholder="0,00"
              onChange={(e) => setTotal(e.target.value)}
            />
          </label>
          <button type="submit" disabled={busy}>
            Registrar adiantamento
          </button>
        </form>
      )}

      {advances.length === 0 && <p className="ajuda">Nenhum nesta obra.</p>}

      {advances.length > 0 && (
        <ul className="adiantamentos-lista">
          {advances.map((advance) => (
            <li key={advance.id}>
              <div className="adiantamento-topo">
                <strong>{advance.worker}</strong>
                <span className="numero">{advance.total.formatted}</span>
              </div>
              {/* A barra é o que já saiu do total — antes e aqui —, lida do
                  saldo que a API manda; a tela não refaz a conta. */}
              <progress
                aria-label={`Quanto já foi cobrado do adiantamento de ${advance.worker}`}
                value={advance.total.cents - advance.balance.cents}
                max={advance.total.cents}
              />
              <dl className="adiantamento-conta">
                <div>
                  <dt>Cobrado antes</dt>
                  <dd>{advance.before.formatted}</dd>
                </div>
                <div>
                  <dt>Nesta quinzena</dt>
                  <dd>{advance.now.formatted}</dd>
                </div>
                <div>
                  <dt>Falta</dt>
                  <dd>{advance.balance.formatted}</dd>
                </div>
              </dl>
              {editable && (
                <div className="cobrar">
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Parcela de ${advance.worker}`}
                    value={amounts[advance.id] ?? ''}
                    placeholder="0,00"
                    onChange={(e) =>
                      setAmounts({
                        ...amounts,
                        [advance.id]: e.target.value,
                      })
                    }
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const cents = toCents(
                          amounts[advance.id] ?? '',
                          'A parcela',
                        );
                        if (cents === null || cents === 0) {
                          throw new Error(
                            'Informe o valor da parcela em reais.',
                          );
                        }
                        await api.chargeInstalment(periodId, advance.id, cents);
                      })
                    }
                  >
                    Cobrar
                  </button>
                  {advance.now.cents > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      title="Este fechamento volta a não descontar nada deste adiantamento"
                      onClick={() =>
                        void run(() => api.dropInstalment(periodId, advance.id))
                      }
                    >
                      Não cobrar
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {editable && advances.length > 0 && (
        <p className="ajuda">
          Nada decidido, nada descontado: sem uma parcela aqui, esta quinzena
          não cobra do adiantamento.
        </p>
      )}
    </section>
  );
}
