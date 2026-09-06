import { defineConfig } from 'prisma/config';

/**
 * Prisma 7 keeps the connection string out of the schema: the schema says what
 * is stored, this file says where. The URL comes from the environment and has
 * no default — a database address that falls back to something is how a demo
 * ends up writing to the wrong place.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});

function env(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(
      `Variável de ambiente ${name} não definida. Veja apps/api/.env.example.`,
    );
  }
  return value;
}
