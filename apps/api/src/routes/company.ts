import type { FastifyInstance } from 'fastify';
import {
  DomainError,
  company as buildCompany,
} from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import { body, TEXT_OR_NULL, TEXT } from './body.js';

/**
 * A empresa que emite o recibo: nome, cidade e logo.
 */
export function registerCompany(
  app: FastifyInstance,
  repository: Repository,
): void {
  /**
   * A empresa que emite o recibo. Uma só, e sem ela não há recibo a emitir.
   *
   * O logo vai e volta como data URL: é imagem pequena, e mandá-la assim
   * dispensa outra forma de requisição só para um arquivo por instância.
   */
  app.get('/empresa', async () => {
    const issuer = await repository.company();
    return issuer === undefined
      ? { configured: false, name: '', city: '', hasLogo: false }
      : {
          configured: true,
          name: issuer.company.name,
          city: issuer.company.city,
          hasLogo: issuer.logo !== undefined,
        };
  });

  app.put<{
    Body: { name?: string; city?: string; logo?: string | null };
  }>(
    '/empresa',
    body({ name: TEXT, city: TEXT, logo: TEXT_OR_NULL }),
    async (request) => {
      const subject = buildCompany(
        request.body.name ?? '',
        request.body.city ?? '',
      );
      await repository.saveCompany(subject, logoOf(request.body.logo));
      return { configured: true, ...subject };
    },
  );

  app.get('/empresa/logo', async (_request, reply) => {
    const issuer = await repository.company();
    if (issuer?.logo === undefined) {
      throw new DomainError('A empresa não tem logo cadastrado.');
    }
    void reply.type(issuer.logo.type);
    return Buffer.from(issuer.logo.bytes);
  });
}

/**
 * O logo que veio do formulário, como data URL.
 *
 * Não vir é manter o que estava; `null` é tirar. PNG ou JPEG, porque são os
 * que o PDF sabe embutir, e com tamanho limitado — um logo é um símbolo, não
 * uma fotografia.
 */
function logoOf(
  value: string | null | undefined,
): { readonly bytes: Uint8Array; readonly type: string } | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;

  const match = /^data:(image\/png|image\/jpeg);base64,(.+)$/.exec(value);
  if (match === null || match[1] === undefined || match[2] === undefined) {
    throw new DomainError(
      'O logo precisa ser uma imagem PNG ou JPEG. Escolha outro arquivo.',
    );
  }

  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.byteLength > 300_000) {
    throw new DomainError(
      `O logo tem ${Math.round(bytes.byteLength / 1000)} KB e o limite é 300 KB. Um logo é um símbolo, não uma fotografia.`,
    );
  }
  return { bytes, type: match[1] };
}
