import { useId } from 'react';
import { api } from '../api.js';
import { ATTENDANCE_CONTROLS } from '../labels.js';
import type { PeriodSummary, SiteCardView, SiteSummary } from '../types.js';

const PERIOD_LABEL: Record<PeriodSummary['status'], string> = {
  NOT_OPENED: 'não aberta',
  OPEN: 'em apuração',
  CLOSED: 'fechada',
};

const SHEET_LABEL: Record<SiteSummary['sheetType'], string> = {
  SEMANAL: 'Folha semanal',
  DIARIA: 'Folha diária',
  NENHUMA: 'Sem folha',
};

/**
 * Uma obra no painel: como está a quinzena em apuração nela — a presença dia a
 * dia, as pessoas, as faltas e os atestados, o que ela soma —, e o caminho
 * para apurar, para o cadastro e para a folha.
 *
 * Os números são o resumo do topo da apuração, vindos do painel; a tela só
 * desenha a altura das barras. As outras quinzenas da obra continuam no pé do
 * cartão: a fechada é onde estão os recibos.
 */
export function SiteCard({
  site,
  card,
  currentPeriodId,
  sheetDay,
  onOpen,
  onOpenPeriod,
  onRegistration,
}: {
  readonly site: SiteSummary;
  /** Indefinido sem quinzena em apuração, ou enquanto o painel carrega. */
  readonly card: SiteCardView | undefined;
  readonly currentPeriodId: string | undefined;
  readonly sheetDay: string;
  readonly onOpen: (periodId: string, siteId: string) => void;
  readonly onOpenPeriod: (periodId: string) => void;
  readonly onRegistration: (siteId: string) => void;
}): React.JSX.Element {
  const titleId = useId();
  const control = ATTENDANCE_CONTROLS.find(
    (each) => each.value === site.attendanceControl,
  )?.label;

  return (
    <article className="cartao obra-cartao" aria-labelledby={titleId}>
      <h3 id={titleId}>{site.name}</h3>
      <p className="etiquetas">
        <span className="etiqueta">{SHEET_LABEL[site.sheetType]}</span>
        {control !== undefined && (
          <span className="etiqueta">
            {control.charAt(0).toUpperCase() + control.slice(1)}
          </span>
        )}
      </p>

      {card !== undefined && card.people > 0 && (
        <>
          <Presence card={card} />
          <dl className="numeros-cartao">
            <div>
              <dt>Pessoas</dt>
              <dd>{card.people}</dd>
            </div>
            <div>
              <dt>Faltas · atestados</dt>
              <dd>
                {card.absentDays} · {card.sickNoteDays}
              </dd>
            </div>
            <div className="a-receber">
              <dt>A receber (prévia)</dt>
              <dd>{card.toReceive.formatted}</dd>
            </div>
          </dl>
        </>
      )}
      {card !== undefined && card.people === 0 && (
        <p className="ajuda">Ninguém nesta obra na quinzena.</p>
      )}

      <div className="obra-acoes">
        {currentPeriodId !== undefined && (
          <button
            type="button"
            className="principal"
            onClick={() => onOpen(currentPeriodId, site.id)}
          >
            Apurar
          </button>
        )}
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
      </div>

      {site.periods.length > 0 && (
        <ul className="obra-quinzenas" aria-label={`Quinzenas de ${site.name}`}>
          {site.periods.map((period) => (
            <li key={period.id}>
              <button type="button" onClick={() => onOpen(period.id, site.id)}>
                {period.formatted}
              </button>
              <span className={`selo selo-${period.status.toLowerCase()}`}>
                {PERIOD_LABEL[period.status]}
              </span>
              {period.status === 'NOT_OPENED' && (
                <button type="button" onClick={() => onOpenPeriod(period.id)}>
                  Abrir
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/**
 * A presença dia a dia: uma barra por dia, da altura das diárias apuradas
 * perto do número de pessoas. Fim de semana fica baixo e apagado; o dia por
 * vir, tracejado; hoje, contornado. Cada barra diz o número por extenso.
 */
function Presence({
  card,
}: {
  readonly card: SiteCardView;
}): React.JSX.Element {
  const first = card.daily[0];
  const last = card.daily[card.daily.length - 1];
  return (
    <div className="presenca">
      <ol className="barras" aria-label="Presença dia a dia">
        {card.daily.map((day) => {
          // A proporção é só desenho: o número vem pronto em `workedDays`.
          const share = Math.min(1, day.halfDays / (2 * card.people));
          const said = day.pending
            ? `${day.formatted}: ainda não chegou`
            : `${day.formatted}: ${day.workedDays} ${day.workedDays === '1' ? 'diária' : 'diárias'}${day.today ? ', hoje' : ''}`;
          return (
            <li
              key={day.day}
              className={[
                day.weekend ? 'fim-de-semana' : '',
                day.pending ? 'por-vir' : '',
                !day.pending && day.halfDays === 0 ? 'vazio' : '',
                day.today ? 'hoje' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label={said}
              title={said}
              aria-current={day.today ? 'date' : undefined}
            >
              <span
                style={{
                  height: day.pending
                    ? '100%'
                    : `${String(Math.round(share * 100))}%`,
                }}
              />
            </li>
          );
        })}
      </ol>
      {first !== undefined && last !== undefined && (
        <p className="barras-legenda" aria-hidden="true">
          <span>{first.formatted}</span>
          <span>{last.formatted}</span>
        </p>
      )}
    </div>
  );
}
