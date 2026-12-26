import { MODE_IDS } from './modeGuides';
import { clampLevel, pick } from './rng';
import type { GeneratorModeId, MathQuestion, ModeId, SessionModeId } from './types';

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
  eloBefore?: number;
  eloAfter?: number;
  eloDelta?: number;
  reviewItems: QuestionAttempt[];
}

export interface EloRankInfo {
  title: string;
  zone: string;
  minElo: number;
  nextElo: number | null;
  nextTitle: string | null;
  progress: number;
}

export const ELO_FLOOR = 800;

export function ratingToElo(rawRating: number): number {
  return 1000 + Math.round(clampLevel(rawRating) * 25);
}

export function getEloRankInfo(rawElo: number): EloRankInfo {
  const elo = Number.isFinite(rawElo) ? Math.round(rawElo) : 1000;
  if (elo < 1150) {
    const minElo = 1000;
    const nextElo = 1150;
    return {
      title: 'Khởi động',
      zone: 'Cơ bản',
      minElo,
      nextElo,
      nextTitle: 'Tăng tốc',
      progress: Math.max(0, Math.min(1, (elo - minElo) / (nextElo - minElo))),
    };
  }
  if (elo < 1350) {
    const minElo = 1150;
    const nextElo = 1350;
    return {
      title: 'Tăng tốc',
      zone: 'Trung cấp',
      minElo,
      nextElo,
      nextTitle: 'Sắc bén',
      progress: Math.max(0, Math.min(1, (elo - minElo) / (nextElo - minElo))),
    };
  }
  if (elo < 1600) {
    const minElo = 1350;
    const nextElo = 1600;
    return {
      title: 'Sắc bén',
      zone: 'Nâng cao',
      minElo,
      nextElo,
      nextTitle: 'Phản xạ HSG',
      progress: Math.max(0, Math.min(1, (elo - minElo) / (nextElo - minElo))),
    };
  }
  if (elo < 1900) {
    const minElo = 1600;
    const nextElo = 1900;
    return {
      title: 'Phản xạ HSG',
      zone: 'HSG',
      minElo,
      nextElo,
      nextTitle: 'Đại kiện tướng',
      progress: Math.max(0, Math.min(1, (elo - minElo) / (nextElo - minElo))),
    };
  }
  return {
    title: 'Đại kiện tướng',
    zone: 'HSG',
    minElo: 1900,
    nextElo: null,
    nextTitle: null,
    progress: 1,
  };
}

export function applyEloDelta(currentElo: number, delta: number): number {
  const safeBase = Number.isFinite(currentElo) ? currentElo : 1000;
  const safeDelta = Number.isFinite(delta) ? delta : 0;
  return Math.max(ELO_FLOOR, Math.round(safeBase + safeDelta));
}

export const SLOW_THRESHOLD_MS_MAP: ReadonlyMap<ModeId, number> = new Map<ModeId, number>([
  ['arithmetic', 6000],
  ['compare', 4500],
  ['sequence', 8000],
  ['operators', 7000],
  ['estimation', 4800],
  ['algebra', 8500],
  ['fractions', 7500],
  ['numtheory', 8500],
  ['prime', 2500],
  ['schulte', 2000],
  ['flash', 9000],
  ['game24', 28000],
  ['sumplete', 60000],
  ['mathler', 25000],
  ['balance', 12000],
  ['angles', 9000],
  ['nback', 4000],
  ['raindrops', 6500],
  ['calcudoku', 75000],
]);

export const TARGET_SPEED_MS_MAP: ReadonlyMap<ModeId, number> = new Map<ModeId, number>([
  ['arithmetic', 3800],
  ['compare', 3200],
  ['sequence', 5500],
  ['operators', 4800],
  ['estimation', 3400],
  ['algebra', 5800],
  ['fractions', 4800],
  ['numtheory', 5600],
  ['prime', 1600],
  ['schulte', 1200],
  ['flash', 5500],
  ['game24', 18000],
  ['sumplete', 38000],
  ['mathler', 15000],
  ['balance', 8000],
  ['angles', 5800],
  ['nback', 2400],
  ['raindrops', 3600],
  ['calcudoku', 45000],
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
 * Picks up to 2 weakest/slowest generator modes using recorded accuracy and speed relative to target.
 * Returns [] when there is no recorded attempt data yet.
 */
export function pickWeakestModes(
  modeStats: Record<ModeId, ModeStatLike>,
  ratings: Record<ModeId, number>
): GeneratorModeId[] {
  const scored: { mode: GeneratorModeId; weakness: number }[] = [];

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
 * - 60% of questions target up to 2 weakest/slowest compatible generator modes.
 * - 40% rotate across the remaining generator modes.
 * - If no stats exist yet, distributes evenly across all generator modes.
 */
export function selectAdaptiveMode(
  modeStats: Record<ModeId, ModeStatLike>,
  ratings: Record<ModeId, number>,
  rng: () => number = Math.random
): GeneratorModeId {
  const weakest = pickWeakestModes(modeStats, ratings);
  if (weakest.length === 0) {
    return pick(MODE_IDS, rng);
  }

  const weakSet = new Set<GeneratorModeId>(weakest);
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
  const comboMultiplier = 1 + Math.min(Math.max(0, params.combo - 1), 10) * 0.1;
  return Math.round((base + speedBonus) * comboMultiplier);
}

export type InstantEvalResult = 'pending' | 'correct' | 'wrong';

export function evaluateInstantInput(
  question: MathQuestion,
  currentInput: string
): InstantEvalResult {
  if (question.inputType !== 'number') return 'pending';
  const normInput = normalizeAnswer(currentInput);
  if (normInput.length === 0 || normInput === '-') return 'pending';

  const normExpected = normalizeAnswer(question.answer);
  if (normInput === normExpected) return 'correct';

  const targetLen = normExpected.length;
  if (normInput.length >= targetLen) return 'wrong';
  return 'pending';
}

export function calculateEloDelta(params: {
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

  if (params.accuracy >= 90 && isVeryFast) return 28;
  if (params.accuracy >= 80 && isFast) return 18;
  if (params.accuracy >= 88 && params.avgResponseMs <= targetMs * 1.25) return 16;
  if (params.accuracy < 45) return -24;
  if (params.accuracy < 60) return -14;
  if (params.currentRating >= 25 && params.accuracy < 70) return -10;
  if (params.accuracy >= 70 && isFast) return 8;
  return 0;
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
  const safeBase = Number.isFinite(currentRating) ? currentRating : 0;
  const safeDelta = Number.isFinite(delta) ? delta : 0;
  return Math.max(0, Math.min(40, Math.round(safeBase + safeDelta)));
}

export function summarizeSession(params: {
  mode: SessionModeId;
  ratingBefore: number;
  eloBefore?: number;
  durationSec: number | null;
  attempts: QuestionAttempt[];
}): SessionSummary {
  const { mode, ratingBefore, durationSec, attempts } = params;
  const eloBefore =
    typeof params.eloBefore === 'number' && Number.isFinite(params.eloBefore)
      ? Math.round(params.eloBefore)
      : ratingToElo(ratingBefore);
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
  const eloDelta = calculateEloDelta({
    mode,
    currentRating: ratingBefore,
    accuracy,
    avgResponseMs,
    totalAnswered: totalCount,
  });
  const eloAfter = applyEloDelta(eloBefore, eloDelta);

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
    eloBefore,
    eloAfter,
    eloDelta,
    reviewItems,
  };
}
