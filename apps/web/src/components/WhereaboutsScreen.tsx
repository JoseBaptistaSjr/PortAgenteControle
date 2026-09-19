import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import type {
  LeaveKind,
  LeaveView,
  MovementSource,
  SiteSummary,
  WhereaboutsView,
} from '../types.js';

const SOURCES: ReadonlyArray<{
  readonly value: MovementSource;
  readonly label: string;
}> = [
  { value: 'MANUAL', label: 'manual' },
  { value: 'FOLHA_ASSINADA', label: 'folha assinada' },
  { value: 'ENCARREGADO', label: 'encarregado' },
  { value: 'AJUSTE', label: 'ajuste' },
];

const SOURCE_LABEL = Object.fromEntries(
  SOURCES.map((each) => [each.value, each.label]),
) as Record<MovementSource, string>;

/**
 * Onde a pessoa esteve: os trechos do vínculo e as movimentações temporárias,
 * do mais antigo ao mais novo.
 *
 * A movimentação temporária é **registro**: não muda a obra do cadastro, a
 * grade nem quem paga a quinzena. Para mudar de obra de verdade existe a troca
 * de obra, no cadastro — e a tela diz isso antes de alguém confundir as duas.
 */
export function WhereaboutsScreen({
  workerId,
  onError,
}: {
  readonly workerId: string;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [view, setView] = useState<WhereaboutsView | undefined>();
  const [sites, setSites] = useState<readonly SiteSummary[]>([]);
  const [to, setTo] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const [reportedBy, setReportedBy] = useState('');
  const [source, setSource] = useState<MovementSource>('MANUAL');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setView(await api.whereabouts(workerId));
      setSites(await api.sites());
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [workerId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  if (view === undefined) return <p>Carregando…</p>;

  const act = async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    try {
      await action();
      await load();
      return true;
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const register = async (): Promise<void> => {
    const done = await act(() =>
      api.addMovement(workerId, {
        toSiteId: to,
        start,
        end,
        reason,
        reportedBy,
        source,
      }),
    );
    if (done) {
      setStart('');
      setEnd('');
      setReason('');
      setReportedBy('');
    }
  };

  return (
    <section aria-label="Onde esteve">
      <h2>Onde {view.worker.name} esteve</h2>
      <p className="ajuda">
        A <strong>movimentação temporária</strong> é registro: uns dias em outra
        obra, e de volta. Ela não muda a obra do cadastro, a grade nem quem paga
        a quinzena. Para mudar de obra de verdade, use a troca de obra, no
        cadastro.
      </p>

      <table className="historico">
        <thead>
          <tr>
            <th scope="col">Quando</th>
            <th scope="col">Onde</th>
            <th scope="col">O quê</th>
            <th scope="col">Detalhes</th>
            <th scope="col" />
          </tr>
        </thead>
        <tbody>
          {view.whereabouts.map((each) =>
            each.kind === 'VINCULO' ? (
              <tr key={`vinculo-${each.start}`}>
                <td>{each.formatted}</td>
                <td>{each.site}</td>
                <td>vínculo</td>
                <td className="detalhes">
                  {each.end === null ? 'onde está hoje' : ''}
                </td>
                <td />
              </tr>
            ) : (
              <tr key={each.id}>
                <td>{each.formatted}</td>
                <td>{each.site}</td>
                <td>temporária</td>
                <td className="detalhes">
                  {[
                    `saiu de ${each.from}`,
                    each.reason,
                    each.reportedBy === ''
                      ? ''
                      : `informado por ${each.reportedBy}`,
                    `fonte: ${SOURCE_LABEL[each.source]}`,
                  ]
                    .filter((part) => part !== '')
                    .join(' · ')}
                </td>
                <td>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Apagar a movimentação de ${each.formatted}? Apagar é para o que foi registrado errado.`,
                        )
                      ) {
                        return;
                      }
                      void act(() => api.deleteMovement(workerId, each.id));
                    }}
                  >
                    apagar
                  </button>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>

      <h3>Registrar movimentação temporária</h3>
      <form
        className="formulario-obra"
        aria-label="Registrar movimentação temporária"
        onSubmit={(event) => {
          event.preventDefault();
          void register();
        }}
      >
        <label>
          Para
          <select value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">obra</option>
            {sites
              .filter((site) => site.active)
              .map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          De
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          até
          <input
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <label>
          Motivo
          <input
            type="text"
            maxLength={200}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <label>
          Quem informou
          <input
            type="text"
            maxLength={200}
            value={reportedBy}
            onChange={(e) => setReportedBy(e.target.value)}
          />
        </label>
        <label>
          Fonte
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as MovementSource)}
          >
            {SOURCES.map((each) => (
              <option key={each.value} value={each.value}>
                {each.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={busy || to === '' || start === '' || end === ''}
        >
          Registrar
        </button>
      </form>

      <Leaves workerId={workerId} leaves={view.leaves} busy={busy} act={act} />
    </section>
  );
}

const LEAVE_KINDS: ReadonlyArray<{
  readonly value: LeaveKind;
  readonly label: string;
}> = [
  { value: 'AFASTADO', label: 'afastado' },
  { value: 'FERIAS', label: 'férias' },
  { value: 'SUMIDO', label: 'sumido (sem informação)' },
];

const LEAVE_LABEL = Object.fromEntries(
  LEAVE_KINDS.map((each) => [each.value, each.label]),
) as Record<LeaveKind, string>;

/**
 * Afastado, de férias ou sumido: períodos em que a pessoa não trabalha.
 *
 * Preenchem os dias sem lançamento da grade. Nenhum paga a diária; só o sumido
 * zera a gratificação; afastado e sumido tiram a cesta. O fim pode ficar em
 * aberto — o sumido continua sumido até alguém decidir — e se dá depois.
 */
function Leaves({
  workerId,
  leaves,
  busy,
  act,
}: {
  readonly workerId: string;
  readonly leaves: readonly LeaveView[];
  readonly busy: boolean;
  readonly act: (action: () => Promise<unknown>) => Promise<boolean>;
}): React.JSX.Element {
  const [kind, setKind] = useState<LeaveKind>('SUMIDO');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [note, setNote] = useState('');
  const [ends, setEnds] = useState<Record<string, string>>({});

  const register = async (): Promise<void> => {
    const done = await act(() =>
      api.addLeave(workerId, { kind, start, end, note }),
    );
    if (done) {
      setStart('');
      setEnd('');
      setNote('');
    }
  };

  return (
    <section className="periodos-fora" aria-label="Afastado, férias ou sumido">
      <h3>Afastado, férias ou sumido</h3>
      <p className="ajuda">
        Os dias sem lançamento do período não pagam a diária. O{' '}
        <strong>sumido</strong> zera a gratificação da quinzena, como a falta;
        afastado e sumido tiram a cesta do mês; férias, não. O que foi lançado
        num dia continua valendo. Um período não alcança quinzena fechada.
      </p>
      {leaves.length > 0 && (
        <table className="historico">
          <thead>
            <tr>
              <th scope="col">Quando</th>
              <th scope="col">O quê</th>
              <th scope="col">Observação</th>
              <th scope="col" />
            </tr>
          </thead>
          <tbody>
            {leaves.map((leave) => (
              <tr key={leave.id}>
                <td>{leave.formatted}</td>
                <td>{LEAVE_LABEL[leave.kind]}</td>
                <td className="detalhes">{leave.note}</td>
                <td>
                  <input
                    type="date"
                    aria-label={`Fim de ${LEAVE_LABEL[leave.kind]} desde ${leave.start.split('-').reverse().join('/')}`}
                    value={ends[leave.id] ?? leave.end ?? ''}
                    onChange={(e) =>
                      setEnds((current) => ({
                        ...current,
                        [leave.id]: e.target.value,
                      }))
                    }
                  />{' '}
                  <button
                    type="button"
                    disabled={busy || (ends[leave.id] ?? '') === ''}
                    onClick={() =>
                      void act(() =>
                        api.endLeave(workerId, leave.id, ends[leave.id] ?? ''),
                      )
                    }
                  >
                    {leave.end === null ? 'dar fim' : 'mudar o fim'}
                  </button>{' '}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Apagar ${LEAVE_LABEL[leave.kind]} de ${leave.formatted}? Apagar é para o que foi registrado errado.`,
                        )
                      ) {
                        return;
                      }
                      void act(() => api.deleteLeave(workerId, leave.id));
                    }}
                  >
                    apagar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <form
        className="formulario-obra"
        aria-label="Marcar afastado, férias ou sumido"
        onSubmit={(event) => {
          event.preventDefault();
          void register();
        }}
      >
        <label>
          O quê
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as LeaveKind)}
          >
            {LEAVE_KINDS.map((each) => (
              <option key={each.value} value={each.value}>
                {each.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Desde
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          até
          <input
            type="date"
            title="Em branco: em aberto"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <label>
          Observação
          <input
            type="text"
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <button type="submit" disabled={busy || start === ''}>
          Marcar
        </button>
      </form>
    </section>
  );
}
