import type { PeriodSummary } from './types.js';

/**
 * The month the month's papers start on — the monthly closing and the food
 * basket: the one of the latest fortnight.
 *
 * Not the browser's today — the screen has no clock of its own, and the
 * fortnight being worked on is the month someone is about to ask about.
 * Empty when there is no fortnight yet, and the field waits for a choice.
 */
export function defaultMonth(periods: readonly PeriodSummary[]): string {
  const latest = periods
    .map((period) => period.start)
    .sort()
    .at(-1);
  return latest === undefined ? '' : latest.slice(0, 7);
}
