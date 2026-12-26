import type { CalcudokuSize } from './calcudokuEngine';
import { ALL_HUB_MODE_IDS, MODE_IDS } from './modeGuides';
import { clampLevel } from './rng';
import type { SchulteSize } from './schulteEngine';
import { ELO_FLOOR, ratingToElo } from './sessionEngine';
import type { SumpleteSize } from './sumpleteEngine';
import type { AmbientMode, InputMode, LevelRange, ModeId } from './types';

export const STORAGE_KEY = 'mathreflex40_state';
export const SCHEMA_VERSION = 1 as const;
export const MAX_HISTORY = 20;
const DEFAULT_RATING = 8;
const DEFAULT_AMBIENT_VOLUME = 0.35;

export interface SessionRecord {
  id: string;
  mode: ModeId;
  playedAt: number;
  durationSec: number | null;
  score: number;
  accuracy: number;
  avgResponseMs: number;
  totalCount: number;
  correctCount: number;
  ratingBefore: number;
  ratingAfter: number;
}

export interface ModeStat {
  sessions: number;
  totalCount: number;
  correctCount: number;
  totalResponseMs: number;
}

export interface PersistedState {
  schemaVersion: 1;
  ratings: Record<ModeId, number>;
  elo?: number;
  bestScores: Record<ModeId, number>;
  schulteBestTimes?: Partial<Record<'3' | '4' | '5', number>>;
  sumpleteBestTimes?: Partial<Record<'3' | '4' | '5', number>>;
  calcudokuBestTimes?: Partial<Record<'3' | '4', number>>;
  adaptiveBestScore?: number;
  modeStats: Record<ModeId, ModeStat>;
  history: SessionRecord[];
  dismissedGuides: ModeId[];
  onboardingSeen?: boolean;
  preferences: {
    durationSec: number | null;
    rangeId: LevelRange['id'];
    soundEnabled: boolean;
    hapticsEnabled: boolean;
    inputMode?: InputMode;
    ambientMode?: AmbientMode;
    ambientVolume?: number;
  };
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const VALID_MODE_SET: ReadonlySet<string> = new Set(ALL_HUB_MODE_IDS);
const VALID_RANGE_IDS: ReadonlySet<string> = new Set([
  'auto',
  '0-10',
  '11-20',
  '21-30',
  '31-40',
]);
const VALID_SCHULTE_KEYS: readonly ('3' | '4' | '5')[] = ['3', '4', '5'];
const VALID_CALCUDOKU_KEYS: readonly ('3' | '4')[] = ['3', '4'];
export const DEFAULT_AMBIENT_MODE: AmbientMode = 'auto';
const VALID_AMBIENT_MODES: ReadonlySet<string> = new Set([
  'off',
  'auto',
  'breeze',
  'marimba',
  'groove',
  'dew',
]);
const LEGACY_AMBIENT_MODE_MAP: ReadonlyMap<string, AmbientMode> = new Map<string, AmbientMode>([
  ['lofi', 'breeze'],
  ['rain', 'dew'],
  ['pulse', 'groove'],
  ['focus', 'marimba'],
]);

export function normalizeAmbientMode(value: unknown): AmbientMode {
  if (typeof value !== 'string') return DEFAULT_AMBIENT_MODE;
  if (VALID_AMBIENT_MODES.has(value)) return value as AmbientMode;
  return LEGACY_AMBIENT_MODE_MAP.get(value) ?? DEFAULT_AMBIENT_MODE;
}

function createEmptyModeStat(): ModeStat {
  return {
    sessions: 0,
    totalCount: 0,
    correctCount: 0,
    totalResponseMs: 0,
  };
}

function createRecordForModes<T>(factory: (mode: ModeId) => T): Record<ModeId, T> {
  const out = {} as Record<ModeId, T>;
  for (const mode of ALL_HUB_MODE_IDS) {
    out[mode] = factory(mode);
  }
  return out;
}

function getDefaultAdapter(): StorageAdapter | null {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function createDefaultState(): PersistedState {
  return {
    schemaVersion: SCHEMA_VERSION,
    ratings: createRecordForModes(() => DEFAULT_RATING),
    elo: ratingToElo(DEFAULT_RATING),
    bestScores: createRecordForModes(() => 0),
    schulteBestTimes: {},
    sumpleteBestTimes: {},
    calcudokuBestTimes: {},
    adaptiveBestScore: 0,
    modeStats: createRecordForModes(() => createEmptyModeStat()),
    history: [],
    dismissedGuides: [],
    onboardingSeen: false,
    preferences: {
      durationSec: 60,
      rangeId: 'auto',
      soundEnabled: true,
      hapticsEnabled: true,
      inputMode: 'standard',
      ambientMode: DEFAULT_AMBIENT_MODE,
      ambientVolume: DEFAULT_AMBIENT_VOLUME,
    },
  };
}

function sanitizeNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function backfillModeStatsFromHistory(
  history: SessionRecord[],
  baseStats: Record<ModeId, ModeStat>
): Record<ModeId, ModeStat> {
  const stats = createRecordForModes((mode) => ({ ...baseStats[mode] }));

  for (const rec of history) {
    if (rec.totalCount <= 0) continue;
    const entry = stats[rec.mode];
    entry.sessions += 1;
    entry.totalCount += rec.totalCount;
    entry.correctCount += Math.min(rec.totalCount, Math.max(0, rec.correctCount));
    entry.totalResponseMs += Math.max(0, rec.avgResponseMs) * rec.totalCount;
  }

  return stats;
}

function sanitizeState(raw: unknown, base: PersistedState): PersistedState {
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  const ratings: Record<ModeId, number> = { ...base.ratings };
  const presentRatingModes: ModeId[] = [];
  if (obj.ratings && typeof obj.ratings === 'object') {
    const r = obj.ratings as Record<string, unknown>;
    for (const mode of ALL_HUB_MODE_IDS) {
      if (typeof r[mode] === 'number' && Number.isFinite(r[mode])) {
        presentRatingModes.push(mode);
      }
      ratings[mode] = clampLevel(sanitizeNumber(r[mode], base.ratings[mode]));
    }
  }

  const bestScores: Record<ModeId, number> = { ...base.bestScores };
  if (obj.bestScores && typeof obj.bestScores === 'object') {
    const b = obj.bestScores as Record<string, unknown>;
    for (const mode of ALL_HUB_MODE_IDS) {
      bestScores[mode] = Math.max(0, Math.round(sanitizeNumber(b[mode], base.bestScores[mode])));
    }
  }

  const schulteBestTimes: Partial<Record<'3' | '4' | '5', number>> = {
    ...(base.schulteBestTimes ?? {}),
  };
  if (obj.schulteBestTimes && typeof obj.schulteBestTimes === 'object') {
    const st = obj.schulteBestTimes as Record<string, unknown>;
    for (const k of VALID_SCHULTE_KEYS) {
      if (typeof st[k] === 'number' && Number.isFinite(st[k]) && st[k] > 0) {
        schulteBestTimes[k] = Math.round(st[k]);
      }
    }
  }

  const sumpleteBestTimes: Partial<Record<'3' | '4' | '5', number>> = {
    ...(base.sumpleteBestTimes ?? {}),
  };
  if (obj.sumpleteBestTimes && typeof obj.sumpleteBestTimes === 'object') {
    const smt = obj.sumpleteBestTimes as Record<string, unknown>;
    for (const k of VALID_SCHULTE_KEYS) {
      if (typeof smt[k] === 'number' && Number.isFinite(smt[k]) && smt[k] > 0) {
        sumpleteBestTimes[k] = Math.round(smt[k]);
      }
    }
  }

  const calcudokuBestTimes: Partial<Record<'3' | '4', number>> = {
    ...(base.calcudokuBestTimes ?? {}),
  };
  if (obj.calcudokuBestTimes && typeof obj.calcudokuBestTimes === 'object') {
    const ct = obj.calcudokuBestTimes as Record<string, unknown>;
    for (const k of VALID_CALCUDOKU_KEYS) {
      if (typeof ct[k] === 'number' && Number.isFinite(ct[k]) && ct[k] > 0) {
        calcudokuBestTimes[k] = Math.round(ct[k]);
      }
    }
  }

  const adaptiveBestScore = Math.max(
    0,
    Math.round(sanitizeNumber(obj.adaptiveBestScore, base.adaptiveBestScore ?? 0))
  );

  const history: SessionRecord[] = [];
  if (Array.isArray(obj.history)) {
    for (const item of obj.history) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.mode !== 'string' || !VALID_MODE_SET.has(rec.mode)) continue;
      const totalCount = Math.max(0, Math.round(sanitizeNumber(rec.totalCount, 0)));
      const correctCount = Math.min(
        totalCount,
        Math.max(0, Math.round(sanitizeNumber(rec.correctCount, 0)))
      );
      history.push({
        id: typeof rec.id === 'string' ? rec.id : `h-${history.length}`,
        mode: rec.mode as ModeId,
        playedAt: sanitizeNumber(rec.playedAt, Date.now()),
        durationSec:
          rec.durationSec === null
            ? null
            : Math.max(0, Math.round(sanitizeNumber(rec.durationSec, 60))),
        score: Math.max(0, Math.round(sanitizeNumber(rec.score, 0))),
        accuracy: Math.max(0, Math.min(100, Math.round(sanitizeNumber(rec.accuracy, 0)))),
        avgResponseMs: Math.max(0, Math.round(sanitizeNumber(rec.avgResponseMs, 0))),
        totalCount,
        correctCount,
        ratingBefore: clampLevel(sanitizeNumber(rec.ratingBefore, DEFAULT_RATING)),
        ratingAfter: clampLevel(sanitizeNumber(rec.ratingAfter, DEFAULT_RATING)),
      });
      if (history.length >= MAX_HISTORY) break;
    }
  }

  let modeStats: Record<ModeId, ModeStat>;
  if (obj.modeStats && typeof obj.modeStats === 'object') {
    const ms = obj.modeStats as Record<string, unknown>;
    modeStats = createRecordForModes(() => createEmptyModeStat());
    for (const mode of ALL_HUB_MODE_IDS) {
      const rawEntry = ms[mode];
      const fallback = base.modeStats[mode] ?? createEmptyModeStat();
      if (rawEntry && typeof rawEntry === 'object') {
        const e = rawEntry as Record<string, unknown>;
        const totalCount = Math.max(0, Math.round(sanitizeNumber(e.totalCount, fallback.totalCount)));
        const correctCount = Math.min(
          totalCount,
          Math.max(0, Math.round(sanitizeNumber(e.correctCount, fallback.correctCount)))
        );
        modeStats[mode] = {
          sessions: Math.max(0, Math.round(sanitizeNumber(e.sessions, fallback.sessions))),
          totalCount,
          correctCount,
          totalResponseMs: Math.max(
            0,
            Math.round(sanitizeNumber(e.totalResponseMs, fallback.totalResponseMs))
          ),
        };
      } else {
        modeStats[mode] = { ...fallback };
      }
    }
  } else if (Array.isArray(obj.history) && history.length > 0) {
    modeStats = backfillModeStatsFromHistory(
      history,
      createRecordForModes(() => createEmptyModeStat())
    );
  } else {
    modeStats = createRecordForModes((mode) => ({ ...base.modeStats[mode] }));
  }

  const dismissedSet = new Set<ModeId>();
  if (Array.isArray(obj.dismissedGuides)) {
    for (const mode of obj.dismissedGuides) {
      if (typeof mode === 'string' && VALID_MODE_SET.has(mode)) {
        dismissedSet.add(mode as ModeId);
      }
    }
  } else {
    for (const mode of base.dismissedGuides) {
      if (VALID_MODE_SET.has(mode)) {
        dismissedSet.add(mode);
      }
    }
  }

  const preferences = { ...base.preferences };
  if (obj.preferences && typeof obj.preferences === 'object') {
    const p = obj.preferences as Record<string, unknown>;
    if (p.durationSec === null || p.durationSec === 60 || p.durationSec === 90) {
      preferences.durationSec = p.durationSec;
    }
    if (typeof p.rangeId === 'string' && VALID_RANGE_IDS.has(p.rangeId)) {
      preferences.rangeId = p.rangeId as LevelRange['id'];
    }
    if (typeof p.soundEnabled === 'boolean') {
      preferences.soundEnabled = p.soundEnabled;
    }
    if (typeof p.hapticsEnabled === 'boolean') {
      preferences.hapticsEnabled = p.hapticsEnabled;
    }
    if (p.inputMode === 'standard' || p.inputMode === 'instant') {
      preferences.inputMode = p.inputMode;
    }
    if (typeof p.ambientMode === 'string') {
      preferences.ambientMode = normalizeAmbientMode(p.ambientMode);
    }
    if (typeof p.ambientVolume === 'number' && Number.isFinite(p.ambientVolume)) {
      preferences.ambientVolume = Math.max(0, Math.min(1, p.ambientVolume));
    }
  }

  // Legacy saves without explicit elo compute average from the modes originally present;
  // partial imports without any ratings preserve base.elo instead of resetting it.
  const elo =
    typeof obj.elo === 'number' && Number.isFinite(obj.elo)
      ? Math.max(ELO_FLOOR, Math.round(obj.elo))
      : presentRatingModes.length > 0
        ? ratingToElo(
            Math.round(
              presentRatingModes.reduce((acc, m) => acc + ratings[m], 0) / presentRatingModes.length
            )
          )
        : typeof base.elo === 'number' && Number.isFinite(base.elo)
          ? Math.max(ELO_FLOOR, Math.round(base.elo))
          : ratingToElo(getOverallRating(ratings));

  return {
    schemaVersion: SCHEMA_VERSION,
    ratings,
    elo,
    bestScores,
    schulteBestTimes,
    sumpleteBestTimes,
    calcudokuBestTimes,
    adaptiveBestScore,
    modeStats,
    history,
    dismissedGuides: Array.from(dismissedSet),
    onboardingSeen:
      typeof obj.onboardingSeen === 'boolean' ? obj.onboardingSeen : (base.onboardingSeen ?? false),
    preferences,
  };
}

export function loadState(adapter?: StorageAdapter): PersistedState {
  const base = createDefaultState();
  const target = adapter ?? getDefaultAdapter();
  if (!target) return base;
  try {
    const raw = target.getItem(STORAGE_KEY);
    if (!raw) return base;
    return sanitizeState(JSON.parse(raw), base);
  } catch {
    return base;
  }
}

export function saveState(state: PersistedState, adapter?: StorageAdapter): boolean {
  const target = adapter ?? getDefaultAdapter();
  if (!target) return false;
  try {
    target.setItem(STORAGE_KEY, JSON.stringify({ ...state, schemaVersion: SCHEMA_VERSION }));
    return true;
  } catch {
    return false;
  }
}

export function recordSession(
  state: PersistedState,
  record: SessionRecord,
  eloAfter?: number
): PersistedState {
  const safeScore = Number.isFinite(record.score) ? Math.max(0, Math.round(record.score)) : 0;
  const prevBest = Number.isFinite(state.bestScores[record.mode])
    ? Math.max(0, state.bestScores[record.mode])
    : 0;
  const nextBest = Math.max(prevBest, safeScore);
  const safeTotalCount = Number.isFinite(record.totalCount)
    ? Math.max(0, Math.round(record.totalCount))
    : 0;
  const safeCorrectCount = Number.isFinite(record.correctCount)
    ? Math.min(safeTotalCount, Math.max(0, Math.round(record.correctCount)))
    : 0;
  const safeAvgMs = Number.isFinite(record.avgResponseMs)
    ? Math.max(0, Math.round(record.avgResponseMs))
    : 0;
  const safeAccuracy = Number.isFinite(record.accuracy)
    ? Math.max(0, Math.min(100, Math.round(record.accuracy)))
    : 0;
  const safeRatingBefore = Number.isFinite(record.ratingBefore)
    ? clampLevel(record.ratingBefore)
    : clampLevel(state.ratings[record.mode]);
  const safeRatingAfter = Number.isFinite(record.ratingAfter)
    ? clampLevel(record.ratingAfter)
    : clampLevel(state.ratings[record.mode]);
  const safePlayedAt = Number.isFinite(record.playedAt) ? record.playedAt : Date.now();
  const safeDuration =
    record.durationSec === null
      ? null
      : Number.isFinite(record.durationSec)
        ? Math.max(0, Math.round(record.durationSec))
        : 60;

  const prevStat = state.modeStats[record.mode] ?? createEmptyModeStat();
  const nextStat: ModeStat =
    safeTotalCount > 0
      ? {
          sessions: prevStat.sessions + 1,
          totalCount: prevStat.totalCount + safeTotalCount,
          correctCount: prevStat.correctCount + safeCorrectCount,
          totalResponseMs: prevStat.totalResponseMs + safeAvgMs * safeTotalCount,
        }
      : prevStat;

  const nextElo =
    typeof eloAfter === 'number' && Number.isFinite(eloAfter)
      ? Math.max(ELO_FLOOR, Math.round(eloAfter))
      : state.elo;

  const sanitizedRecord: SessionRecord = {
    ...record,
    playedAt: safePlayedAt,
    durationSec: safeDuration,
    score: safeScore,
    accuracy: safeAccuracy,
    avgResponseMs: safeAvgMs,
    totalCount: safeTotalCount,
    correctCount: safeCorrectCount,
    ratingBefore: safeRatingBefore,
    ratingAfter: safeRatingAfter,
  };

  return {
    ...state,
    ratings: {
      ...state.ratings,
      [record.mode]: safeRatingAfter,
    },
    ...(nextElo !== undefined ? { elo: nextElo } : {}),
    bestScores: {
      ...state.bestScores,
      [record.mode]: nextBest,
    },
    modeStats: {
      ...state.modeStats,
      [record.mode]: nextStat,
    },
    history: [sanitizedRecord, ...state.history].slice(0, MAX_HISTORY),
  };
}

export function getModeSummaryStats(
  state: PersistedState,
  mode: ModeId
): {
  sessions: number;
  totalCount: number;
  accuracy: number | null;
  avgResponseMs: number | null;
} {
  const stat = state.modeStats[mode];
  if (!stat || stat.totalCount <= 0) {
    return {
      sessions: stat?.sessions ?? 0,
      totalCount: 0,
      accuracy: null,
      avgResponseMs: null,
    };
  }
  return {
    sessions: stat.sessions,
    totalCount: stat.totalCount,
    accuracy: Math.round((stat.correctCount / stat.totalCount) * 100),
    avgResponseMs: Math.round(stat.totalResponseMs / stat.totalCount),
  };
}

export function dismissGuide(state: PersistedState, mode: ModeId): PersistedState {
  const set = new Set<ModeId>(state.dismissedGuides);
  set.add(mode);
  return {
    ...state,
    dismissedGuides: Array.from(set),
  };
}

export function exportStateJson(state: PersistedState): string {
  return JSON.stringify({ ...state, schemaVersion: SCHEMA_VERSION }, null, 2);
}

export function importStateJson(
  json: string,
  fallback: PersistedState = createDefaultState()
): { ok: true; state: PersistedState } | { ok: false; error: string } {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Định dạng JSON không hợp lệ.' };
    }
    return { ok: true, state: sanitizeState(parsed, fallback) };
  } catch {
    return { ok: false, error: 'Không thể đọc dữ liệu JSON.' };
  }
}

export function recordAdaptiveSession(
  state: PersistedState,
  params: {
    score: number;
    perMode: Partial<Record<ModeId, { totalCount: number; correctCount: number; totalResponseMs: number }>>;
    ratingDelta: number;
    eloAfter?: number;
  }
): PersistedState {
  const nextStats: Record<ModeId, ModeStat> = { ...state.modeStats };
  const nextRatings: Record<ModeId, number> = { ...state.ratings };
  const safeRatingDelta = Number.isFinite(params.ratingDelta) ? params.ratingDelta : 0;

  for (const mode of MODE_IDS) {
    const chunk = params.perMode[mode];
    if (!chunk || !Number.isFinite(chunk.totalCount) || chunk.totalCount <= 0) continue;
    const safeTotal = Math.round(chunk.totalCount);
    const safeCorrect = Number.isFinite(chunk.correctCount)
      ? Math.min(safeTotal, Math.max(0, Math.round(chunk.correctCount)))
      : 0;
    const safeResponseMs = Number.isFinite(chunk.totalResponseMs)
      ? Math.max(0, Math.round(chunk.totalResponseMs))
      : 0;
    const prev = nextStats[mode] ?? createEmptyModeStat();
    nextStats[mode] = {
      sessions: prev.sessions + 1,
      totalCount: prev.totalCount + safeTotal,
      correctCount: prev.correctCount + safeCorrect,
      totalResponseMs: prev.totalResponseMs + safeResponseMs,
    };
    // Gently nudge mode ratings when the adaptive session had at least 2 questions of that mode
    if (safeTotal >= 2 && safeRatingDelta !== 0) {
      const modeAcc = safeCorrect / safeTotal;
      const currentRating = Number.isFinite(nextRatings[mode])
        ? nextRatings[mode]
        : DEFAULT_RATING;
      if (safeRatingDelta > 0 && modeAcc >= 0.75) {
        nextRatings[mode] = clampLevel(currentRating + 1);
      } else if (safeRatingDelta < 0 && modeAcc < 0.5) {
        nextRatings[mode] = clampLevel(currentRating - 1);
      }
    }
  }

  const nextElo =
    typeof params.eloAfter === 'number' && Number.isFinite(params.eloAfter)
      ? Math.max(ELO_FLOOR, Math.round(params.eloAfter))
      : state.elo;
  const safeScore = Number.isFinite(params.score) ? Math.max(0, Math.round(params.score)) : 0;
  const prevBest =
    typeof state.adaptiveBestScore === 'number' && Number.isFinite(state.adaptiveBestScore)
      ? Math.max(0, state.adaptiveBestScore)
      : 0;

  return {
    ...state,
    ratings: nextRatings,
    ...(nextElo !== undefined ? { elo: nextElo } : {}),
    adaptiveBestScore: Math.max(prevBest, safeScore),
    modeStats: nextStats,
  };
}

export function recordSchulteBestTime(
  state: PersistedState,
  size: SchulteSize,
  elapsedMs: number
): PersistedState {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    return state;
  }
  const safeMs = Math.max(1, Math.round(elapsedMs));
  const key = String(size) as '3' | '4' | '5';
  const prev = state.schulteBestTimes?.[key];
  if (typeof prev === 'number' && Number.isFinite(prev) && prev > 0 && prev <= safeMs) {
    return state;
  }
  return {
    ...state,
    schulteBestTimes: {
      ...(state.schulteBestTimes ?? {}),
      [key]: safeMs,
    },
  };
}

export function recordSumpleteBestTime(
  state: PersistedState,
  size: SumpleteSize,
  elapsedMs: number
): PersistedState {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    return state;
  }
  const safeMs = Math.max(1, Math.round(elapsedMs));
  const key = String(size) as '3' | '4' | '5';
  const prev = state.sumpleteBestTimes?.[key];
  if (typeof prev === 'number' && Number.isFinite(prev) && prev > 0 && prev <= safeMs) {
    return state;
  }
  return {
    ...state,
    sumpleteBestTimes: {
      ...(state.sumpleteBestTimes ?? {}),
      [key]: safeMs,
    },
  };
}

export function recordCalcudokuBestTime(
  state: PersistedState,
  size: CalcudokuSize,
  elapsedMs: number
): PersistedState {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    return state;
  }
  const safeMs = Math.max(1, Math.round(elapsedMs));
  const key = String(size) as '3' | '4';
  const prev = state.calcudokuBestTimes?.[key];
  if (typeof prev === 'number' && Number.isFinite(prev) && prev > 0 && prev <= safeMs) {
    return state;
  }
  return {
    ...state,
    calcudokuBestTimes: {
      ...(state.calcudokuBestTimes ?? {}),
      [key]: safeMs,
    },
  };
}

export function getOverallStats(state: PersistedState): {
  totalSessions: number;
  totalCount: number;
  accuracy: number | null;
} {
  let totalCount = 0;
  let correctCount = 0;
  for (const mode of ALL_HUB_MODE_IDS) {
    const s = state.modeStats[mode];
    if (!s) continue;
    totalCount += s.totalCount;
    correctCount += s.correctCount;
  }
  return {
    totalSessions: state.history.length,
    totalCount,
    accuracy: totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : null,
  };
}

export function getOverallRating(ratings: Record<ModeId, number>): number {
  const total = MODE_IDS.reduce((acc, mode) => acc + clampLevel(ratings[mode]), 0);
  return Math.round(total / MODE_IDS.length);
}
