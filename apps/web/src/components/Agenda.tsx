import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { WEEKDAYS, monthTitle, shiftMonth, weeksOf } from '../calendar.js';
import type { AgendaView, ReminderView } from '../types.js';

/** Até três pontos por dia; acima disso, "+n" — é o que cabe numa célula. */
const MOST_DOTS = 3;

/**
 * A agenda do escritório: o que o sistema não sabe sozinho.
 *
 * Só o que foi anotado à mão. Falta, atestado e fechamento têm tela própria, e
 * repeti-los aqui seria uma segunda leitura dos mesmos dados. Um clique num
 * dia escolhe o dia da anotação; concluir não apaga, e apagar é para o que foi
 * anotado errado.
 */
export function Agenda({
  onError,
}: {
  readonly onError: (message: string) => void;
}): React.JSX.Element {
  const [agenda, setAgenda] = useState<AgendaView | undefined>();
  const [day, setDay] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (month?: string): Promise<void> => {
      try {
        setAgenda(await api.agenda(month));
      } catch (cause) {
        onError(cause instanceof Error ? cause.message : String(cause));
      }
    },
    [onError],
  );

  useEffect(() => {
    void load();
  }, [load]);

  if (agenda === undefined) return <p>Carregando agenda…</p>;

  const act = async (action: () => Promise<unknown>): Promise<void> => {
    setBusy(true);
    try {
      await action();
      await load(agenda.month);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const onDay = (date: string): readonly ReminderView[] =>
    agenda.reminders.filter((each) => each.day === date);

  const add = (): Promise<void> =>
    act(async () => {
      await api.addReminder(day, text);
      setText('');
    });

  return (
    <section className="agenda" aria-label="Agenda">
      <h2>
        <button
          type="button"
          aria-label="Mês anterior"
          onClick={() => void load(shiftMonth(agenda.month, -1))}
        >
          ←
        </button>{' '}
        Agenda de {monthTitle(agenda.month)}{' '}
        <button
          type="button"
          aria-label="Mês seguinte"
          onClick={() => void load(shiftMonth(agenda.month, 1))}
        >
          →
        </button>
      </h2>

      <table className="calendario">
        <thead>
          <tr>
            {WEEKDAYS.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeksOf(agenda.month).map((week, index) => (
            <tr key={index}>
              {week.map((date, column) => {
                if (date === null) return <td key={column} className="fora" />;
                const marks = onDay(date);
                const classes = [
                  date === agenda.today ? 'hoje' : '',
                  date === day ? 'escolhido' : '',
                ].join(' ');
                return (
                  <td key={date} className={classes.trim() || undefined}>
                    <button
                      type="button"
                      aria-label={`Anotar em ${date.split('-').reverse().join('/')}`}
                      onClick={() => setDay(date)}
                    >
                      {Number(date.slice(8))}
                      <span className="pontos">
                        {'•'.repeat(Math.min(marks.length, MOST_DOTS))}
                        {marks.length > MOST_DOTS
                          ? `+${marks.length - MOST_DOTS}`
                          : ''}
                      </span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <form
        className="formulario-obra"
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <label>
          Dia
          <input
            type="date"
            value={day}
            onChange={(event) => setDay(event.target.value)}
          />
        </label>
        <label>
          Lembrete
          <input
            type="text"
            maxLength={200}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <button type="submit" disabled={busy || day === ''}>
          Anotar
        </button>
      </form>

      {agenda.reminders.length === 0 ? (
        <p className="ajuda">Nada anotado neste mês.</p>
      ) : (
        <ul className="lembretes">
          {agenda.reminders.map((reminder) => (
            <li
              key={reminder.id}
              className={reminder.done ? 'feito' : undefined}
            >
              <span className="quando">{reminder.formatted.slice(0, 5)}</span>{' '}
              <span className="texto">{reminder.text}</span>{' '}
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void act(() => api.markReminder(reminder.id, !reminder.done))
                }
              >
                {reminder.done ? 'reabrir' : 'concluir'}
              </button>{' '}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (
                    !window.confirm(
                      `Apagar "${reminder.text}"? Apagar é para o que foi anotado errado; o que já aconteceu se conclui.`,
                    )
                  ) {
                    return;
                  }
                  void act(() => api.deleteReminder(reminder.id));
                }}
              >
                apagar
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
