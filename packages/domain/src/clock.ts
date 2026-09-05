import type { WorkDate } from './work-date.js';

/**
 * The one source of "today" the domain is allowed to have.
 *
 * There is no system clock in this package, and the lint forbids one: a rule
 * that reads `new Date()` answers differently on every run, so a test can never
 * pin what day it is. The real clock is built at the border — the API knows the
 * timezone the site works in, and the domain only receives the answer.
 */
export interface Clock {
  today(): WorkDate;
}

/** A clock stopped on one day, which is what a test wants. */
export function fixedClock(day: WorkDate): Clock {
  return {
    today: () => day,
  };
}
