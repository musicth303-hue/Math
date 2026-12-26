import { describe, expect, it } from 'vitest';
import {
  generateAnglePuzzle,
  type AngleKind,
} from '../anglesEngine';
import {
  CALCUDOKU_SIZES,
  evaluateCalcudokuGrid,
  generateCalcudokuPuzzle,
  generateLatinSquare,
  type CalcudokuCage,
  type CalcudokuSize,
} from '../calcudokuEngine';
import {
  ALL_HUB_MODE_IDS,
  HUB_MODE_IDS,
  MINI_GAME_IDS,
  MODE_GUIDE_MAP,
  V6_GAME_IDS,
  V7_GAME_IDS,
} from '../modeGuides';
import {
  checkNBackResponse,
  defaultNBackLevel,
  generateNBackSequence,
  type NBackLevel,
} from '../nbackEngine';
import {
  RAINDROPS_MAX_LIVES,
  advanceRaindrops,
  getRaindropSpawnIntervalMs,
  getRaindropSpeed,
  isRaindropPrefixMatch,
  matchRaindropAnswer,
  spawnRaindrop,
  type RaindropItem,
} from '../raindropsEngine';
import { createSeededRng } from '../rng';
import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  createDefaultState,
  importStateJson,
  recordCalcudokuBestTime,
  recordSession,
} from '../storage';

function checkCageSatisfied(cage: CalcudokuCage, grid: number[][]): boolean {
  const vals = cage.cells.map((cell) => grid[cell.r][cell.c]);
  if (cage.cells.length === 1) return vals[0] === cage.target;
  if (cage.op === '+') return vals.reduce((a, b) => a + b, 0) === cage.target;
  if (cage.op === '×') return vals.reduce((a, b) => a * b, 1) === cage.target;
  if (cage.cells.length === 2) {
    const hi = Math.max(vals[0], vals[1]);
    const lo = Math.min(vals[0], vals[1]);
    if (cage.op === '−') return hi - lo === cage.target;
    if (cage.op === '÷') return lo > 0 && hi % lo === 0 && hi / lo === cage.target;
  }
  return false;
}

describe('v7 registry, guides, and storage compatibility', () => {
  it('registers v7 modes without breaking v5/v6 constants or storage schema', () => {
    expect(V7_GAME_IDS).toEqual(['angles', 'nback', 'raindrops', 'calcudoku']);
    expect(V6_GAME_IDS).toEqual(['game24', 'sumplete', 'mathler', 'balance']);
    expect(MINI_GAME_IDS).toEqual(['prime', 'schulte', 'flash']);
    expect(HUB_MODE_IDS.length).toBe(15);
    expect(ALL_HUB_MODE_IDS.length).toBe(19);
    expect(STORAGE_KEY).toBe('mathreflex40_state');
    expect(SCHEMA_VERSION).toBe(1);

    for (const mode of V7_GAME_IDS) {
      const guide = MODE_GUIDE_MAP.get(mode);
      expect(guide).toBeDefined();
      expect(guide!.title.length).toBeGreaterThan(0);
      expect(guide!.goal.length).toBeGreaterThan(0);
      expect(guide!.doList.length).toBeGreaterThanOrEqual(2);
      expect(guide!.avoidList.length).toBeGreaterThanOrEqual(2);
      expect(guide!.quickTip.length).toBeGreaterThan(0);
    }

    let state = createDefaultState();
    state = recordCalcudokuBestTime(state, 4, 42000);
    expect(state.calcudokuBestTimes?.['4']).toBe(42000);
    state = recordCalcudokuBestTime(state, 4, 51000);
    expect(state.calcudokuBestTimes?.['4']).toBe(42000);
    state = recordCalcudokuBestTime(state, 4, 36500);
    expect(state.calcudokuBestTimes?.['4']).toBe(36500);

    state = recordSession(state, {
      id: 'angles-1',
      mode: 'angles',
      playedAt: 3000,
      durationSec: 60,
      score: 450,
      accuracy: 100,
      avgResponseMs: 3200,
      totalCount: 5,
      correctCount: 5,
      ratingBefore: 8,
      ratingAfter: 10,
    });
    expect(state.bestScores.angles).toBe(450);

    const parsed = importStateJson(JSON.stringify(state));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.calcudokuBestTimes?.['4']).toBe(36500);
      expect(parsed.state.bestScores.angles).toBe(450);
    }
  });
});

describe('anglesEngine', () => {
  it('generates valid positive integer angle puzzles covering all geometry kinds', () => {
    const rng = createSeededRng(7001);
    const seenKinds = new Set<AngleKind>();

    for (let level = 0; level <= 40; level++) {
      for (let k = 0; k < 6; k++) {
        const p = generateAnglePuzzle(level, rng);
        seenKinds.add(p.kind);

        expect(p.level).toBe(level);
        expect(Number.isInteger(p.answer)).toBe(true);
        expect(p.answer).toBeGreaterThan(0);
        expect(p.answer).toBeLessThan(180);
        expect(p.prompt.length).toBeGreaterThan(0);
        expect(p.theorem.length).toBeGreaterThan(0);
        expect(p.explain.length).toBeGreaterThan(0);
        expect(p.spec.kind).toBe(p.kind);

        // Verify mathematical invariants per geometry kind
        if (p.spec.kind === 'supplementary') {
          expect(p.spec.given + p.answer).toBe(180);
        } else if (p.spec.kind === 'triangle') {
          expect(p.spec.angleA + p.spec.angleB + p.answer).toBe(180);
          expect(p.spec.angleA).toBeGreaterThan(0);
          expect(p.spec.angleB).toBeGreaterThan(0);
        } else if (p.spec.kind === 'parallel') {
          if (p.spec.relation === 'co_interior') {
            expect(p.spec.given + p.answer).toBe(180);
          } else {
            expect(p.answer).toBe(p.spec.given);
          }
        } else if (p.spec.kind === 'quadrilateral') {
          expect(p.spec.a + p.spec.b + p.spec.c + p.answer).toBe(360);
        } else if (p.spec.kind === 'regular_polygon') {
          expect(p.answer).toBe(((p.spec.sides - 2) * 180) / p.spec.sides);
        } else if (p.spec.kind === 'circle_inscribed') {
          expect(p.spec.centralDeg).toBe(2 * p.spec.inscribedDeg);
          expect(p.answer).toBe(p.spec.ask === 'inscribed' ? p.spec.inscribedDeg : p.spec.centralDeg);
        }
      }
    }

    expect(seenKinds.has('supplementary')).toBe(true);
    expect(seenKinds.has('triangle')).toBe(true);
    expect(seenKinds.has('parallel')).toBe(true);
    expect(seenKinds.has('quadrilateral')).toBe(true);
    expect(seenKinds.has('regular_polygon')).toBe(true);
    expect(seenKinds.has('circle_inscribed')).toBe(true);
  });
});

describe('nbackEngine', () => {
  it('maps rating levels to N-Back levels 1, 2, 3', () => {
    expect(defaultNBackLevel(5)).toBe(1);
    expect(defaultNBackLevel(18)).toBe(2);
    expect(defaultNBackLevel(35)).toBe(3);
  });

  it('generates N-Back sequences with controlled match rate (~35%) and accurate flags', () => {
    const rng = createSeededRng(7002);

    for (const nLevel of [1, 2, 3] as readonly NBackLevel[]) {
      const seq = generateNBackSequence(nLevel, 20, rng);
      expect(seq.nLevel).toBe(nLevel);
      expect(seq.steps.length).toBe(20);

      let matches = 0;
      const decisionCount = seq.length - nLevel;

      for (let i = 0; i < seq.steps.length; i++) {
        const step = seq.steps[i];
        expect(step.index).toBe(i);
        expect(step.expression.length).toBeGreaterThan(0);
        expect(Number.isInteger(step.value)).toBe(true);

        if (i < nLevel) {
          expect(step.isMatch).toBe(false);
          expect(step.targetIndex).toBeNull();
        } else {
          expect(step.targetIndex).toBe(i - nLevel);
          const prev = seq.steps[i - nLevel];
          expect(step.isMatch).toBe(step.value === prev.value);
          if (step.isMatch) {
            matches += 1;
            expect(checkNBackResponse(step, 'match').correct).toBe(true);
            expect(checkNBackResponse(step, 'different').correct).toBe(false);
          } else {
            expect(checkNBackResponse(step, 'different').correct).toBe(true);
            expect(checkNBackResponse(step, 'match').correct).toBe(false);
          }
        }
      }

      expect(seq.matchCount).toBe(matches);
      const ratio = matches / decisionCount;
      expect(ratio).toBeGreaterThanOrEqual(0.2);
      expect(ratio).toBeLessThanOrEqual(0.5);
    }
  });
});

describe('raindropsEngine', () => {
  it('spawns clean drops, increases speed with score, advances positions, and pops lowest match', () => {
    const rng = createSeededRng(7003);
    expect(RAINDROPS_MAX_LIVES).toBe(3);

    const lowSpeed = getRaindropSpeed(0, 8);
    const highSpeed = getRaindropSpeed(1500, 8);
    expect(highSpeed).toBeGreaterThan(lowSpeed);

    const slowInterval = getRaindropSpawnIntervalMs(0, 8);
    const fastInterval = getRaindropSpawnIntervalMs(1500, 8);
    expect(fastInterval).toBeLessThan(slowInterval);

    const drop1 = spawnRaindrop({ id: 1, score: 0, baseLevel: 10, existingDrops: [], rng });
    const drop2 = spawnRaindrop({ id: 2, score: 200, baseLevel: 20, existingDrops: [drop1], rng });
    expect(drop1.prompt.length).toBeGreaterThan(0);
    expect(Number.isInteger(drop1.answer)).toBe(true);
    expect(drop1.answer).toBeGreaterThanOrEqual(0);
    expect(drop2.lane).not.toBe(drop1.lane);

    // Advance drops: one stays active, one crosses bottom (y >= 100)
    const testDrops: RaindropItem[] = [
      { id: 10, prompt: '3 + 4', answer: 7, lane: 0, xPercent: 18, y: 92, speedPerSec: 12, level: 5 },
      { id: 11, prompt: '2 + 5', answer: 7, lane: 1, xPercent: 50, y: 40, speedPerSec: 10, level: 5 },
      { id: 12, prompt: '8 + 9', answer: 17, lane: 2, xPercent: 82, y: 20, speedPerSec: 10, level: 5 },
    ];

    const advanced = advanceRaindrops(testDrops, 1);
    expect(advanced.missed.map((d) => d.id)).toEqual([10]);
    expect(advanced.active.map((d) => d.id)).toEqual([11, 12]);
    expect(advanced.active[0].y).toBe(50);

    // Prefix helper for instant input mode
    expect(isRaindropPrefixMatch(testDrops, '1')).toBe(true);
    expect(isRaindropPrefixMatch(testDrops, '9')).toBe(false);

    // Matching pops the lowest (largest y) matching drop
    const pop = matchRaindropAnswer(testDrops, '7');
    expect(pop.matched?.id).toBe(10);
    expect(pop.remaining.map((d) => d.id)).toEqual([11, 12]);

    const miss = matchRaindropAnswer(testDrops, '999');
    expect(miss.matched).toBeNull();
    expect(miss.remaining.length).toBe(3);
  });
});

describe('calcudokuEngine', () => {
  it('generates valid random Latin squares for 3x3 and 4x4', () => {
    const rng = createSeededRng(7004);
    expect(CALCUDOKU_SIZES).toEqual([3, 4]);

    for (const size of CALCUDOKU_SIZES as readonly CalcudokuSize[]) {
      const sq = generateLatinSquare(size, rng);
      expect(sq.length).toBe(size);
      for (let i = 0; i < size; i++) {
        expect(new Set(sq[i]).size).toBe(size);
        const col = sq.map((row) => row[i]);
        expect(new Set(col).size).toBe(size);
        for (const v of sq[i]) {
          expect(v).toBeGreaterThanOrEqual(1);
          expect(v).toBeLessThanOrEqual(size);
        }
      }
    }
  });

  it('partitions grids into contiguous cages (size 1-3) matching solution and detects conflicts', () => {
    const rng = createSeededRng(7005);

    for (const size of CALCUDOKU_SIZES as readonly CalcudokuSize[]) {
      for (let trial = 0; trial < 8; trial++) {
        const puzzle = generateCalcudokuPuzzle(size, rng);
        expect(puzzle.size).toBe(size);

        const covered = new Set<string>();
        for (const cage of puzzle.cages) {
          expect(cage.cells.length).toBeGreaterThanOrEqual(1);
          expect(cage.cells.length).toBeLessThanOrEqual(3);
          expect(cage.label.length).toBeGreaterThan(0);
          expect(Number.isInteger(cage.target)).toBe(true);
          expect(cage.target).toBeGreaterThan(0);

          // Ensure cage is connected (every cell adjacent to at least one other in cage of size >= 2)
          if (cage.cells.length >= 2) {
            for (const a of cage.cells) {
              const hasNeighbor = cage.cells.some(
                (b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1
              );
              expect(hasNeighbor).toBe(true);
            }
          }

          for (const cell of cage.cells) {
            const key = `${cell.r},${cell.c}`;
            expect(covered.has(key)).toBe(false);
            covered.add(key);
            expect(puzzle.cellToCage[cell.r][cell.c]).toBe(cage.id);
          }

          // Solution must satisfy every cage
          expect(checkCageSatisfied(cage, puzzle.solution)).toBe(true);
        }

        expect(covered.size).toBe(size * size);

        // Evaluate solution grid -> solved with zero conflicts
        const solvedEval = evaluateCalcudokuGrid(puzzle, puzzle.solution);
        expect(solvedEval.isComplete).toBe(true);
        expect(solvedEval.isSolved).toBe(true);
        expect(solvedEval.wrongCageIds.length).toBe(0);
        expect(solvedEval.conflictCells.flat().some(Boolean)).toBe(false);

        // Introduce a row conflict -> flagged
        const badGrid = puzzle.solution.map((row) => row.slice());
        badGrid[0][1] = badGrid[0][0];
        const badEval = evaluateCalcudokuGrid(puzzle, badGrid);
        expect(badEval.isSolved).toBe(false);
        expect(badEval.conflictCells[0][0]).toBe(true);
        expect(badEval.conflictCells[0][1]).toBe(true);
      }
    }
  });
});
