import { useEffect, useState } from 'react';
import { api } from '../api.js';
import type { FoundView } from '../types.js';

/** A partir de quantas letras a busca pergunta: uma só acharia metade. */
const SHORTEST = 2;

/**
 * Achar obra ou pessoa pelo nome, ou como ela é chamada — "Tião", "a da
 * esquina". Quem casa pelo apelido aparece dizendo por qual; escolher abre o
 * cadastro da obra, que é onde a pessoa está.
 */
export function Search({
  onPick,
  onError,
}: {
  readonly onPick: (siteId: string) => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [text, setText] = useState('');
  const [found, setFound] = useState<readonly FoundView[]>([]);

  useEffect(() => {
    if (text.trim().length < SHORTEST) {
      setFound([]);
      return;
    }
    // Só a última pergunta vale: uma resposta atrasada não apaga a mais nova.
    let current = true;
    api
      .search(text)
      .then((result) => {
        if (current) setFound(result);
      })
      .catch((cause: unknown) => {
        if (current) {
          onError(cause instanceof Error ? cause.message : String(cause));
        }
      });
    return () => {
      current = false;
    };
  }, [text, onError]);

  const pick = (siteId: string): void => {
    setText('');
    setFound([]);
    onPick(siteId);
  };

  return (
    <div className="busca">
      <input
        type="search"
        aria-label="Buscar obra ou pessoa"
        placeholder="buscar obra ou pessoa"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {text.trim().length >= SHORTEST && (
        <ul className="achados">
          {found.length === 0 ? (
            <li className="nada">Nada com esse nome ou apelido.</li>
          ) : (
            found.map((each) => (
              <li key={`${each.kind}-${each.id}`}>
                <button
                  type="button"
                  disabled={each.siteId === ''}
                  onClick={() => pick(each.siteId)}
                >
                  {each.name}
                  <span className="tipo">
                    {each.kind === 'SITE' ? ' · obra' : ' · pessoa'}
                    {each.matchedBy !== null && ` · “${each.matchedBy}”`}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
