import { describe, expect, it } from 'vitest';
import {
  createDefaultState,
  dismissGuide,
  exportStateJson,
  importStateJson,
  loadState,
  recordSession,
  saveState,
  SCHEMA_VERSION,
  STORAGE_KEY,
  type StorageAdapter,
} from '../storage';
import { MODE_GUIDE_MAP, MODE_IDS } from '../modeGuides';

function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe('modeGuides', () => {
  it('provides complete training guides for all 8 generator modes', () => {
    expect(MODE_IDS).toEqual([
      'arithmetic',
      'compare',
      'sequence',
      'operators',
      'estimation',
      'algebra',
      'fractions',
      'numtheory',
    ]);
    for (const mode of MODE_IDS) {
      const guide = MODE_GUIDE_MAP.get(mode);
      expect(guide).toBeDefined();
      expect(guide!.title.length).toBeGreaterThan(0);
      expect(guide!.goal.length).toBeGreaterThan(0);
      expect(guide!.doList.length).toBeGreaterThan(0);
      expect(guide!.avoidList.length).toBeGreaterThan(0);
      expect(guide!.quickTip.length).toBeGreaterThan(0);
    }
  });
});

describe('storage', () => {
  it('returns default schemaVersion 1 state when storage is empty or corrupted', () => {
    const mem = createMemoryStorage();
    const initial = loadState(mem);
    expect(initial.schemaVersion).toBe(SCHEMA_VERSION);
    expect(initial.history).toEqual([]);
    expect(initial.dismissedGuides).toEqual([]);

    mem.setItem(STORAGE_KEY, '{not valid json');
    expect(loadState(mem)).toEqual(createDefaultState());
  });

  it('survives throwing storage adapters safely via try/catch', () => {
    const broken: StorageAdapter = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadState(broken)).toEqual(createDefaultState());
    expect(saveState(createDefaultState(), broken)).toBe(false);
  });

  it('records sessions, updates best score/rating, and caps history at 20', () => {
    let state = createDefaultState();
    for (let i = 1; i <= 25; i++) {
      state = recordSession(state, {
        id: `s-${i}`,
        mode: 'arithmetic',
        playedAt: 1000 + i,
        durationSec: 60,
        score: i * 10,
        accuracy: 85,
        avgResponseMs: 2500,
        totalCount: 10,
        correctCount: 8,
        ratingBefore: 8,
        ratingAfter: Math.min(40, 8 + Math.floor(i / 5)),
      });
    }
    expect(state.bestScores.arithmetic).toBe(250);
    expect(state.ratings.arithmetic).toBe(13);
    expect(state.history.length).toBe(20);
    expect(state.history[0].id).toBe('s-25');
  });

  it('dismisses guide flags without duplicates and round-trips JSON export/import', () => {
    const mem = createMemoryStorage();
    let state = createDefaultState();
    state = dismissGuide(state, 'compare');
    state = dismissGuide(state, 'compare');
    expect(state.dismissedGuides).toEqual(['compare']);

    expect(saveState(state, mem)).toBe(true);
    expect(loadState(mem).dismissedGuides).toEqual(['compare']);

    const json = exportStateJson(state);
    const parsed = importStateJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.schemaVersion).toBe(1);
      expect(parsed.state.dismissedGuides).toEqual(['compare']);
    }

    // Legacy backup without dismissedGuides or preferences stays compatible
    const legacy = importStateJson(
      JSON.stringify({
        ratings: { arithmetic: 55, compare: -3 },
        bestScores: { arithmetic: 400 },
        history: [],
      })
    );
    expect(legacy.ok).toBe(true);
    if (legacy.ok) {
      expect(legacy.state.ratings.arithmetic).toBe(40);
      expect(legacy.state.ratings.compare).toBe(0);
      expect(legacy.state.bestScores.arithmetic).toBe(400);
      expect(legacy.state.dismissedGuides).toEqual([]);
    }

    expect(importStateJson('invalid').ok).toBe(false);
  });
});
