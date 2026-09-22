import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { shrinkLogo } from '../logo.js';
import type { CompanyView } from '../types.js';

/**
 * Quem emite o recibo: nome, cidade e logo.
 *
 * Fica aqui, e não numa constante do código, porque o nome de uma empresa de
 * verdade é dado real — e este repositório é público. Sem esse cadastro não há
 * recibo a emitir, e a tela diz isso em vez de deixar descobrir na hora de
 * imprimir.
 */
export function CompanyScreen({
  onError,
}: {
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [company, setCompany] = useState<CompanyView | undefined>();
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  /** `undefined` mantém o logo que está; `null` tira; texto é o novo. */
  const [logo, setLogo] = useState<string | null | undefined>();
  /** O que aconteceu com o arquivo escolhido, dito a quem escolheu. */
  const [logoNote, setLogoNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const loaded = await api.company();
      setCompany(loaded);
      setName(loaded.name);
      setCity(loaded.city);
      setLogo(undefined);
      setLogoNote('');
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  if (company === undefined) return <p>Carregando empresa…</p>;

  const chose = async (file: File | undefined): Promise<void> => {
    if (file === undefined) return;
    try {
      const shrunk = await shrinkLogo(file);
      setLogo(shrunk.dataUrl);
      setLogoNote(
        shrunk.reducedTo === undefined
          ? ''
          : `A imagem tinha ${shrunk.original.width} × ${shrunk.original.height} pixels e foi reduzida para ${shrunk.reducedTo.width} × ${shrunk.reducedTo.height} — o recibo imprime o logo pequeno, e o resto só pesaria.`,
      );
    } catch (cause) {
      setLogoNote('');
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const save = async (
    event: React.SubmitEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.saveCompany({
        name,
        city,
        ...(logo === undefined ? {} : { logo }),
      });
      await load();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Empresa">
      <h2>Empresa que emite o recibo</h2>
      <p className="ajuda">
        O nome abre o texto do recibo — <em>“Recebi de …”</em> — e a cidade é a
        praça que o fecha, ao lado da data.{' '}
        <strong>Sem este cadastro não sai recibo.</strong> O logo é opcional:
        recibo sem logo continua sendo recibo.
      </p>

      <form className="formulario-obra" onSubmit={(e) => void save(e)}>
        <label>
          Nome
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Cidade
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </label>
        <label>
          Logo
          <input
            type="file"
            accept="image/png,image/jpeg"
            onChange={(e) => void chose(e.target.files?.[0])}
          />
        </label>
        {logoNote !== '' && (
          <p className="ajuda" role="status">
            {logoNote}
          </p>
        )}
        <button type="submit" disabled={busy}>
          Salvar empresa
        </button>
      </form>

      {company.hasLogo && logo !== null && (
        <p>
          <img
            className="logo"
            src={api.companyLogoUrl()}
            alt="Logo da empresa"
          />
          <button type="button" disabled={busy} onClick={() => setLogo(null)}>
            Tirar o logo
          </button>
        </p>
      )}
      {logo === null && <p className="ajuda">O logo sai ao salvar.</p>}
    </section>
  );
}
