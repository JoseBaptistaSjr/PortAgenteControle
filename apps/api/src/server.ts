import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import { DomainError } from '@portagentecontrole/domain';
import type { Repository } from './repository.js';
import { registerHistory } from './history.js';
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
  const app = Fastify({ logger: options.logger ?? false });

  // O histórico antes das rotas: é ao ser registrada que cada uma é conferida.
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
