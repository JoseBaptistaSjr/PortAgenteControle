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
  | {
      readonly name: 'period';
      readonly periodId: string;
      readonly siteId: string;
      /** A ficha aberta ao lado da grade, quando há uma. */
      readonly workerId?: string;
    }
  | { readonly name: 'registration'; readonly siteId: string }
  | { readonly name: 'company' }
  | { readonly name: 'history' }
  | { readonly name: 'siteList' }
  | { readonly name: 'people' }
  | { readonly name: 'fortnights' }
  | { readonly name: 'documents' }
  | { readonly name: 'whereabouts'; readonly workerId: string }
  | {
      readonly name: 'receipt';
      readonly periodId: string;
      readonly siteId: string;
      readonly workerId: string;
    };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);

  // O fechamento é da empresa e a apuração é de uma obra dentro dele, então o
  // endereço carrega os dois: nenhum dos dois sozinho identifica uma tela.
  if (parts[0] === 'empresa') return { name: 'company' };
  if (parts[0] === 'historico') return { name: 'history' };
  if (parts[0] === 'obras' && parts.length === 1) return { name: 'siteList' };
  if (parts[0] === 'pessoas') return { name: 'people' };
  if (parts[0] === 'fechamentos') return { name: 'fortnights' };
  if (parts[0] === 'documentos') return { name: 'documents' };
  if (
    parts[0] === 'funcionario' &&
    parts[1] !== undefined &&
    parts[2] === 'onde-esteve'
  ) {
    return { name: 'whereabouts', workerId: parts[1] };
  }

  if (
    parts[0] === 'obra' &&
    parts[1] !== undefined &&
    parts[2] === 'cadastro'
  ) {
    return { name: 'registration', siteId: parts[1] };
  }

  if (parts[0] === 'periodo' && parts[1] !== undefined && parts[2] === 'obra') {
    const siteId = parts[3];
    if (siteId !== undefined) {
      if (parts[4] === 'recibo' && parts[5] !== undefined) {
        return {
          name: 'receipt',
          periodId: parts[1],
          siteId,
          workerId: parts[5],
        };
      }
      if (parts[4] === 'pessoa' && parts[5] !== undefined) {
        return {
          name: 'period',
          periodId: parts[1],
          siteId,
          workerId: parts[5],
        };
      }
      return { name: 'period', periodId: parts[1], siteId };
    }
  }

  // Endereço que ninguém reconhece leva à porta da frente, não a uma tela de
  // erro: quem digitou errado quer chegar a algum lugar.
  return { name: 'sites' };
}

export function toHash(route: Route): string {
  if (route.name === 'company') return '#/empresa';
  if (route.name === 'history') return '#/historico';
  if (route.name === 'siteList') return '#/obras';
  if (route.name === 'people') return '#/pessoas';
  if (route.name === 'fortnights') return '#/fechamentos';
  if (route.name === 'documents') return '#/documentos';
  if (route.name === 'whereabouts') {
    return `#/funcionario/${route.workerId}/onde-esteve`;
  }
  if (route.name === 'registration') {
    return `#/obra/${route.siteId}/cadastro`;
  }
  if (route.name === 'period') {
    const sheet =
      route.workerId === undefined ? '' : `/pessoa/${route.workerId}`;
    return `#/periodo/${route.periodId}/obra/${route.siteId}${sheet}`;
  }
  if (route.name === 'receipt') {
    return `#/periodo/${route.periodId}/obra/${route.siteId}/recibo/${route.workerId}`;
  }
  return '#/';
}
