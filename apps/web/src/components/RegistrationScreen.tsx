import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import type { RegistrationValues } from '../api.js';
import { BONDS } from '../labels.js';
import { toCents, toField } from '../money-field.js';
import type {
  Bond,
  RegistrationView,
  SiteSummary,
  SiteView,
  WageRegime,
} from '../types.js';
import { SiteEditor } from './SiteForm.js';

const REGIME_LABEL: Record<WageRegime, string> = {
  PROPRIO: 'próprio',
  SEM_GRATIFICACAO: 'sem gratificação',
  FORA_DO_CALCULO: 'fora do cálculo',
};

/** Uma linha do cadastro enquanto é editada: tudo texto, como foi digitado. */
interface Draft {
  /** Admissão e saída do último vínculo. Saída vazia é vínculo aberto. */
  readonly admittedOn: string;
  readonly leftOn: string;
  readonly name: string;
  readonly role: string;
  readonly bond: Bond;
  readonly notes: string;
  readonly regime: WageRegime;
  readonly dailyWage: string;
  readonly allowance: string;
}

const EMPTY_DRAFT: Draft = {
  admittedOn: '',
  leftOn: '',
  name: '',
  role: '',
  bond: 'NAO_INFORMADO',
  notes: '',
  regime: 'PROPRIO',
  dailyWage: '',
  allowance: '',
};

function draftOf(person: RegistrationView): Draft {
  const last = person.employments[person.employments.length - 1];
  return {
    admittedOn: last?.start ?? '',
    leftOn: last?.end ?? '',
    name: person.name,
    role: person.role,
    bond: person.bond,
    notes: person.notes,
    regime: person.regime,
    dailyWage: person.dailyWage === null ? '' : toField(person.dailyWage),
    allowance: toField(person.allowance),
  };
}

/** O rascunho no vocabulário da API. Valor que não se entende é recusado
 * aqui, com a frase que diz qual campo — nunca vira ausente ou zero. */
function valuesOf(draft: Draft): RegistrationValues {
  return {
    name: draft.name,
    role: draft.role,
    bond: draft.bond,
    notes: draft.notes,
    regime: draft.regime,
    dailyWageCents: toCents(draft.dailyWage, 'A diária'),
    allowanceCents: toCents(draft.allowance, 'O auxílio') ?? 0,
  };
}

/**
 * O cadastro de uma obra: os dados dela, e quem trabalha nela com os valores
 * **vigentes**.
 *
 * Nada aqui alcança uma quinzena já fechada. O fechamento copia estes valores
 * para a quinzena, e o cálculo dela lê a cópia — mudar um número nesta tela
 * vale para a quinzena aberta e dali em diante, e um recibo assinado continua
 * somando o que diz. É o motivo inteiro de a cópia existir, e a tela diz isso
 * em voz alta para ninguém descobrir sozinho.
 */
export function RegistrationScreen({
  siteId,
  onChanged,
  onError,
}: {
  readonly siteId: string;
  /** A obra mudou: o painel precisa saber, porque é lá que ela aparece. */
  readonly onChanged: () => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [site, setSite] = useState<SiteView | undefined>();
  const [sites, setSites] = useState<readonly SiteSummary[]>([]);
  const [people, setPeople] = useState<
    readonly RegistrationView[] | undefined
  >();
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      setSite(await api.site(siteId));
      setSites(await api.sites());
      setPeople(await api.registration(siteId));
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [siteId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  if (site === undefined || people === undefined) {
    return <p>Carregando cadastro…</p>;
  }

  /** Salvar e cadastrar são a mesma coisa vista de dois lados: devolve se deu
   * certo, para o formulário novo saber se pode se limpar. */
  const run = async (
    key: string,
    action: () => Promise<unknown>,
  ): Promise<boolean> => {
    setBusy(key);
    try {
      await action();
      await load();
      return true;
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="cadastro" aria-label="Cadastro">
      <SiteEditor
        // O formulário começa do que a API devolveu; salvar recarrega e o
        // remonta, para ele não guardar o que o domínio acabou de ajustar.
        key={JSON.stringify(site)}
        site={site}
        onChanged={() => {
          void load();
          onChanged();
        }}
        onError={onError}
      />
      <h2>Funcionários</h2>
      <p className="ajuda">
        Estes são os valores <strong>vigentes</strong>. Mudar aqui vale para a
        quinzena aberta e dali em diante: o fechamento copia cada um para a
        quinzena, o cálculo dela lê a cópia, e nenhuma quinzena já fechada se
        move.
      </p>
      <p className="ajuda">
        <strong>próprio</strong> paga diária e gratificação;{' '}
        <strong>sem gratificação</strong> paga só a diária;{' '}
        <strong>fora do cálculo</strong> registra a presença e não calcula
        remuneração — quem está assim aparece na apuração marcado, e não sai
        recibo. O <strong>vínculo</strong> é outra coisa: a relação com a
        empresa, e não como a pessoa é paga.
      </p>

      <div className="rolagem">
        <table>
          <thead>
            <tr>
              <th scope="col">Nome</th>
              <th scope="col">Admissão</th>
              <th scope="col">Saída</th>
              <th scope="col">Função</th>
              <th scope="col">Vínculo</th>
              <th scope="col">Observações</th>
              <th scope="col">Regime</th>
              <th scope="col">Diária</th>
              <th scope="col">Auxílio</th>
              <th scope="col" />
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <Row
                key={JSON.stringify(person)}
                initial={draftOf(person)}
                labelOf={(field) => `${field} de ${person.name}`}
                action="Salvar"
                busy={busy === person.id}
                onSubmit={(draft) =>
                  run(person.id, async () => {
                    // Tudo convertido antes de qualquer escrita: valor que não
                    // se entende é recusado sem gravar metade.
                    const values = valuesOf(draft);
                    const last =
                      person.employments[person.employments.length - 1];
                    const leftOn = draft.leftOn === '' ? null : draft.leftOn;
                    if (
                      last !== undefined &&
                      (draft.admittedOn !== last.start || leftOn !== last.end)
                    ) {
                      await api.correctEmployment(
                        person.id,
                        draft.admittedOn,
                        leftOn,
                      );
                    }
                    await api.updateRegistration(person.id, values);
                  })
                }
                onReadmit={
                  person.employments[person.employments.length - 1]?.end ===
                  null
                    ? undefined
                    : (day) => run(person.id, () => api.readmit(person.id, day))
                }
              />
            ))}
            {site.active && (
              <Row
                initial={EMPTY_DRAFT}
                labelOf={(field) => `${field} do novo funcionário`}
                action="Cadastrar"
                busy={busy === 'novo'}
                clearOnSuccess
                onSubmit={(draft) =>
                  run('novo', () =>
                    api.createWorker(
                      site.id,
                      valuesOf(draft),
                      draft.admittedOn,
                    ),
                  )
                }
              />
            )}
          </tbody>
        </table>
      </div>
      {!site.active && (
        <p className="ajuda">
          Obra inativa: reative-a para cadastrar alguém nela.
        </p>
      )}
      <TransferForm
        people={people.filter(
          (person) =>
            person.employments[person.employments.length - 1]?.end === null,
        )}
        destinations={sites.filter(
          (each) => each.active && each.id !== site.id,
        )}
        busy={busy === 'transferencia'}
        onTransfer={(workerId, destination, day) =>
          run('transferencia', () => api.transfer(workerId, destination, day))
        }
      />
    </section>
  );
}

function Row({
  initial,
  labelOf,
  action,
  busy,
  clearOnSuccess = false,
  onSubmit,
  onReadmit,
}: {
  readonly initial: Draft;
  readonly labelOf: (field: string) => string;
  readonly action: string;
  readonly busy: boolean;
  readonly clearOnSuccess?: boolean;
  readonly onSubmit: (draft: Draft) => Promise<boolean>;
  /** Só para quem já saiu: abre um vínculo novo. */
  readonly onReadmit?: ((day: string) => Promise<boolean>) | undefined;
}): React.JSX.Element {
  const [draft, setDraft] = useState<Draft>(initial);
  const [readmitOn, setReadmitOn] = useState('');
  const set = (change: Partial<Draft>): void => {
    setDraft({ ...draft, ...change });
  };

  const submit = async (): Promise<void> => {
    let ok: boolean;
    try {
      ok = await onSubmit(draft);
    } catch {
      ok = false;
    }
    if (ok && clearOnSuccess) setDraft(initial);
  };

  return (
    <tr>
      <td>
        <input
          type="text"
          className="texto"
          aria-label={labelOf('Nome')}
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </td>
      <td>
        <input
          type="date"
          aria-label={labelOf('Admissão')}
          value={draft.admittedOn}
          onChange={(e) => set({ admittedOn: e.target.value })}
        />
      </td>
      <td>
        {!clearOnSuccess && (
          <input
            type="date"
            aria-label={labelOf('Saída')}
            value={draft.leftOn}
            onChange={(e) => set({ leftOn: e.target.value })}
          />
        )}
        {onReadmit !== undefined && (
          <span className="readmitir">
            <input
              type="date"
              aria-label={labelOf('Readmissão')}
              value={readmitOn}
              onChange={(e) => setReadmitOn(e.target.value)}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void onReadmit(readmitOn)}
            >
              Readmitir
            </button>
          </span>
        )}
      </td>
      <td>
        <input
          type="text"
          className="texto"
          aria-label={labelOf('Função')}
          value={draft.role}
          onChange={(e) => set({ role: e.target.value })}
        />
      </td>
      <td>
        <select
          aria-label={labelOf('Vínculo')}
          value={draft.bond}
          onChange={(e) => set({ bond: e.target.value as Bond })}
        >
          {BONDS.map((each) => (
            <option key={each.value} value={each.value}>
              {each.label}
            </option>
          ))}
        </select>
      </td>
      <td>
        <input
          type="text"
          className="texto"
          aria-label={labelOf('Observações')}
          value={draft.notes}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </td>
      <td>
        <select
          aria-label={labelOf('Regime')}
          value={draft.regime}
          onChange={(e) => set({ regime: e.target.value as WageRegime })}
        >
          {(Object.keys(REGIME_LABEL) as WageRegime[]).map((each) => (
            <option key={each} value={each}>
              {REGIME_LABEL[each]}
            </option>
          ))}
        </select>
      </td>
      <td>
        <input
          type="text"
          inputMode="decimal"
          aria-label={labelOf('Diária')}
          value={draft.dailyWage}
          placeholder="sem diária"
          onChange={(e) => set({ dailyWage: e.target.value })}
        />
      </td>
      <td>
        <input
          type="text"
          inputMode="decimal"
          aria-label={labelOf('Auxílio')}
          value={draft.allowance}
          placeholder="0,00"
          onChange={(e) => set({ allowance: e.target.value })}
        />
      </td>
      <td>
        <button type="button" disabled={busy} onClick={() => void submit()}>
          {action}
        </button>
      </td>
    </tr>
  );
}

/**
 * Transferir alguém desta obra para outra, a partir de um dia.
 *
 * Não é saída: o vínculo continua sem dia no meio, e a gratificação não é
 * tocada. Cada obra lança os dias em que a pessoa esteve nela, e a quinzena
 * é paga uma vez só, na obra onde terminou.
 */
function TransferForm({
  people,
  destinations,
  busy,
  onTransfer,
}: {
  readonly people: readonly RegistrationView[];
  readonly destinations: readonly SiteSummary[];
  readonly busy: boolean;
  readonly onTransfer: (
    workerId: string,
    siteId: string,
    day: string,
  ) => Promise<boolean>;
}): React.JSX.Element | null {
  const [worker, setWorker] = useState('');
  const [destination, setDestination] = useState('');
  const [day, setDay] = useState('');

  if (people.length === 0 || destinations.length === 0) return null;

  return (
    <form
      className="formulario-obra transferencia"
      aria-label="Transferir para outra obra"
      onSubmit={(event) => {
        event.preventDefault();
        void onTransfer(worker, destination, day).then((ok) => {
          if (ok) {
            setWorker('');
            setDestination('');
            setDay('');
          }
        });
      }}
    >
      <label>
        Transferir
        <select value={worker} onChange={(e) => setWorker(e.target.value)}>
          <option value="">quem</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        para
        <select
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
        >
          <option value="">obra</option>
          {destinations.map((each) => (
            <option key={each.id} value={each.id}>
              {each.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        a partir de
        <input
          type="date"
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
      </label>
      <button type="submit" disabled={busy}>
        Transferir
      </button>
    </form>
  );
}
