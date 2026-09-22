import type { SiteSummaryView } from '../types.js';

/**
 * "Atenção nesta obra": quem pede um olhar antes de fechar, e por quê.
 *
 * É o quadro de atenção do relatório do fechamento, só desta obra, e com a
 * mesma frase — a API monta o texto, a tela só mostra. Quem perdeu a
 * gratificação vem marcado: é o que custa dinheiro.
 */
export function SiteAttention({
  attention,
}: {
  readonly attention: SiteSummaryView['attention'];
}): React.JSX.Element {
  return (
    <section className="cartao" aria-labelledby="atencao-na-obra">
      <h3 id="atencao-na-obra">Atenção nesta obra</h3>
      {attention.length === 0 ? (
        <p className="ajuda">Nada pede atenção nesta quinzena.</p>
      ) : (
        <ul className="atencao">
          {attention.map((item) => (
            <li
              key={item.workerName}
              className={item.bonusLost ? 'perdeu' : undefined}
            >
              <strong>{item.workerName}</strong>
              <span>{item.text}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
