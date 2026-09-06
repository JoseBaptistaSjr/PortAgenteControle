import type { SiteSummary } from '../types.js';

const PERIOD_LABEL: Record<string, string> = {
  NOT_OPENED: 'não aberta',
  OPEN: 'em apuração',
  CLOSED: 'fechada',
};

export function SitesPanel({
  sites,
  onOpen,
}: {
  readonly sites: readonly SiteSummary[] | undefined;
  readonly onOpen: (periodId: string, siteId: string) => void;
}): React.JSX.Element {
  if (sites === undefined) {
    return <p>Carregando obras…</p>;
  }
  if (sites.length === 0) {
    return <p>Nenhuma obra cadastrada.</p>;
  }

  return (
    <section aria-label="Obras">
      {sites.map((site) => (
        <article key={site.id} className="obra">
          <h2>{site.name}</h2>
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
                {/* O fechamento é da empresa; a conferência é desta obra, e é
                    ela que diz o que um dia vazio significa aqui. */}
                {period.status !== 'CLOSED' && (
                  <span
                    className={`selo selo-${period.conferred ? 'conferida' : 'a-conferir'}`}
                  >
                    {period.conferred ? 'conferida' : 'a conferir'}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  );
}
