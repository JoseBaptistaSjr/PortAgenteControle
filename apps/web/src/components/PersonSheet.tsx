import { useEffect, useId, useRef } from 'react';
import { dayWord, daysLine, REGIME_LABEL, statusDetail } from '../labels.js';
import type { WageRegime, WorkerTally } from '../types.js';

/**
 * A ficha da pessoa, num painel ao lado da grade: a quinzena de uma pessoa só,
 * sem sair da apuração.
 *
 * É um `<dialog>` modal: enquanto aberto, a grade atrás não recebe clique nem
 * foco, e o Esc fecha. Anterior e Próxima andam pelas pessoas da obra na ordem
 * da grade. O endereço muda junto — a ficha pode ser mandada num link, e o
 * voltar do navegador a fecha.
 */
export function PersonSheet({
  worker,
  regime,
  siteName,
  dates,
  provisional,
  today,
  position,
  count,
  registrationHref,
  onPrevious,
  onNext,
  onReceipt,
  onClose,
}: {
  readonly worker: WorkerTally;
  /** Indefinido enquanto a conta não chegou. */
  readonly regime: WageRegime | undefined;
  readonly siteName: string;
  readonly dates: string;
  readonly provisional: boolean;
  readonly today: string;
  /** A posição na grade, contando de 1. */
  readonly position: number;
  readonly count: number;
  readonly registrationHref: string;
  /** Indefinido na primeira pessoa da grade. */
  readonly onPrevious: (() => void) | undefined;
  /** Indefinido na última. */
  readonly onNext: (() => void) | undefined;
  /** Indefinido quando não há recibo a emitir aqui. */
  readonly onReceipt: (() => void) | undefined;
  readonly onClose: () => void;
}): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const daysId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open === true) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="ficha"
      aria-labelledby={titleId}
      // O Esc: quem fecha é a apuração, que tira a pessoa do endereço.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="ficha-topo">
        <p className="ficha-quinzena">
          Quinzena {dates} · {provisional ? 'prévia' : 'fechada'}
        </p>
        <h2 id={titleId}>{worker.name}</h2>
        <p className="ficha-obra">
          {siteName}
          {regime !== undefined && <> · regime {REGIME_LABEL[regime]}</>}
        </p>
        <button
          type="button"
          className="ficha-fechar"
          aria-label="Fechar a ficha"
          onClick={onClose}
        >
          ×
        </button>
        <div className="ficha-navegacao">
          <button
            type="button"
            disabled={onPrevious === undefined}
            onClick={onPrevious}
          >
            ← Anterior
          </button>
          <button
            type="button"
            disabled={onNext === undefined}
            onClick={onNext}
          >
            Próxima →
          </button>
          <span>
            {position} de {count} na obra
          </span>
        </div>
      </div>

      <div className="ficha-corpo">
        <section className="ficha-secao" aria-labelledby={daysId}>
          <h3 id={daysId}>Os dias</h3>
          <ol className="ficha-dias">
            {worker.tally.days.map((day) => (
              <li
                key={day.day}
                className={[
                  'ficha-dia',
                  `dia-${day.status.toLowerCase()}`,
                  day.waived ? 'dia-abonado' : '',
                  day.elsewhere ? 'dia-outra-obra' : '',
                  day.day === today ? 'dia-hoje' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-label={statusDetail(day)}
                title={statusDetail(day)}
                aria-current={day.day === today ? 'date' : undefined}
              >
                <span className="ficha-dia-numero">{day.day.slice(8)}</span>
                <span className="ficha-dia-palavra">{dayWord(day)}</span>
              </li>
            ))}
          </ol>
          <p className="ajuda">{daysLine(worker.tally)}</p>
        </section>
      </div>

      <div className="ficha-rodape">
        {onReceipt !== undefined && (
          <button type="button" className="principal" onClick={onReceipt}>
            Ver recibo
          </button>
        )}
        <a href={registrationHref}>Cadastro</a>
        <button type="button" onClick={onClose}>
          Voltar à grade
        </button>
      </div>
    </dialog>
  );
}
