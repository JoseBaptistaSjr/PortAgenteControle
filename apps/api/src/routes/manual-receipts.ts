import type { FastifyInstance } from 'fastify';
import { DomainError, manualReceipts } from '@portagentecontrole/domain';
import type { Repository } from '../repository.js';
import { receiptsPdf } from '../pdf/receipt-pdf.js';
import { dayOf, manualLinesOf } from './parsing.js';

/**
 * O recibo manual: o valor digitado na tela, sem apuração por trás.
 *
 * É leitura, não escrita — nada é gravado, e por isso não deixa linha no
 * histórico. O nome e o regime vêm do cadastro, nunca da tela: quem decide se
 * a pessoa tem recibo de gratificação é o domínio, com o regime do banco.
 */
export function registerManualReceipts(
  app: FastifyInstance,
  repository: Repository,
): void {
  app.get<{ Querystring: { dia?: string; linhas?: string } }>(
    '/recibos-manuais.pdf',
    async (request, reply) => {
      const receivedOn = dayOf(request.query.dia, 'do recebimento');
      const requested = manualLinesOf(request.query.linhas);

      const issuer = await repository.company();
      if (issuer === undefined) {
        throw new DomainError(
          'Cadastre os dados da empresa antes de emitir recibo: a cidade dela é a praça do recibo.',
        );
      }

      const lines = await Promise.all(
        requested.map(async (each) => {
          const person = await repository.registrationOf(each.workerId);
          return {
            workerName: person.name,
            regime: person.regime,
            ...(each.amount === undefined ? {} : { amount: each.amount }),
            ...(each.bonus === undefined ? {} : { bonus: each.bonus }),
          };
        }),
      );

      // Sem logo e sem rodapé: o recibo manual é só o valor e a assinatura.
      const bytes = await receiptsPdf(
        manualReceipts({ company: issuer.company, receivedOn, lines }),
      );
      void reply
        .type('application/pdf')
        .header(
          'Content-Disposition',
          `inline; filename="recibos-manuais-${receivedOn}.pdf"`,
        );
      return Buffer.from(bytes);
    },
  );
}
