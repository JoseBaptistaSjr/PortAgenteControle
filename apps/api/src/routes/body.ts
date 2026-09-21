import type { FastifyInstance, FastifySchema, RouteOptions } from 'fastify';
import type { FastifySchemaValidationError } from 'fastify/types/schema.js';
import { FIELDS } from '../history.js';

/**
 * O corpo de cada escrita, conferido antes de chegar à rota.
 *
 * O tipo `Body: { day?: string }` de uma rota é promessa de compilação: em
 * tempo de execução nada impedia um `day` numérico de entrar e virar
 * `TypeError` lá dentro — 500 na tela, sem frase nenhuma. O esquema fecha
 * isso na borda.
 *
 * **Só forma e tipo.** Se um campo é obrigatório, se a data existe no
 * calendário, se o valor é positivo: isso continua sendo decidido onde
 * sempre foi, no domínio ou em `parsing.ts`, com a mensagem que já se lê
 * hoje. Repetir a regra aqui seria a segunda cópia de sempre, e é a que fica
 * para trás.
 *
 * O campo que não está declarado é **descartado** antes da rota — é o
 * `removeAdditional` do Fastify. Quem chama não perde a requisição por
 * mandar algo a mais; simplesmente não há como enfiar campo que a rota não
 * espera.
 */

/** Um texto. */
export const TEXT = { type: 'string' } as const;
/** Um texto, ou `null` para apagar o que estava lá. */
export const TEXT_OR_NULL = { type: ['string', 'null'] } as const;
/** Dinheiro em centavos, ou qualquer inteiro. */
export const INTEGER = { type: 'integer' } as const;
/** Inteiro, ou `null` para "não tem valor". */
export const INTEGER_OR_NULL = { type: ['integer', 'null'] } as const;
/** Sim ou não. */
export const FLAG = { type: 'boolean' } as const;
/** O que o domínio confere sozinho, e cuja forma não cabe aqui. */
export const ANYTHING = {} as const;

/** O corpo que esta rota aceita: estes campos, e nada além deles. */
export function body(properties: Readonly<Record<string, object>>): {
  readonly schema: FastifySchema;
} {
  return {
    schema: {
      body: { type: 'object', properties, additionalProperties: false },
    },
  };
}

/**
 * A rota não recebe corpo nenhum — o gesto é o endereço: fechar, reabrir,
 * apagar.
 *
 * Não é um esquema vazio: um esquema de corpo faz o Fastify recusar a
 * requisição **sem corpo**, que é justamente a que estas rotas recebem. É
 * uma marca, e o que ela existe para impedir é a rota nova que passa sem
 * ninguém ter decidido o que ela aceita.
 */
export const NO_BODY = { config: { body: 'nenhum' } } as const;

const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Liga a cobrança ao servidor. Precisa vir **antes** das rotas: é ao ser
 * registrada que cada uma é conferida.
 *
 * Do mesmo jeito que o rótulo do histórico, e pelo mesmo motivo: uma rota de
 * escrita que ninguém lembrou de declarar não quebra nada que o compilador
 * veja. O servidor não sobe.
 */
export function requireBodySchema(app: FastifyInstance): void {
  app.addHook('onRoute', (route: RouteOptions) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    if (!methods.some((each) => WRITES.has(each))) return;
    const declared =
      route.schema?.body !== undefined ||
      (route.config as { body?: string } | undefined)?.body === 'nenhum';
    if (!declared) {
      throw new Error(
        `A rota de escrita ${String(route.method)} ${route.url} não diz que corpo aceita (apps/api/src/routes/body.ts): use body({ ... }) ou NO_BODY.`,
      );
    }
  });
}

/**
 * A recusa do esquema, na língua de quem lê — e não a do Ajv.
 *
 * "body/day must be string" não diz nada a quem está na tela; esta função
 * troca por uma frase, com o nome do campo como o histórico já o escreve.
 */
export function bodyErrorFormatter(
  errors: readonly FastifySchemaValidationError[],
): Error {
  const first = errors[0];
  if (first === undefined) return new Error('Requisição inválida.');

  const field = first.instancePath.replace(/^\//, '');
  if (field === '') {
    return new Error(
      'Esta requisição precisa de um corpo em JSON, com os campos da tela.',
    );
  }
  const expected = (first.params as { type?: string | readonly string[] }).type;
  return new Error(
    `O campo "${FIELDS[field] ?? field}" ${phraseOf(expected)}.`,
  );
}

const TYPES: Readonly<Record<string, string>> = {
  string: 'um texto',
  integer: 'um número inteiro',
  number: 'um número',
  boolean: 'sim ou não',
  object: 'um objeto',
  null: 'vazio',
};

function phraseOf(expected: string | readonly string[] | undefined): string {
  const types = expected === undefined ? [] : [expected].flat();
  const said = types.map((each) => TYPES[each] ?? each);
  return said.length === 0
    ? 'veio de um jeito que esta rota não aceita'
    : `precisa ser ${said.join(' ou ')}`;
}
