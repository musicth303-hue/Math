// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import vm from 'node:vm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EstimationVisual } from '../../components/EstimationVisual';
import { generateQuestion } from '../generators';
import {
  generateMathlerPuzzle,
  validateMathlerGuess,
} from '../mathlerEngine';
import { advanceRaindrops, type RaindropItem } from '../raindropsEngine';
import {
  applyEloDelta,
  applyRatingDelta,
  calculateQuestionScore,
  getEloRankInfo,
} from '../sessionEngine';
import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  createDefaultState,
  getModeSummaryStats,
  importStateJson,
  recordAdaptiveSession,
  recordCalcudokuBestTime,
  recordSchulteBestTime,
  recordSession,
  recordSumpleteBestTime,
} from '../storage';

function readRepoFile(relPath: string): string {
  const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
  return readFileSync(resolve(cwd, relPath), 'utf8');
}

function makeSequenceRng(values: number[], fallback = 0): () => number {
  let idx = 0;
  return () => {
    if (idx < values.length) {
      return values[idx++];
    }
    return fallback;
  };
}

describe('audit 1: storage & save safety', () => {
  it('keeps STORAGE_KEY and SCHEMA_VERSION invariants', () => {
    expect(STORAGE_KEY).toBe('mathreflex40_state');
    expect(SCHEMA_VERSION).toBe(1);
  });

  it('preserves dismissedGuides, onboardingSeen, and uncapped elo when importing partial JSON over existing state', () => {
    const existing = createDefaultState();
    existing.onboardingSeen = true;
    existing.dismissedGuides = ['arithmetic', 'angles'];
    existing.elo = 2450;
    existing.schulteBestTimes = { '3': 4200 };
    existing.sumpleteBestTimes = { '4': 16000 };
    existing.calcudokuBestTimes = { '3': 21000 };
    existing.bestScores.arithmetic = 900;

    const partialJson = JSON.stringify({
      bestScores: { compare: 320 },
    });

    const res = importStateJson(partialJson, existing);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.onboardingSeen).toBe(true);
    expect(res.state.dismissedGuides).toEqual(['arithmetic', 'angles']);
    expect(res.state.elo).toBe(2450);
    expect(res.state.bestScores.arithmetic).toBe(900);
    expect(res.state.bestScores.compare).toBe(320);
    expect(res.state.schulteBestTimes?.['3']).toBe(4200);
    expect(res.state.sumpleteBestTimes?.['4']).toBe(16000);
    expect(res.state.calcudokuBestTimes?.['3']).toBe(21000);
  });

  it('clamps corrupted correctCount <= totalCount for history and modeStats', () => {
    const badJson = JSON.stringify({
      modeStats: {
        arithmetic: {
          sessions: 2,
          totalCount: 10,
          correctCount: 99,
          totalResponseMs: 25000,
        },
      },
      history: [
        {
          id: 'h-1',
          mode: 'arithmetic',
          playedAt: 1000,
          durationSec: 60,
          score: 100,
          accuracy: 100,
          avgResponseMs: 2000,
          totalCount: 5,
          correctCount: 50,
          ratingBefore: 8,
          ratingAfter: 9,
        },
      ],
    });

    const res = importStateJson(badJson);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.modeStats.arithmetic.correctCount).toBe(10);
    expect(getModeSummaryStats(res.state, 'arithmetic').accuracy).toBe(100);
    expect(res.state.history[0].correctCount).toBe(5);
  });

  it('does not double-count modeStats when importing legacy backup with history and no modeStats', () => {
    const existing = createDefaultState();
    existing.modeStats.arithmetic = {
      sessions: 1,
      totalCount: 10,
      correctCount: 8,
      totalResponseMs: 20000,
    };

    const legacyWithHistory = JSON.stringify({
      ratings: { arithmetic: 12 },
      bestScores: { arithmetic: 500 },
      history: [
        {
          id: 'legacy-1',
          mode: 'arithmetic',
          playedAt: 1000,
          durationSec: 60,
          score: 500,
          accuracy: 80,
          avgResponseMs: 2000,
          totalCount: 10,
          correctCount: 8,
          ratingBefore: 10,
          ratingAfter: 12,
        },
      ],
    });

    const res = importStateJson(legacyWithHistory, existing);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.modeStats.arithmetic.sessions).toBe(1);
    expect(res.state.modeStats.arithmetic.totalCount).toBe(10);
    expect(res.state.modeStats.arithmetic.correctCount).toBe(8);
  });

  it('guards recordSession and recordAdaptiveSession against NaN / Infinity / invalid values', () => {
    let state = createDefaultState();
    state.ratings.arithmetic = 24;
    state.bestScores.arithmetic = 650;
    state.adaptiveBestScore = 880;
    state.modeStats.arithmetic = {
      sessions: 3,
      totalCount: 30,
      correctCount: 27,
      totalResponseMs: 60000,
    };

    state = recordSession(
      state,
      {
        id: 'bad-nan',
        mode: 'arithmetic',
        playedAt: Number.NaN,
        durationSec: 60,
        score: Number.NaN,
        accuracy: Number.NaN,
        avgResponseMs: Number.NaN,
        totalCount: 5,
        correctCount: Number.NaN,
        ratingBefore: 24,
        ratingAfter: Number.NaN,
      },
      Number.NaN
    );

    expect(Number.isFinite(state.bestScores.arithmetic)).toBe(true);
    expect(state.bestScores.arithmetic).toBe(650);
    expect(state.ratings.arithmetic).toBe(24);
    expect(Number.isFinite(state.modeStats.arithmetic.correctCount)).toBe(true);
    expect(Number.isFinite(state.modeStats.arithmetic.totalResponseMs)).toBe(true);
    expect(state.elo).toBe(1200);
    expect(state.history[0].score).toBe(0);
    expect(state.history[0].accuracy).toBe(0);

    state = recordAdaptiveSession(state, {
      score: Number.NaN,
      perMode: {
        arithmetic: {
          totalCount: 3,
          correctCount: Number.NaN,
          totalResponseMs: Number.POSITIVE_INFINITY,
        },
      },
      ratingDelta: Number.NaN,
      eloAfter: Number.POSITIVE_INFINITY,
    });

    expect(state.adaptiveBestScore).toBe(880);
    expect(Number.isFinite(state.modeStats.arithmetic.correctCount)).toBe(true);
    expect(Number.isFinite(state.modeStats.arithmetic.totalResponseMs)).toBe(true);
    expect(state.elo).toBe(1200);
  });

  it('rejects NaN, Infinity, 0, and negative values for best time records', () => {
    let state = createDefaultState();
    state = recordSchulteBestTime(state, 3, 5400);
    state = recordSumpleteBestTime(state, 4, 18000);
    state = recordCalcudokuBestTime(state, 3, 25000);

    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, 0, -500]) {
      state = recordSchulteBestTime(state, 3, bad);
      state = recordSumpleteBestTime(state, 4, bad);
      state = recordCalcudokuBestTime(state, 3, bad);
    }

    expect(state.schulteBestTimes?.['3']).toBe(5400);
    expect(state.sumpleteBestTimes?.['4']).toBe(18000);
    expect(state.calcudokuBestTimes?.['3']).toBe(25000);

    const fresh = createDefaultState();
    expect(recordSchulteBestTime(fresh, 4, Number.NaN).schulteBestTimes?.['4']).toBeUndefined();
    expect(recordSumpleteBestTime(fresh, 5, 0).sumpleteBestTimes?.['5']).toBeUndefined();
    expect(
      recordCalcudokuBestTime(fresh, 4, Number.POSITIVE_INFINITY).calcudokuBestTimes?.['4']
    ).toBeUndefined();
  });
});

describe('audit 2: math correctness, edge cases & SVG bounds', () => {
  it('numtheory divisibility-by-9 missing digit is strictly in 1..8 even when last digit starts at 9', () => {
    // roll=0 -> divisibility, pick([3,4,7,8,9,11]) at 0.7 -> 9, 0.1 < 0.45 -> missing digit, digits=[1,8,9]
    const rng = makeSequenceRng([0, 0.7, 0.1, 0, 0.85, 0.95]);
    const q = generateQuestion('numtheory', 30, rng);

    expect(q.subPrompt).toContain('0 < x < 9');
    const ans = Number(q.answer);
    expect(ans).toBeGreaterThanOrEqual(1);
    expect(ans).toBeLessThanOrEqual(8);
  });

  it('mathler level<=20 fallback secrets always match length 5 and are solvable', () => {
    // Pattern 4 in tryBuildLen5 (ab/c+d) previously always produced 6 chars and hit FALLBACK_LEN5
    // containing 6-char strings ('72/8+6', '54/6+8', '36/4+7')
    const rng = makeSequenceRng([], 0.55);
    const pattern4Rng = (() => {
      let i = 0;
      const patternCycle = [0.95, 0.1, 0.5, 0.5]; // pattern=4 (0.95 -> 4), then valid division values
      return () => {
        const v = patternCycle[i % patternCycle.length];
        i += 1;
        return v;
      };
    })();

    const puzzleA = generateMathlerPuzzle(15, rng);
    expect(puzzleA.length).toBe(5);
    expect(puzzleA.secret.length).toBe(5);
    expect(validateMathlerGuess(puzzleA.secret, puzzleA.target, puzzleA.length).valid).toBe(true);

    const puzzleB = generateMathlerPuzzle(15, pattern4Rng);
    expect(puzzleB.length).toBe(5);
    expect(puzzleB.secret.length).toBe(5);
    expect(validateMathlerGuess(puzzleB.secret, puzzleB.target, puzzleB.length).valid).toBe(true);
  });

  it('advanceRaindrops safely ignores non-finite dtSec instead of poisoning drop y with NaN', () => {
    const drops: RaindropItem[] = [
      { id: 1, prompt: '2 + 3', answer: 5, lane: 1, xPercent: 50, y: 20, speedPerSec: 10, level: 4 },
    ];
    const res = advanceRaindrops(drops, Number.NaN);
    expect(res.active[0].y).toBe(20);
    expect(res.missed).toHaveLength(0);
  });

  it('sessionEngine handles combo=0 and non-finite elo/rating safely', () => {
    const scoreCombo0 = calculateQuestionScore({
      correct: true,
      combo: 0,
      responseMs: 2000,
      level: 10,
    });
    const scoreCombo1 = calculateQuestionScore({
      correct: true,
      combo: 1,
      responseMs: 2000,
      level: 10,
    });
    expect(scoreCombo0).toBe(scoreCombo1);
    expect(getEloRankInfo(Number.NaN).title).toBe('Khởi động');
    expect(applyEloDelta(1400, Number.NaN)).toBe(1400);
    expect(applyRatingDelta(20, Number.NaN)).toBe(20);
  });

  it('EstimationVisual angle rays stay inside SVG viewBox even at startDeg = -35', () => {
    const html = renderToStaticMarkup(
      createElement(EstimationVisual, {
        visual: { kind: 'angle', degrees: 150, startDeg: -35 },
      })
    );
    const viewBoxMatch = html.match(/viewBox="0 0 (\d+) (\d+)"/);
    expect(viewBoxMatch).not.toBeNull();
    const vbW = Number(viewBoxMatch![1]);
    const vbH = Number(viewBoxMatch![2]);

    const lineMatches = [...html.matchAll(/<line[^>]*x2="([^"]+)"[^>]*y2="([^"]+)"/g)];
    expect(lineMatches.length).toBe(2);
    for (const m of lineMatches) {
      const x2 = Number(m[1]);
      const y2 = Number(m[2]);
      expect(x2).toBeGreaterThanOrEqual(2);
      expect(x2).toBeLessThanOrEqual(vbW - 2);
      expect(y2).toBeGreaterThanOrEqual(2);
      expect(y2).toBeLessThanOrEqual(vbH - 2);
    }
  });
});

describe('audit 3: timer cleanup & double-submit race guards', () => {
  it('Timer clears its scheduled expire timeout on unmount/pause/reset', () => {
    const src = readRepoFile('src/components/Timer.tsx');
    expect(src).toContain('expireTimeoutRef');
    expect(src).toContain('clearTimeout(expireTimeoutRef.current)');
  });

  it('swUpdate ignores initial clients.claim() controllerchange when no prior controller existed', () => {
    const src = readRepoFile('src/swUpdate.ts');
    expect(src).toContain('hadController');
    expect(src).toContain('refreshingRef');
  });

  it('interactive play screens guard synchronous double-submit and track transient shake/flash timeouts', () => {
    expect(readRepoFile('src/components/PlayScreen.tsx')).toContain('submittedRef');
    expect(readRepoFile('src/components/FlashPlayScreen.tsx')).toContain('submittedRef');
    expect(readRepoFile('src/components/BalancePlayScreen.tsx')).toContain('submittedRef');
    expect(readRepoFile('src/components/AnglesPlayScreen.tsx')).toContain('submittedRef');
    expect(readRepoFile('src/components/PrimePlayScreen.tsx')).toContain('doneRef');
    expect(readRepoFile('src/components/NBackPlayScreen.tsx')).toContain('submittedRef');
    expect(readRepoFile('src/components/SchultePlayScreen.tsx')).toContain('completedRef');
    expect(readRepoFile('src/components/SumpletePlayScreen.tsx')).toContain('completedRef');
    expect(readRepoFile('src/components/CalcudokuPlayScreen.tsx')).toContain('completedRef');

    const game24 = readRepoFile('src/components/Game24PlayScreen.tsx');
    expect(game24).toContain('shakeTimerRef');
    expect(game24).toContain('solvedRef');

    const mathler = readRepoFile('src/components/MathlerPlayScreen.tsx');
    expect(mathler).toContain('shakeTimerRef');
    expect(mathler).toContain('endedRef');

    const raindrops = readRepoFile('src/components/RaindropsPlayScreen.tsx');
    expect(raindrops).toContain('flashTimerRef');
    expect(raindrops).toContain('finishedRef');
  });
});

describe('audit 4: service worker lazy chunk & offline safety', () => {
  function loadSwHarness(fetchImpl: (req: unknown) => Promise<unknown>) {
    const listeners = new Map<string, (event: unknown) => void>();
    const cacheStore = new Map<string, { url: string; contentType: string }>();

    const mockCache = {
      addAll: async () => {},
      add: async () => {},
      put: async (req: { url?: string } | string, res: { headers: { get: (k: string) => string | null } }) => {
        const key = typeof req === 'string' ? req : req.url ?? '';
        cacheStore.set(key, {
          url: key,
          contentType: res.headers.get('content-type') ?? '',
        });
      },
    };

    const caches = {
      open: async () => mockCache,
      match: async () => undefined,
      keys: async () => [],
      delete: async () => true,
    };

    const sandbox = {
      URL,
      Response: {
        error: () => ({ ok: false, type: 'error', headers: { get: () => null } }),
      },
      caches,
      fetch: fetchImpl,
      self: {
        location: { origin: 'https://musicth303-hue.github.io' },
        addEventListener: (type: string, handler: (event: unknown) => void) => {
          listeners.set(type, handler);
        },
        skipWaiting: () => {},
        clients: { claim: async () => {} },
      },
    };

    const swSource = readRepoFile('public/sw.js');
    vm.runInNewContext(swSource, sandbox);
    return { listeners, cacheStore, swSource };
  }

  it('uses CACHE_VERSION mathreflex-v10.0.1 and does not call skipWaiting during install', async () => {
    const swSource = readRepoFile('public/sw.js');
    expect(swSource).toContain("const CACHE_VERSION = 'mathreflex-v10.0.1';");

    let skipWaitingCalled = 0;
    const listeners = new Map<string, (event: unknown) => void>();
    const sandbox = {
      URL,
      Response: { error: () => ({ ok: false, type: 'error', headers: { get: () => null } }) },
      caches: {
        open: async () => ({ addAll: async () => {}, add: async () => {}, put: async () => {} }),
        match: async () => undefined,
        keys: async () => [],
        delete: async () => true,
      },
      fetch: async () => ({ ok: false }),
      self: {
        location: { origin: 'https://musicth303-hue.github.io' },
        addEventListener: (type: string, handler: (event: unknown) => void) => {
          listeners.set(type, handler);
        },
        skipWaiting: () => {
          skipWaitingCalled += 1;
        },
        clients: { claim: async () => {} },
      },
    };
    vm.runInNewContext(swSource, sandbox);

    const pending: Promise<unknown>[] = [];
    listeners.get('install')!({ waitUntil: (p: Promise<unknown>) => pending.push(p) });
    await Promise.all(pending);
    expect(skipWaitingCalled).toBe(0);

    listeners.get('message')!({ data: { type: 'SKIP_WAITING' } });
    expect(skipWaitingCalled).toBe(1);
  });

  it('never caches or serves text/html responses for lazy .js/.css chunk requests', async () => {
    const htmlFallbackRes = {
      ok: true,
      type: 'basic',
      headers: { get: (k: string) => (k.toLowerCase() === 'content-type' ? 'text/html; charset=utf-8' : null) },
      clone() {
        return this;
      },
    };

    const { listeners, cacheStore } = loadSwHarness(async () => htmlFallbackRes);
    const fetchHandler = listeners.get('fetch');
    expect(fetchHandler).toBeDefined();

    let responded: Promise<{ ok: boolean; type: string }> | undefined;
    const reqUrl = 'https://musicth303-hue.github.io/Math/assets/AnglesPlayScreen-1234.js';
    fetchHandler!({
      request: { method: 'GET', mode: 'cors', url: reqUrl },
      respondWith: (p: Promise<{ ok: boolean; type: string }>) => {
        responded = p;
      },
    });

    const res = await responded!;
    expect(res.ok).toBe(false);
    expect(res.type).toBe('error');
    expect(cacheStore.has(reqUrl)).toBe(false);
  });

  it('returns Response.error() rather than HTML when offline for lazy .js chunks', async () => {
    const { listeners } = loadSwHarness(async () => {
      throw new TypeError('Failed to fetch');
    });
    const fetchHandler = listeners.get('fetch');

    let responded: Promise<{ ok: boolean; type: string }> | undefined;
    fetchHandler!({
      request: {
        method: 'GET',
        mode: 'cors',
        url: 'https://musicth303-hue.github.io/Math/assets/PrimePlayScreen-abc.js',
      },
      respondWith: (p: Promise<{ ok: boolean; type: string }>) => {
        responded = p;
      },
    });

    const res = await responded!;
    expect(res.ok).toBe(false);
    expect(res.type).toBe('error');
  });
});
