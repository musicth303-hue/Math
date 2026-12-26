import { describe, expect, it } from 'vitest';
import { generateQuestion, GENERATOR_MAP } from '../generators';
import { MODE_GUIDE_MAP, MODE_IDS } from '../modeGuides';
import { createSeededRng } from '../rng';
import {
  createDefaultState,
  getModeSummaryStats,
  importStateJson,
  recordSession,
} from '../storage';
import {
  appendPoint,
  clearStrokes,
  startStroke,
  undoStroke,
  type Stroke,
} from '../../components/scratchpadState';

describe('wave 2 generators', () => {
  it('registers estimation and algebra in GENERATOR_MAP and modeGuides', () => {
    expect(GENERATOR_MAP.has('estimation')).toBe(true);
    expect(GENERATOR_MAP.has('algebra')).toBe(true);
    expect(MODE_IDS).toContain('estimation');
    expect(MODE_IDS).toContain('algebra');

    for (const mode of ['estimation', 'algebra'] as const) {
      const guide = MODE_GUIDE_MAP.get(mode);
      expect(guide).toBeDefined();
      expect(guide!.title.length).toBeGreaterThan(0);
      expect(guide!.goal.length).toBeGreaterThan(0);
      expect(guide!.doList.length).toBeGreaterThanOrEqual(2);
      expect(guide!.avoidList.length).toBeGreaterThanOrEqual(2);
      expect(guide!.quickTip.length).toBeGreaterThan(0);
    }
  });

  it('estimation generates valid SVG visual specs and 4 unique choice options', () => {
    const rng = createSeededRng(505);
    const seenKinds = new Set<string>();

    for (let level = 0; level <= 40; level++) {
      for (let k = 0; k < 6; k++) {
        const q = generateQuestion('estimation', level, rng);
        expect(q.mode).toBe('estimation');
        expect(q.level).toBe(level);
        expect(q.inputType).toBe('choice');
        expect(q.options).toBeDefined();
        expect(q.options!.length).toBe(4);
        expect(new Set(q.options!).size).toBe(4);
        expect(q.options!).toContain(q.answer);
        expect(q.visual).toBeDefined();
        expect(q.explain.length).toBeGreaterThan(0);

        seenKinds.add(q.visual!.kind);
        if (q.visual!.kind === 'angle') {
          expect(q.visual!.degrees).toBeGreaterThanOrEqual(15);
          expect(q.visual!.degrees).toBeLessThanOrEqual(170);
        } else if (q.visual!.kind === 'bar' || q.visual!.kind === 'pie') {
          expect(q.visual!.percent).toBeGreaterThanOrEqual(5);
          expect(q.visual!.percent).toBeLessThanOrEqual(95);
        } else if (q.visual!.kind === 'area') {
          expect(q.visual!.ratio).toBeGreaterThan(1);
        }
      }
    }

    expect(seenKinds.has('angle')).toBe(true);
    expect(seenKinds.has('bar')).toBe(true);
    expect(seenKinds.has('pie')).toBe(true);
    expect(seenKinds.has('area')).toBe(true);
  });

  it('algebra produces clean integer or unique 4-choice answers across levels 0..40', () => {
    const rng = createSeededRng(606);
    let sawNumber = false;
    let sawChoice = false;

    for (let level = 0; level <= 40; level++) {
      for (let k = 0; k < 6; k++) {
        const q = generateQuestion('algebra', level, rng);
        expect(q.mode).toBe('algebra');
        expect(q.level).toBe(level);
        expect(q.prompt.length).toBeGreaterThan(0);
        expect(q.explain.length).toBeGreaterThan(0);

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
  });
});

describe('storage modeStats backward compatibility', () => {
  it('preserves legacy schemaVersion 1 saves and backfills modeStats from history', () => {
    const legacy = JSON.stringify({
      schemaVersion: 1,
      ratings: { arithmetic: 24, compare: 18, sequence: 15, operators: 12 },
      bestScores: { arithmetic: 900, compare: 650, sequence: 500, operators: 400 },
      history: [
        {
          id: 'h1',
          mode: 'arithmetic',
          playedAt: 1000,
          durationSec: 60,
          score: 900,
          accuracy: 90,
          avgResponseMs: 2500,
          totalCount: 10,
          correctCount: 9,
          ratingBefore: 22,
          ratingAfter: 24,
        },
        {
          id: 'h2',
          mode: 'compare',
          playedAt: 2000,
          durationSec: 60,
          score: 650,
          accuracy: 80,
          avgResponseMs: 3000,
          totalCount: 5,
          correctCount: 4,
          ratingBefore: 17,
          ratingAfter: 18,
        },
      ],
      dismissedGuides: ['arithmetic'],
    });

    const parsed = importStateJson(legacy);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // Existing records/ratings are never overwritten
    expect(parsed.state.ratings.arithmetic).toBe(24);
    expect(parsed.state.bestScores.arithmetic).toBe(900);
    expect(parsed.state.ratings.estimation).toBe(8);
    expect(parsed.state.ratings.algebra).toBe(8);
    expect(parsed.state.bestScores.estimation).toBe(0);
    expect(parsed.state.bestScores.algebra).toBe(0);

    const arithStats = getModeSummaryStats(parsed.state, 'arithmetic');
    expect(arithStats.sessions).toBe(1);
    expect(arithStats.accuracy).toBe(90);
    expect(arithStats.avgResponseMs).toBe(2500);

    const estStats = getModeSummaryStats(parsed.state, 'estimation');
    expect(estStats.sessions).toBe(0);
    expect(estStats.accuracy).toBeNull();
    expect(estStats.avgResponseMs).toBeNull();
  });

  it('accumulates modeStats across recorded sessions', () => {
    let state = createDefaultState();
    state = recordSession(state, {
      id: 's1',
      mode: 'algebra',
      playedAt: 1000,
      durationSec: 60,
      score: 400,
      accuracy: 80,
      avgResponseMs: 3000,
      totalCount: 10,
      correctCount: 8,
      ratingBefore: 8,
      ratingAfter: 9,
    });
    state = recordSession(state, {
      id: 's2',
      mode: 'algebra',
      playedAt: 2000,
      durationSec: 60,
      score: 600,
      accuracy: 100,
      avgResponseMs: 2000,
      totalCount: 10,
      correctCount: 10,
      ratingBefore: 9,
      ratingAfter: 11,
    });

    const stats = getModeSummaryStats(state, 'algebra');
    expect(stats.sessions).toBe(2);
    expect(stats.totalCount).toBe(20);
    expect(stats.accuracy).toBe(90);
    expect(stats.avgResponseMs).toBe(2500);
  });
});

describe('scratchpadState helpers', () => {
  it('supports starting strokes, appending points, undo, and clear immutably', () => {
    const empty: Stroke[] = [];
    const s1 = startStroke(empty, { x: 10, y: 20 });
    const s2 = appendPoint(s1, { x: 30, y: 40 });
    const s3 = startStroke(s2, { x: 50, y: 60 });

    expect(empty.length).toBe(0);
    expect(s2.length).toBe(1);
    expect(s2[0]).toEqual([
      { x: 10, y: 20 },
      { x: 30, y: 40 },
    ]);
    expect(s3.length).toBe(2);

    const afterUndo = undoStroke(s3);
    expect(afterUndo.length).toBe(1);
    expect(undoStroke(empty)).toEqual([]);
    expect(clearStrokes()).toEqual([]);
  });
});
