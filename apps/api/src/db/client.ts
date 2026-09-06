import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * The database connection, built where the address is known.
 *
 * Prisma 7 talks to Postgres through a driver adapter, so the pool is ours and
 * explicit rather than hidden inside the client.
 */
export function createClient(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
