import type { Route } from '../route.js';
import { toHash } from '../route.js';

/** A seção do menu a que cada tela pertence. */
type Section =
  'panel' | 'sites' | 'people' | 'fortnights' | 'documents' | 'history';

const ITEMS: ReadonlyArray<{
  readonly section: Section;
  readonly label: string;
  readonly route: Route;
}> = [
  { section: 'panel', label: 'Painel', route: { name: 'sites' } },
  { section: 'sites', label: 'Obras', route: { name: 'siteList' } },
  { section: 'people', label: 'Pessoas', route: { name: 'people' } },
  {
    section: 'fortnights',
    label: 'Fechamentos',
    route: { name: 'fortnights' },
  },
  { section: 'documents', label: 'Documentos', route: { name: 'documents' } },
  { section: 'history', label: 'Histórico', route: { name: 'history' } },
];

/**
 * A apuração, o cadastro e o recibo são de uma obra: moram em Obras. Onde a
 * pessoa esteve é dela: mora em Pessoas. A
 * empresa tem botão próprio, à direita, e não é item do menu.
 */
function sectionOf(route: Route): Section | undefined {
  switch (route.name) {
    case 'sites':
      return 'panel';
    case 'siteList':
    case 'period':
    case 'registration':
    case 'receipt':
      return 'sites';
    case 'people':
    case 'whereabouts':
      return 'people';
    case 'fortnights':
      return 'fortnights';
    case 'documents':
      return 'documents';
    case 'history':
      return 'history';
    default:
      return undefined;
  }
}

/**
 * O menu do topo: links de verdade, com endereço — cada tela pode ir num
 * link, e o voltar do navegador funciona. O item da tela atual vem marcado.
 */
export function TopMenu({
  route,
}: {
  readonly route: Route;
}): React.JSX.Element {
  const current = sectionOf(route);
  return (
    <nav className="menu-topo" aria-label="Menu principal">
      <ul>
        {ITEMS.map((item) => (
          <li key={item.section}>
            <a
              href={toHash(item.route)}
              aria-current={item.section === current ? 'page' : undefined}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
