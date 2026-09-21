import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * O contraste de cada texto da tela contra cada fundo que ela pinta — lido
 * da própria folha de estilo, para a conta não ficar para trás quando uma cor
 * mudar.
 *
 * A grade é lida de relance, numa obra, às vezes com o sol na tela. O cinza de
 * "pendente" — usado em legenda, em contagem, no dia de afastamento — media
 * menos de 3:1 contra o papel, e a regra (WCAG AA, texto comum) pede 4,5:1.
 *
 * A conta é de todo texto contra todo fundo, e não par a par: é mais severa do
 * que precisa, e por isso não depende de alguém saber qual texto cai em qual
 * célula.
 */
const css = readFileSync(new URL('../src/estilo.css', import.meta.url), 'utf8');

type Rgb = readonly [number, number, number];

const variables = new Map(
  [...css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,6})\s*;/gi)].map(
    ([, name, value]) => [name ?? '', value ?? ''] as const,
  ),
);

function hex(value: string): Rgb {
  const digits = value.replace('#', '');
  const full =
    digits.length === 3
      ? [...digits].map((each) => each + each).join('')
      : digits;
  return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as [
    number,
    number,
    number,
  ];
}

function colorOf(value: string): Rgb | undefined {
  const variable = /^var\(--([\w-]+)\)$/.exec(value.trim());
  if (variable !== null) {
    const found = variables.get(variable[1] ?? '');
    return found === undefined ? undefined : hex(found);
  }
  return /^#[0-9a-f]{3,6}$/i.test(value.trim()) ? hex(value.trim()) : undefined;
}

const PAPER = colorOf('var(--papel)');

/** `color-mix(in srgb, X N%, transparent)` pintado sobre o papel. */
function overPaper(color: Rgb, share: number): Rgb {
  const paper = PAPER ?? [255, 255, 255];
  return color.map((channel, at) =>
    Math.round(channel * share + (paper[at] ?? 255) * (1 - share)),
  ) as unknown as Rgb;
}

function luminance([r, g, b]: Rgb): number {
  const linear = (channel: number): number => {
    const v = channel / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

const name = ([r, g, b]: Rgb): string =>
  '#' + [r, g, b].map((each) => each.toString(16).padStart(2, '0')).join('');

/** Toda cor de texto declarada: `color: var(--x)` ou `color: #hex`. */
const texts = [
  ...new Set(
    [...css.matchAll(/(?:^|[\s;{])color:\s*([^;]+);/g)].map(
      ([, value]) => value?.trim() ?? '',
    ),
  ),
]
  .map((value) => ({ value, rgb: colorOf(value) }))
  .filter(
    (each): each is { value: string; rgb: Rgb } => each.rgb !== undefined,
  );

/** Todo fundo pintado: cor sólida, a listra do dia pendente e as misturas. */
const backgrounds = [
  { value: 'var(--papel)', rgb: PAPER },
  ...[...css.matchAll(/background:\s*(#[0-9a-f]{3,6})\s*;/gi)].map(
    ([, value]) => ({ value: value ?? '', rgb: colorOf(value ?? '') }),
  ),
  ...[...css.matchAll(/(#[0-9a-f]{3,6})\s+\d+px\s*\)?\s*[,;)]/gi)].map(
    ([, value]) => ({ value: `listra ${value}`, rgb: colorOf(value ?? '') }),
  ),
  ...[
    ...css.matchAll(
      /color-mix\(in srgb,\s*(var\(--[\w-]+\))\s+(\d+)%,\s*transparent\)/g,
    ),
  ].map(([, value, share]) => {
    const rgb = colorOf(value ?? '');
    return {
      value: `${value} ${share}% sobre o papel`,
      rgb: rgb === undefined ? undefined : overPaper(rgb, Number(share) / 100),
    };
  }),
].filter((each): each is { value: string; rgb: Rgb } => each.rgb !== undefined);

describe('o contraste da tela', () => {
  it('lê o que precisa da folha de estilo', () => {
    // Sem isto, uma mudança no formato do CSS esvaziaria as listas e o teste
    // abaixo passaria sem conferir nada.
    expect(PAPER).toBeDefined();
    expect(texts.length).toBeGreaterThanOrEqual(6);
    expect(backgrounds.length).toBeGreaterThanOrEqual(6);
  });

  it('todo texto passa de 4,5:1 contra todo fundo (WCAG AA)', () => {
    const failing = texts.flatMap((text) =>
      backgrounds
        .map((background) => ({
          par: `${text.value} (${name(text.rgb)}) sobre ${background.value} (${name(background.rgb)})`,
          razao: Math.round(contrast(text.rgb, background.rgb) * 100) / 100,
        }))
        .filter((each) => each.razao < 4.5),
    );
    expect(failing).toEqual([]);
  });
});
