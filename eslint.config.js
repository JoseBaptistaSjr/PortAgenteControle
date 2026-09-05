import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// A fronteira do ADR 0001 mora aqui.
//
// O ADR diz que ela é "verificada, não combinada": convenção que depende de
// alguém lembrar dura até a terceira semana. As regras abaixo são a
// verificação — packages/domain não alcança banco, HTTP, sistema de arquivos,
// ambiente nem relógio.
const fronteiraDoDominio = {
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

    // Relógio e sorteio são IO disfarçados de expressão: quem os chama devolve
    // resposta diferente a cada execução, e aí o teste não consegue fixar
    // "hoje". CLAUDE.md seção 6.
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

export default tseslint.config(
  { ignores: ['**/dist/**', '**/coverage/**', '**/node_modules/**'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  fronteiraDoDominio,
);
