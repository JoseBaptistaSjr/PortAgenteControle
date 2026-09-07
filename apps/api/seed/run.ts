import { createClient } from '../src/db/client.js';
import { toColumnDate } from '../src/db/mapping.js';
import { databaseUrl } from '../src/env.js';
import { buildSeedData } from './data.js';

/**
 * When a site was checked.
 *
 * Fixed, like the rest of the seed: stamping "now" would make the database
 * different on every run, and the whole point is that it is not.
 */
const CONFERRED_AT = new Date(Date.UTC(2026, 7, 16, 12, 0, 0));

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
    await prisma.$transaction([
      prisma.advanceInstalment.deleteMany(),
      prisma.advance.deleteMany(),
      prisma.dailyEntry.deleteMany(),
      prisma.periodWageBase.deleteMany(),
      prisma.conference.deleteMany(),
      prisma.period.deleteMany(),
      prisma.worker.deleteMany(),
      prisma.site.deleteMany(),

      prisma.site.createMany({ data: [...data.sites] }),
      // O regime não é coluna de Worker: ele é congelado na base do período,
      // porque é lá que ele precisa parar de mudar.
      prisma.worker.createMany({
        data: data.workers.map((worker) => ({
          id: worker.id,
          name: worker.name,
          siteId: worker.siteId,
          regime: worker.regime,
          dailyWageCents: worker.dailyWageCents ?? null,
          allowanceCents: worker.allowanceCents,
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
      prisma.conference.createMany({
        data: data.conferences.map((conference) => ({
          periodId: conference.periodId,
          siteId: conference.siteId,
          // The instant is fixed like everything else here: a seed that
          // stamped "now" would produce a different database every run.
          conferredOn: CONFERRED_AT,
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
        `${data.periods.length} períodos, ${data.conferences.length} conferências, ` +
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
