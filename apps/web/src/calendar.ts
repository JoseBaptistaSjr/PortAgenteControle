/**
 * A conta do calendário da agenda: pura, testada sem tela.
 *
 * A semana começa no domingo, como o calendário de parede brasileiro e como no
 * sistema original. O mês vem como `AAAA-MM`, e os dias como `AAAA-MM-DD` —
 * sem hora e sem fuso, como toda data de trabalho deste projeto.
 */

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function partsOf(month: string): { year: number; month: number } {
  const [year, number] = month.split('-').map(Number);
  return { year: year ?? 0, month: number ?? 1 };
}

const two = (value: number): string => String(value).padStart(2, '0');

/**
 * As semanas do mês, de domingo a sábado. Os dias de fora do mês são `null`:
 * a célula existe para a grade fechar, mas não é deste mês, e não se anota nela.
 */
export function weeksOf(
  month: string,
): readonly (readonly (string | null)[])[] {
  const { year, month: number } = partsOf(month);
  // Em UTC, para o dia da semana não depender do fuso de quem abre a tela.
  const first = new Date(Date.UTC(year, number - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate();

  const cells: (string | null)[] = [
    ...Array.from({ length: first }, () => null),
    ...Array.from(
      { length: days },
      (_, index) => `${year}-${two(number)}-${two(index + 1)}`,
    ),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (string | null)[][] = [];
  for (let at = 0; at < cells.length; at += 7) {
    weeks.push(cells.slice(at, at + 7));
  }
  return weeks;
}

/** O mês antes ou depois: `shiftMonth('2026-12', 1)` é `'2027-01'`. */
export function shiftMonth(month: string, delta: number): string {
  const { year, month: number } = partsOf(month);
  const index = year * 12 + (number - 1) + delta;
  return `${Math.floor(index / 12)}-${two((index % 12) + 1)}`;
}

/** `'2026-08'` é "Agosto de 2026". */
export function monthTitle(month: string): string {
  const { year, month: number } = partsOf(month);
  const name = MONTHS[number - 1] ?? '';
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${year}`;
}
