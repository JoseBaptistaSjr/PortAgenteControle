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
const DOCKERFILES = [root('apps/api/Dockerfile'), root('apps/web/Dockerfile')];

/** A imagem do Postgres de cada `image:` do arquivo. */
const postgresImages = (file: string): string[] =>
  activeLines(file)
    .map((line) => /^\s+image:\s+(postgres\S*)/.exec(line)?.[1])
    .filter((image): image is string => image !== undefined);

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

  it('põe teto no log de cada serviço', () => {
    // Sem teto, o log cresce sem fim — e carrega o nome de obra e de pessoa
    // que vai em cada endereço pedido.
    const active = activeLines(COMPOSE);
    expect(active).toContain("    max-size: '10m'");
    expect(active).toContain("    max-file: '3'");
    // Os serviços são as chaves logo abaixo de `services:`, até a próxima
    // chave de topo.
    const start = active.indexOf('services:');
    const end = active.findIndex((line, at) => at > start && /^\S/.test(line));
    const services = active
      .slice(start + 1, end === -1 ? undefined : end)
      .filter((line) => /^ {2}\w+:$/.test(line));
    expect(services.map((line) => line.trim())).toEqual([
      'db:',
      'api:',
      'web:',
    ]);
    const logged = active.filter((line) => line === '    logging: *logging');
    expect(logged).toHaveLength(services.length);
  });
});

describe('os contêineres, na instância real e na demonstração', () => {
  it('a demonstração também só publica na própria máquina', () => {
    // O dado é fictício, mas a API sem login e o banco com a senha à vista
    // ficariam abertos para a rede do escritório.
    const ports = publishedPorts(DEMO_COMPOSE);
    expect(ports.length).toBeGreaterThan(0);
    for (const port of ports) expect(port).toMatch(/^127\.0\.0\.1:/);
  });

  it('o Postgres é fixado por digest, e é o mesmo nos dois', () => {
    // Só a tag, e o banco trocaria de versão numa subida sem ninguém decidir.
    const images = [
      ...postgresImages(COMPOSE),
      ...postgresImages(DEMO_COMPOSE),
    ];
    expect(images).toHaveLength(2);
    for (const image of images) expect(image).toMatch(/@sha256:[0-9a-f]{64}$/);
    expect(new Set(images).size).toBe(1);
  });

  it('as imagens não rodam como root, desde a instalação', () => {
    for (const file of DOCKERFILES) {
      const active = activeLines(file);
      const user = active.indexOf('USER node');
      expect(user, file).toBeGreaterThan(-1);
      // Antes do `npm ci`: o que ele instala já nasce do usuário sem poder.
      expect(user, file).toBeLessThan(
        active.findIndex((line) => line.startsWith('RUN npm ci')),
      );
      for (const line of active.filter((each) => each.startsWith('COPY'))) {
        expect(line, file).toContain('--chown=node:node');
      }
    }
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
