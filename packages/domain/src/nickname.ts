import { DomainError } from './errors.js';

/**
 * Apelidos: achar obra e pessoa pelo nome como ele é falado.
 *
 * "Tião" é o Sebastião; "a do Centro" é a obra da Rua Inventada. O apelido é
 * uma chave de busca, e por isso **dois cadastros não podem ter o mesmo** — nem
 * um apelido pode ser o nome oficial de outro cadastro. Obra e pessoa
 * dividem a mesma busca, então dividem a mesma regra: uma busca que devolve
 * duas coisas para um apelido não achou nada.
 *
 * A comparação é a do sistema original: sem acento, sem caixa, espaços únicos.
 */
export const NICKNAME_LIMIT = 60;

/** Um cadastro que pode ser buscado: obra ou pessoa. */
export interface Findable {
  readonly kind: 'SITE' | 'WORKER';
  readonly id: string;
  readonly name: string;
  readonly nicknames: readonly string[];
}

export interface Found {
  readonly kind: 'SITE' | 'WORKER';
  readonly id: string;
  readonly name: string;
  /** O apelido que casou com a busca, quando foi por apelido. */
  readonly matchedBy: string | undefined;
}

/** A chave de comparação: sem acento, sem caixa, espaços únicos. */
export function keyOf(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Os apelidos de um cadastro, arrumados e conferidos contra todos os outros.
 *
 * Apelido vazio some; repetido no mesmo cadastro vira um só. Igual ao próprio
 * nome não acrescenta nada, e é recusado para ninguém achar que acrescentou.
 */
export function nicknames(
  owner: Pick<Findable, 'kind' | 'id' | 'name'>,
  wanted: readonly string[],
  everyone: readonly Findable[],
): readonly string[] {
  const kept: string[] = [];
  for (const raw of wanted) {
    const nickname = raw.trim().replace(/\s+/g, ' ');
    if (nickname === '') continue;
    if (kept.some((each) => keyOf(each) === keyOf(nickname))) continue;
    refuse(owner, nickname, everyone);
    kept.push(nickname);
  }
  return kept;
}

function refuse(
  owner: Pick<Findable, 'kind' | 'id' | 'name'>,
  nickname: string,
  everyone: readonly Findable[],
): void {
  if (nickname.length > NICKNAME_LIMIT) {
    throw new DomainError(
      `O apelido "${nickname.slice(0, 20)}…" tem ${nickname.length} caracteres e o limite é ${NICKNAME_LIMIT}: um apelido é como se fala, não uma descrição.`,
    );
  }
  const key = keyOf(nickname);
  if (key === keyOf(owner.name)) {
    throw new DomainError(
      `"${nickname}" é o próprio nome de ${owner.name}: como apelido não acrescenta nada.`,
    );
  }
  for (const other of everyone) {
    if (other.kind === owner.kind && other.id === owner.id) continue;
    const what = other.kind === 'SITE' ? 'da obra' : 'de';
    if (keyOf(other.name) === key) {
      throw new DomainError(
        `"${nickname}" é o nome ${what} ${other.name}: a busca não saberia qual dos dois é.`,
      );
    }
    if (other.nicknames.some((each) => keyOf(each) === key)) {
      throw new DomainError(
        `"${nickname}" já é apelido ${what} ${other.name}: dois cadastros não podem ter o mesmo.`,
      );
    }
  }
}

/**
 * A busca: pelo começo de qualquer palavra do nome ou de um apelido, sem
 * acento e sem caixa. Quem casa pelo nome inteiro, ou por um apelido inteiro,
 * vem primeiro — é quem foi chamado pelo nome.
 */
export function search(
  query: string,
  everyone: readonly Findable[],
): readonly Found[] {
  const wanted = keyOf(query);
  if (wanted === '') return [];

  const matches = (text: string): boolean => {
    const key = keyOf(text);
    return key.startsWith(wanted) || key.includes(` ${wanted}`);
  };

  const found = everyone.flatMap((each): (Found & { exact: boolean })[] => {
    if (matches(each.name)) {
      return [
        {
          kind: each.kind,
          id: each.id,
          name: each.name,
          matchedBy: undefined,
          exact: keyOf(each.name) === wanted,
        },
      ];
    }
    const nickname = each.nicknames.find(matches);
    if (nickname === undefined) return [];
    return [
      {
        kind: each.kind,
        id: each.id,
        name: each.name,
        matchedBy: nickname,
        exact: keyOf(nickname) === wanted,
      },
    ];
  });

  return found
    .sort(
      (a, b) =>
        Number(b.exact) - Number(a.exact) || a.name.localeCompare(b.name, 'pt'),
    )
    .map((each) => ({
      kind: each.kind,
      id: each.id,
      name: each.name,
      matchedBy: each.matchedBy,
    }));
}
