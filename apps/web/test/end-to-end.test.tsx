// @vitest-environment happy-dom
import { spawn, spawnSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { request } from 'node:http';
import { createServer as createPortProbe } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createServer } from 'vite';
import type { ViteDevServer } from 'vite';
import { App } from '../src/App.js';

/**
 * A tela e a API juntas, de ponta a ponta: o clique na tela, o pedido que
 * `api.ts` monta, o servidor do Vite com o `vite.config.ts` de verdade e o
 * proxy dele, o processo da API, e o Postgres.
 *
 * Existe por causa de duas entradas de `docs/retrabalhos.md`. Nas duas, o
 * defeito morava numa camada que nenhum teste atravessava: o cabeçalho que a
 * tela mandava sem corpo (#67), e o CORS que o servidor da tela respondia no
 * lugar da API (#81). Os testes de tela falam com uma API de mentira; os da
 * API, com a API sem a tela no meio.
 *
 * O banco é **próprio**, criado e apagado aqui, a partir das migrações e do
 * seed: o teste da API roda em paralelo no mesmo Postgres, e um não pode ver o
 * que o outro escreve. Sem `DATABASE_URL`, pula — como o teste da API.
 *
 * O que fica de fora: o navegador de verdade. A tela roda no happy-dom, e não
 * num Chrome; o que muda o pedido — o `fetch`, os cabeçalhos, o proxy — é de
 * verdade, mas desenho e CSS não são conferidos aqui.
 */
const base = process.env['DATABASE_URL'];
const withDatabase = describe.skipIf(base === undefined || base === '');

// Pelo caminho, e não por `new URL(...)`: no happy-dom, o `URL` global é o
// dele, e o Node não o aceita.
const HERE = dirname(fileURLToPath(import.meta.url));
const API_DIR = resolve(HERE, '../../api');
const WEB_DIR = resolve(HERE, '..');

/** Uma porta livre, perguntando ao sistema. */
const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createPortProbe();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });

/** Um comando da API, até o fim; falhar aqui é falhar o teste, com a saída. */
const run = (
  args: readonly string[],
  env: Record<string, string>,
  input?: string,
): void => {
  const result = spawnSync('npx', [...args], {
    cwd: API_DIR,
    env: { ...process.env, ...env },
    input,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(
      `npx ${args.join(' ')} falhou:\n${result.stdout}\n${result.stderr}`,
    );
  }
};

/** Uma requisição crua, fora do happy-dom: nada de CORS de navegador aqui. */
const raw = (
  url: string,
  method: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; headers: Record<string, unknown> }> =>
  new Promise((resolve, reject) => {
    const req = request(url, { method, headers }, (response) => {
      response.resume();
      response.on('end', () =>
        resolve({
          status: response.statusCode ?? 0,
          headers: response.headers,
        }),
      );
    });
    req.on('error', reject);
    req.end();
  });

withDatabase(
  'a tela e a API juntas, contra um banco de verdade',
  { timeout: 30_000 },
  () => {
    const name = `portagente_ponta_${Math.random().toString(36).slice(2, 10)}`;
    // O mesmo servidor, outro banco: só o nome no fim do endereço muda.
    const database = (base ?? '').replace(/\/[^/?]+(\?|$)/, `/${name}$1`);

    let api: ChildProcess | undefined;
    let web: ViteDevServer | undefined;
    let origin = '';

    beforeAll(async () => {
      run(
        ['prisma', 'db', 'execute', '--stdin'],
        { DATABASE_URL: base ?? '' },
        `CREATE DATABASE "${name}";`,
      );
      run(['prisma', 'migrate', 'deploy'], { DATABASE_URL: database });
      run(['tsx', 'seed/run.ts'], { DATABASE_URL: database });

      const apiPort = await freePort();
      api = spawn('npx', ['tsx', 'src/main.ts'], {
        cwd: API_DIR,
        env: {
          ...process.env,
          DATABASE_URL: database,
          PORT: String(apiPort),
          HOST: '127.0.0.1',
          DEMO_TODAY: '2026-08-26',
        },
        stdio: 'ignore',
      });
      const health = `http://127.0.0.1:${apiPort}/saude`;
      await waitFor(
        async () => {
          expect((await raw(health, 'GET')).status).toBe(200);
        },
        { timeout: 60_000, interval: 250 },
      );

      // O servidor da tela com a configuração de verdade — proxy e CORS
      // incluídos —, apontando para a API acima.
      process.env['API_URL'] = `http://127.0.0.1:${apiPort}`;
      const webPort = await freePort();
      web = await createServer({
        root: WEB_DIR,
        configFile: resolve(WEB_DIR, 'vite.config.ts'),
        server: { port: webPort, strictPort: true, host: '127.0.0.1' },
        logLevel: 'silent',
        clearScreen: false,
      });
      await web.listen();
      origin = `http://127.0.0.1:${webPort}`;
    }, 180_000);

    afterEach(() => {
      cleanup();
    });

    afterAll(async () => {
      await web?.close();
      api?.kill();
      run(
        ['prisma', 'db', 'execute', '--stdin'],
        { DATABASE_URL: base ?? '' },
        `DROP DATABASE IF EXISTS "${name}" WITH (FORCE);`,
      );
    }, 60_000);

    /** A tela, aberta num endereço do servidor da tela — como no navegador. */
    const open = (hash: string): void => {
      (
        window as unknown as { happyDOM: { setURL(url: string): void } }
      ).happyDOM.setURL(`${origin}/${hash}`);
      render(<App />);
    };

    it('o menu do dia grava de verdade, e a letra P desfaz', async () => {
      open('#/periodo/quinzena-2/obra/obra-1');

      // Um lançamento com corpo, escolhido no menu: POST em JSON, pelo proxy,
      // até o banco — e a grade só muda porque releu da API o que ficou.
      fireEvent.click(
        await screen.findByLabelText('Alfa Fulano, 17/08/2026 — Trabalhou'),
      );
      const menu = await screen.findByRole('menu');
      fireEvent.click(
        within(menu).getByRole('menuitemradio', { name: 'Falta' }),
      );
      // "Falta (zera a gratificação da quinzena)": o rótulo diz o efeito.
      const falta = await screen.findByLabelText(
        /^Alfa Fulano, 17\/08\/2026 — Falta/,
        {},
        { timeout: 10_000 },
      );

      // Voltar a presente é apagar o lançamento: o pedido sem corpo, que foi o
      // que parou todos os botões no primeiro dia de uso real (#67). O rótulo
      // muda antes de a grade terminar de recarregar, e até lá o dia recusa
      // lançamento; quem usa espera a grade voltar, e o teste também.
      await waitFor(() => {
        expect(falta.getAttribute('aria-disabled')).toBe('false');
      });
      fireEvent.keyDown(falta, { key: 'p' });
      expect(
        await screen.findByLabelText(
          'Alfa Fulano, 17/08/2026 — Trabalhou',
          {},
          { timeout: 10_000 },
        ),
      ).toBeDefined();
    });

    it('o botão Abrir abre a quinzena, com o pedido sem corpo de verdade', async () => {
      // Uma quinzena nova, criada pela mesma porta que a tela usa.
      const created = await fetch(`${origin}/api/periodos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ start: '2026-09-01', end: '2026-09-15' }),
      });
      expect(created.status).toBe(201);

      open('#/');
      const [abrir] = await screen.findAllByRole('button', { name: 'Abrir' });
      if (abrir === undefined) throw new Error('sem botão Abrir na tela');
      fireEvent.click(abrir);

      await waitFor(
        async () => {
          const periods = (await (
            await fetch(`${origin}/api/periodos`)
          ).json()) as ReadonlyArray<{ id: string; status: string }>;
          expect(
            periods.find(
              (each) => each.id === 'fechamento-2026-09-01-2026-09-15',
            )?.status,
          ).toBe('OPEN');
        },
        { timeout: 10_000 },
      );
      // E nenhuma mensagem de erro apareceu no caminho.
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('o servidor da tela não autoriza outra origem, nem da própria máquina', async () => {
      const answer = await raw(`${origin}/api/obras`, 'OPTIONS', {
        Origin: 'http://localhost:8080',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      });
      expect(answer.headers['access-control-allow-origin']).toBeUndefined();
    });
  },
);
