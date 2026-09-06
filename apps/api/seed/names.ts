/**
 * Invented names, and invented on purpose.
 *
 * Nothing here may look like a real person or a real address — a name that
 * looks real is wrong even when it was made up. See docs/dados-ficticios.md.
 * The streets do not exist and the people are called what a Brazilian calls a
 * placeholder.
 */
export const SITE_NAMES = [
  'Obra Rua Inventada',
  'Obra Travessa Fictícia',
  'Obra Avenida do Exemplo',
] as const;

const GIVEN_NAMES = [
  'Alfa',
  'Bravo',
  'Charlie',
  'Delta',
  'Eco',
  'Foxtrote',
  'Golfe',
  'Hotel',
  'Índia',
  'Julieta',
  'Quilo',
  'Lima',
  'Mique',
  'Novembro',
  'Oscar',
  'Papa',
  'Quebec',
  'Romeu',
  'Serra',
  'Tango',
] as const;

const SURNAMES = ['Fulano', 'Beltrano', 'Sicrano'] as const;

/** `Alfa Fulano`, `Bravo Beltrano`, and so on — twenty of them. */
export function workerNames(): readonly string[] {
  return GIVEN_NAMES.map(
    (given, index) => `${given} ${SURNAMES[index % SURNAMES.length] ?? ''}`,
  );
}
