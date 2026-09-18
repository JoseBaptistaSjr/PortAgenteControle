import { DomainError } from './errors.js';

/**
 * Quem emite o recibo: a empresa, e a praça.
 *
 * Não é constante no código, e nem poderia ser — o nome de uma empresa de
 * verdade é dado real, e este repositório é público
 * (`docs/dados-ficticios.md`). Mora no banco da instância, cadastrado pela
 * tela, e entra no backup com o resto.
 *
 * O logo não está aqui: ele é imagem, e o domínio não desenha. Quem o guarda é
 * a borda, e um recibo sem logo continua sendo recibo.
 */
export interface Company {
  readonly name: string;
  /** A praça do recibo: a cidade que fecha o documento, ao lado da data. */
  readonly city: string;
}

export function company(name: string, city: string): Company {
  const trimmed = name.trim();
  if (trimmed === '') {
    throw new DomainError('Nome da empresa não pode ser vazio.');
  }
  const place = city.trim();
  if (place === '') {
    throw new DomainError(
      'Cidade da empresa não pode ser vazia: é a praça do recibo.',
    );
  }
  return { name: trimmed, city: place };
}
