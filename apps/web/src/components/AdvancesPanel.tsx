import { useState } from 'react';
import { api } from '../api.js';
import { toCents } from '../money-field.js';
import type { AdvanceView, WorkerTally } from '../types.js';

/**
 * Os adiantamentos da obra, vistos deste fechamento.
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
  const [busy, setBusy] = useState(false);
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
    });
  };

  return (
    <section className="adiantamentos" aria-label="Adiantamentos">
      <h3>Adiantamentos</h3>

      {advances.length === 0 && <p className="ajuda">Nenhum nesta obra.</p>}

      {advances.length > 0 && (
        <div className="rolagem">
          <table>
            <thead>
              <tr>
                <th scope="col">Funcionário</th>
                <th scope="col">Total</th>
                <th scope="col">Cobrado antes</th>
                <th scope="col">Cobrado aqui</th>
                <th scope="col">Falta</th>
                {editable && <th scope="col">Cobrar nesta quinzena</th>}
              </tr>
            </thead>
            <tbody>
              {advances.map((advance) => (
                <tr key={advance.id}>
                  <th scope="row">{advance.worker}</th>
                  <td className="numero">{advance.total.formatted}</td>
                  <td className="numero">{advance.before.formatted}</td>
                  <td className="numero">{advance.now.formatted}</td>
                  <td className="numero">{advance.balance.formatted}</td>
                  {editable && (
                    <td>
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
                            await api.chargeInstalment(
                              periodId,
                              advance.id,
                              cents,
                            );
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
                            void run(() =>
                              api.dropInstalment(periodId, advance.id),
                            )
                          }
                        >
                          Não cobrar
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editable && (
        <form className="novo-adiantamento" onSubmit={(e) => void record(e)}>
          <label>
            Adiantar a
            <select
              value={worker}
              required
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
    </section>
  );
}
