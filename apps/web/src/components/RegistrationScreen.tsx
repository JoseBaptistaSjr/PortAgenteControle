import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import type { RegistrationView, WageRegime } from '../types.js';

const REGIME_LABEL: Record<WageRegime, string> = {
  PROPRIO: 'próprio — diária e gratificação',
  SEM_GRATIFICACAO: 'sem gratificação — só a diária',
  FORA_DO_CALCULO: 'fora do cálculo — presença sim, remuneração não',
};

/**
 * O cadastro de remuneração de uma obra: os valores **vigentes**.
 *
 * Nada aqui alcança uma quinzena já conferida. A conferência copia estes
 * valores para o período, e o cálculo lê a cópia — mudar um número nesta tela
 * vale da próxima conferência em diante, e um recibo assinado continua somando
 * o que diz. É o motivo inteiro de a cópia existir, e a tela diz isso em voz
 * alta para ninguém descobrir sozinho.
 */
export function RegistrationScreen({
  siteId,
  onError,
}: {
  readonly siteId: string;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [people, setPeople] = useState<
    readonly RegistrationView[] | undefined
  >();
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      setPeople(await api.registration(siteId));
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [siteId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  if (people === undefined) return <p>Carregando cadastro…</p>;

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
    <section aria-label="Cadastro">
      <h2>Cadastro de remuneração</h2>
      <p className="ajuda">
        Estes são os valores <strong>vigentes</strong>. A conferência copia cada
        um para o período, e o cálculo lê a cópia — mudar aqui vale da próxima
        conferência em diante, e nenhuma quinzena já conferida se move.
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
    person.dailyWage === null ? '' : String(person.dailyWage.cents / 100),
  );
  const [allowance, setAllowance] = useState(
    String(person.allowance.cents / 100),
  );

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
