import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * A web e a API respondem na mesma origem, por proxy.
 *
 * Não é conveniência de desenvolvimento: sem isso o navegador exigiria CORS, e
 * CORS é configuração de segurança que existiria só para contornar um problema
 * que este projeto não precisa ter. Uma origem, nenhum cabeçalho a explicar.
 */
const api = {
  target: process.env['API_URL'] ?? 'http://localhost:3000',
  changeOrigin: true,
  rewrite: (path: string) => path.replace(/^\/api/, ''),
};

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': api } },
  preview: { port: 5173, host: true, proxy: { '/api': api } },
});
