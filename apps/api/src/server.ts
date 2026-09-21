import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import { DomainError } from '@portagentecontrole/domain';
import type { Repository } from './repository.js';
import { refuseNonJsonWrites } from './cross-site.js';
import { registerHistory } from './history.js';
import { bodyErrorFormatter, requireBodySchema } from './routes/body.js';
import { registerRoutes } from './routes/index.js';

export interface ServerOptions {
  /** Off by default so a test does not print a log line per request. */
  readonly logger?: boolean;
}

/**
 * The server, built from what it depends on instead of reaching for it.
 *
 * Taking the repository and the clock as arguments is what lets a test start
 * the whole API against a fixed day and a real database.
 */
export function buildServer(
  repository: Repository,
  clock: Clock,
  options: ServerOptions = {},
): FastifyInstance {
  const app = Fastify({
    logger: options.logger ?? false,
    // Folga sobre o maior corpo que o sistema aceita — o logo da empresa, de
    // até 300 KB, que sobe como data URL e engorda um terço em base64. Sem a
    // folga, um arquivo grande demais estourava aqui e a pessoa recebia um 413
    // seco, em vez da frase que diz qual é o teto do logo.
    bodyLimit: 2 * 1024 * 1024,
    ajv: {
      customOptions: {
        // Sem coerção: por padrão o Ajv do Fastify transforma o que não bate
        // com o tipo — `12345` vira `"12345"`, `"sim"` vira `true` — e a
        // conferência do corpo passaria a consertar o que devia recusar. JSON
        // já tem tipo; quem manda número onde é texto está enganado sobre a
        // rota, e é melhor saber disso na hora.
        coerceTypes: false,
      },
    },
  });

  // Antes das rotas, as duas cobranças que se fazem ao registrar cada uma: o
  // rótulo no histórico e o corpo que ela aceita.
  app.setSchemaErrorFormatter(bodyErrorFormatter);
  refuseNonJsonWrites(app);
  requireBodySchema(app);
  registerHistory(app, repository);
  registerRoutes(app, repository, clock);

  /**
   * A rule broken is a bad request, not a crash — and it is answered with the
   * sentence the domain wrote, in Portuguese. Anything else is ours: the person
   * on the other side gets a plain message and the detail stays in the log,
   * because a stack trace is not an error message.
   */
  app.setErrorHandler((error: unknown, request, reply) => {
    if (error instanceof DomainError) {
      void reply.code(400).send({ erro: error.message });
      return;
    }

    const status = statusCodeOf(error);
    if (status === 413) {
      void reply.code(413).send({
        erro: 'O que você mandou é grande demais para uma requisição. Se for o logo da empresa, ele pode ter até 300 KB.',
      });
      return;
    }
    // Todo outro 4xx é do Fastify — erro de protocolo, e não de regra. Antes só
    // 400 e 404 tinham caminho: o resto virava "erro interno", e os que tinham
    // chegavam à tela na mensagem do Fastify, em inglês.
    if (status >= 400 && status < 500) {
      request.log.warn({ code: codeOf(error), status }, 'requisição recusada');
      void reply.code(status).send({ erro: protocolMessage(error, status) });
      return;
    }

    request.log.error(error);
    void reply.code(500).send({
      erro: 'Erro interno ao processar a requisição. Tente novamente.',
    });
  });

  app.setNotFoundHandler((request, reply) => {
    void reply.code(404).send({ erro: `Rota ${request.url} não existe.` });
  });

  return app;
}

function statusCodeOf(error: unknown): number {
  if (
    typeof error === 'object' &&
    error !== null &&
    'statusCode' in error &&
    typeof (error as { statusCode: unknown }).statusCode === 'number'
  ) {
    return (error as { statusCode: number }).statusCode;
  }
  return 500;
}

function codeOf(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : undefined;
}

/** A recusa do Fastify, na língua de quem lê. */
const PROTOCOL: Readonly<Record<string, string>> = {
  FST_ERR_CTP_INVALID_JSON_BODY:
    'O que chegou não é um JSON válido. Se veio da tela, recarregue a página e tente de novo.',
  FST_ERR_CTP_EMPTY_JSON_BODY:
    'A requisição diz que manda JSON, mas chegou vazia.',
  FST_ERR_CTP_INVALID_CONTENT_LENGTH:
    'A requisição chegou incompleta: o tamanho anunciado não bate com o que chegou.',
  FST_ERR_CTP_INVALID_MEDIA_TYPE:
    'Este tipo de conteúdo não é aceito aqui: a API fala JSON.',
};

function protocolMessage(error: unknown, status: number): string {
  const code = codeOf(error);
  // A recusa do esquema já sai em português, com o nome do campo
  // (`routes/body.ts`).
  if (code === 'FST_ERR_VALIDATION' && error instanceof Error) {
    return error.message;
  }
  return (
    (code === undefined ? undefined : PROTOCOL[code]) ??
    `A requisição não pôde ser atendida (código ${status}).`
  );
}
