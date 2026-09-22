import { useCallback, useEffect, useId, useState } from 'react';
import { api } from '../api.js';
import type { CompanyDashboard } from '../types.js';

/**
 * O alto do painel: a quinzena da empresa e o que pede atenção antes de
 * fechá-la.
 *
 * Os números vêm prontos de `/painel` — os relatórios de fechamento e de
 * remuneração da empresa inteira. Fechar daqui é o mesmo fechar da apuração:
 * a quinzena é da empresa, e fecha para todas as obras de uma vez.
 */
export function CompanyFortnight({
  onChanged,
  onError,
}: {
  readonly onChanged: () => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element | null {
  const [dashboard, setDashboard] = useState<CompanyDashboard | undefined>();
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const attentionId = useId();

  const load = useCallback(async (): Promise<void> => {
    try {
      setDashboard(await api.dashboard());
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  if (dashboard === undefined) return null;
  if (dashboard.period === null) {
    return (
      <section className="cartao painel-sem-quinzena">
        <p>
          Nenhuma quinzena em apuração. Crie um fechamento e abra-o para começar
          a lançar.
        </p>
      </section>
    );
  }

  const close = async (periodId: string): Promise<void> => {
    setBusy(true);
    try {
      await api.close(periodId);
      await load();
      onChanged();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const { period } = dashboard;
  return (
    <div className="painel-topo">
      <section className="cartao quinzena-empresa" aria-labelledby={titleId}>
        <div className="quinzena-empresa-topo">
          <p className="rotulo-pequeno">Quinzena da empresa</p>
          <span className="selo selo-open">Em apuração</span>
        </div>
        <h2 id={titleId}>{period.title}</h2>
        <p className="quinzena-empresa-dias">
          Hoje é {dashboard.today} · {dashboard.workdaysPassed} de{' '}
          {dashboard.workdays} dias úteis passados ·{' '}
          <strong>
            {dashboard.closableNow
              ? 'já pode fechar'
              : dashboard.workdaysLeft === 1
                ? '1 dia útil até poder fechar'
                : `${String(dashboard.workdaysLeft)} dias úteis até poder fechar`}
          </strong>
        </p>
        <progress
          aria-label="Dias úteis passados da quinzena"
          value={dashboard.workdaysPassed}
          max={dashboard.workdays}
        />
        <dl className="numeros-empresa">
          <div>
            <dt>A receber (prévia)</dt>
            <dd>{dashboard.toReceive.formatted}</dd>
          </div>
          <div>
            <dt>Pessoas nas obras</dt>
            <dd>{dashboard.people}</dd>
          </div>
          <div>
            <dt>Adiantamentos em aberto</dt>
            <dd>{dashboard.advanceBalance.formatted}</dd>
          </div>
        </dl>
        {dashboard.alsoOpen > 0 && (
          <p className="ajuda">
            {dashboard.alsoOpen === 1
              ? 'Há outra quinzena aberta ao mesmo tempo'
              : `Há outras ${String(dashboard.alsoOpen)} quinzenas abertas ao mesmo tempo`}
            ; esta é a mais antiga, a que fecha primeiro.
          </p>
        )}
        <div className="quinzena-empresa-acoes">
          <a
            href={api.closingReportUrl(period.id)}
            target="_blank"
            rel="noreferrer"
          >
            Relatório de fechamento
          </a>
          <button
            type="button"
            className="fechar"
            disabled={busy || !dashboard.closableNow}
            onClick={() => void close(period.id)}
          >
            Fechar quinzena
            {!dashboard.closableNow && (
              <> · libera em {dashboard.closableFrom}</>
            )}
          </button>
        </div>
      </section>

      <section className="cartao atencao-empresa" aria-labelledby={attentionId}>
        <h3 id={attentionId}>Atenção antes de fechar</h3>
        {dashboard.attention.length === 0 ? (
          <p className="ajuda">Nada pede atenção nesta quinzena.</p>
        ) : (
          <ul>
            {dashboard.attention.map((group) => (
              <li key={group.reason}>
                <div>
                  <strong>{group.label}</strong>
                  <span>{group.names}</span>
                </div>
                <span
                  className="contagem"
                  aria-label={
                    group.count === 1
                      ? '1 pessoa'
                      : `${String(group.count)} pessoas`
                  }
                >
                  {group.count}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
