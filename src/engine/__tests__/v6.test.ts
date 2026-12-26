import { describe, expect, it } from 'vitest';
import {
  generateBalancePuzzle,
  type BalancePan,
} from '../balanceEngine';
import {
  GAME24_PUZZLES,
  pickGame24Puzzle,
  safeEvaluateExpression,
  validateGame24Attempt,
} from '../game24Engine';
import {
  MATHLER_MAX_ATTEMPTS,
  evaluateMathlerGuess,
  generateMathlerPuzzle,
  validateMathlerGuess,
} from '../mathlerEngine';
import {
  HUB_MODE_IDS,
  MINI_GAME_IDS,
  MODE_GUIDE_MAP,
  V6_GAME_IDS,
} from '../modeGuides';
import { createSeededRng } from '../rng';
import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  createDefaultState,
  importStateJson,
  recordSession,
  recordSumpleteBestTime,
} from '../storage';
import {
  SUMPLETE_SIZES,
  cycleSumpleteMark,
  evaluateSumpleteState,
  generateSumpletePuzzle,
  type SumpleteMark,
  type SumpleteSize,
} from '../sumpleteEngine';

function panValue(pan: BalancePan, circle: number, triangle: number): number {
  return pan.circles * circle + pan.triangles * triangle + pan.weight;
}

describe('v6 registry, guides, and storage compatibility', () => {
  it('registers v6 mini-games without breaking v5 MINI_GAME_IDS or storage schema', () => {
    expect(V6_GAME_IDS).toEqual(['game24', 'sumplete', 'mathler', 'balance']);
    expect(MINI_GAME_IDS).toEqual(['prime', 'schulte', 'flash']);
    expect(HUB_MODE_IDS.length).toBe(15);
    expect(STORAGE_KEY).toBe('mathreflex40_state');
    expect(SCHEMA_VERSION).toBe(1);

    for (const mode of V6_GAME_IDS) {
      const guide = MODE_GUIDE_MAP.get(mode);
      expect(guide).toBeDefined();
      expect(guide!.title.length).toBeGreaterThan(0);
      expect(guide!.goal.length).toBeGreaterThan(0);
      expect(guide!.doList.length).toBeGreaterThanOrEqual(2);
      expect(guide!.avoidList.length).toBeGreaterThanOrEqual(2);
      expect(guide!.quickTip.length).toBeGreaterThan(0);
    }

    let state = createDefaultState();
    state = recordSumpleteBestTime(state, 4, 18500);
    expect(state.sumpleteBestTimes?.['4']).toBe(18500);
    state = recordSumpleteBestTime(state, 4, 24000);
    expect(state.sumpleteBestTimes?.['4']).toBe(18500);
    state = recordSumpleteBestTime(state, 4, 15200);
    expect(state.sumpleteBestTimes?.['4']).toBe(15200);

    state = recordSession(state, {
      id: 'game24-1',
      mode: 'game24',
      playedAt: 2000,
      durationSec: 90,
      score: 300,
      accuracy: 100,
      avgResponseMs: 12000,
      totalCount: 3,
      correctCount: 3,
      ratingBefore: 8,
      ratingAfter: 9,
    });
    expect(state.bestScores.game24).toBe(300);

    const parsed = importStateJson(JSON.stringify(state));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.sumpleteBestTimes?.['4']).toBe(15200);
      expect(parsed.state.bestScores.game24).toBe(300);
    }
  });
});

describe('game24Engine', () => {
  it('evaluates arithmetic expressions safely with Unicode operators and rejects invalid ones', () => {
    expect(safeEvaluateExpression('2 + 3 × 4')).toEqual({ ok: true, value: 14 });
    expect(safeEvaluateExpression('(10 − 2) ÷ 4 + 22')).toEqual({ ok: true, value: 24 });
    const hard = safeEvaluateExpression('8/(3-8/3)');
    expect(hard.ok).toBe(true);
    if (hard.ok) {
      expect(Math.abs(hard.value - 24)).toBeLessThan(1e-9);
    }

    expect(safeEvaluateExpression('5 / 0').ok).toBe(false);
    expect(safeEvaluateExpression('8 / (3 - 3)').ok).toBe(false);
    expect(safeEvaluateExpression('(2 + 3').ok).toBe(false);
    expect(safeEvaluateExpression('2 + ').ok).toBe(false);
    expect(safeEvaluateExpression('').ok).toBe(false);
    expect(safeEvaluateExpression('alert(1)').ok).toBe(false);
    expect(safeEvaluateExpression('2 ** 3').ok).toBe(false);
  });

  it('has valid solvable solutions for every puzzle in GAME24_PUZZLES', () => {
    expect(GAME24_PUZZLES.length).toBeGreaterThanOrEqual(24);
    for (const p of GAME24_PUZZLES) {
      expect(p.numbers.length).toBe(4);
      const res = validateGame24Attempt(p.numbers, p.solution, p.target);
      expect(res.valid, `Failed puzzle ${p.id}: ${p.solution} -> ${res.reason}`).toBe(true);
    }
  });

  it('validates that each of the 4 numbers is used exactly once', () => {
    expect(validateGame24Attempt([3, 3, 8, 8], '8/(3-8/3)', 24).valid).toBe(true);
    expect(validateGame24Attempt([1, 2, 3, 4], '(1+2+3)*4', 24).valid).toBe(true);
    expect(validateGame24Attempt([1, 2, 3, 4], '4*6', 24).valid).toBe(false);
    expect(validateGame24Attempt([1, 2, 3, 4], '4*4+4+4', 24).valid).toBe(false);
    expect(validateGame24Attempt([1, 2, 3, 4], '1+2+3+4', 24).valid).toBe(false);
    expect(validateGame24Attempt([1, 2, 3, 4], '12+3+4+5', 24).valid).toBe(false);
  });

  it('picks puzzles matching difficulty tiers across levels 0..40', () => {
    const rng = createSeededRng(6001);
    const easy = pickGame24Puzzle(5, rng);
    const medium = pickGame24Puzzle(20, rng);
    const hard = pickGame24Puzzle(35, rng);
    expect(easy.difficulty).toBe('easy');
    expect(medium.difficulty).toBe('medium');
    expect(hard.difficulty).toBe('hard');
  });
});

describe('sumpleteEngine', () => {
  it('generates solvable grids for 3x3, 4x4, 5x5 with positive targets', () => {
    const rng = createSeededRng(6002);
    expect(SUMPLETE_SIZES).toEqual([3, 4, 5]);

    for (const size of SUMPLETE_SIZES as readonly SumpleteSize[]) {
      const puzzle = generateSumpletePuzzle(size, 18, rng);
      expect(puzzle.size).toBe(size);
      expect(puzzle.grid.length).toBe(size);
      expect(puzzle.rowTargets.length).toBe(size);
      expect(puzzle.colTargets.length).toBe(size);

      for (let r = 0; r < size; r++) {
        expect(puzzle.grid[r].length).toBe(size);
        expect(puzzle.rowTargets[r]).toBeGreaterThan(0);
        for (let c = 0; c < size; c++) {
          expect(puzzle.grid[r][c]).toBeGreaterThanOrEqual(1);
          expect(puzzle.grid[r][c]).toBeLessThanOrEqual(9);
        }
      }
      for (let c = 0; c < size; c++) {
        expect(puzzle.colTargets[c]).toBeGreaterThan(0);
      }

      // Applying solutionKeep solves the puzzle
      const solvedMarks: SumpleteMark[][] = puzzle.solutionKeep.map((row) =>
        row.map((keep) => (keep ? 2 : 1))
      );
      const evalSolved = evaluateSumpleteState(puzzle, solvedMarks);
      expect(evalSolved.isSolved).toBe(true);
      expect(evalSolved.rowMatched.every(Boolean)).toBe(true);
      expect(evalSolved.colMatched.every(Boolean)).toBe(true);

      // Crossing out only the non-keep cells (leaving keep cells as 0) also solves
      const crossOnlyMarks: SumpleteMark[][] = puzzle.solutionKeep.map((row) =>
        row.map((keep) => (keep ? 0 : 1))
      );
      expect(evaluateSumpleteState(puzzle, crossOnlyMarks).isSolved).toBe(true);
    }
  });

  it('cycles marks cleanly: 0 (empty) -> 1 (cross) -> 2 (keep) -> 0', () => {
    expect(cycleSumpleteMark(0)).toBe(1);
    expect(cycleSumpleteMark(1)).toBe(2);
    expect(cycleSumpleteMark(2)).toBe(0);
  });
});

describe('mathlerEngine', () => {
  it('generates valid fixed-length expressions matching target across levels 0..40', () => {
    const rng = createSeededRng(6003);
    expect(MATHLER_MAX_ATTEMPTS).toBe(6);

    for (let level = 0; level <= 40; level += 5) {
      for (let k = 0; k < 5; k++) {
        const puzzle = generateMathlerPuzzle(level, rng);
        expect(puzzle.length === 5 || puzzle.length === 6).toBe(true);
        expect(puzzle.secret.length).toBe(puzzle.length);
        const evalRes = safeEvaluateExpression(puzzle.secret);
        expect(evalRes.ok).toBe(true);
        if (evalRes.ok) {
          expect(Number.isInteger(evalRes.value)).toBe(true);
          expect(evalRes.value).toBe(puzzle.target);
        }
        const check = validateMathlerGuess(puzzle.secret, puzzle.target, puzzle.length);
        expect(check.valid).toBe(true);
      }
    }
  });

  it('validates guess length, syntax, and equality with target', () => {
    expect(validateMathlerGuess('12+35', 47, 5).valid).toBe(true);
    expect(validateMathlerGuess('12+34', 47, 5).valid).toBe(false);
    expect(validateMathlerGuess('12+3', 15, 5).valid).toBe(false);
    expect(validateMathlerGuess('12++5', 17, 5).valid).toBe(false);
    expect(validateMathlerGuess('05+42', 47, 5).valid).toBe(false);
    expect(validateMathlerGuess('9*6-7', 47, 5).valid).toBe(true);
    expect(validateMathlerGuess('9×6−7', 47, 5).valid).toBe(true);
  });

  it('evaluates Wordle-style statuses accurately including duplicate characters', () => {
    expect(evaluateMathlerGuess('12+35', '12+35')).toEqual([
      'correct',
      'correct',
      'correct',
      'correct',
      'correct',
    ]);

    // secret has two '1's (idx 0 and 1); guess has three '1's (idx 0, 2, 4)
    expect(evaluateMathlerGuess('11+23', '121+1')).toEqual([
      'correct', // '1' exact match at 0
      'present', // '2' exists at 3
      'present', // '1' matches remaining '1' at 1
      'present', // '+' exists at 2
      'absent',  // extra '1' has no match left
    ]);

    // exact match steals priority from earlier misplaced duplicate
    expect(evaluateMathlerGuess('12+31', '11+21')).toEqual([
      'correct', // '1' at 0
      'absent',  // '1' at 1 cannot match idx 4 because idx 4 is exact
      'correct', // '+' at 2
      'present', // '2' at 3 matches idx 1
      'correct', // '1' at 4
    ]);
  });
});

describe('balanceEngine', () => {
  it('generates 1-scale linear puzzles for levels 0..15 with positive integer solutions', () => {
    const rng = createSeededRng(6004);
    for (let level = 0; level <= 15; level++) {
      for (let k = 0; k < 4; k++) {
        const p = generateBalancePuzzle(level, rng);
        expect(p.scales.length).toBe(1);
        expect(p.askShape).toBe('circle');
        expect(Number.isInteger(p.answer)).toBe(true);
        expect(p.answer).toBeGreaterThan(0);
        expect(p.explain.length).toBeGreaterThan(0);

        const s = p.scales[0];
        expect(panValue(s.left, p.circleValue, 0)).toBe(panValue(s.right, p.circleValue, 0));
        expect(p.answer).toBe(p.circleValue);
      }
    }
  });

  it('generates 2-scale simultaneous puzzles for levels 16..40 with unique positive integer solutions', () => {
    const rng = createSeededRng(6005);
    const seenShapes = new Set<string>();

    for (let level = 16; level <= 40; level++) {
      for (let k = 0; k < 4; k++) {
        const p = generateBalancePuzzle(level, rng);
        expect(p.scales.length).toBe(2);
        expect(p.triangleValue).toBeDefined();
        expect(Number.isInteger(p.circleValue)).toBe(true);
        expect(Number.isInteger(p.triangleValue!)).toBe(true);
        expect(p.circleValue).toBeGreaterThan(0);
        expect(p.triangleValue!).toBeGreaterThan(0);
        expect(p.answer).toBe(p.askShape === 'circle' ? p.circleValue : p.triangleValue);
        seenShapes.add(p.askShape);

        // Verify both scales balance
        for (const s of p.scales) {
          expect(panValue(s.left, p.circleValue, p.triangleValue!)).toBe(
            panValue(s.right, p.circleValue, p.triangleValue!)
          );
        }

        // Verify uniqueness (non-zero determinant of the 2x2 system)
        const a1 = p.scales[0].left.circles - p.scales[0].right.circles;
        const b1 = p.scales[0].left.triangles - p.scales[0].right.triangles;
        const a2 = p.scales[1].left.circles - p.scales[1].right.circles;
        const b2 = p.scales[1].left.triangles - p.scales[1].right.triangles;
        expect(a1 * b2 - a2 * b1).not.toBe(0);
      }
    }

    expect(seenShapes.has('circle')).toBe(true);
    expect(seenShapes.has('triangle')).toBe(true);
  });
});
