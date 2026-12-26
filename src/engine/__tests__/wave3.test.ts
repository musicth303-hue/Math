import { describe, expect, it } from 'vitest';
import { ADAPTIVE_GUIDE, MODE_IDS } from '../modeGuides';
import { createSeededRng } from '../rng';
import {
  getRatingTier,
  pickWeakestModes,
  selectAdaptiveMode,
} from '../sessionEngine';
import { createDefaultState, importStateJson } from '../storage';

describe('rating tiers 0..40', () => {
  it('maps every rating band to the exact Vietnamese tier title', () => {
    expect(getRatingTier(0)).toBe('Khởi động');
    expect(getRatingTier(9)).toBe('Khởi động');
    expect(getRatingTier(10)).toBe('Tăng tốc');
    expect(getRatingTier(19)).toBe('Tăng tốc');
    expect(getRatingTier(20)).toBe('Sắc bén');
    expect(getRatingTier(29)).toBe('Sắc bén');
    expect(getRatingTier(30)).toBe('Phản xạ HSG');
    expect(getRatingTier(39)).toBe('Phản xạ HSG');
    expect(getRatingTier(40)).toBe('Cực hạn');
  });
});

describe('adaptive workout selection', () => {
  it('provides a complete guide for adaptive mode', () => {
    expect(ADAPTIVE_GUIDE.title.length).toBeGreaterThan(0);
    expect(ADAPTIVE_GUIDE.goal.length).toBeGreaterThan(0);
    expect(ADAPTIVE_GUIDE.doList.length).toBeGreaterThanOrEqual(2);
    expect(ADAPTIVE_GUIDE.avoidList.length).toBeGreaterThanOrEqual(2);
  });

  it('returns empty weakest list when there is no history data', () => {
    const state = createDefaultState();
    expect(pickWeakestModes(state.modeStats, state.ratings)).toEqual([]);
  });

  it('spreads selections across all 6 modes when no stats exist', () => {
    const state = createDefaultState();
    const rng = createSeededRng(707);
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      seen.add(selectAdaptiveMode(state.modeStats, state.ratings, rng));
    }
    expect(seen.size).toBe(MODE_IDS.length);
  });

  it('identifies the 2 weakest/slowest modes and biases ~60% of picks toward them', () => {
    const state = createDefaultState();
    // Strong modes: high accuracy, fast
    state.modeStats.arithmetic = {
      sessions: 3,
      totalCount: 30,
      correctCount: 29,
      totalResponseMs: 30 * 2200,
    };
    state.modeStats.compare = {
      sessions: 3,
      totalCount: 30,
      correctCount: 28,
      totalResponseMs: 30 * 2000,
    };
    state.modeStats.estimation = {
      sessions: 2,
      totalCount: 20,
      correctCount: 19,
      totalResponseMs: 20 * 2400,
    };
    state.modeStats.operators = {
      sessions: 2,
      totalCount: 20,
      correctCount: 18,
      totalResponseMs: 20 * 3200,
    };
    // Weak/slow modes
    state.modeStats.sequence = {
      sessions: 2,
      totalCount: 20,
      correctCount: 10,
      totalResponseMs: 20 * 6500,
    };
    state.modeStats.algebra = {
      sessions: 2,
      totalCount: 20,
      correctCount: 11,
      totalResponseMs: 20 * 7800,
    };

    const weakest = pickWeakestModes(state.modeStats, state.ratings);
    expect(weakest.length).toBe(2);
    expect(weakest).toContain('sequence');
    expect(weakest).toContain('algebra');

    const rng = createSeededRng(909);
    const total = 400;
    let weakHits = 0;
    let otherHits = 0;
    for (let i = 0; i < total; i++) {
      const m = selectAdaptiveMode(state.modeStats, state.ratings, rng);
      if (weakest.includes(m)) weakHits += 1;
      else otherHits += 1;
    }

    const ratio = weakHits / total;
    expect(ratio).toBeGreaterThanOrEqual(0.5);
    expect(ratio).toBeLessThanOrEqual(0.7);
    expect(otherHits).toBeGreaterThan(0);
  });
});

describe('storage wave 3 backward compatibility', () => {
  it('defaults soundEnabled and hapticsEnabled to true for legacy schemaVersion 1 saves', () => {
    const legacy = JSON.stringify({
      schemaVersion: 1,
      ratings: { arithmetic: 25, compare: 19 },
      bestScores: { arithmetic: 1200 },
      history: [],
      preferences: { durationSec: 90, rangeId: '11-20' },
    });

    const res = importStateJson(legacy);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.ratings.arithmetic).toBe(25);
    expect(res.state.bestScores.arithmetic).toBe(1200);
    expect(res.state.preferences.durationSec).toBe(90);
    expect(res.state.preferences.rangeId).toBe('11-20');
    expect(res.state.preferences.soundEnabled).toBe(true);
    expect(res.state.preferences.hapticsEnabled).toBe(true);
  });

  it('preserves explicit false soundEnabled/hapticsEnabled preferences', () => {
    const state = createDefaultState();
    state.preferences.soundEnabled = false;
    state.preferences.hapticsEnabled = false;
    const res = importStateJson(JSON.stringify(state));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.preferences.soundEnabled).toBe(false);
    expect(res.state.preferences.hapticsEnabled).toBe(false);
  });
});
