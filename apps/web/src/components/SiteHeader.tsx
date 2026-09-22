import type { SiteSummaryView } from '../types.js';

/**
 * O topo da apuração: de onde se veio, em que pé está a quinzena, o que se
 * pode fazer com ela, e os números da obra.
 *
 * Os números vêm prontos do resumo da API — as mesmas seções dos relatórios
 * de fechamento e de remuneração. A tela não soma nada: o que ela mostra é o
 * que os papéis imprimem.
 */
export function SiteHeader({
  siteName,
  status,
  archivedOn,
  summary,
  links,
  busy,
  onClose,
  onReopen,
  onArchive,
  onUnarchive,
}: {
  readonly siteName: string;
  readonly status: 'NOT_OPENED' | 'OPEN' | 'CLOSED';
  readonly archivedOn: string | null;
  readonly summary: SiteSummaryView | undefined;
  readonly links: {
    readonly receipts: string;
    readonly closingReport: string;
    readonly wageReport: string;
  };
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onReopen: () => void;
  readonly onArchive: () => void;
  readonly onUnarchive: () => void;
}): React.JSX.Element {
  const open = status === 'OPEN';
  const closed = status === 'CLOSED';
  const archived = archivedOn !== null;

  return (
    // Uma `div`, e não `header`: o `header` do CSS é a barra do topo do app.
    <div className="topo-obra">
      <nav className="caminho" aria-label="Caminho">
        <a href="#/obras">Obras</a> / {siteName}
        {summary !== undefined && <> / {summary.dates}</>}
      </nav>

      <div className="topo-obra-linha">
        <div>
          <h2>{siteName}</h2>
          <p className="periodo">
            <span
              className={`selo selo-${open ? 'open' : closed ? 'closed' : 'not_opened'}`}
            >
              {open
                ? 'Em apuração · valores são prévia'
                : closed
                  ? archived
                    ? `Fechada e arquivada em ${archivedOn}`
                    : 'Fechada'
                  : 'Não aberta'}
            </span>
            {summary !== undefined && (
              <>
                {' '}
                Hoje é {summary.today}
                {open && <> · {closingNote(summary)}</>}
              </>
            )}
          </p>
        </div>

        <div className="topo-obra-acoes">
          <a href={links.receipts} target="_blank" rel="noreferrer">
            Recibos da obra (PDF)
          </a>
          <a href={links.closingReport} target="_blank" rel="noreferrer">
            Relatório de fechamento
          </a>
          <a href={links.wageReport} target="_blank" rel="noreferrer">
            Remuneração da obra
          </a>
          {open && (
            <button
              type="button"
              className="fechar"
              disabled={busy || summary?.closableNow !== true}
              onClick={onClose}
            >
              Fechar quinzena
              {summary !== undefined && !summary.closableNow && (
                <> · libera em {summary.closableFrom}</>
              )}
            </button>
          )}
          {closed && !archived && (
            <>
              <button
                type="button"
                className="reabrir"
                disabled={busy}
                onClick={onReopen}
              >
                Reabrir quinzena
              </button>
              <button type="button" disabled={busy} onClick={onArchive}>
                Arquivar
              </button>
            </>
          )}
          {closed && archived && (
            <button type="button" disabled={busy} onClick={onUnarchive}>
              Desarquivar
            </button>
          )}
        </div>
      </div>

      {summary !== undefined && (
        <dl className="numeros-obra" aria-label="Os números da obra">
          <Figure
            label="Pessoas"
            value={String(summary.people)}
            detail={peopleDetail(summary)}
          />
          <Figure
            label="Diárias apuradas"
            value={summary.workedDays}
            detail={
              summary.sickNoteDays === 0
                ? 'nenhum atestado'
                : `e ${plural(summary.sickNoteDays, 'atestado', 'atestados')}`
            }
          />
          <Figure
            label="Faltas"
            value={String(summary.absentDays)}
            detail={`${plural(summary.waivedDays, 'abonada', 'abonadas')} · ${plural(summary.partialDays, 'meia diária', 'meias diárias')}`}
          />
          <Figure
            label="Gratificação perdida"
            value={String(summary.bonusForfeited)}
            detail={`de ${String(summary.calculated)} no cálculo`}
          />
          <Figure
            label={open ? 'A receber (prévia)' : 'A receber'}
            value={summary.toReceive.formatted}
            detail={
              summary.advance.cents === 0
                ? 'sem adiantamento cobrado'
                : `${summary.advance.formatted} de adiantamento cobrado`
            }
          />
        </dl>
      )}
    </div>
  );
}

function Figure({
  label,
  value,
  detail,
}: {
  readonly label: string;
  readonly value: string;
  readonly detail: string;
}): React.JSX.Element {
  return (
    <div className="numero-obra">
      <dt>{label}</dt>
      <dd>
        <span className="valor">{value}</span>
        <span className="detalhe">{detail}</span>
      </dd>
    </div>
  );
}

/** Quanto falta para poder fechar — na medida da recusa da API. */
function closingNote(summary: SiteSummaryView): string {
  if (summary.closableNow) return 'já pode fechar';
  if (summary.workdaysLeft === 0) {
    return `os dias úteis já passaram; fecha a partir de ${summary.closableFrom}`;
  }
  return summary.workdaysLeft === 1
    ? 'falta 1 dia útil'
    : `faltam ${String(summary.workdaysLeft)} dias úteis`;
}

function peopleDetail(summary: SiteSummaryView): string {
  return [
    `${String(summary.calculated)} no cálculo`,
    summary.outOfCalculation > 0
      ? `${String(summary.outOfCalculation)} fora`
      : '',
    summary.missingWage > 0
      ? `${plural(summary.missingWage, 'sem diária', 'sem diária')}`
      : '',
    summary.paidElsewhere > 0
      ? `${plural(summary.paidElsewhere, 'paga em outra obra', 'pagas em outra obra')}`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

function plural(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}
