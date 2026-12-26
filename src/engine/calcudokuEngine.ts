import { pick, randInt, shuffle } from './rng';

export type CalcudokuSize = 3 | 4;
export const CALCUDOKU_SIZES: readonly CalcudokuSize[] = [3, 4];

export type CalcudokuOp = '' | '+' | '−' | '×' | '÷';

export interface CalcudokuCell {
  r: number;
  c: number;
}

export interface CalcudokuCage {
  id: number;
  cells: CalcudokuCell[];
  op: CalcudokuOp;
  target: number;
  label: string;
  anchor: CalcudokuCell;
}

export interface CalcudokuPuzzle {
  id: string;
  size: CalcudokuSize;
  solution: number[][];
  cages: CalcudokuCage[];
  cellToCage: number[][];
}

export interface CalcudokuEvaluation {
  isComplete: boolean;
  isSolved: boolean;
  conflictCells: boolean[][];
  wrongCageIds: number[];
}

const DIRS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

let calcCounter = 0;

export function createEmptyCalcudokuGrid(size: CalcudokuSize): number[][] {
  return Array.from({ length: size }, () => Array<number>(size).fill(0));
}

export function generateLatinSquare(
  size: CalcudokuSize,
  rng: () => number = Math.random
): number[][] {
  const symbols = shuffle(
    Array.from({ length: size }, (_, i) => i + 1),
    rng
  );
  const rowOrder = shuffle(
    Array.from({ length: size }, (_, i) => i),
    rng
  );
  const colOrder = shuffle(
    Array.from({ length: size }, (_, i) => i),
    rng
  );

  const square: number[][] = Array.from({ length: size }, () => Array<number>(size).fill(0));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const idx = (rowOrder[r] + colOrder[c]) % size;
      square[r][c] = symbols[idx];
    }
  }
  return square;
}

function makeCageFromCells(
  id: number,
  cells: CalcudokuCell[],
  solution: number[][],
  rng: () => number
): CalcudokuCage {
  const sorted = cells
    .slice()
    .sort((a, b) => (a.r !== b.r ? a.r - b.r : a.c - b.c));
  const anchor = sorted[0];
  const values = sorted.map((cell) => solution[cell.r][cell.c]);

  let op: CalcudokuOp = '';
  let target = values[0];

  if (sorted.length === 1) {
    op = '';
    target = values[0];
  } else if (sorted.length === 2) {
    const hi = Math.max(values[0], values[1]);
    const lo = Math.min(values[0], values[1]);
    const ops: CalcudokuOp[] = ['+', '−', '×'];
    if (lo > 0 && hi !== lo && hi % lo === 0) {
      ops.push('÷');
      ops.push('÷'); // slight preference for interesting division cages
    }
    op = pick(ops, rng);
    if (op === '+') target = hi + lo;
    else if (op === '−') target = hi - lo;
    else if (op === '×') target = hi * lo;
    else target = hi / lo;
  } else {
    op = rng() < 0.62 ? '+' : '×';
    target =
      op === '+'
        ? values.reduce((acc, v) => acc + v, 0)
        : values.reduce((acc, v) => acc * v, 1);
  }

  return {
    id,
    cells: sorted,
    op,
    target,
    label: `${target}${op}`,
    anchor,
  };
}

export function generateCalcudokuPuzzle(
  size: CalcudokuSize,
  rng: () => number = Math.random
): CalcudokuPuzzle {
  const solution = generateLatinSquare(size, rng);
  const cellToCage: number[][] = Array.from({ length: size }, () => Array<number>(size).fill(-1));
  const cages: CalcudokuCage[] = [];

  const allCoords: CalcudokuCell[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      allCoords.push({ r, c });
    }
  }
  const order = shuffle(allCoords, rng);

  let cageId = 0;
  for (const start of order) {
    if (cellToCage[start.r][start.c] !== -1) continue;

    // Limit singletons: prefer size 2 or 3
    const desiredSize = rng() < 0.14 ? 1 : rng() < 0.62 ? 2 : 3;
    const cells: CalcudokuCell[] = [start];
    cellToCage[start.r][start.c] = cageId;

    while (cells.length < desiredSize) {
      const frontier: CalcudokuCell[] = [];
      for (const cur of cells) {
        for (const [dr, dc] of DIRS) {
          const nr = cur.r + dr;
          const nc = cur.c + dc;
          if (
            nr >= 0 &&
            nr < size &&
            nc >= 0 &&
            nc < size &&
            cellToCage[nr][nc] === -1
          ) {
            frontier.push({ r: nr, c: nc });
          }
        }
      }
      if (frontier.length === 0) break;
      const next = frontier[randInt(0, frontier.length - 1, rng)];
      cellToCage[next.r][next.c] = cageId;
      cells.push(next);
    }

    cages.push(makeCageFromCells(cageId, cells, solution, rng));
    cageId += 1;
  }

  calcCounter += 1;
  return {
    id: `calcudoku-${size}-${calcCounter}`,
    size,
    solution,
    cages,
    cellToCage,
  };
}

function isCageMatch(cage: CalcudokuCage, values: number[]): boolean {
  if (cage.cells.length === 1) return values[0] === cage.target;
  if (cage.op === '+') return values.reduce((a, b) => a + b, 0) === cage.target;
  if (cage.op === '×') return values.reduce((a, b) => a * b, 1) === cage.target;
  if (cage.cells.length === 2) {
    const hi = Math.max(values[0], values[1]);
    const lo = Math.min(values[0], values[1]);
    if (cage.op === '−') return hi - lo === cage.target;
    if (cage.op === '÷') return lo > 0 && hi % lo === 0 && hi / lo === cage.target;
  }
  return false;
}

export function evaluateCalcudokuGrid(
  puzzle: CalcudokuPuzzle,
  grid: number[][]
): CalcudokuEvaluation {
  const { size, cages } = puzzle;
  const conflictCells: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );
  let isComplete = true;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const v = grid[r][c];
      if (!Number.isInteger(v) || v < 1 || v > size) {
        isComplete = false;
      }
    }
  }

  // Row duplicates
  for (let r = 0; r < size; r++) {
    const map = new Map<number, number[]>();
    for (let c = 0; c < size; c++) {
      const v = grid[r][c];
      if (v >= 1 && v <= size) {
        const list = map.get(v) ?? [];
        list.push(c);
        map.set(v, list);
      }
    }
    for (const cols of map.values()) {
      if (cols.length > 1) {
        for (const c of cols) conflictCells[r][c] = true;
      }
    }
  }

  // Column duplicates
  for (let c = 0; c < size; c++) {
    const map = new Map<number, number[]>();
    for (let r = 0; r < size; r++) {
      const v = grid[r][c];
      if (v >= 1 && v <= size) {
        const list = map.get(v) ?? [];
        list.push(r);
        map.set(v, list);
      }
    }
    for (const rows of map.values()) {
      if (rows.length > 1) {
        for (const r of rows) conflictCells[r][c] = true;
      }
    }
  }

  const wrongCageIds: number[] = [];
  for (const cage of cages) {
    const vals = cage.cells.map((cell) => grid[cell.r][cell.c]);
    const filled = vals.every((v) => v >= 1 && v <= size);
    if (filled && !isCageMatch(cage, vals)) {
      wrongCageIds.push(cage.id);
    }
  }

  const hasConflict = conflictCells.some((row) => row.some(Boolean));
  const isSolved = isComplete && !hasConflict && wrongCageIds.length === 0;

  return {
    isComplete,
    isSolved,
    conflictCells,
    wrongCageIds,
  };
}

export function formatCalcudokuTime(elapsedMs: number): string {
  const safeMs = Math.max(0, Math.round(elapsedMs));
  if (safeMs < 60000) {
    return `${(safeMs / 1000).toFixed(1)}s`;
  }
  const totalSec = Math.floor(safeMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
