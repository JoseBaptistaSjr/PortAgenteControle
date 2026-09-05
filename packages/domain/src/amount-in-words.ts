import { DomainError } from './errors.js';
import type { Cents } from './money.js';

/**
 * The amount written out in Brazilian Portuguese.
 *
 * On a receipt the written amount is what prevails: when it is typed by hand
 * beside the figure, sooner or later the two disagree — and it is the figure
 * that is right while the words are what count. Deriving the words from the
 * figure removes that whole class of error by construction, which is the best
 * piece of automation this domain has to offer.
 */

const UNITS = [
  'zero',
  'um',
  'dois',
  'três',
  'quatro',
  'cinco',
  'seis',
  'sete',
  'oito',
  'nove',
  'dez',
  'onze',
  'doze',
  'treze',
  'catorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove',
] as const;

const TENS = [
  '',
  '',
  'vinte',
  'trinta',
  'quarenta',
  'cinquenta',
  'sessenta',
  'setenta',
  'oitenta',
  'noventa',
] as const;

const HUNDREDS = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos',
] as const;

/** Names of each group of three digits, singular and plural. `mil` has no
 * plural of its own — two thousand is `dois mil`, never `dois mis`. */
const SCALES = [
  { singular: '', plural: '' },
  { singular: 'mil', plural: 'mil' },
  { singular: 'milhão', plural: 'milhões' },
  { singular: 'bilhão', plural: 'bilhões' },
  { singular: 'trilhão', plural: 'trilhões' },
] as const;

const GROUP_SIZE = 1000;
const MILLION = 1_000_000;

/** Writes a whole number out in words. */
export function spell(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new DomainError(
      `Por extenso só existe para inteiro não negativo; recebido ${value}.`,
    );
  }
  if (value === 0) return UNITS[0];

  const groups = splitIntoGroups(value);
  if (groups.length > SCALES.length) {
    throw new DomainError(
      `Número grande demais para escrever por extenso: ${value}.`,
    );
  }

  const written: string[] = [];
  groups.forEach((group, index) => {
    if (group === 0) return;
    const scale = SCALES[groups.length - 1 - index];
    /* c8 ignore next -- guarded by the length check above */
    if (scale === undefined) return;
    written.push(withScale(group, scale));
  });

  return join(written, groups[groups.length - 1] ?? 0);
}

/**
 * Writes the amount out as a receipt says it: `cento e trinta e sete reais e
 * cinquenta e cinco centavos`.
 */
export function spellAmount(value: Cents): string {
  if (value < 0) {
    throw new DomainError(
      'Valor por extenso não existe para quantia negativa: um recibo não é assinado por dívida.',
    );
  }

  const units = Math.trunc(value / 100);
  const hundredths = value % 100;

  const parts: string[] = [];
  if (units > 0) parts.push(`${spell(units)} ${currency(units)}`);
  if (hundredths > 0) {
    parts.push(
      `${spell(hundredths)} ${hundredths === 1 ? 'centavo' : 'centavos'}`,
    );
  }
  if (parts.length === 0) return 'zero reais';

  return parts.join(' e ');
}

/** A round million or more takes `de`: `um milhão de reais`, but `um milhão e
 * quinhentos mil reais`. */
function currency(units: number): string {
  if (units === 1) return 'real';
  if (units >= MILLION && units % MILLION === 0) return 'de reais';
  return 'reais';
}

function splitIntoGroups(value: number): number[] {
  const groups: number[] = [];
  let rest = value;
  while (rest > 0) {
    groups.unshift(rest % GROUP_SIZE);
    rest = Math.trunc(rest / GROUP_SIZE);
  }
  return groups;
}

function withScale(
  group: number,
  scale: { readonly singular: string; readonly plural: string },
): string {
  if (scale.singular === '') return spellGroup(group);
  // "mil" alone, never "um mil".
  if (group === 1) {
    return scale.singular === 'mil' ? 'mil' : `um ${scale.singular}`;
  }
  return `${spellGroup(group)} ${scale.plural}`;
}

/**
 * Joins the groups, deciding where the last `e` goes.
 *
 * It goes before the final group when that group is smaller than a hundred or
 * is a round hundred — `mil e duzentos`, `mil e dez` — and nowhere when it is
 * not: `mil duzentos e trinta e quatro`.
 */
function join(written: readonly string[], lastGroup: number): string {
  if (written.length === 1) return written[0] ?? '';
  const head = written.slice(0, -1);
  const last = written[written.length - 1] ?? '';
  const connector = lastGroup < 100 || lastGroup % 100 === 0 ? ' e ' : ' ';
  return head.join(' ') + connector + last;
}

function spellGroup(group: number): string {
  if (group === 100) return 'cem';

  const hundreds = Math.trunc(group / 100);
  const rest = group % 100;
  const parts: string[] = [];

  if (hundreds > 0) parts.push(HUNDREDS[hundreds] ?? '');
  if (rest > 0) parts.push(spellBelowHundred(rest));

  return parts.join(' e ');
}

function spellBelowHundred(value: number): string {
  if (value < 20) return UNITS[value] ?? '';

  const tens = Math.trunc(value / 10);
  const unit = value % 10;
  const tensWord = TENS[tens] ?? '';

  return unit === 0 ? tensWord : `${tensWord} e ${UNITS[unit] ?? ''}`;
}
