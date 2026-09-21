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
    if (status === 400 || status === 404) {
      void reply.code(status).send({
        erro: error instanceof Error ? error.message : 'Requisição inválida.',
      });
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
