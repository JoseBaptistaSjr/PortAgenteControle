import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { BONDS, REGIME_LABEL } from '../labels.js';
import { toHash } from '../route.js';
import type { PersonView } from '../types.js';

/**
 * As pessoas da empresa inteira, numa lista só: quem está trabalhando, com a
 * obra de cada uma, e quem saiu, recolhido no pé.
 *
 * O cadastro de cada pessoa continua na obra dela; daqui se chega a ele, à
 * ficha da quinzena em apuração e a onde ela esteve. O filtro é só da lista:
 * procura no nome, nos apelidos, na obra e na função.
 */
export function PeopleScreen({
  currentPeriodId,
  onError,
}: {
  /** A quinzena em apuração, para abrir a ficha. */
  readonly currentPeriodId: string | undefined;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [people, setPeople] = useState<readonly PersonView[] | undefined>();
  const [filter, setFilter] = useState('');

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

  if (people === undefined) return <p>Carregando pessoas…</p>;

  const wanted = filter.trim().toLocaleLowerCase('pt-BR');
  const matches = (person: PersonView): boolean =>
    wanted === '' ||
    [person.name, person.siteName, person.role, ...person.nicknames].some(
      (each) => each.toLocaleLowerCase('pt-BR').includes(wanted),
    );
  const gone = people.filter((each) => !each.employed).length;
  const working = people.filter((each) => each.employed && matches(each));
  const left = people.filter((each) => !each.employed && matches(each));

  return (
    <section aria-label="Pessoas">
      <div className="secao-titulo">
        <h2>Pessoas</h2>
        <span className="ajuda">
          {people.filter((each) => each.employed).length} trabalhando ·{' '}
          {gone === 1 ? '1 saiu' : `${String(gone)} saíram`}
        </span>
        <label className="filtro-pessoas">
          Filtrar
          <input
            type="search"
            value={filter}
            placeholder="nome, apelido, obra ou função"
            onChange={(event) => setFilter(event.target.value)}
          />
        </label>
      </div>

      {working.length === 0 ? (
        <p className="ajuda">
          {wanted === ''
            ? 'Ninguém trabalhando agora.'
            : 'Ninguém trabalhando com esse nome, obra ou função.'}
        </p>
      ) : (
        <div className="rolagem">
          <table className="pessoas">
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">Obra</th>
                <th scope="col">Função</th>
                <th scope="col">Vínculo</th>
                <th scope="col">Regime</th>
                <th scope="col">Diária</th>
                <th scope="col">
                  <span className="so-leitor">Caminhos</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {working.map((person) => (
                <tr key={person.id}>
                  <th scope="row">
                    {person.name}
                    {person.nicknames.length > 0 && (
                      <span className="apelidos">
                        {person.nicknames.join(', ')}
                      </span>
                    )}
                  </th>
                  <td>{person.siteName}</td>
                  <td>{person.role}</td>
                  <td>
                    {BONDS.find((each) => each.value === person.bond)?.label}
                  </td>
                  <td>{REGIME_LABEL[person.regime]}</td>
                  <td className="numero">
                    {person.dailyWage?.formatted ?? 'sem diária'}
                  </td>
                  <td className="caminhos">
                    <PersonLinks
                      person={person}
                      currentPeriodId={currentPeriodId}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {left.length > 0 && (
        <details className="sairam">
          <summary>Saíram ({left.length})</summary>
          <ul>
            {left.map((person) => (
              <li key={person.id}>
                <strong>{person.name}</strong> · {person.siteName} · saiu em{' '}
                {person.leftOn}{' '}
                <PersonLinks person={person} currentPeriodId={undefined} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/** Para onde se vai a partir de uma pessoa: a ficha, o cadastro, onde esteve. */
function PersonLinks({
  person,
  currentPeriodId,
}: {
  readonly person: PersonView;
  readonly currentPeriodId: string | undefined;
}): React.JSX.Element {
  return (
    <>
      {currentPeriodId !== undefined && (
        <a
          href={toHash({
            name: 'period',
            periodId: currentPeriodId,
            siteId: person.siteId,
            workerId: person.id,
          })}
          aria-label={`Ficha de ${person.name}`}
        >
          ficha
        </a>
      )}
      <a
        href={toHash({ name: 'registration', siteId: person.siteId })}
        aria-label={`Cadastro de ${person.name}`}
      >
        cadastro
      </a>
      <a
        href={toHash({ name: 'whereabouts', workerId: person.id })}
        aria-label={`Onde ${person.name} esteve`}
      >
        onde esteve
      </a>
    </>
  );
}
