import { afterEach, describe, expect, it } from 'vitest';
import { refuseToWipeWhatItDidNotWrite } from '../seed/run.js';

/** O mínimo de que a guarda precisa: quantas obras há no banco. */
const withSites = (count: number) => ({
  site: { count: async (): Promise<number> => Promise.resolve(count) },
});

afterEach(() => {
  delete process.env['SEED_APAGA_TUDO'];
});

describe('a guarda do seed', () => {
  it('deixa passar um banco vazio, sem cerimônia nenhuma', async () => {
    // É o caso do `docker compose up` num clone novo e o do CI. Pedir
    // autorização aqui quebraria o "um comando, sem passo manual" do ADR 0001.
    await expect(
      refuseToWipeWhatItDidNotWrite(withSites(0)),
    ).resolves.toBeUndefined();
  });

  it('recusa apagar um banco que já tem obras', async () => {
    // O seed apaga sete tabelas antes de escrever. Num banco com dado, isso
    // custa tudo — e este arquivo não tem como saber de quem é o dado.
    await expect(refuseToWipeWhatItDidNotWrite(withSites(3))).rejects.toThrow(
      /já tem 3 obra\(s\)/,
    );
  });

  it('diz o comando exato que autoriza, porque recusa sem saída é beco', async () => {
    await expect(refuseToWipeWhatItDidNotWrite(withSites(1))).rejects.toThrow(
      /SEED_APAGA_TUDO="sim, eu sei"/,
    );
  });

  it('passa quando alguém autorizou de propósito', async () => {
    process.env['SEED_APAGA_TUDO'] = 'sim, eu sei';
    await expect(
      refuseToWipeWhatItDidNotWrite(withSites(3)),
    ).resolves.toBeUndefined();
  });

  it('não aceita uma autorização pela metade', async () => {
    // A palavra é longa de propósito: ela não deve caber num reflexo.
    process.env['SEED_APAGA_TUDO'] = 'sim';
    await expect(refuseToWipeWhatItDidNotWrite(withSites(3))).rejects.toThrow(
      /apaga tudo antes de escrever/,
    );
  });
});
