import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import type { RegistrationView, SiteView, WageRegime } from '../types.js';
import { SiteEditor } from './SiteForm.js';

const REGIME_LABEL: Record<WageRegime, string> = {
  PROPRIO: 'próprio',
  SEM_GRATIFICACAO: 'sem gratificação',
  FORA_DO_CALCULO: 'fora do cálculo',
};

/**
 * Dinheiro no campo de edição, como o resto do sistema o escreve.
 *
 * A API já manda o valor formatado em pt-BR; tirar o "R$ " dele é mais honesto
 * do que dividir centavos por cem aqui — `163.5` num sistema que escreve
 * `R$ 163,50` em todo lugar ensina quem lê a duvidar de qual é o número.
 */
function toField(amount: { readonly formatted: string }): string {
  return amount.formatted.replace('R$', '').trim();
}

/**
 * O cadastro de remuneração de uma obra: os valores **vigentes**.
 *
 * Nada aqui alcança uma quinzena já fechada. O fechamento copia estes valores
 * para a quinzena, e o cálculo dela lê a cópia — mudar um número nesta tela
 * vale para a quinzena aberta e dali em diante, e um recibo assinado continua
 * somando o que diz. É o motivo inteiro de a cópia existir, e a tela diz isso em voz
 * alta para ninguém descobrir sozinho.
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
  const [people, setPeople] = useState<
    readonly RegistrationView[] | undefined
  >();
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      setSite(await api.site(siteId));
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

  const save = async (
    person: RegistrationView,
    values: {
      readonly regime: WageRegime;
      readonly dailyWage: string;
      readonly allowance: string;
    },
  ): Promise<void> => {
    const toCents = (text: string): number | null => {
      const trimmed = text.trim();
      if (trimmed === '') return null;
      const reais = Number(trimmed.replace(',', '.'));
      if (!Number.isFinite(reais) || reais < 0) return null;
      return Math.round(reais * 100);
    };

    setBusy(person.id);
    try {
      await api.updateRegistration(person.id, {
        regime: values.regime,
        dailyWageCents: toCents(values.dailyWage),
        allowanceCents: toCents(values.allowance) ?? 0,
      });
      await load();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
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
      <h2>Cadastro de remuneração</h2>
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
        recibo.
      </p>

      <div className="rolagem">
        <table>
          <thead>
            <tr>
              <th scope="col">Funcionário</th>
              <th scope="col">Regime</th>
              <th scope="col">Diária</th>
              <th scope="col">Auxílio</th>
              <th scope="col" />
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <Row
                key={person.id}
                person={person}
                busy={busy === person.id}
                onSave={(values) => void save(person, values)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Row({
  person,
  busy,
  onSave,
}: {
  readonly person: RegistrationView;
  readonly busy: boolean;
  readonly onSave: (values: {
    readonly regime: WageRegime;
    readonly dailyWage: string;
    readonly allowance: string;
  }) => void;
}): React.JSX.Element {
  const [regime, setRegime] = useState<WageRegime>(person.regime);
  const [dailyWage, setDailyWage] = useState(
    person.dailyWage === null ? '' : toField(person.dailyWage),
  );
  const [allowance, setAllowance] = useState(toField(person.allowance));

  return (
    <tr>
      <th scope="row">{person.name}</th>
      <td>
        <select
          aria-label={`Regime de ${person.name}`}
          value={regime}
          onChange={(e) => setRegime(e.target.value as WageRegime)}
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
          aria-label={`Diária de ${person.name}`}
          value={dailyWage}
          placeholder="sem diária"
          onChange={(e) => setDailyWage(e.target.value)}
        />
      </td>
      <td>
        <input
          type="text"
          inputMode="decimal"
          aria-label={`Auxílio de ${person.name}`}
          value={allowance}
          onChange={(e) => setAllowance(e.target.value)}
        />
      </td>
      <td>
        <button
          type="button"
          disabled={busy}
          onClick={() => onSave({ regime, dailyWage, allowance })}
        >
          Salvar
        </button>
      </td>
    </tr>
  );
}
