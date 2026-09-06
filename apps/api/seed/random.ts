/**
 * A small deterministic generator, so the same command always builds the same
 * database.
 *
 * Written out instead of pulled in: it is nine lines, and a dependency for
 * nine lines is what section 7 says to avoid. `Math.random` would do the job
 * once and a different job tomorrow, which is exactly what a demo cannot have
 * — a test that says someone has 9,5 wages in the period has to keep being
 * true.
 */
export interface Random {
  /** A whole number from `min` to `max`, both included. */
  between(min: number, max: number): number;
  /** True with the given chance, from 0 to 1. */
  chance(probability: number): boolean;
  pick<T>(values: readonly T[]): T;
}

export function random(seed: number): Random {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };

  return {
    between: (min, max) => min + Math.floor(next() * (max - min + 1)),
    chance: (probability) => next() < probability,
    pick: (values) => {
      const chosen = values[Math.floor(next() * values.length)];
      if (chosen === undefined) {
        throw new Error('Lista vazia não tem de onde sortear.');
      }
      return chosen;
    },
  };
}
