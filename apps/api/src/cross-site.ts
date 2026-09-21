import type { FastifyInstance } from 'fastify';

const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Toda escrita chega em JSON — e é isso que tira da instância as páginas
 * abertas no mesmo navegador. ADR 0024.
 *
 * A instância escuta só em `127.0.0.1`, e nenhum robô da internet a alcança.
 * O navegador da máquina alcança: qualquer página aberta nele pode mandar um
 * POST para `127.0.0.1:4173` — sem corpo, ou com `text/plain`, ou como
 * formulário. Esses três são "requisições simples": o navegador as envia de
 * qualquer origem, sem perguntar antes. A página não lê a resposta, mas a
 * escrita acontece — reabrir uma quinzena, desativar uma obra.
 *
 * Um POST com `Content-Type: application/json` não é simples: antes dele o
 * navegador pergunta à instância se aceita pedidos daquela origem, e ela não
 * responde que sim — não há CORS configurado. Então exigir JSON em toda
 * escrita basta, e não depende de o navegador mandar este ou aquele cabeçalho.
 *
 * A recusa não deixa linha no histórico — ela não mudou nada, como toda
 * escrita recusada (ADR 0019) —, mas vai para o log como aviso: quem
 * investigar vê que alguém tentou.
 */
export function refuseNonJsonWrites(app: FastifyInstance): void {
  // Sem parser, `text/plain` já seria recusado mais adiante; a conferência
  // abaixo recusa antes, com frase. Tirá-lo é para não sobrar porta à toa.
  app.removeContentTypeParser('text/plain');

  app.addHook('onRequest', async (request, reply) => {
    if (!WRITES.has(request.method)) return;
    const type = mediaTypeOf(request.headers['content-type']);
    if (type === 'application/json') return;

    request.log.warn(
      { method: request.method, url: request.url, contentType: type },
      'escrita recusada: não veio como JSON',
    );
    await reply.code(415).send({
      erro: `Esta alteração foi recusada: toda escrita precisa chegar como JSON, e esta chegou ${type === '' ? 'sem tipo' : `como "${type}"`}. Se não foi você, uma página aberta no navegador pode ter tentado fazê-la sozinha.`,
    });
  });
}

/** `application/json; charset=utf-8` → `application/json`. */
function mediaTypeOf(header: string | undefined): string {
  return (header ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
}
