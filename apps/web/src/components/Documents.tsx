import { useId, useState } from 'react';
import { api } from '../api.js';
import { defaultMonth } from '../basket-month.js';
import type { SiteSummary } from '../types.js';
import { ManualReceipts } from './ManualReceipts.js';

/**
 * Os papéis que o escritório imprime, num lugar só: os do mês, as folhas de
 * ponto da semana e a remuneração da quinzena em apuração.
 *
 * Cada documento tem o nome no link e, embaixo, para que serve. As escolhas —
 * o mês, a obra, o dia da folha — valem para todos os links do grupo.
 */
export function Documents({
  sites,
  sheetDay,
  onSheetDay,
  currentPeriodId,
}: {
  readonly sites: readonly SiteSummary[];
  /** O dia das folhas, que os cartões das obras também usam. */
  readonly sheetDay: string;
  readonly onSheetDay: (day: string) => void;
  /** A quinzena em apuração, quando há uma. */
  readonly currentPeriodId: string | undefined;
}): React.JSX.Element {
  const titleId = useId();
  const active = sites.filter((each) => each.active);

  return (
    <section className="cartao documentos" aria-labelledby={titleId}>
      <h2 id={titleId}>Documentos</h2>
      <Month sites={active} />
      <Sheets sites={active} day={sheetDay} onDay={onSheetDay} />
      {currentPeriodId !== undefined && (
        <ul className="documentos-lista">
          <Document
            href={api.wageReportUrl(currentPeriodId)}
            name="Remuneração da empresa"
            about="Prévia da quinzena em apuração"
          />
        </ul>
      )}
    </section>
  );
}

/**
 * Os documentos na tela deles, com o dia das folhas guardado aqui. Os
 * recibos manuais moram só nesta tela: são uma tabela para preencher, e não
 * cabem na coluna do painel.
 */
export function DocumentsScreen({
  sites,
  currentPeriodId,
  onError,
}: {
  readonly sites: readonly SiteSummary[];
  readonly currentPeriodId: string | undefined;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [sheetDay, setSheetDay] = useState('');
  return (
    <>
      <Documents
        sites={sites}
        sheetDay={sheetDay}
        onSheetDay={setSheetDay}
        currentPeriodId={currentPeriodId}
      />
      <ManualReceipts
        sites={sites.filter((each) => each.active)}
        onError={onError}
      />
    </>
  );
}

function Document({
  href,
  name,
  about,
}: {
  readonly href: string;
  readonly name: string;
  readonly about: string;
}): React.JSX.Element {
  return (
    <li>
      <a href={href} target="_blank" rel="noreferrer">
        {name}
      </a>
      <span>{about}</span>
    </li>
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
  const only = site === '' ? undefined : site;

  return (
    <div className="documentos-grupo" role="group" aria-label="O mês">
      <div className="documentos-escolha">
        <label>
          Mês
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </label>
        <select
          aria-label="Obra do mês"
          value={site}
          onChange={(e) => setSite(e.target.value)}
        >
          <option value="">todas as obras</option>
          {sites.map((each) => (
            <option key={each.id} value={each.id}>
              {each.name}
            </option>
          ))}
        </select>
      </div>
      {month !== '' && (
        <ul className="documentos-lista">
          <Document
            href={api.monthlyUrl(month, only)}
            name="Fechamento mensal"
            about="As quinzenas do mês, por obra"
          />
          <Document
            href={api.basketUrl(month, only)}
            name="Cesta básica"
            about="Quem recebe, e o motivo de quem não recebe"
          />
        </ul>
      )}
    </div>
  );
}

/**
 * As folhas de ponto: o papel em branco que vai para a obra.
 *
 * Uma data escolhida uma vez vale para todos os links — o maço de todas as
 * obras e o de cada uma, nos cartões. Vazia, a API usa a semana de hoje, ou
 * hoje, que é o caso de quem imprime na segunda de manhã.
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
  const weekly = sites.some((site) => site.sheetType === 'SEMANAL');
  const daily = sites.some((site) => site.sheetType === 'DIARIA');

  return (
    <div className="documentos-grupo" role="group" aria-label="Folhas de ponto">
      <div className="documentos-escolha">
        <label>
          Folhas de ponto da semana de
          <input
            type="date"
            value={day}
            onChange={(e) => onDay(e.target.value)}
          />
        </label>
      </div>
      {(weekly || daily) && (
        <ul className="documentos-lista">
          {weekly && (
            <Document
              href={api.allWeeklySheetsUrl(day)}
              name="todas as semanais"
              about="Uma folha por obra de folha semanal"
            />
          )}
          {daily && (
            <Document
              href={api.allDailySheetsUrl(day)}
              name="todas as diárias do dia"
              about="Uma folha por obra de folha diária"
            />
          )}
        </ul>
      )}
    </div>
  );
}
