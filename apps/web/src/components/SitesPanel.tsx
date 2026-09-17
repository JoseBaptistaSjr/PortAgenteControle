import type { SiteSummary } from '../types.js';

import { useState } from 'react';
import { api } from '../api.js';
import { NewSite } from './SiteForm.js';

const PERIOD_LABEL: Record<string, string> = {
  NOT_OPENED: 'não aberta',
  OPEN: 'em apuração',
  CLOSED: 'fechada',
};

/**
 * Criar um fechamento.
 *
 * As datas são escolhidas, não calculadas: uma quinzena pode começar em agosto
 * e terminar em setembro, e o período é do operador, não do calendário. Por
 * isso são dois campos de data e não um seletor de mês.
 */
function NewPeriod({
  onCreated,
  onError,
}: {
  readonly onCreated: () => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.createPeriod(start, end);
      setStart('');
      setEnd('');
      onCreated();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="novo-fechamento" onSubmit={(e) => void submit(e)}>
      <label>
        De
        <input
          type="date"
          value={start}
          required
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <label>
        até
        <input
          type="date"
          value={end}
          required
          onChange={(e) => setEnd(e.target.value)}
        />
      </label>
      <button type="submit" disabled={busy}>
        Criar fechamento
      </button>
    </form>
  );
}

export function SitesPanel({
  sites,
  onOpen,
  onRegistration,
  onChanged,
  onError,
}: {
  readonly sites: readonly SiteSummary[] | undefined;
  readonly onOpen: (periodId: string, siteId: string) => void;
  readonly onRegistration: (siteId: string) => void;
  readonly onChanged: () => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  if (sites === undefined) {
    return <p>Carregando obras…</p>;
  }

  const active = sites.filter((site) => site.active);
  const inactive = sites.filter((site) => !site.active);

  const open = async (periodId: string): Promise<void> => {
    try {
      await api.openPeriod(periodId);
      onChanged();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  return (
    <section aria-label="Obras">
      {/* O banco real começa vazio: os formulários aparecem antes de haver
          qualquer obra, senão não haveria como cadastrar a primeira. */}
      <NewSite onCreated={onChanged} onError={onError} />
      <NewPeriod onCreated={onChanged} onError={onError} />
      {sites.length === 0 && <p>Nenhuma obra cadastrada.</p>}
      {active.map((site) => (
        <article key={site.id} className="obra">
          <h2>
            {site.name}
            <button
              type="button"
              className="ver-cadastro"
              onClick={() => onRegistration(site.id)}
            >
              cadastro
            </button>
          </h2>
          <ul>
            {site.periods.map((period) => (
              <li key={period.id}>
                <button
                  type="button"
                  onClick={() => onOpen(period.id, site.id)}
                >
                  {period.formatted}
                </button>
                <span className={`selo selo-${period.status.toLowerCase()}`}>
                  {PERIOD_LABEL[period.status] ?? period.status}
                </span>
                {period.status === 'NOT_OPENED' && (
                  <button type="button" onClick={() => void open(period.id)}>
                    Abrir
                  </button>
                )}
              </li>
            ))}
          </ul>
        </article>
      ))}
      {inactive.length > 0 && (
        <section className="inativas" aria-label="Obras inativas">
          <h3>Obras inativas</h3>
          <ul>
            {inactive.map((site) => (
              <li key={site.id}>
                {site.name}
                <button
                  type="button"
                  className="ver-cadastro"
                  onClick={() => onRegistration(site.id)}
                >
                  cadastro
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
