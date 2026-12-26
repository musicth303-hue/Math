import { clampLevel, randInt, type Rng } from './rng';

export type SumpleteSize = 3 | 4 | 5;

/**
 * 0 = empty (Trống), 1 = cross/removed (Gạch), 2 = keep/confirmed (Giữ)
 */
export type SumpleteMark = 0 | 1 | 2;

export const SUMPLETE_SIZES: readonly SumpleteSize[] = [3, 4, 5];

export interface SumpletePuzzle {
  size: SumpleteSize;
  level: number;
  grid: number[][];
  solutionKeep: boolean[][];
  rowTargets: number[];
  colTargets: number[];
}

export interface SumpleteEvaluation {
  rowSums: number[];
  colSums: number[];
  rowMatched: boolean[];
  colMatched: boolean[];
  isSolved: boolean;
}

export function cycleSumpleteMark(mark: SumpleteMark): SumpleteMark {
  if (mark === 0) return 1;
  if (mark === 1) return 2;
  return 0;
}

export function createEmptySumpleteMarks(size: SumpleteSize): SumpleteMark[][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => 0 as SumpleteMark));
}

export function generateSumpletePuzzle(
  size: SumpleteSize,
  level: number,
  rng: Rng = Math.random
): SumpletePuzzle {
  const lv = clampLevel(level);
  const maxDigit = lv <= 10 ? 7 : lv <= 22 ? 8 : 9;
  const keepProb = size === 3 ? 0.56 : size === 4 ? 0.52 : 0.48;

  const grid: number[][] = [];
  const solutionKeep: boolean[][] = [];

  for (let r = 0; r < size; r++) {
    const row: number[] = [];
    const keepRow: boolean[] = [];
    for (let c = 0; c < size; c++) {
      row.push(randInt(1, maxDigit, rng));
      keepRow.push(rng() < keepProb);
    }
    grid.push(row);
    solutionKeep.push(keepRow);
  }

  // Ensure every row has at least 1 kept cell and not all cells kept (so puzzle isn't trivial)
  for (let r = 0; r < size; r++) {
    const keptCount = solutionKeep[r].filter(Boolean).length;
    if (keptCount === 0) {
      solutionKeep[r][randInt(0, size - 1, rng)] = true;
    } else if (keptCount === size) {
      solutionKeep[r][randInt(0, size - 1, rng)] = false;
    }
  }

  // Ensure every column has at least 1 kept cell
  for (let c = 0; c < size; c++) {
    let keptCount = 0;
    for (let r = 0; r < size; r++) {
      if (solutionKeep[r][c]) keptCount += 1;
    }
    if (keptCount === 0) {
      solutionKeep[randInt(0, size - 1, rng)][c] = true;
    }
  }

  const rowTargets: number[] = Array(size).fill(0);
  const colTargets: number[] = Array(size).fill(0);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (solutionKeep[r][c]) {
        rowTargets[r] += grid[r][c];
        colTargets[c] += grid[r][c];
      }
    }
  }

  return {
    size,
    level: lv,
    grid,
    solutionKeep,
    rowTargets,
    colTargets,
  };
}

export function evaluateSumpleteState(
  puzzle: SumpletePuzzle,
  marks: readonly (readonly SumpleteMark[])[]
): SumpleteEvaluation {
  const { size, grid, rowTargets, colTargets } = puzzle;
  const rowSums: number[] = Array(size).fill(0);
  const colSums: number[] = Array(size).fill(0);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const mark = marks[r]?.[c] ?? 0;
      if (mark !== 1) {
        rowSums[r] += grid[r][c];
        colSums[c] += grid[r][c];
      }
    }
  }

  const rowMatched = rowSums.map((sum, r) => sum === rowTargets[r]);
  const colMatched = colSums.map((sum, c) => sum === colTargets[c]);
  const isSolved = rowMatched.every(Boolean) && colMatched.every(Boolean);

  return {
    rowSums,
    colSums,
    rowMatched,
    colMatched,
    isSolved,
  };
}

export function formatSumpleteTime(ms: number): string {
  const totalSec = Math.max(0, ms / 1000);
  if (totalSec < 60) {
    return `${totalSec.toFixed(1)}s`;
  }
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
