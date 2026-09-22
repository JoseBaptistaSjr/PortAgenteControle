import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Clock } from '@portagentecontrole/domain';
import type { Receipt } from '@portagentecontrole/domain';
import {
  Attendance,
  DomainError,
  Receipts,
  Wages,
} from '@portagentecontrole/domain';
import type { Repository, SitePeriodRecord } from '../repository.js';
import * as present from '../presenter.js';
import { explanation } from '../explanation.js';
import { receiptsPdf } from '../pdf/receipt-pdf.js';

/**
 * O cálculo da quinzena e o recibo que sai dele.
 */
export function registerWages(
  app: FastifyInstance,
  repository: Repository,
  clock: Clock,
): void {
  app.get<{ Params: { periodId: string; siteId: string } }>(
    '/periodos/:periodId/obras/:siteId/calculo',
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const inputs = await repository.tallyInputs(record);
      const siteNames = new Map(
        (await repository.sites()).map((each) => [each.id, each.name] as const),
      );

      return {
        period: {
          id: record.id,
          site: record.siteName,
          // Aberta, a conta é uma prévia: o cadastro, a grade e as parcelas
          // ainda podem mudar até o fechamento.
          provisional: record.sitePeriod.period.status !== 'CLOSED',
        },
        workers: inputs.map((input) => {
          const base = input.base;
          // Transferida no meio da quinzena: a conta é feita uma vez só, na
          // obra onde ela terminou — aqui ela aparece dizendo onde.
          if (!input.paidHere) {
            return {
              id: input.worker.id,
              name: input.worker.name,
              regime: base.regime,
              dailyWage: null,
              breakdown: null,
              paidAt: siteNames.get(input.worker.siteId) ?? input.worker.siteId,
            };
          }
          const tally = Attendance.tallyPeriod(
            record.sitePeriod,
            input.worker.id,
            input.entries,
            clock,
            input.history,
            input.leaves,
          );
          const calculated = Wages.calculate(base, tally, input.advance);
          return {
            id: input.worker.id,
            name: input.worker.name,
            regime: base.regime,
            dailyWage:
              base.dailyWage === undefined
                ? null
                : present.amount(base.dailyWage),
            breakdown: present.breakdown(calculated),
            // A mesma conta, aberta em frases para a ficha da pessoa.
            explanation: explanation(base, tally, calculated),
          };
        }),
      };
    },
  );

  /** O recibo de uma pessoa, ou de todas: a montagem é a mesma, e uma cópia a
   * mais seria uma chance a mais de as duas divergirem. */
  const receiptsOf = async (
    record: SitePeriodRecord,
    workerId?: string,
  ): Promise<readonly Receipt[]> => {
    const inputs = await repository.tallyInputs(record);
    const sites = await repository.sites();
    const chosen =
      workerId === undefined
        ? // O maço é o que vai para a impressora: quem está fora do cálculo
          // não tem recibo a assinar, e quem é pago em outra obra assina lá.
          // Os dois continuam aparecendo na apuração, que é onde o sistema
          // não esquece ninguém.
          inputs.filter(
            (each) => each.paidHere && each.base.regime !== 'FORA_DO_CALCULO',
          )
        : inputs.filter((each) => each.worker.id === workerId);

    const elsewhere = chosen.find((each) => !each.paidHere);
    if (elsewhere !== undefined) {
      const paying = sites.find((each) => each.id === elsewhere.worker.siteId);
      throw new DomainError(
        `${elsewhere.worker.name} é paga na obra ${paying?.name ?? elsewhere.worker.siteId} nesta quinzena: o recibo é um só, e sai onde a quinzena terminou.`,
      );
    }
    if (chosen.length === 0) {
      throw new DomainError(
        workerId === undefined
          ? `Nenhuma pessoa da obra ${record.siteName} tem recibo a emitir neste período.`
          : `Funcionário ${workerId} não trabalha na obra ${record.siteName}.`,
      );
    }

    const site = sites.find((each) => each.id === record.sitePeriod.siteId);
    /* c8 ignore next 3 -- a obra veio do banco junto com o período */
    if (site === undefined) {
      throw new DomainError('Obra do período não encontrada.');
    }

    const issuer = await repository.company();
    if (issuer === undefined) {
      throw new DomainError(
        'Cadastre os dados da empresa antes de emitir recibo: sem eles, o papel não diz de quem a pessoa recebeu.',
      );
    }

    return chosen.map((input) =>
      Receipts.receipt({
        company: issuer.company,
        issuedOn: clock.today(),
        worker: input.worker,
        site,
        period: record.sitePeriod,
        base: input.base,
        breakdown: Wages.calculate(
          input.base,
          Attendance.tallyPeriod(
            record.sitePeriod,
            input.worker.id,
            input.entries,
            clock,
            input.history,
            input.leaves,
          ),
          input.advance,
        ),
      }),
    );
  };

  app.get<{
    Params: { periodId: string; siteId: string; workerId: string };
  }>(
    '/periodos/:periodId/obras/:siteId/funcionarios/:workerId/recibo',
    async (request) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const [receipt] = await receiptsOf(record, request.params.workerId);
      /* c8 ignore next -- receiptsOf recusa lista vazia antes de chegar aqui */
      if (receipt === undefined)
        throw new DomainError('Recibo não encontrado.');
      return { ...present.receipt(receipt), text: Receipts.render(receipt) };
    },
  );

  /**
   * Um PDF por obra, com os recibos em sequência — é assim que eles são
   * impressos e assinados, um maço por obra, não um arquivo por pessoa.
   */
  app.get<{ Params: { periodId: string; siteId: string } }>(
    '/periodos/:periodId/obras/:siteId/recibos.pdf',
    async (request, reply) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const receipts = await receiptsOf(record);
      return sendPdf(
        reply,
        `recibos-${request.params.siteId}-${request.params.periodId}.pdf`,
        receipts,
        (await repository.company())?.logo,
      );
    },
  );

  app.get<{
    Params: { periodId: string; siteId: string; workerId: string };
  }>(
    '/periodos/:periodId/obras/:siteId/funcionarios/:workerId/recibo.pdf',
    async (request, reply) => {
      const record = await repository.sitePeriod(
        request.params.periodId,
        request.params.siteId,
      );
      const receipts = await receiptsOf(record, request.params.workerId);
      return sendPdf(
        reply,
        `recibo-${request.params.workerId}.pdf`,
        receipts,
        (await repository.company())?.logo,
      );
    },
  );
}

/** `inline` e não `attachment`: quem confere quer ver antes de salvar. */
async function sendPdf(
  reply: FastifyReply,
  filename: string,
  receipts: readonly Receipt[],
  logo?: { readonly bytes: Uint8Array; readonly type: string },
): Promise<Buffer> {
  const bytes = await receiptsPdf(receipts, logo);
  void reply
    .type('application/pdf')
    .header('Content-Disposition', `inline; filename="${filename}"`);
  return Buffer.from(bytes);
}
