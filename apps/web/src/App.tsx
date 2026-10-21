import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { CompanyFortnight } from './components/CompanyFortnight.js';
import { PeriodBoard } from './components/PeriodBoard.js';
import { RegistrationScreen } from './components/RegistrationScreen.js';
import { CompanyScreen } from './components/CompanyScreen.js';
import { HistoryScreen } from './components/HistoryScreen.js';
import { ReceiptScreen } from './components/ReceiptScreen.js';
import { Search } from './components/Search.js';
import { WhereaboutsScreen } from './components/WhereaboutsScreen.js';
import { SitesPanel, SitesSection } from './components/SitesPanel.js';
import { DocumentsScreen } from './components/Documents.js';
import { Fortnights } from './components/Fortnights.js';
import { PeopleScreen } from './components/PeopleScreen.js';
import { TopMenu } from './components/TopMenu.js';
import { parseRoute, toHash } from './route.js';
import type { Route } from './route.js';
import type { CompanyDashboard, SiteSummary } from './types.js';

/** As telas que mostram obras ou fechamentos, e releem ao entrar. */
const LISTINGS: ReadonlySet<Route['name']> = new Set([
  'sites',
  'siteList',
  'people',
  'fortnights',
  'documents',
]);

export function App(): React.JSX.Element {
  const [sites, setSites] = useState<readonly SiteSummary[] | undefined>();
  const [route, setRoute] = useState<Route>(() =>
    parseRoute(window.location.hash),
  );
  const [error, setError] = useState<string | undefined>();

  const [dashboard, setDashboard] = useState<CompanyDashboard | undefined>();

  const loadSites = useCallback(async () => {
    try {
      setSites(await api.sites());
      // O painel e os cartões das obras mudam com as mesmas escritas.
      setDashboard(await api.dashboard());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, []);

  // Ao entrar numa tela que lista obras ou fechamentos, relê: os números do
  // painel mudam com o que se lançou na apuração.
  const listing = LISTINGS.has(route.name) ? route.name : 'outra';
  useEffect(() => {
    void loadSites();
  }, [loadSites, listing]);

  // O botão de voltar do navegador tem de funcionar: numa tela de apuração,
  // voltar é o gesto mais repetido depois de clicar.
  useEffect(() => {
    const onHashChange = (): void => {
      setRoute(parseRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  const go = useCallback((next: Route): void => {
    window.location.hash = toHash(next);
    setRoute(next);
  }, []);

  return (
    // Duas telas são tabelas largas — o cadastro, com o vínculo e o que a
    // pessoa recebe, e a apuração, com um dia por coluna. As duas ganham a
    // largura que precisam para o que interessa não ficar atrás de uma
    // rolagem: o botão de salvar numa, o valor a receber na outra.
    <main
      className={
        route.name === 'period'
          ? 'larga apuracao'
          : route.name === 'registration'
            ? 'larga'
            : undefined
      }
    >
      <header>
        <h1>Controle de diárias</h1>
        <TopMenu route={route} />
        <Search
          onPick={(siteId) => go({ name: 'registration', siteId })}
          onError={setError}
        />
        <a
          className="ver-empresa"
          href={toHash({ name: 'company' })}
          aria-current={route.name === 'company' ? 'page' : undefined}
        >
          Empresa
        </a>
      </header>

      {error !== undefined && (
        <p role="alert" className="erro">
          {error}
          <button type="button" onClick={() => setError(undefined)}>
            fechar
          </button>
        </p>
      )}

      {route.name === 'sites' && (
        <CompanyFortnight
          dashboard={dashboard}
          onChanged={() => void loadSites()}
          onError={setError}
        />
      )}

      {route.name === 'sites' && (
        <SitesPanel
          sites={sites}
          dashboard={dashboard}
          onOpen={(periodId, siteId) =>
            go({ name: 'period', periodId, siteId })
          }
          onRegistration={(siteId) => go({ name: 'registration', siteId })}
          onChanged={() => void loadSites()}
          onError={setError}
        />
      )}

      {route.name === 'period' && (
        <PeriodBoard
          periodId={route.periodId}
          siteId={route.siteId}
          workerId={route.workerId}
          onSheet={(workerId) =>
            go({
              name: 'period',
              periodId: route.periodId,
              siteId: route.siteId,
              ...(workerId === undefined ? {} : { workerId }),
            })
          }
          onError={setError}
          onClosed={() => void loadSites()}
          onReceipt={(workerId) =>
            go({
              name: 'receipt',
              periodId: route.periodId,
              siteId: route.siteId,
              workerId,
            })
          }
        />
      )}

      {route.name === 'siteList' &&
        (sites === undefined ? (
          <p>Carregando obras…</p>
        ) : (
          <SitesSection
            sites={sites}
            dashboard={dashboard}
            sheetDay=""
            onOpen={(periodId, siteId) =>
              go({ name: 'period', periodId, siteId })
            }
            onRegistration={(siteId) => go({ name: 'registration', siteId })}
            onChanged={() => void loadSites()}
            onError={setError}
          />
        ))}

      {route.name === 'people' && (
        <PeopleScreen
          currentPeriodId={
            dashboard !== undefined && dashboard.period !== null
              ? dashboard.period.id
              : undefined
          }
          onError={setError}
        />
      )}

      {route.name === 'fortnights' &&
        (sites === undefined ? (
          <p>Carregando fechamentos…</p>
        ) : (
          <Fortnights
            sites={sites}
            onOpen={(periodId, siteId) =>
              go({ name: 'period', periodId, siteId })
            }
            onChanged={() => void loadSites()}
            onError={setError}
          />
        ))}

      {route.name === 'documents' &&
        (sites === undefined ? (
          <p>Carregando documentos…</p>
        ) : (
          <DocumentsScreen
            sites={sites}
            currentPeriodId={
              dashboard !== undefined && dashboard.period !== null
                ? dashboard.period.id
                : undefined
            }
            onError={setError}
          />
        ))}

      {route.name === 'company' && <CompanyScreen onError={setError} />}

      {route.name === 'history' && <HistoryScreen onError={setError} />}

      {route.name === 'whereabouts' && (
        <WhereaboutsScreen workerId={route.workerId} onError={setError} />
      )}

      {route.name === 'registration' && (
        <RegistrationScreen
          siteId={route.siteId}
          onChanged={() => void loadSites()}
          onWhereabouts={(workerId) => go({ name: 'whereabouts', workerId })}
          onError={setError}
        />
      )}

      {route.name === 'receipt' && (
        <ReceiptScreen
          periodId={route.periodId}
          siteId={route.siteId}
          workerId={route.workerId}
          onError={setError}
        />
      )}
    </main>
  );
}
