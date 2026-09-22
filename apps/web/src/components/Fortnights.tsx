import { useEffect, useId, useState } from 'react';
import { api } from '../api.js';
import type { CompanyPeriod, SiteSummary } from '../types.js';

const STATUS_LABEL: Record<CompanyPeriod['status'], string> = {
  NOT_OPENED: 'Não aberta',
  OPEN: 'Em apuração',
  CLOSED: 'Fechada',
};

/** "16/08 – 31/08/2026": o intervalo curto, como o painel o mostra. */
function span(period: CompanyPeriod): string {
  const [, sm, sd] = period.start.split('-');
  const [ey, em, ed] = period.end.split('-');
  return `${sd ?? ''}/${sm ?? ''} – ${ed ?? ''}/${em ?? ''}/${ey ?? ''}`;
}

/**
 * Os fechamentos da empresa: os do dia a dia, com o estado e o que se faz com
 * cada um, e os arquivados recolhidos no pé.
 *
 * Criar um fechamento fica atrás de um botão — é coisa de duas vezes por mês,
 * e não precisa disputar o painel com o que se usa todo dia.
 */
export function Fortnights({
  sites,
  onOpen,
  onChanged,
  onError,
}: {
  readonly sites: readonly SiteSummary[];
  readonly onOpen: (periodId: string, siteId: string) => void;
  readonly onChanged: () => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const titleId = useId();
  const [periods, setPeriods] = useState<readonly CompanyPeriod[]>([]);
  const [adding, setAdding] = useState(false);

  // Recarrega junto com as obras: criar, abrir, fechar e arquivar recarregam
  // o painel inteiro.
  useEffect(() => {
    let current = true;
    api
      .periods()
      .then((all) => {
        if (current) setPeriods(all);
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

  const inUse = periods.filter((each) => each.archivedOn === null);
  const archived = periods.filter((each) => each.archivedOn !== null);
  const active = sites.filter((site) => site.active);

  const open = async (periodId: string): Promise<void> => {
    try {
      await api.openPeriod(periodId);
      onChanged();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  return (
    <section className="cartao fechamentos" aria-labelledby={titleId}>
      <div className="cartao-topo">
        <h2 id={titleId}>Fechamentos</h2>
        <button
          type="button"
          aria-expanded={adding}
          onClick={() => setAdding(!adding)}
        >
          {adding ? 'Cancelar' : '+ Novo fechamento'}
        </button>
      </div>

      {adding && (
        <NewPeriod
          onCreated={() => {
            setAdding(false);
            onChanged();
          }}
          onError={onError}
        />
      )}

      {inUse.length === 0 ? (
        <p className="ajuda">Nenhum fechamento em uso.</p>
      ) : (
        <ul className="fechamentos-lista">
          {inUse.map((period) => (
            <li key={period.id}>
              <span className="fechamento-datas">{span(period)}</span>
              <span className={`selo selo-${period.status.toLowerCase()}`}>
                {STATUS_LABEL[period.status]}
              </span>
              <span className="fechamento-acoes">
                {period.status === 'NOT_OPENED' ? (
                  <button type="button" onClick={() => void open(period.id)}>
                    Abrir
                  </button>
                ) : (
                  <>
                    <a
                      href={api.closingReportUrl(period.id)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      relatório de fechamento
                    </a>
                    <a
                      href={api.wageReportUrl(period.id)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      remuneração
                    </a>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Recolhidos: arquivar existe para eles não disputarem espaço com as
          quinzenas em uso. Cada um abre em qualquer obra ativa, fechado como
          estava. */}
      {archived.length > 0 && (
        <details className="arquivados">
          <summary>Arquivados ({archived.length})</summary>
          <ul>
            {archived.map((period) => (
              <li key={period.id}>
                {period.formatted}
                {active.map((site) => (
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
      )}
    </section>
  );
}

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
          autoFocus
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
