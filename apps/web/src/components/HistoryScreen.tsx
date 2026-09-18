import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import type { HistoryLine } from '../types.js';

/** Quantas linhas por vez: o bastante para uma semana de trabalho. */
const PAGE = 100;

/**
 * O histórico de alterações: o que mudou na instância, e quando.
 *
 * Do mais recente para o mais antigo, uma página por vez. Não há "quem": a
 * instância é de uma pessoa, sem login. Nada aqui se edita nem se apaga — é
 * o registro, e um registro que se corrige deixa de ser registro.
 */
export function HistoryScreen({
  onError,
}: {
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [lines, setLines] = useState<readonly HistoryLine[] | undefined>();
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (before?: number): Promise<void> => {
      setBusy(true);
      try {
        const page = await api.history(PAGE, before);
        setLines((current) =>
          before === undefined ? page : [...(current ?? []), ...page],
        );
        setMore(page.length === PAGE);
      } catch (cause) {
        onError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        setBusy(false);
      }
    },
    [onError],
  );

  useEffect(() => {
    void load();
  }, [load]);

  if (lines === undefined) return <p>Carregando histórico…</p>;

  return (
    <section aria-label="Histórico de alterações">
      <h2>Histórico de alterações</h2>
      <p className="ajuda">
        Toda alteração feita no sistema fica aqui, da mais recente para a mais
        antiga. Nada se edita nem se apaga.
      </p>
      {lines.length === 0 ? (
        <p>Nenhuma alteração registrada ainda.</p>
      ) : (
        <table className="historico">
          <thead>
            <tr>
              <th scope="col">Quando</th>
              <th scope="col">O quê</th>
              <th scope="col">Detalhes</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id}>
                <td>{when(line.at)}</td>
                <td>{line.label}</td>
                <td className="detalhes">{line.details.join(' · ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {more && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void load(lines[lines.length - 1]?.id)}
        >
          Mostrar mais antigas
        </button>
      )}
    </section>
  );
}

/** O instante no relógio de quem olha: é o escritório, no fuso dele. */
function when(at: string): string {
  const moment = new Date(at);
  const two = (value: number): string => String(value).padStart(2, '0');
  return `${two(moment.getDate())}/${two(moment.getMonth() + 1)}/${moment.getFullYear()} ${two(moment.getHours())}:${two(moment.getMinutes())}`;
}
