import { useState } from 'react';
import { api } from '../api.js';
import { ATTENDANCE_CONTROLS, SHEET_TYPES } from '../labels.js';
import {
  nicknamesChanged,
  toNicknameField,
  toNicknames,
} from '../nickname-field.js';
import type { SiteDetailView, SiteDetails } from '../types.js';

const EMPTY: SiteDetails = {
  name: '',
  location: '',
  sheetType: 'SEMANAL',
  attendanceControl: 'ENCARREGADO_PERIODICO',
  footer: '',
};

/**
 * Os campos da obra, os mesmos para cadastrar e para editar.
 *
 * Nenhuma regra mora aqui: nome vazio, local vazio e nome repetido são
 * recusados pelo domínio, e a frase que chega à tela é a dele.
 */
function SiteFields({
  values,
  onChange,
}: {
  readonly values: SiteDetails;
  readonly onChange: (values: SiteDetails) => void;
}): React.JSX.Element {
  return (
    <>
      <label>
        Nome
        <input
          type="text"
          value={values.name}
          onChange={(e) => onChange({ ...values, name: e.target.value })}
        />
      </label>
      <label>
        Local
        <input
          type="text"
          value={values.location}
          onChange={(e) => onChange({ ...values, location: e.target.value })}
        />
      </label>
      <label>
        Folha
        <select
          value={values.sheetType}
          onChange={(e) =>
            onChange({
              ...values,
              sheetType: e.target.value as SiteDetails['sheetType'],
            })
          }
        >
          {SHEET_TYPES.map((each) => (
            <option key={each.value} value={each.value}>
              {each.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Rodapé da folha
        <input
          type="text"
          value={values.footer}
          onChange={(e) => onChange({ ...values, footer: e.target.value })}
        />
      </label>
      <label>
        Frequência
        <select
          value={values.attendanceControl}
          onChange={(e) =>
            onChange({
              ...values,
              attendanceControl: e.target
                .value as SiteDetails['attendanceControl'],
            })
          }
        >
          {ATTENDANCE_CONTROLS.map((each) => (
            <option key={each.value} value={each.value}>
              {each.label}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/** Cadastrar uma obra, no painel — que é onde se sente falta dela. */
export function NewSite({
  onCreated,
  onError,
}: {
  readonly onCreated: () => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [values, setValues] = useState<SiteDetails>(EMPTY);
  const [busy, setBusy] = useState(false);

  const submit = async (
    event: React.SubmitEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.createSite(values);
      setValues(EMPTY);
      onCreated();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="formulario-obra"
      aria-label="Nova obra"
      onSubmit={(e) => void submit(e)}
    >
      <SiteFields values={values} onChange={setValues} />
      <button type="submit" disabled={busy}>
        Cadastrar obra
      </button>
    </form>
  );
}

/**
 * Os dados da obra, editáveis, e o gesto de tirá-la do painel.
 *
 * Desativar não apaga nada, e obra com gente cadastrada recusa — a presença
 * dessa gente continuaria correndo numa obra que ninguém mais vê.
 */
export function SiteEditor({
  site,
  onChanged,
  onError,
}: {
  readonly site: SiteDetailView;
  readonly onChanged: () => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [values, setValues] = useState<SiteDetails>({
    name: site.name,
    location: site.location,
    sheetType: site.sheetType,
    attendanceControl: site.attendanceControl,
    footer: site.footer,
  });
  const [nicknames, setNicknames] = useState(toNicknameField(site.nicknames));
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<unknown>): Promise<void> => {
    setBusy(true);
    try {
      await action();
      onChanged();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Dados da obra">
      <h2>
        Dados da obra
        {!site.active && <span className="selo selo-inativa">inativa</span>}
      </h2>
      <form
        className="formulario-obra"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await api.updateSite(site.id, values);
            if (nicknamesChanged(nicknames, site.nicknames)) {
              await api.setSiteNicknames(site.id, toNicknames(nicknames));
            }
          });
        }}
      >
        <SiteFields values={values} onChange={setValues} />
        <label>
          Apelidos
          <input
            type="text"
            className="texto"
            title="Como a obra é chamada, separado por vírgula"
            value={nicknames}
            onChange={(e) => setNicknames(e.target.value)}
          />
        </label>
        <button type="submit" disabled={busy}>
          Salvar obra
        </button>
      </form>
      {site.active ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => api.deactivateSite(site.id))}
        >
          Desativar obra
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => api.reactivateSite(site.id))}
        >
          Reativar obra
        </button>
      )}
    </section>
  );
}
