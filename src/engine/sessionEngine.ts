import { MODE_IDS } from './modeGuides';
import { clampLevel, pick } from './rng';
import type { MathQuestion, ModeId, SessionModeId } from './types';

export interface ModeStatLike {
  sessions: number;
  totalCount: number;
  correctCount: number;
  totalResponseMs: number;
}

export interface QuestionAttempt {
  question: MathQuestion;
  userAnswer: string;
  correct: boolean;
  responseMs: number;
  score: number;
}

export interface SessionSummary {
  mode: SessionModeId;
  durationSec: number | null;
  totalScore: number;
  correctCount: number;
  totalCount: number;
  accuracy: number;
  avgResponseMs: number;
  maxCombo: number;
  ratingBefore: number;
  ratingAfter: number;
  ratingDelta: number;
  reviewItems: QuestionAttempt[];
}

export const SLOW_THRESHOLD_MS_MAP: ReadonlyMap<ModeId, number> = new Map<ModeId, number>([
  ['arithmetic', 6000],
  ['compare', 4500],
  ['sequence', 8000],
  ['operators', 7000],
  ['estimation', 4800],
  ['algebra', 8500],
]);

export const TARGET_SPEED_MS_MAP: ReadonlyMap<ModeId, number> = new Map<ModeId, number>([
  ['arithmetic', 3800],
  ['compare', 3200],
  ['sequence', 5500],
  ['operators', 4800],
  ['estimation', 3400],
  ['algebra', 5800],
]);

export function getRatingTier(rawRating: number): string {
  const rating = clampLevel(rawRating);
  if (rating <= 9) return 'Khởi động';
  if (rating <= 19) return 'Tăng tốc';
  if (rating <= 29) return 'Sắc bén';
  if (rating <= 39) return 'Phản xạ HSG';
  return 'Cực hạn';
}

/**
 * Picks up to 2 weakest/slowest modes using recorded accuracy and speed relative to target.
 * Returns [] when there is no recorded attempt data yet.
 */
export function pickWeakestModes(
  modeStats: Record<ModeId, ModeStatLike>,
  ratings: Record<ModeId, number>
): ModeId[] {
  const scored: { mode: ModeId; weakness: number }[] = [];

  for (const mode of MODE_IDS) {
    const stat = modeStats[mode];
    if (!stat || stat.totalCount <= 0) continue;

    const accuracyRatio = stat.correctCount / stat.totalCount;
    const avgMs = stat.totalResponseMs / stat.totalCount;
    const targetMs = TARGET_SPEED_MS_MAP.get(mode) ?? 4500;
    const speedPenalty = Math.max(0, (avgMs - targetMs) / targetMs);
    const accuracyPenalty = 1 - accuracyRatio;
    const ratingPenalty = (40 - clampLevel(ratings[mode])) / 40;

    // Emphasize low accuracy and slow speed relative to mode target
    const weakness = accuracyPenalty * 2.2 + speedPenalty * 1.1 + ratingPenalty * 0.15;
    scored.push({ mode, weakness });
  }

  if (scored.length === 0) return [];
  scored.sort((a, b) => b.weakness - a.weakness);
  return scored.slice(0, 2).map((item) => item.mode);
}

/**
 * Adaptive Workout selector:
 * - 60% of questions target up to 2 weakest/slowest modes.
 * - 40% rotate across the remaining modes.
 * - If no stats exist yet, distributes evenly across all 6 modes.
 */
export function selectAdaptiveMode(
  modeStats: Record<ModeId, ModeStatLike>,
  ratings: Record<ModeId, number>,
  rng: () => number = Math.random
): ModeId {
  const weakest = pickWeakestModes(modeStats, ratings);
  if (weakest.length === 0) {
    return pick(MODE_IDS, rng);
  }

  const weakSet = new Set<ModeId>(weakest);
  const others = MODE_IDS.filter((m) => !weakSet.has(m));
  if (others.length === 0) {
    return pick(weakest, rng);
  }

  return rng() < 0.6 ? pick(weakest, rng) : pick(others, rng);
}

function normalizeAnswer(raw: string): string {
  return raw.trim().replace(/−/g, '-').replace(/\s+/g, ' ');
}

export function checkAnswer(question: MathQuestion, userAnswer: string): boolean {
  const normUser = normalizeAnswer(userAnswer);
  if (normUser.length === 0) return false;
  const normExpected = normalizeAnswer(question.answer);

  if (question.inputType === 'number') {
    const u = Number(normUser);
    const e = Number(normExpected);
    if (!Number.isFinite(u) || !Number.isFinite(e)) return false;
    return u === e;
  }

  return normUser === normExpected;
}

export function calculateQuestionScore(params: {
  correct: boolean;
  combo: number;
  responseMs: number;
  level: number;
}): number {
  if (!params.correct) return 0;
  const base = 100 + params.level * 2;
  const speedBonus = Math.max(0, Math.round((8000 - Math.max(0, params.responseMs)) / 160));
  const comboMultiplier = 1 + Math.min(params.combo - 1, 10) * 0.1;
  return Math.round((base + speedBonus) * comboMultiplier);
}

export function calculateRatingDelta(params: {
  mode: SessionModeId;
  currentRating: number;
  accuracy: number;
  avgResponseMs: number;
  totalAnswered: number;
}): number {
  if (params.totalAnswered < 3) return 0;

  const targetMs =
    params.mode === 'adaptive' ? 4600 : (TARGET_SPEED_MS_MAP.get(params.mode) ?? 4500);
  const isFast = params.avgResponseMs <= targetMs;
  const isVeryFast = params.avgResponseMs <= targetMs * 0.72;

  if (params.accuracy >= 90 && isVeryFast) return 2;
  if (params.accuracy >= 80 && isFast) return 1;
  if (params.accuracy >= 88 && params.avgResponseMs <= targetMs * 1.25) return 1;
  if (params.accuracy < 45) return -2;
  if (params.accuracy < 60) return -1;
  if (params.currentRating >= 25 && params.accuracy < 70) return -1;
  return 0;
}

export function applyRatingDelta(currentRating: number, delta: number): number {
  return Math.max(0, Math.min(40, Math.round(currentRating + delta)));
}

export function summarizeSession(params: {
  mode: SessionModeId;
  ratingBefore: number;
  durationSec: number | null;
  attempts: QuestionAttempt[];
}): SessionSummary {
  const { mode, ratingBefore, durationSec, attempts } = params;
  const totalCount = attempts.length;
  let correctCount = 0;
  let totalScore = 0;
  let totalMs = 0;
  let combo = 0;
  let maxCombo = 0;

  const reviewItems: QuestionAttempt[] = [];

  for (const a of attempts) {
    totalScore += a.score;
    totalMs += a.responseMs;
    const slowThreshold = SLOW_THRESHOLD_MS_MAP.get(a.question.mode) ?? 6000;
    if (a.correct) {
      correctCount += 1;
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      if (a.responseMs > slowThreshold) {
        reviewItems.push(a);
      }
    } else {
      combo = 0;
      reviewItems.push(a);
    }
  }

  const accuracy = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  const avgResponseMs = totalCount > 0 ? Math.round(totalMs / totalCount) : 0;
  const ratingDelta = calculateRatingDelta({
    mode,
    currentRating: ratingBefore,
    accuracy,
    avgResponseMs,
    totalAnswered: totalCount,
  });
  const ratingAfter = applyRatingDelta(ratingBefore, ratingDelta);

  return {
    mode,
    durationSec,
    totalScore,
    correctCount,
    totalCount,
    accuracy,
    avgResponseMs,
    maxCombo,
    ratingBefore,
    ratingAfter,
    ratingDelta,
    reviewItems,
  };
}
