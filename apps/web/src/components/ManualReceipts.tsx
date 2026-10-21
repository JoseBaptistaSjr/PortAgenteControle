import { useEffect, useId, useState } from 'react';
import { api } from '../api.js';
import { toCents } from '../money-field.js';
import type { PersonView, SiteSummary } from '../types.js';

/** O que se digitou numa linha, ainda como texto. */
interface Draft {
  readonly amount: string;
  readonly withBonus: boolean;
  readonly bonus: string;
}

const EMPTY: Draft = { amount: '', withBonus: false, bonus: '' };

interface Line {
  readonly workerId: string;
  readonly amountCents: number | null;
  readonly bonusCents: number | null;
}

/**
 * Os recibos manuais: o valor que se digita, pessoa por pessoa, sem apuração
 * por trás. Nada é gravado — a tabela vira o PDF e some ao sair da tela.
 *
 * A caixinha da gratificação só aparece para quem o cadastro diz ser do
 * regime próprio; a API confere de novo, com o regime do banco.
 */
export function ManualReceipts({
  sites,
  onError,
}: {
  readonly sites: readonly SiteSummary[];
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const titleId = useId();
  const [people, setPeople] = useState<readonly PersonView[] | undefined>();
  const [siteId, setSiteId] = useState(sites[0]?.id ?? '');
  const [day, setDay] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});

  useEffect(() => {
    let current = true;
    api.people().then(
      (all) => {
        if (current) setPeople(all);
      },
      (cause: unknown) => {
        onError(cause instanceof Error ? cause.message : String(cause));
      },
    );
    return () => {
      current = false;
    };
  }, [onError]);

  const onSite = (people ?? []).filter(
    (person) => person.employed && person.siteId === siteId,
  );
  const draftOf = (id: string): Draft => drafts[id] ?? EMPTY;
  const change = (id: string, draft: Draft): void => {
    setDrafts((current) => ({ ...current, [id]: draft }));
  };

  const { lines, problem } = linesOf(onSite, draftOf);
  const count = lines.reduce(
    (total, line) =>
      total +
      (line.amountCents === null ? 0 : 1) +
      (line.bonusCents === null ? 0 : 1),
    0,
  );

  return (
    <section className="cartao recibos-manuais" aria-labelledby={titleId}>
      <h2 id={titleId}>Recibos manuais</h2>
      <p className="ajuda">
        O valor que você digitar, sem apuração: o papel diz só o valor, por
        extenso, a cidade e a data do recebimento. Linha vazia não sai.
      </p>
      <div className="documentos-escolha">
        <select
          aria-label="Obra dos recibos manuais"
          value={siteId}
          onChange={(e) => setSiteId(e.target.value)}
        >
          {sites.map((each) => (
            <option key={each.id} value={each.id}>
              {each.name}
            </option>
          ))}
        </select>
        <label>
          Data de recebimento
          <input
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
      </div>

      {people === undefined ? (
        <p>Carregando pessoas…</p>
      ) : onSite.length === 0 ? (
        <p className="ajuda">Ninguém trabalhando nesta obra.</p>
      ) : (
        <div className="rolagem">
          <table>
            <thead>
              <tr>
                <th scope="col">Pessoa</th>
                <th scope="col">Valor</th>
                <th scope="col">Gratificação</th>
              </tr>
            </thead>
            <tbody>
              {onSite.map((person) => {
                const draft = draftOf(person.id);
                return (
                  <tr key={person.id}>
                    <th scope="row">{person.name}</th>
                    <td>
                      <input
                        aria-label={`Valor de ${person.name}`}
                        inputMode="decimal"
                        value={draft.amount}
                        onChange={(e) =>
                          change(person.id, {
                            ...draft,
                            amount: e.target.value,
                          })
                        }
                      />
                    </td>
                    <td>
                      {person.regime === 'PROPRIO' ? (
                        <span className="recibo-gratificacao">
                          <input
                            type="checkbox"
                            aria-label={`Recibo de gratificação de ${person.name}`}
                            checked={draft.withBonus}
                            onChange={(e) =>
                              change(person.id, {
                                ...draft,
                                withBonus: e.target.checked,
                              })
                            }
                          />
                          {draft.withBonus && (
                            <input
                              aria-label={`Gratificação de ${person.name}`}
                              inputMode="decimal"
                              value={draft.bonus}
                              onChange={(e) =>
                                change(person.id, {
                                  ...draft,
                                  bonus: e.target.value,
                                })
                              }
                            />
                          )}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {problem !== undefined ? (
        <p className="ajuda" role="status">
          {problem}
        </p>
      ) : day === '' ? (
        <p className="ajuda">Informe a data de recebimento.</p>
      ) : count === 0 ? null : (
        <ul className="documentos-lista">
          <li>
            <a
              href={api.manualReceiptsUrl(day, lines)}
              target="_blank"
              rel="noreferrer"
            >
              Gerar PDF — {count} {count === 1 ? 'recibo' : 'recibos'}
            </a>
          </li>
        </ul>
      )}
    </section>
  );
}

/**
 * As linhas que vão para o PDF, ou a primeira coisa digitada que não se
 * entendeu — dita com o nome da pessoa, para quem preenche saber onde.
 */
function linesOf(
  people: readonly PersonView[],
  draftOf: (id: string) => Draft,
): { readonly lines: readonly Line[]; readonly problem?: string } {
  const lines: Line[] = [];
  for (const person of people) {
    const draft = draftOf(person.id);
    try {
      const amountCents = toCents(draft.amount, `Valor de ${person.name}`);
      const bonusCents =
        draft.withBonus && person.regime === 'PROPRIO'
          ? toCents(draft.bonus, `Gratificação de ${person.name}`)
          : null;
      if (amountCents === 0 || bonusCents === 0) {
        return {
          lines,
          problem: `${person.name}: o valor do recibo precisa ser maior que zero.`,
        };
      }
      if (amountCents !== null || bonusCents !== null) {
        lines.push({ workerId: person.id, amountCents, bonusCents });
      }
    } catch (cause) {
      return {
        lines,
        problem: cause instanceof Error ? cause.message : String(cause),
      };
    }
  }
  return { lines };
}
