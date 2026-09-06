import { createClient } from '../src/db/client.js';
import { toColumnDate } from '../src/db/mapping.js';
import { databaseUrl } from '../src/env.js';
import { buildSeedData } from './data.js';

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
      prisma.dailyEntry.deleteMany(),
      prisma.periodWageBase.deleteMany(),
      prisma.period.deleteMany(),
      prisma.worker.deleteMany(),
      prisma.site.deleteMany(),

      prisma.site.createMany({ data: [...data.sites] }),
      prisma.worker.createMany({ data: [...data.workers] }),
      prisma.period.createMany({
        data: data.periods.map((period) => ({
          id: period.id,
          siteId: period.siteId,
          startsOn: toColumnDate(period.start),
          endsOn: toColumnDate(period.end),
          status: period.status,
        })),
      }),
      prisma.periodWageBase.createMany({ data: [...data.bases] }),
      prisma.dailyEntry.createMany({
        data: data.entries.map((entry) => ({
          id: entry.id,
          workerId: entry.workerId,
          periodId: entry.periodId,
          onDay: toColumnDate(entry.day),
          kind: entry.kind,
          amount: entry.amount ?? null,
        })),
      }),
    ]);

    console.log(
      `Banco semeado: ${data.sites.length} obras, ${data.workers.length} funcionários, ` +
        `${data.periods.length} períodos e ${data.entries.length} lançamentos.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
