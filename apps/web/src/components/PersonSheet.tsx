import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../api.js';
import { toHash } from '../route.js';
import {
  dayWord,
  daysLine,
  REGIME_LABEL,
  statusDetail,
  statusLabel,
} from '../labels.js';
import type {
  CalculationView,
  WhereaboutsView,
  WorkerTally,
} from '../types.js';

type Wage = CalculationView['workers'][number];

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
  periodId,
  worker,
  wage,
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
  onSaveNote,
  onClose,
  onError,
}: {
  readonly periodId: string;
  readonly worker: WorkerTally;
  /** A conta da pessoa. Indefinida enquanto não chegou. */
  readonly wage: Wage | undefined;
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
  /** Indefinido na quinzena fechada: a observação só se lê. */
  readonly onSaveNote: ((text: string) => void) | undefined;
  readonly onClose: () => void;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const daysId = useId();
  const valueId = useId();
  const noteId = useId();
  const noteHelpId = useId();
  const whereId = useId();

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
          {wage !== undefined && <> · regime {REGIME_LABEL[wage.regime]}</>}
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

        <section className="ficha-secao" aria-labelledby={valueId}>
          <h3 id={valueId}>Como chega ao valor</h3>
          <HowItAddsUp wage={wage} provisional={provisional} />
        </section>

        <section className="ficha-secao" aria-labelledby={noteId}>
          <h3 id={noteId}>Observação da quinzena</h3>
          <SheetNote
            // Recarregar traz o texto gravado — e outra pessoa, o dela.
            key={`${worker.id}:${worker.note}`}
            note={worker.note}
            labelledBy={noteId}
            describedBy={noteHelpId}
            onSave={onSaveNote}
          />
          <p className="ajuda" id={noteHelpId}>
            Sai no relatório de fechamento e no fechamento mensal.
          </p>
        </section>

        <section className="ficha-secao" aria-labelledby={whereId}>
          <h3 id={whereId}>Onde esteve</h3>
          <WhereThisFortnight
            workerId={worker.id}
            periodId={periodId}
            onError={onError}
          />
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

/**
 * A conta aberta linha por linha, como o recibo, e com o que o recibo não
 * cabe: de onde saíram os dias pagos, o meio centavo que subiu e o dia que
 * custou a gratificação. As frases vêm prontas da API; a tela não refaz conta.
 */
function HowItAddsUp({
  wage,
  provisional,
}: {
  readonly wage: Wage | undefined;
  readonly provisional: boolean;
}): React.JSX.Element {
  if (wage === undefined) return <p className="ajuda">Carregando a conta…</p>;
  if (wage.paidAt !== undefined) {
    return (
      <p className="ajuda">
        Paga na obra {wage.paidAt} nesta quinzena: a conta e o recibo saem lá.
      </p>
    );
  }
  const breakdown = wage.breakdown;
  const explained = wage.explanation;
  if (
    breakdown === null ||
    breakdown.outOfCalculation ||
    explained === undefined ||
    explained === null
  ) {
    return (
      <p className="ajuda">
        Fora do cálculo nesta quinzena: a presença é apurada, mas a remuneração
        não é calculada aqui, e não há recibo.
      </p>
    );
  }

  return (
    <>
      <ul className="conta">
        <li>
          <span className="conta-rotulo">Diárias pagas</span>
          <span className="conta-valor">{breakdown.wages.formatted}</span>
          <span className="conta-detalhe">{explained.wages}</span>
          {explained.rounding !== null && (
            <span className="conta-nota">{explained.rounding}</span>
          )}
        </li>
        <li className={explained.bonusLost ? 'perdida' : undefined}>
          <span className="conta-rotulo">Gratificação</span>
          <span className="conta-valor">{breakdown.bonus.formatted}</span>
          <span className="conta-detalhe">{explained.bonus}</span>
        </li>
        <li>
          <span className="conta-rotulo">Auxílio</span>
          <span className="conta-valor">{breakdown.allowance.formatted}</span>
        </li>
        <li>
          <span className="conta-rotulo">Adiantamento cobrado aqui</span>
          <span className="conta-valor">
            {breakdown.advance.cents === 0
              ? '—'
              : `− ${breakdown.advance.formatted}`}
          </span>
        </li>
      </ul>
      <div className="conta-total">
        <span className="conta-rotulo">A receber</span>
        <strong className="conta-valor">{breakdown.toReceive.formatted}</strong>
        {provisional && (
          <span className="conta-detalhe">Prévia até a quinzena fechar</span>
        )}
      </div>
    </>
  );
}

/** A observação da quinzena: grava ao sair do campo, e só se o texto mudou. */
function SheetNote({
  note,
  labelledBy,
  describedBy,
  onSave,
}: {
  readonly note: string;
  readonly labelledBy: string;
  readonly describedBy: string;
  readonly onSave: ((text: string) => void) | undefined;
}): React.JSX.Element {
  const [text, setText] = useState(note);
  return (
    <textarea
      className="ficha-observacao"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      rows={3}
      value={text}
      readOnly={onSave === undefined}
      placeholder={onSave === undefined ? '' : 'sem observação'}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        if (onSave !== undefined && text !== note) onSave(text);
      }}
    />
  );
}

/**
 * Onde a pessoa esteve nesta quinzena: o vínculo, as idas a outra obra e os
 * períodos fora do trabalho — só o que toca a quinzena, recortado pela API.
 * A vida inteira fica na tela de onde esteve, a um clique.
 */
function WhereThisFortnight({
  workerId,
  periodId,
  onError,
}: {
  readonly workerId: string;
  readonly periodId: string;
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [where, setWhere] = useState<
    { readonly workerId: string; readonly view: WhereaboutsView } | undefined
  >();

  useEffect(() => {
    let current = true;
    api.whereabouts(workerId, periodId).then(
      (view) => {
        if (current) setWhere({ workerId, view });
      },
      (cause: unknown) => {
        onError(cause instanceof Error ? cause.message : String(cause));
      },
    );
    return () => {
      current = false;
    };
  }, [workerId, periodId, onError]);

  // A resposta da pessoa anterior não aparece na ficha da seguinte.
  if (where?.workerId !== workerId) return <p className="ajuda">Carregando…</p>;
  const { leaves, whereabouts } = where.view;
  const moved =
    leaves.length > 0 || whereabouts.some((each) => each.kind === 'TEMPORARIA');

  return (
    <>
      <ul className="onde-esteve-lista">
        {whereabouts.map((each) => (
          <li key={each.kind === 'TEMPORARIA' ? each.id : each.start}>
            {each.kind === 'TEMPORARIA'
              ? `${each.site}, emprestada de ${each.from} · ${each.formatted} · ${each.reason}`
              : `${each.site} · ${each.formatted}`}
          </li>
        ))}
        {leaves.map((each) => (
          <li key={each.id} className="fora-do-trabalho">
            {`${statusLabel(each.kind)} · ${each.formatted}`}
          </li>
        ))}
      </ul>
      {!moved && <p className="ajuda">Sem movimentação nesta quinzena.</p>}
      <a href={toHash({ name: 'whereabouts', workerId })}>
        Ver tudo onde esteve
      </a>
    </>
  );
}
