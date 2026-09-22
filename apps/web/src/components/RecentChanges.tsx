import { useId } from 'react';
import { instant } from '../instant.js';
import type { SiteChange } from '../types.js';

/**
 * "Últimas alterações": o que mudou nesta obra, nesta quinzena, por último.
 *
 * As frases vêm prontas da API, com o nome da pessoa; o histórico inteiro, com
 * todos os detalhes, continua na tela dele.
 */
export function RecentChanges({
  changes,
}: {
  readonly changes: readonly SiteChange[];
}): React.JSX.Element {
  const titleId = useId();
  return (
    <section className="cartao" aria-labelledby={titleId}>
      <h3 id={titleId}>Últimas alterações</h3>
      {changes.length === 0 ? (
        <p className="ajuda">Nada alterado nesta quinzena ainda.</p>
      ) : (
        <ul className="alteracoes">
          {changes.map((change) => {
            const { day, time } = instant(change.at);
            return (
              <li key={change.id}>
                <time dateTime={change.at}>
                  {day.slice(0, 5)} {time}
                </time>{' '}
                · {change.text}
              </li>
            );
          })}
        </ul>
      )}
      <a href="#/historico">Ver o histórico completo</a>
    </section>
  );
}
