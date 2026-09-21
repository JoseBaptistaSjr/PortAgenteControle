import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// The boundary from ADR 0001 lives here.
//
// The ADR calls it "verified, not agreed upon": a convention that relies on
// remembering lasts about three weeks. The rules below are the verification —
// packages/domain cannot reach a database, HTTP, the file system, the
// environment or the clock.
const domainBoundary = {
  files: ['packages/domain/**/*.ts'],
  rules: {
    '@typescript-eslint/no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: [
              'node:*',
              'fs',
              'fs/*',
              'path',
              'os',
              'process',
              'crypto',
              'child_process',
              'http',
              'https',
              'net',
              'dns',
              'worker_threads',
            ],
            message:
              'O domínio não faz IO nem lê o ambiente (ADR 0001). Receba o dado já carregado, por parâmetro.',
          },
          {
            group: [
              '@prisma/client',
              '.prisma/*',
              'prisma',
              'pg',
              'fastify',
              '@fastify/*',
            ],
            message:
              'O domínio não conhece banco nem HTTP (ADR 0001). Quem busca e grava é a API.',
          },
          {
            group: ['react', 'react-dom', 'vite', '**/apps/**'],
            message:
              'O domínio não importa nada de apps/ (ADR 0001). A dependência aponta para cá, nunca daqui para fora.',
          },
        ],
      },
    ],

    // A clock and a random draw are IO wearing the clothes of an expression:
    // whoever calls them gets a different answer on every run, and then a test
    // cannot pin what "today" is. CLAUDE.md section 6.
    'no-restricted-syntax': [
      'error',
      {
        selector: "NewExpression[callee.name='Date']",
        message:
          'O domínio não lê o relógio do sistema (CLAUDE.md seção 6). Receba a data por parâmetro, de um relógio injetável.',
      },
      {
        selector: "MemberExpression[object.name='Date'][property.name='now']",
        message:
          'O domínio não lê o relógio do sistema (CLAUDE.md seção 6). Receba a data por parâmetro, de um relógio injetável.',
      },
      {
        selector:
          "MemberExpression[object.name='Math'][property.name='random']",
        message:
          'O domínio é determinístico: mesma entrada, mesmo resultado. Sorteio entra por parâmetro, com semente fixa.',
      },
    ],
  },
};

/**
 * O identificador de um registro nasce num lugar só — `apps/api/src/new-id.ts`.
 *
 * Um id feito do relógio colide quando dois nascem no mesmo milissegundo, e foi
 * o que aconteceu com o adiantamento: ele usava `Date.now()` enquanto todos os
 * outros sorteavam. Espalhar o sorteio de novo é espalhar a chance de repetir
 * a divergência.
 */
const idsInOnePlace = {
  files: ['apps/api/src/**/*.ts'],
  ignores: ['apps/api/src/new-id.ts', 'apps/api/src/generated/**'],
  rules: {
    'no-restricted-syntax': [
      'error',
      {
        selector: "MemberExpression[object.name='Date'][property.name='now']",
        message:
          'Id não se faz do relógio: dois no mesmo milissegundo ficam iguais. Use newId() de apps/api/src/new-id.ts. Para a data de trabalho, use o relógio injetável.',
      },
      {
        selector: "CallExpression[callee.name='randomUUID']",
        message:
          'O identificador de um registro novo nasce em apps/api/src/new-id.ts, e só lá.',
      },
    ],
  },
};

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      // Código gerado pelo Prisma: não se revisa nem se formata o que sai de
      // uma ferramenta.
      'apps/api/src/generated/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  domainBoundary,
  idsInOnePlace,
);
