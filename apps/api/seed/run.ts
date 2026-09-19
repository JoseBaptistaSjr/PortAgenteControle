import { createClient } from '../src/db/client.js';
import { toColumnDate } from '../src/db/mapping.js';
import { databaseUrl } from '../src/env.js';
import { buildSeedData } from './data.js';

/**
 * A palavra que autoriza apagar um banco que já tem alguma coisa.
 *
 * Longa e desconfortável de propósito: ela não deve caber num reflexo. Quem a
 * digita leu o que ela diz.
 */
const CONSENT = 'sim, eu sei';

/**
 * Recusa apagar dado que este seed não escreveu.
 *
 * O seed começa apagando dez tabelas, e num banco vazio isso não custa nada —
 * é o caso do `docker compose up` num clone novo e o do CI, e por isso ele
 * continua passando direto, sem passo manual (ADR 0001, item 4).
 *
 * Num banco que já tem obras, custa tudo. E não há como este arquivo saber se
 * as obras que estão ali são as fictícias ou as de alguém: quem sabe é quem
 * está executando, então é dele que a resposta tem de vir.
 *
 * A trava existe porque este repositório é clonado para virar sistema de
 * verdade, e `npm run db:seed` é um comando curto, parecido com os outros e
 * sem nenhuma pergunta no caminho.
 */
export async function refuseToWipeWhatItDidNotWrite(prisma: {
  readonly site: { count: () => Promise<number> };
}): Promise<void> {
  const sites = await prisma.site.count();
  if (sites === 0) return;
  if (process.env['SEED_APAGA_TUDO'] === CONSENT) return;

  throw new Error(
    [
      `Este banco já tem ${sites} obra(s), e o seed apaga tudo antes de escrever.`,
      '',
      'Se for mesmo o banco da demonstração, autorize de propósito:',
      `  SEED_APAGA_TUDO="${CONSENT}" npm run db:seed`,
      '',
      'Se você não tem certeza de que banco é este, não é.',
    ].join('\n'),
  );
}

/**
 * Writes the demonstration data.
 *
 * Wipes first and writes again, so running it twice leaves the same database
 * as running it once — the seed is the source of truth for what is in there,
 * and there is nothing accumulated to explain.
 */
async function main(): Promise<void> {
  const prisma = createClient(databaseUrl());
  const data = buildSeedData();

  try {
    await refuseToWipeWhatItDidNotWrite(prisma);

    await prisma.$transaction([
      // O histórico da demonstração é de quem mexeu nela; semear de novo é
      // voltar ao começo, e o começo não tem alteração nenhuma.
      prisma.historyEntry.deleteMany(),
      prisma.movement.deleteMany(),
      prisma.leave.deleteMany(),
      prisma.checkpoint.deleteMany(),
      prisma.reminder.deleteMany(),
      prisma.advanceInstalment.deleteMany(),
      prisma.advance.deleteMany(),
      prisma.dailyEntry.deleteMany(),
      prisma.periodNote.deleteMany(),
      prisma.periodWageBase.deleteMany(),
      prisma.period.deleteMany(),
      prisma.employment.deleteMany(),
      prisma.worker.deleteMany(),
      prisma.site.deleteMany(),
      prisma.company.deleteMany(),

      prisma.company.create({
        data: {
          id: 'empresa',
          name: data.company.name,
          city: data.company.city,
          logo: Buffer.from(data.company.logo),
          logoType: data.company.logoType,
        },
      }),
      prisma.site.createMany({
        data: data.sites.map((site) => ({
          ...site,
          nicknames: [...site.nicknames],
        })),
      }),
      prisma.worker.createMany({
        data: data.workers.map((worker) => ({
          id: worker.id,
          name: worker.name,
          role: worker.role,
          bond: worker.bond,
          notes: worker.notes,
          nicknames: [...worker.nicknames],
          regime: worker.regime,
          dailyWageCents: worker.dailyWageCents ?? null,
          allowanceCents: worker.allowanceCents,
        })),
      }),
      prisma.employment.createMany({
        data: data.employments.map((stretch, index) => ({
          id: `${stretch.workerId}-vinculo-${index + 1}`,
          workerId: stretch.workerId,
          siteId: stretch.siteId,
          startsOn: toColumnDate(stretch.start),
          endsOn: stretch.end === undefined ? null : toColumnDate(stretch.end),
        })),
      }),
      prisma.period.createMany({
        data: data.periods.map((period) => ({
          id: period.id,
          startsOn: toColumnDate(period.start),
          endsOn: toColumnDate(period.end),
          status: period.status,
        })),
      }),
      prisma.periodWageBase.createMany({
        data: data.bases.map((base) => ({
          ...base,
          dailyWageCents: base.dailyWageCents ?? null,
        })),
      }),
      prisma.advance.createMany({ data: [...data.advances] }),
      prisma.advanceInstalment.createMany({ data: [...data.instalments] }),
      prisma.periodNote.createMany({ data: [...data.notes] }),
      prisma.movement.createMany({
        data: data.movements.map((each) => ({
          id: each.id,
          workerId: each.workerId,
          fromSiteId: each.fromSiteId,
          toSiteId: each.toSiteId,
          startsOn: toColumnDate(each.start),
          endsOn: toColumnDate(each.end),
          reason: each.reason,
          reportedBy: each.reportedBy,
          source: each.source,
        })),
      }),
      prisma.checkpoint.createMany({
        data: data.checkpoints.map((each) => ({
          id: each.id,
          siteId: each.siteId,
          collectedOn: toColumnDate(each.collectedOn),
          kind: each.kind,
          coversFrom: toColumnDate(each.coversFrom),
          coversTo: toColumnDate(each.coversTo),
          reportedBy: each.reportedBy,
          receivedBy: each.receivedBy,
          summary: each.summary,
          notes: each.notes,
          status: each.status,
        })),
      }),
      prisma.leave.createMany({
        data: data.leaves.map((each) => ({
          id: each.id,
          workerId: each.workerId,
          kind: each.kind,
          startsOn: toColumnDate(each.start),
          endsOn: each.end === undefined ? null : toColumnDate(each.end),
          note: each.note,
        })),
      }),
      prisma.reminder.createMany({
        data: data.reminders.map((reminder) => ({
          id: reminder.id,
          onDay: toColumnDate(reminder.day),
          text: reminder.text,
          done: reminder.done,
        })),
      }),
      prisma.dailyEntry.createMany({
        data: data.entries.map((entry) => ({
          id: entry.id,
          workerId: entry.workerId,
          periodId: entry.periodId,
          onDay: toColumnDate(entry.day),
          kind: entry.kind,
          waived: entry.waived,
        })),
      }),
    ]);

    console.log(
      `Banco semeado: ${data.sites.length} obras, ${data.workers.length} funcionários, ` +
        `${data.periods.length} períodos, ` +
        `${data.entries.length} lançamentos e ` +
        `${data.advances.length} adiantamentos em ${data.instalments.length} parcelas.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
