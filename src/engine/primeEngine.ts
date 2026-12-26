import { clampLevel, pick, randInt, type Rng } from './rng';

export const PRIME_FACTORS = [2, 3, 5, 7, 11, 13] as const;
export type PrimeFactor = (typeof PRIME_FACTORS)[number];

export interface PrimePuzzle {
  value: number;
  factors: PrimeFactor[];
  allowedPrimes: PrimeFactor[];
  level: number;
}

export function generatePrimePuzzle(
  rawLevel: number,
  rng: Rng = Math.random
): PrimePuzzle {
  const level = clampLevel(rawLevel);
  let pool: PrimeFactor[];
  let minFactors: number;
  let maxFactors: number;

  if (level <= 10) {
    pool = [2, 3, 5, 7];
    minFactors = 2;
    maxFactors = 3;
  } else if (level <= 22) {
    pool = [2, 3, 5, 7, 11];
    minFactors = 2;
    maxFactors = 4;
  } else if (level <= 32) {
    pool = [2, 3, 5, 7, 11, 13];
    minFactors = 3;
    maxFactors = 5;
  } else {
    pool = [2, 3, 5, 7, 11, 13];
    minFactors = 4;
    maxFactors = 6;
  }

  const count = randInt(minFactors, maxFactors, rng);
  const factors: PrimeFactor[] = [];
  let value = 1;
  const maxValue = level <= 10 ? 180 : level <= 22 ? 900 : level <= 32 ? 4500 : 18000;

  for (let i = 0; i < count; i++) {
    let candidate = pick(pool, rng);
    // Keep numbers comfortable to factor mentally
    if (value * candidate > maxValue && factors.length >= 2) {
      candidate = value * 2 <= maxValue ? 2 : 0 as PrimeFactor;
      if (!candidate) break;
    }
    factors.push(candidate);
    value *= candidate;
  }

  if (factors.length < 2) {
    const fallback = pick([2, 3, 5] as const, rng);
    factors.push(fallback);
    value *= fallback;
  }

  factors.sort((a, b) => a - b);

  return {
    value,
    factors,
    allowedPrimes: [...PRIME_FACTORS],
    level,
  };
}

export function tryDivideByPrime(
  current: number,
  prime: PrimeFactor
): { ok: boolean; next: number } {
  if (current <= 1 || prime <= 1 || current % prime !== 0) {
    return { ok: false, next: current };
  }
  return { ok: true, next: current / prime };
}
