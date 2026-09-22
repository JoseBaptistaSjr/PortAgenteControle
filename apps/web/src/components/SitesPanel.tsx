import type { CompanyDashboard, SiteSummary } from '../types.js';

import { useState } from 'react';
import { api } from '../api.js';
import { Agenda } from './Agenda.js';
import { Documents } from './Documents.js';
import { Fortnights } from './Fortnights.js';
import { SiteCard } from './SiteCard.js';
import { NewSite } from './SiteForm.js';

/** A quinzena em apuração do painel, quando há uma. */
function currentOf(
  dashboard: CompanyDashboard | undefined,
): Extract<CompanyDashboard, { period: object }> | undefined {
  return dashboard !== undefined && dashboard.period !== null
    ? dashboard
    : undefined;
}

/**
 * O painel da empresa: as obras e os fechamentos, e ao lado os documentos e a
 * agenda. Cada parte também tem tela própria no menu do topo; aqui estão
 * juntas, porque é daqui que o dia começa.
 */
export function SitesPanel({
  sites,
  dashboard,
  onOpen,
  onRegistration,
  onChanged,
  onError,
}: {
  readonly sites: readonly SiteSummary[] | undefined;
  /** O painel da empresa: a quinzena em apuração e os números de cada obra. */
  readonly dashboard: CompanyDashboard | undefined;
  readonly onOpen: (periodId: string, siteId: string) => void;
  readonly onRegistration: (siteId: string) => void;
  readonly onChanged: () => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  // O dia das folhas vale para os cartões e para os documentos ao mesmo tempo.
  const [sheetDay, setSheetDay] = useState('');

  if (sites === undefined) {
    return <p>Carregando obras…</p>;
  }

  return (
    <div className="painel-corpo">
      <div className="painel-principal">
        <SitesSection
          sites={sites}
          dashboard={dashboard}
          sheetDay={sheetDay}
          onOpen={onOpen}
          onRegistration={onRegistration}
          onChanged={onChanged}
          onError={onError}
        />
        <Fortnights
          sites={sites}
          onOpen={onOpen}
          onChanged={onChanged}
          onError={onError}
        />
      </div>

      <aside className="painel-lateral" aria-label="Documentos e agenda">
        <Documents
          sites={sites}
          sheetDay={sheetDay}
          onSheetDay={setSheetDay}
          currentPeriodId={currentOf(dashboard)?.period.id}
        />
        <Agenda onError={onError} />
      </aside>
    </div>
  );
}

/**
 * As obras: o título com a contagem, a nova obra atrás de um botão, um cartão
 * por obra ativa e as inativas no pé. É a mesma no painel e na tela de Obras.
 */
export function SitesSection({
  sites,
  dashboard,
  sheetDay,
  onOpen,
  onRegistration,
  onChanged,
  onError,
}: {
  readonly sites: readonly SiteSummary[];
  readonly dashboard: CompanyDashboard | undefined;
  readonly sheetDay: string;
  readonly onOpen: (periodId: string, siteId: string) => void;
  readonly onRegistration: (siteId: string) => void;
  readonly onChanged: () => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [addingSite, setAddingSite] = useState(false);

  const active = sites.filter((site) => site.active);
  const inactive = sites.filter((site) => !site.active);
  const current = currentOf(dashboard);

  const open = async (periodId: string): Promise<void> => {
    try {
      await api.openPeriod(periodId);
      onChanged();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  // O banco real começa vazio: sem obra nenhuma, o formulário fica à vista,
  // senão não haveria como cadastrar a primeira.
  const showNewSite = addingSite || sites.length === 0;

  return (
    <section aria-label="Obras">
      <div className="secao-titulo">
        <h2>Obras</h2>
        <span className="ajuda">
          {active.length === 1 ? '1 ativa' : `${String(active.length)} ativas`}
          {inactive.length > 0 &&
            ` · ${inactive.length === 1 ? '1 desativada' : `${String(inactive.length)} desativadas`}`}
        </span>
        {sites.length > 0 && (
          <button
            type="button"
            aria-expanded={addingSite}
            onClick={() => setAddingSite(!addingSite)}
          >
            {addingSite ? 'Cancelar' : '+ Nova obra'}
          </button>
        )}
      </div>
      {showNewSite && (
        <NewSite
          onCreated={() => {
            setAddingSite(false);
            onChanged();
          }}
          onError={onError}
        />
      )}
      {sites.length === 0 && <p>Nenhuma obra cadastrada.</p>}
      {active.length > 0 && (
        <section className="obras-cartoes" aria-label="Obras ativas">
          {active.map((site) => (
            <SiteCard
              key={site.id}
              site={site}
              card={current?.sites.find((each) => each.siteId === site.id)}
              currentPeriodId={current?.period.id}
              sheetDay={sheetDay}
              onOpen={onOpen}
              onOpenPeriod={(periodId) => void open(periodId)}
              onRegistration={onRegistration}
            />
          ))}
        </section>
      )}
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
