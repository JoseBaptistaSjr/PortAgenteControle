/**
 * The measuring a page needs, kept apart from the drawing.
 *
 * Pure, so the hard part — deciding where a line breaks — is tested without
 * producing a file and opening it.
 */
export interface TextWidth {
  (text: string): number;
}

/**
 * Breaks a paragraph into lines that fit the width.
 *
 * A word longer than the whole line is left on a line of its own rather than
 * cut: a receipt with a chopped word looks forged, and nothing in this domain
 * produces a word that long anyway.
 */
export function wrap(
  text: string,
  maxWidth: number,
  widthOf: TextWidth,
): readonly string[] {
  const words = text.split(/\s+/).filter((word) => word !== '');
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current === '' ? word : `${current} ${word}`;
    if (current !== '' && widthOf(candidate) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  lines.push(current);

  return lines;
}

/**
 * WinAnsi is what the standard PDF fonts speak, and it covers Portuguese.
 *
 * What it does not cover is the odd character that sneaks in from a screen —
 * a typographic dash, a non-breaking space. Replacing them is better than the
 * alternative, which is the whole file failing to be written.
 */
export function toWinAnsi(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/−/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/[…]/g, '...');
}
