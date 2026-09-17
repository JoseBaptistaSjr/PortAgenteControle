import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * A configuração da instância real, afirmada pelo que está escrito nela.
 *
 * Nada aqui sobe Docker: o teste lê os arquivos e roda só a parte do script de
 * partida que recusa antes de tocar em qualquer coisa. Que o YAML é válido para
 * o Compose, quem confere é o CI.
 */
const root = (path: string): string =>
  fileURLToPath(new URL(`../../../${path}`, import.meta.url));

const COMPOSE = root('docker-compose.production.yml');
const DEMO_COMPOSE = root('docker-compose.yml');
const ENTRYPOINT = root('apps/api/docker-entrypoint.production.sh');

/** As linhas que fazem alguma coisa. Comentário pode citar o que é proibido. */
const activeLines = (file: string): string[] =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.trim().startsWith('#'));

/** Cada item das listas `ports:` do arquivo. */
const publishedPorts = (file: string): string[] => {
  const ports: string[] = [];
  let inPorts = false;
  for (const line of activeLines(file)) {
    const item = /^\s+-\s+['"]?([^'"]+)['"]?\s*$/.exec(line);
    if (line.trim() === 'ports:') inPorts = true;
    else if (inPorts && item?.[1] !== undefined) ports.push(item[1]);
    else inPorts = false;
  }
  return ports;
};

const runEntrypoint = (env: Record<string, string>) =>
  spawnSync('sh', [ENTRYPOINT], {
    env: { PATH: process.env['PATH'] ?? '', ...env },
    encoding: 'utf8',
  });

describe('a configuração da instância real', () => {
  it('não autoriza o seed a apagar, nem fixa o "hoje"', () => {
    const active = activeLines(COMPOSE).join('\n');
    expect(active).not.toContain('SEED_APAGA_TUDO');
    expect(active).not.toContain('DEMO_TODAY');
  });

  it('parte por um script que não tem a linha do seed', () => {
    expect(activeLines(COMPOSE).join('\n')).toContain(
      'apps/api/docker-entrypoint.production.sh',
    );
    // SEED_APAGA_TUDO aparece, mas para ser recusada; o que não pode aparecer é
    // o comando que semeia.
    expect(activeLines(ENTRYPOINT).join('\n')).not.toMatch(
      /db:seed|run seed|seed\/run/,
    );
  });

  it('não divide nome de projeto nem volume com a demonstração', () => {
    // Com o mesmo nome, as duas usariam o mesmo volume, e o `up` da
    // demonstração semearia por cima do banco real — autorizado por escrito.
    const name = activeLines(COMPOSE).find((line) => line.startsWith('name:'));
    expect(name).toBe('name: portagentecontrole-production');
    expect(activeLines(DEMO_COMPOSE).join('\n')).not.toContain(
      'portagentecontrole-production',
    );
    expect(activeLines(COMPOSE).join('\n')).not.toContain('postgres-data');
  });

  it('publica só a tela, e só em 127.0.0.1', () => {
    // O Postgres e a API não aparecem: são alcançados pela rede do Compose.
    expect(publishedPorts(COMPOSE)).toEqual(['127.0.0.1:4173:5173']);
  });

  it('exige a senha do .env, sem valor de reserva', () => {
    const active = activeLines(COMPOSE).join('\n');
    expect(active).toContain('POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?');
    expect(active).toContain('postgresql://portagente:${POSTGRES_PASSWORD:?');
  });

  it('fixa o fuso, porque o container roda em UTC', () => {
    expect(activeLines(COMPOSE)).toContain('      TZ: America/Sao_Paulo');
  });
});

describe('a partida da instância real', () => {
  const tz = { TZ: 'America/Sao_Paulo' };

  it('recusa subir com o "hoje" da demonstração', () => {
    const run = runEntrypoint({ ...tz, DEMO_TODAY: '2026-08-26' });
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/DEMO_TODAY está definida/);
  });

  it('recusa subir com a autorização para apagar o banco', () => {
    const run = runEntrypoint({ ...tz, SEED_APAGA_TUDO: 'sim, eu sei' });
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/SEED_APAGA_TUDO está definida/);
  });

  it('recusa subir sem fuso', () => {
    const run = runEntrypoint({});
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/TZ não está definida/);
  });
});
