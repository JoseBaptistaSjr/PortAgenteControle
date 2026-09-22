import { useEffect, useRef, useState } from 'react';
import type { DayOption, EntryChoice } from '../labels.js';

/**
 * O menu de um dia da grade — ADR 0026.
 *
 * Mostra o que se pode lançar, com a letra de cada opção, e o que a opção
 * destacada custa antes de ela ser escolhida. As mesmas letras funcionam aqui
 * dentro e direto na grade.
 *
 * Fica por cima de tudo, na posição do dia: a grade rola na horizontal, e um
 * menu dentro dela seria cortado pela borda.
 */
export function DayMenu({
  title,
  subtitle,
  options,
  anchor,
  onChoose,
  onClose,
}: {
  readonly title: string;
  readonly subtitle: string;
  readonly options: readonly DayOption[];
  /** Onde o dia está na tela. */
  readonly anchor: { readonly top: number; readonly left: number };
  readonly onChoose: (choice: EntryChoice) => void;
  readonly onClose: () => void;
}): React.JSX.Element {
  const start = Math.max(
    0,
    options.findIndex((option) => option.current),
  );
  const [active, setActive] = useState(start);
  const items = useRef<Array<HTMLButtonElement | null>>([]);
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    items.current[active]?.focus();
  }, [active]);

  // Clicar fora fecha, como qualquer menu.
  useEffect(() => {
    const outside = (event: MouseEvent): void => {
      if (!box.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [onClose]);

  const keyDown = (event: React.KeyboardEvent): void => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((now) => (now + step + options.length) % options.length);
      return;
    }
    const pressed = event.key === 'Backspace' ? 'Delete' : event.key;
    const found = options.find(
      (option) => option.key.toUpperCase() === pressed.toUpperCase(),
    );
    if (found !== undefined) {
      event.preventDefault();
      onChoose(found.choice);
    }
  };

  const warning = options[active]?.warning ?? '';

  return (
    <div
      ref={box}
      className="menu-do-dia"
      style={{ top: anchor.top, left: anchor.left }}
      onKeyDown={keyDown}
    >
      <p className="menu-do-dia-titulo">
        <strong>{title}</strong>
        <span>{subtitle}</span>
      </p>
      <div role="menu" aria-label={`Lançar ${title}, ${subtitle}`}>
        {options.map((option, index) => (
          <button
            key={option.key}
            ref={(element) => {
              items.current[index] = element;
            }}
            type="button"
            role="menuitemradio"
            aria-checked={option.current}
            aria-keyshortcuts={option.key}
            tabIndex={index === active ? 0 : -1}
            className={index === active ? 'ativo' : undefined}
            onMouseEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            onClick={() => onChoose(option.choice)}
          >
            <span
              className={[
                'dia',
                `dia-${option.status.toLowerCase()}`,
                option.waived ? 'dia-abonado' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-hidden="true"
            >
              <span className="marca">{option.mark}</span>
            </span>
            <span className="rotulo-opcao">{option.label}</span>
            <kbd aria-hidden="true">
              {option.key === 'Delete' ? 'Del' : option.key}
            </kbd>
          </button>
        ))}
      </div>
      {warning !== '' && (
        <p className="menu-do-dia-aviso" role="note">
          {warning}
        </p>
      )}
    </div>
  );
}
