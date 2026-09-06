/**
 * Which screen the address bar is pointing at.
 *
 * Each screen has an address of its own so a link can be sent to the screen
 * that matters — the apuração of one fortnight, one person's receipt — instead
 * of to the front door with instructions on where to click. For a showcase
 * that is the difference between someone seeing the interesting screen and
 * someone giving up before finding it.
 *
 * The hash, and not a path, because the app is served as static files: a path
 * would 404 on reload unless the server rewrote every route to the index.
 */
export type Route =
  | { readonly name: 'sites' }
  | { readonly name: 'period'; readonly periodId: string }
  | {
      readonly name: 'receipt';
      readonly periodId: string;
      readonly workerId: string;
    };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);

  if (parts[0] === 'periodo' && parts[1] !== undefined) {
    if (parts[2] === 'recibo' && parts[3] !== undefined) {
      return { name: 'receipt', periodId: parts[1], workerId: parts[3] };
    }
    return { name: 'period', periodId: parts[1] };
  }

  // Endereço que ninguém reconhece leva à porta da frente, não a uma tela de
  // erro: quem digitou errado quer chegar a algum lugar.
  return { name: 'sites' };
}

export function toHash(route: Route): string {
  if (route.name === 'period') return `#/periodo/${route.periodId}`;
  if (route.name === 'receipt') {
    return `#/periodo/${route.periodId}/recibo/${route.workerId}`;
  }
  return '#/';
}
