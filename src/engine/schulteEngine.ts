import { shuffle, type Rng } from './rng';

export type SchulteSize = 3 | 4 | 5;

export const SCHULTE_SIZES: readonly SchulteSize[] = [3, 4, 5];

export interface SchulteGrid {
  size: SchulteSize;
  total: number;
  cells: number[];
}

export function generateSchulteGrid(
  size: SchulteSize,
  rng: Rng = Math.random
): SchulteGrid {
  const total = size * size;
  const ordered = Array.from({ length: total }, (_, i) => i + 1);
  return {
    size,
    total,
    cells: shuffle(ordered, rng),
  };
}

export function checkSchulteTap(
  expected: number,
  tapped: number,
  total: number
): { ok: boolean; completed: boolean; nextExpected: number } {
  if (tapped !== expected) {
    return { ok: false, completed: false, nextExpected: expected };
  }
  const completed = expected >= total;
  return {
    ok: true,
    completed,
    nextExpected: expected + 1,
  };
}

export function formatSchulteTime(ms: number): string {
  return `${(Math.max(0, ms) / 1000).toFixed(2)}s`;
}
