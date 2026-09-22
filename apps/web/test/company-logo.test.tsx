// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { CompanyScreen } from '../src/components/CompanyScreen.js';
import { shrinkLogo } from '../src/logo.js';

/**
 * A tela da empresa com o logo escolhido.
 *
 * O redimensionar de verdade usa `canvas`, que o happy-dom não desenha: aqui
 * ele é substituído, e o que se confere é o que a tela faz com o resultado —
 * avisar, e mandar a imagem reduzida, e não a original.
 */
vi.mock('../src/logo.js', () => ({ shrinkLogo: vi.fn() }));

const sent: unknown[] = [];

const stub = (): void => {
  sent.length = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      if ((init?.method ?? 'GET') !== 'GET') {
        if (typeof init?.body !== 'string') throw new Error('corpo não é JSON');
        sent.push(JSON.parse(init.body));
        return new Response(JSON.stringify({ ok: true }));
      }
      return new Response(
        JSON.stringify({
          configured: true,
          name: 'Construtora Exemplo Ltda',
          city: 'Cidade Inventada',
          hasLogo: false,
        }),
      );
    }),
  );
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(shrinkLogo).mockReset();
});

const choose = async (): Promise<void> => {
  await screen.findByText('Empresa que emite o recibo');
  const input = screen.getByLabelText('Logo');
  fireEvent.change(input, {
    target: { files: [new File(['x'], 'logo.png', { type: 'image/png' })] },
  });
};

describe('o logo escolhido na tela', () => {
  it('sobe reduzido, e a tela diz de quanto para quanto', async () => {
    stub();
    vi.mocked(shrinkLogo).mockResolvedValue({
      dataUrl: 'data:image/png;base64,UkVEVVpJRE8=',
      original: { width: 2400, height: 800 },
      reducedTo: { width: 900, height: 300 },
    });
    render(<CompanyScreen onError={() => undefined} />);
    await choose();

    expect(
      await screen.findByText(
        /tinha 2400 × 800 pixels e foi reduzida para 900 × 300/,
      ),
    ).toBeDefined();
    fireEvent.click(screen.getByText('Salvar empresa'));
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]).toMatchObject({
      logo: 'data:image/png;base64,UkVEVVpJRE8=',
    });
  });

  it('o logo que já cabe sobe sem aviso nenhum', async () => {
    stub();
    vi.mocked(shrinkLogo).mockResolvedValue({
      dataUrl: 'data:image/png;base64,T1JJR0lOQUw=',
      original: { width: 600, height: 150 },
      reducedTo: undefined,
    });
    render(<CompanyScreen onError={() => undefined} />);
    await choose();

    await waitFor(() => {
      expect(vi.mocked(shrinkLogo)).toHaveBeenCalled();
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('a imagem que não se lê vira a frase de erro, e nada sobe', async () => {
    stub();
    vi.mocked(shrinkLogo).mockRejectedValue(
      new Error(
        'Não foi possível ler esta imagem. Escolha um arquivo PNG ou JPEG.',
      ),
    );
    const onError = vi.fn();
    render(<CompanyScreen onError={onError} />);
    await choose();

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(
        'Não foi possível ler esta imagem. Escolha um arquivo PNG ou JPEG.',
      );
    });
    expect(sent).toHaveLength(0);
  });
});
