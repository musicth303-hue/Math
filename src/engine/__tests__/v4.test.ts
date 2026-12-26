import { describe, expect, it } from 'vitest';
import {
  applyEloDelta,
  calculateEloDelta,
  evaluateInstantInput,
  getEloRankInfo,
  ratingToElo,
  summarizeSession,
} from '../sessionEngine';
import {
  createDefaultState,
  importStateJson,
  recordAdaptiveSession,
  recordSession,
} from '../storage';
import type { MathQuestion } from '../types';

const numQ = (answer: string): MathQuestion => ({
  id: 'q-num',
  mode: 'arithmetic',
  level: 10,
  prompt: '12 + 34',
  inputType: 'number',
  answer,
  explain: '12 + 34 = 46',
});

describe('ELO conversion and rank tiers (v4)', () => {
  it('maps internal 0..40 rating to ELO via 1000 + round(rating * 25)', () => {
    expect(ratingToElo(0)).toBe(1000);
    expect(ratingToElo(8)).toBe(1200);
    expect(ratingToElo(20)).toBe(1500);
    expect(ratingToElo(40)).toBe(2000);
  });

  it('returns exact Vietnamese rank info and next threshold for every ELO band', () => {
    const r0 = getEloRankInfo(1000);
    expect(r0.title).toBe('Khởi động');
    expect(r0.nextElo).toBe(1150);
    expect(r0.zone).toBe('Cơ bản');

    const r1 = getEloRankInfo(1149);
    expect(r1.title).toBe('Khởi động');

    const r2 = getEloRankInfo(1150);
    expect(r2.title).toBe('Tăng tốc');
    expect(r2.nextElo).toBe(1350);
    expect(r2.zone).toBe('Trung cấp');

    const r3 = getEloRankInfo(1349);
    expect(r3.title).toBe('Tăng tốc');

    const r4 = getEloRankInfo(1350);
    expect(r4.title).toBe('Sắc bén');
    expect(r4.nextElo).toBe(1600);
    expect(r4.zone).toBe('Nâng cao');

    const r5 = getEloRankInfo(1600);
    expect(r5.title).toBe('Phản xạ HSG');
    expect(r5.nextElo).toBe(1900);
    expect(r5.zone).toBe('HSG');

    const r6 = getEloRankInfo(1900);
    expect(r6.title).toBe('Đại kiện tướng');
    expect(r6.nextElo).toBeNull();
    expect(r6.progress).toBe(1);
    expect(r6.zone).toBe('HSG');

    // Beyond 2000 has no ceiling
    const r7 = getEloRankInfo(2450);
    expect(r7.title).toBe('Đại kiện tướng');
    expect(r7.nextElo).toBeNull();
  });

  it('computes uncapped ELO deltas across sessions and floors safely', () => {
    expect(
      calculateEloDelta({
        mode: 'arithmetic',
        currentRating: 10,
        accuracy: 100,
        avgResponseMs: 1200,
        totalAnswered: 2,
      })
    ).toBe(0);

    const up = calculateEloDelta({
      mode: 'arithmetic',
      currentRating: 40,
      accuracy: 95,
      avgResponseMs: 2000,
      totalAnswered: 12,
    });
    expect(up).toBeGreaterThan(0);
    expect(applyEloDelta(2000, up)).toBeGreaterThan(2000);

    const down = calculateEloDelta({
      mode: 'arithmetic',
      currentRating: 10,
      accuracy: 35,
      avgResponseMs: 7000,
      totalAnswered: 10,
    });
    expect(down).toBeLessThan(0);
    expect(applyEloDelta(805, -50)).toBe(800);
  });

  it('includes ELO before/after/delta in summarizeSession', () => {
    const q = numQ('46');
    const summary = summarizeSession({
      mode: 'arithmetic',
      ratingBefore: 40,
      eloBefore: 2050,
      durationSec: 60,
      attempts: [
        { question: q, userAnswer: '46', correct: true, responseMs: 1800, score: 180 },
        { question: q, userAnswer: '46', correct: true, responseMs: 1900, score: 190 },
        { question: q, userAnswer: '46', correct: true, responseMs: 2000, score: 200 },
      ],
    });
    expect(summary.eloBefore).toBe(2050);
    expect(summary.eloDelta).toBeGreaterThan(0);
    expect(summary.eloAfter).toBe(2050 + (summary.eloDelta ?? 0));
  });
});

describe('instant input mode evaluation (v4)', () => {
  it('auto-submits correct immediately on exact match', () => {
    expect(evaluateInstantInput(numQ('46'), '4')).toBe('pending');
    expect(evaluateInstantInput(numQ('46'), '46')).toBe('correct');
    expect(evaluateInstantInput(numQ('-12'), '-')).toBe('pending');
    expect(evaluateInstantInput(numQ('-12'), '-1')).toBe('pending');
    expect(evaluateInstantInput(numQ('-12'), '-12')).toBe('correct');
    expect(evaluateInstantInput(numQ('-12'), '−12')).toBe('correct');
  });

  it('auto-submits wrong as soon as length >= target length without matching', () => {
    expect(evaluateInstantInput(numQ('46'), '45')).toBe('wrong');
    expect(evaluateInstantInput(numQ('46'), '99')).toBe('wrong');
    expect(evaluateInstantInput(numQ('46'), '123')).toBe('wrong');
    expect(evaluateInstantInput(numQ('-12'), '-13')).toBe('wrong');
    expect(evaluateInstantInput(numQ('7'), '6')).toBe('wrong');
    // Leading minus alone on a positive 1-digit answer waits for a digit
    expect(evaluateInstantInput(numQ('7'), '-')).toBe('pending');
    expect(evaluateInstantInput(numQ('7'), '-7')).toBe('wrong');
  });

  it('ignores non-number questions (choice/operator)', () => {
    const choiceQ: MathQuestion = {
      id: 'q-choice',
      mode: 'compare',
      level: 5,
      prompt: 'A vs B',
      inputType: 'choice',
      options: ['A', '=', 'B'],
      answer: 'A',
      explain: 'A > B',
    };
    expect(evaluateInstantInput(choiceQ, 'B')).toBe('pending');
    expect(evaluateInstantInput(choiceQ, 'A')).toBe('pending');
  });
});

describe('storage v4 backward compatibility', () => {
  it('backfills elo from overall rating and defaults inputMode to standard for old saves', () => {
    const legacy = JSON.stringify({
      schemaVersion: 1,
      ratings: {
        arithmetic: 20,
        compare: 20,
        sequence: 20,
        operators: 20,
        estimation: 20,
        algebra: 20,
      },
      bestScores: { arithmetic: 500 },
      history: [],
      preferences: { durationSec: 60, rangeId: 'auto' },
    });

    const parsed = importStateJson(legacy);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.state.elo).toBe(1500);
    expect(parsed.state.preferences.inputMode).toBe('standard');
  });

  it('preserves explicit uncapped elo and instant inputMode across save/record', () => {
    let state = createDefaultState();
    state.elo = 2120;
    state.preferences.inputMode = 'instant';

    const parsed = importStateJson(JSON.stringify(state));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.state.elo).toBe(2120);
    expect(parsed.state.preferences.inputMode).toBe('instant');

    state = recordSession(
      state,
      {
        id: 's-elo',
        mode: 'arithmetic',
        playedAt: 1000,
        durationSec: 60,
        score: 800,
        accuracy: 95,
        avgResponseMs: 2000,
        totalCount: 10,
        correctCount: 9,
        ratingBefore: 40,
        ratingAfter: 40,
      },
      2148
    );
    expect(state.elo).toBe(2148);

    state = recordAdaptiveSession(state, {
      score: 900,
      perMode: {
        arithmetic: { totalCount: 3, correctCount: 3, totalResponseMs: 5000 },
      },
      ratingDelta: 1,
      eloAfter: 2166,
    });
    expect(state.elo).toBe(2166);
  });
});
