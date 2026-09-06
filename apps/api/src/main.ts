import { systemClock } from './clock.js';
import { createClient } from './db/client.js';
import { databaseUrl } from './env.js';
import { Repository } from './repository.js';
import { buildServer } from './server.js';

async function main(): Promise<void> {
  const prisma = createClient(databaseUrl());
  const app = buildServer(new Repository(prisma), systemClock(), {
    logger: true,
  });

  const port = Number(process.env['PORT'] ?? 3000);
  const host = process.env['HOST'] ?? '0.0.0.0';

  const stop = async (): Promise<void> => {
    await app.close();
    await prisma.$disconnect();
  };
  process.on('SIGTERM', () => void stop());
  process.on('SIGINT', () => void stop());

  await app.listen({ port, host });
  console.log(`API ouvindo em http://${host}:${port}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
