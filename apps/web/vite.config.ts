import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * A web e a API respondem na mesma origem, por proxy.
 *
 * Não é conveniência de desenvolvimento: sem isso o navegador exigiria CORS, e
 * CORS é configuração de segurança que existiria só para contornar um problema
 * que este projeto não precisa ter. Uma origem, nenhum cabeçalho a explicar.
 *
 * Por isso `cors: false`, e não o padrão. O Vite, por conta própria, autoriza
 * **qualquer página servida de `localhost` ou `127.0.0.1`, em qualquer porta**
 * — e uma página dessas, aberta no mesmo navegador, leria tudo e escreveria
 * em JSON na instância. É a porta que o ADR 0024 fecha para o resto da
 * internet; aqui ela se fecha para a própria máquina.
 */
const api = {
  target: process.env['API_URL'] ?? 'http://localhost:3000',
  changeOrigin: true,
  rewrite: (path: string) => path.replace(/^\/api/, ''),
};

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, cors: false, proxy: { '/api': api } },
  preview: { port: 5173, host: true, cors: false, proxy: { '/api': api } },
});
