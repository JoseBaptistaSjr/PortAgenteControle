import type { CompanyPeriod, SiteSummary } from '../types.js';

import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { defaultMonth } from '../basket-month.js';
import { Agenda } from './Agenda.js';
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

  const submit = async (
    event: React.SubmitEvent<HTMLFormElement>,
  ): Promise<void> => {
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

/**
 * As folhas de ponto: o papel em branco que vai para a obra.
 *
 * Uma data escolhida uma vez vale para todos os links — o maço de todas as
 * obras e o de cada uma. Vazia, a API usa a semana de hoje, ou hoje, que é o
 * caso de quem imprime na segunda de manhã.
 */
function Sheets({
  sites,
  day,
  onDay,
}: {
  readonly sites: readonly SiteSummary[];
  readonly day: string;
  readonly onDay: (day: string) => void;
}): React.JSX.Element {
  const pdf = (href: string, label: string): React.JSX.Element => (
    <a href={href} target="_blank" rel="noreferrer">
      {label}
    </a>
  );

  return (
    <section className="folhas" aria-label="Folhas de ponto">
      <label>
        Folhas de ponto da semana de
        <input
          type="date"
          value={day}
          onChange={(e) => onDay(e.target.value)}
        />
      </label>
      {sites.some((site) => site.active && site.sheetType === 'SEMANAL') &&
        pdf(api.allWeeklySheetsUrl(day), 'todas as semanais')}
      {sites.some((site) => site.active && site.sheetType === 'DIARIA') &&
        pdf(api.allDailySheetsUrl(day), 'todas as diárias do dia')}
    </section>
  );
}

/**
 * Os papéis do mês: o fechamento mensal e a cesta básica. Os dois são do mês
 * do calendário, e não da quinzena — é no fim do mês que alguém os pede. O mês
 * começa no da quinzena mais recente, e vale para os dois links.
 */
function Month({
  sites,
}: {
  readonly sites: readonly SiteSummary[];
}): React.JSX.Element {
  const [month, setMonth] = useState(() =>
    defaultMonth(sites[0]?.periods ?? []),
  );
  const [site, setSite] = useState('');

  return (
    <section className="folhas" aria-label="O mês">
      <label>
        Mês de
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
      </label>
      <label>
        <select
          aria-label="Obra do mês"
          value={site}
          onChange={(e) => setSite(e.target.value)}
        >
          <option value="">todas as obras</option>
          {sites
            .filter((each) => each.active)
            .map((each) => (
              <option key={each.id} value={each.id}>
                {each.name}
              </option>
            ))}
        </select>
      </label>
      {month !== '' && (
        <>
          <a
            href={api.monthlyUrl(month, site === '' ? undefined : site)}
            target="_blank"
            rel="noreferrer"
          >
            fechamento mensal
          </a>
          <a
            href={api.basketUrl(month, site === '' ? undefined : site)}
            target="_blank"
            rel="noreferrer"
          >
            cesta básica
          </a>
        </>
      )}
    </section>
  );
}

/**
 * Os fechamentos arquivados: fora da lista do dia a dia, e ainda a um clique.
 *
 * Recolhidos, no fim do painel — arquivar existe para eles não disputarem
 * espaço com as quinzenas em uso. Cada um abre em qualquer obra ativa, fechado
 * como estava.
 */
function Archived({
  sites,
  onOpen,
  onError,
}: {
  readonly sites: readonly SiteSummary[];
  readonly onOpen: (periodId: string, siteId: string) => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element | null {
  const [periods, setPeriods] = useState<readonly CompanyPeriod[]>([]);

  // Recarrega junto com as obras: arquivar e desarquivar recarregam o painel.
  useEffect(() => {
    let current = true;
    api
      .periods()
      .then((all) => {
        if (current) setPeriods(all.filter((each) => each.archivedOn !== null));
      })
      .catch((cause: unknown) => {
        if (current) {
          onError(cause instanceof Error ? cause.message : String(cause));
        }
      });
    return () => {
      current = false;
    };
  }, [sites, onError]);

  if (periods.length === 0) return null;

  return (
    <details className="arquivados">
      <summary>Fechamentos arquivados ({periods.length})</summary>
      <ul>
        {periods.map((period) => (
          <li key={period.id}>
            {period.formatted}
            {sites
              .filter((site) => site.active)
              .map((site) => (
                <button
                  key={site.id}
                  type="button"
                  className="periodo"
                  onClick={() => onOpen(period.id, site.id)}
                >
                  {site.name}
                </button>
              ))}
          </li>
        ))}
      </ul>
    </details>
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
  const [sheetDay, setSheetDay] = useState('');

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
      <Sheets sites={sites} day={sheetDay} onDay={setSheetDay} />
      {sites.length > 0 && <Month sites={sites} />}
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
            {site.sheetType === 'SEMANAL' && (
              <a
                className="ver-cadastro"
                href={api.weeklySheetUrl(site.id, sheetDay)}
                target="_blank"
                rel="noreferrer"
              >
                folha da semana
              </a>
            )}
            {site.sheetType === 'DIARIA' && (
              <>
                <a
                  className="ver-cadastro"
                  href={api.dailySheetUrl(site.id, sheetDay)}
                  target="_blank"
                  rel="noreferrer"
                >
                  folha do dia
                </a>
                <a
                  className="ver-cadastro"
                  href={api.weekOfDailySheetsUrl(site.id, sheetDay)}
                  target="_blank"
                  rel="noreferrer"
                >
                  semana inteira
                </a>
              </>
            )}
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
      <Archived sites={sites} onOpen={onOpen} onError={onError} />
      <Agenda onError={onError} />
    </section>
  );
}
