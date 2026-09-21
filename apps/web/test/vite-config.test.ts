import { describe, expect, it } from 'vitest';
import config from '../vite.config.js';

/**
 * O servidor da tela não autoriza nenhuma outra origem.
 *
 * O padrão do Vite autoriza qualquer página de `localhost` ou `127.0.0.1`, em
 * qualquer porta. Uma dessas, aberta no mesmo navegador, lia os dados da
 * instância e escrevia nela — mesmo em JSON, que é o que a API exige de toda
 * escrita (ADR 0024). A tela não precisa de CORS: fala com a API pela mesma
 * origem, por proxy.
 *
 * Os dois servidores contam: `server` é o da demonstração, `preview` é o da
 * instância real.
 */
describe('o servidor da tela', () => {
  it('não responde CORS, nem na demonstração nem na instância real', () => {
    expect(config.server?.cors).toBe(false);
    expect(config.preview?.cors).toBe(false);
  });
});
