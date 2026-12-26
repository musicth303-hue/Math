import { describe, expect, it } from 'vitest';
import { generateFlashSequence } from '../flashEngine';
import { generateQuestion, GENERATOR_MAP } from '../generators';
import {
  ALL_MODE_IDS,
  MINI_GAME_IDS,
  MODE_GUIDE_MAP,
  MODE_IDS,
} from '../modeGuides';
import {
  PRIME_FACTORS,
  generatePrimePuzzle,
  tryDivideByPrime,
} from '../primeEngine';
import { createSeededRng } from '../rng';
import {
  checkSchulteTap,
  generateSchulteGrid,
  type SchulteSize,
} from '../schulteEngine';
import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  createDefaultState,
  importStateJson,
  recordSchulteBestTime,
  recordSession,
} from '../storage';

describe('v5 registry and mode guides', () => {
  it('registers fractions and numtheory in GENERATOR_MAP and all 11 modes in MODE_GUIDE_MAP', () => {
    expect(GENERATOR_MAP.has('fractions')).toBe(true);
    expect(GENERATOR_MAP.has('numtheory')).toBe(true);
    expect(MODE_IDS).toContain('fractions');
    expect(MODE_IDS).toContain('numtheory');
    expect(MINI_GAME_IDS).toEqual(['prime', 'schulte', 'flash']);
    expect(ALL_MODE_IDS.length).toBe(11);

    for (const mode of ALL_MODE_IDS) {
      const guide = MODE_GUIDE_MAP.get(mode);
      expect(guide).toBeDefined();
      expect(guide!.title.length).toBeGreaterThan(0);
      expect(guide!.goal.length).toBeGreaterThan(0);
      expect(guide!.doList.length).toBeGreaterThanOrEqual(2);
      expect(guide!.avoidList.length).toBeGreaterThanOrEqual(2);
      expect(guide!.quickTip.length).toBeGreaterThan(0);
    }
  });
});

describe('fractions generator (v5)', () => {
  it('generates clean numeric or unique choice answers with explanations across levels 0..40', () => {
    const rng = createSeededRng(5001);
    let sawNumber = false;
    let sawChoice = false;
    let sawCompare = false;

    for (let level = 0; level <= 40; level++) {
      for (let k = 0; k < 8; k++) {
        const q = generateQuestion('fractions', level, rng);
        expect(q.mode).toBe('fractions');
        expect(q.level).toBe(level);
        expect(q.prompt.length).toBeGreaterThan(0);
        expect(q.explain.length).toBeGreaterThan(0);

        if (q.inputType === 'number') {
          sawNumber = true;
          expect(Number.isInteger(Number(q.answer))).toBe(true);
        } else if (q.inputType === 'choice') {
          sawChoice = true;
          expect(q.options).toBeDefined();
          expect(q.options!).toContain(q.answer);
          expect(new Set(q.options!).size).toBe(q.options!.length);
          if (q.options!.length === 3) {
            sawCompare = true;
            expect(q.options).toEqual(['A', '=', 'B']);
            const parts = q.subPrompt!.split('|').map((s) => s.trim());
            expect(parts.length).toBe(2);
            expect(parts[0]).not.toBe(parts[1]);
          } else {
            expect(q.options!.length).toBe(4);
          }
        } else {
          throw new Error(`Unexpected inputType: ${q.inputType}`);
        }
      }
    }

    expect(sawNumber).toBe(true);
    expect(sawChoice).toBe(true);
    expect(sawCompare).toBe(true);
  });
});

describe('numtheory generator (v5)', () => {
  it('generates divisibility, gcd/lcm, and base conversion questions across levels 0..40', () => {
    const rng = createSeededRng(5002);
    let sawNumber = false;
    let sawChoice = false;
    let sawBaseConv = false;
    let sawGcdLcm = false;
    let sawDiv = false;

    for (let level = 0; level <= 40; level++) {
      for (let k = 0; k < 10; k++) {
        const q = generateQuestion('numtheory', level, rng);
        expect(q.mode).toBe('numtheory');
        expect(q.level).toBe(level);
        expect(q.prompt.length).toBeGreaterThan(0);
        expect(q.explain.length).toBeGreaterThan(0);

        if (q.prompt.includes('nhị phân') || q.prompt.includes('Hex') || q.prompt.includes('₂') || q.prompt.includes('₁₆')) {
          sawBaseConv = true;
        }
        if (q.prompt.includes('ƯCLN') || q.prompt.includes('BCNN')) {
          sawGcdLcm = true;
        }
        if (q.prompt.includes('chia hết')) {
          sawDiv = true;
        }

        if (q.inputType === 'number') {
          sawNumber = true;
          expect(Number.isInteger(Number(q.answer))).toBe(true);
        } else if (q.inputType === 'choice') {
          sawChoice = true;
          expect(q.options).toBeDefined();
          expect(q.options!.length).toBe(4);
          expect(new Set(q.options!).size).toBe(4);
          expect(q.options!).toContain(q.answer);
        } else {
          throw new Error(`Unexpected inputType: ${q.inputType}`);
        }
      }
    }

    expect(sawNumber).toBe(true);
    expect(sawChoice).toBe(true);
    expect(sawBaseConv).toBe(true);
    expect(sawGcdLcm).toBe(true);
    expect(sawDiv).toBe(true);
  });
});

describe('primeEngine (Chẻ Nguyên Tố)', () => {
  it('always generates composites formed exclusively from {2,3,5,7,11,13}', () => {
    const rng = createSeededRng(5003);
    const allowedSet = new Set<number>(PRIME_FACTORS);

    for (let level = 0; level <= 40; level++) {
      for (let k = 0; k < 10; k++) {
        const puzzle = generatePrimePuzzle(level, rng);
        expect(puzzle.level).toBe(level);
        expect(puzzle.factors.length).toBeGreaterThanOrEqual(2);
        const prod = puzzle.factors.reduce((acc, f) => acc * f, 1);
        expect(puzzle.value).toBe(prod);
        for (const f of puzzle.factors) {
          expect(allowedSet.has(f)).toBe(true);
        }
      }
    }
  });

  it('divides cleanly on valid prime factors and rejects invalid ones', () => {
    expect(tryDivideByPrime(42, 2)).toEqual({ ok: true, next: 21 });
    expect(tryDivideByPrime(21, 3)).toEqual({ ok: true, next: 7 });
    expect(tryDivideByPrime(7, 7)).toEqual({ ok: true, next: 1 });
    expect(tryDivideByPrime(21, 5)).toEqual({ ok: false, next: 21 });
    expect(tryDivideByPrime(1, 2)).toEqual({ ok: false, next: 1 });
  });
});

describe('schulteEngine (Bảng Schulte)', () => {
  it('generates shuffled grids containing exact range 1..size^2', () => {
    const rng = createSeededRng(5004);
    for (const size of [3, 4, 5] as SchulteSize[]) {
      const grid = generateSchulteGrid(size, rng);
      expect(grid.size).toBe(size);
      expect(grid.total).toBe(size * size);
      expect(grid.cells.length).toBe(size * size);
      const sorted = grid.cells.slice().sort((a, b) => a - b);
      expect(sorted).toEqual(Array.from({ length: size * size }, (_, i) => i + 1));
    }
  });

  it('validates sequential taps from 1 to N and detects completion', () => {
    expect(checkSchulteTap(1, 2, 9)).toEqual({ ok: false, completed: false, nextExpected: 1 });
    expect(checkSchulteTap(1, 1, 9)).toEqual({ ok: true, completed: false, nextExpected: 2 });
    expect(checkSchulteTap(9, 9, 9)).toEqual({ ok: true, completed: true, nextExpected: 10 });
  });
});

describe('flashEngine (Flash Anzan)', () => {
  it('generates sequences of 3..8 numbers with displayMs in 600..1200 and accurate sum', () => {
    const rng = createSeededRng(5005);
    const seenLengths = new Set<number>();

    for (let level = 0; level <= 40; level++) {
      for (let k = 0; k < 5; k++) {
        const seq = generateFlashSequence(level, rng);
        expect(seq.level).toBe(level);
        expect(seq.numbers.length).toBeGreaterThanOrEqual(3);
        expect(seq.numbers.length).toBeLessThanOrEqual(8);
        expect(seq.displayMs).toBeGreaterThanOrEqual(600);
        expect(seq.displayMs).toBeLessThanOrEqual(1200);
        expect(seq.gapMs).toBeGreaterThanOrEqual(120);
        const realSum = seq.numbers.reduce((acc, n) => acc + n, 0);
        expect(seq.sum).toBe(realSum);
        seenLengths.add(seq.numbers.length);
      }
    }

    expect(seenLengths.size).toBeGreaterThanOrEqual(4);
  });
});

describe('storage v5 compatibility', () => {
  it('keeps STORAGE_KEY and schemaVersion unchanged and tracks schulteBestTimes', () => {
    expect(STORAGE_KEY).toBe('mathreflex40_state');
    expect(SCHEMA_VERSION).toBe(1);

    let state = createDefaultState();
    state = recordSchulteBestTime(state, 3, 5200);
    expect(state.schulteBestTimes?.['3']).toBe(5200);
    // Worse time must not overwrite better time
    state = recordSchulteBestTime(state, 3, 6400);
    expect(state.schulteBestTimes?.['3']).toBe(5200);
    // Faster time replaces best time
    state = recordSchulteBestTime(state, 3, 4100);
    expect(state.schulteBestTimes?.['3']).toBe(4100);

    // Record mini-game session safely
    state = recordSession(state, {
      id: 'prime-1',
      mode: 'prime',
      playedAt: 1000,
      durationSec: 60,
      score: 450,
      accuracy: 92,
      avgResponseMs: 1800,
      totalCount: 12,
      correctCount: 11,
      ratingBefore: 8,
      ratingAfter: 9,
    });
    expect(state.bestScores.prime).toBe(450);

    const parsed = importStateJson(JSON.stringify(state));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.schulteBestTimes?.['3']).toBe(4100);
      expect(parsed.state.bestScores.prime).toBe(450);
    }
  });
});
