import type { FastifyInstance } from 'fastify';
import { DomainError, Nicknames } from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import { body, ANYTHING } from './body.js';

/**
 * Os apelidos de uma obra e os de uma pessoa, que só existem para a busca.
 */
export function registerNicknames(
  app: FastifyInstance,
  repository: Repository,
): void {
  /**
   * Os apelidos de uma obra ou de uma pessoa, trocados de uma vez.
   *
   * Quem confere é o domínio, contra todos os cadastros: dois não podem ter o
   * mesmo, e um apelido não pode ser o nome de outro.
   */
  const changeNicknames = async (
    kind: 'SITE' | 'WORKER',
    id: string,
    wanted: unknown,
  ): Promise<{ nicknames: readonly string[] }> => {
    if (
      !Array.isArray(wanted) ||
      !wanted.every((each) => typeof each === 'string')
    ) {
      throw new DomainError('Informe os apelidos como uma lista de textos.');
    }
    const everyone = await repository.findables();
    const owner = everyone.find((each) => each.kind === kind && each.id === id);
    if (owner === undefined) {
      throw new DomainError(
        kind === 'SITE'
          ? `Obra ${id} não encontrada.`
          : `Funcionário ${id} não encontrado.`,
      );
    }
    const nicknames = Nicknames.nicknames(owner, wanted, everyone);
    await repository.setNicknames(kind, id, nicknames);
    return { nicknames };
  };

  app.put<{ Params: { siteId: string }; Body: { nicknames?: unknown } }>(
    '/obras/:siteId/apelidos',
    body({ nicknames: ANYTHING }),
    async (request) =>
      changeNicknames('SITE', request.params.siteId, request.body.nicknames),
  );

  app.put<{ Params: { workerId: string }; Body: { nicknames?: unknown } }>(
    '/funcionarios/:workerId/apelidos',
    body({ nicknames: ANYTHING }),
    async (request) =>
      changeNicknames(
        'WORKER',
        request.params.workerId,
        request.body.nicknames,
      ),
  );
}
