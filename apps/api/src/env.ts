/**
 * Everything the process needs from outside itself, read in one place.
 *
 * The domain cannot read the environment — the lint forbids it — so this is
 * the only door, and it is here at the border on purpose.
 */
export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(
      `Variável de ambiente ${name} não definida. Copie apps/api/.env.example para apps/api/.env.`,
    );
  }
  return value;
}

export function databaseUrl(): string {
  return requiredEnv('DATABASE_URL');
}
