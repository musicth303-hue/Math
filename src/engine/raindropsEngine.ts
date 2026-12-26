import { clampLevel, pick, randInt } from './rng';

export const RAINDROPS_MAX_LIVES = 3;

const LANE_CENTERS: readonly number[] = [18, 50, 82];

export interface RaindropItem {
  id: number;
  prompt: string;
  answer: number;
  lane: number;
  xPercent: number;
  y: number;
  speedPerSec: number;
  level: number;
}

export function getRaindropSpeed(score: number, baseLevel: number): number {
  const safeScore = Math.max(0, score);
  const lvl = clampLevel(baseLevel);
  const base = 7.2 + lvl * 0.14;
  const ramp = Math.min(9.5, safeScore / 260);
  return Math.min(23.5, Number((base + ramp).toFixed(2)));
}

export function getRaindropSpawnIntervalMs(score: number, baseLevel: number): number {
  const safeScore = Math.max(0, score);
  const lvl = clampLevel(baseLevel);
  const base = 3400 - lvl * 28;
  const ramp = Math.min(1150, safeScore * 0.52);
  return Math.max(1350, Math.round(base - ramp));
}

function generateDropExpression(
  level: number,
  rng: () => number
): { prompt: string; answer: number } {
  if (level <= 10) {
    const op = pick(['+', '−', '×'] as const, rng);
    if (op === '+') {
      const a = randInt(2, 12, rng);
      const b = randInt(2, 12, rng);
      return { prompt: `${a} + ${b}`, answer: a + b };
    }
    if (op === '−') {
      const b = randInt(2, 10, rng);
      const ans = randInt(1, 14, rng);
      return { prompt: `${ans + b} − ${b}`, answer: ans };
    }
    const a = randInt(2, 7, rng);
    const b = randInt(2, 6, rng);
    return { prompt: `${a} × ${b}`, answer: a * b };
  }

  if (level <= 24) {
    const op = pick(['+', '−', '×', '÷'] as const, rng);
    if (op === '+') {
      const a = randInt(8, 29, rng);
      const b = randInt(6, 24, rng);
      return { prompt: `${a} + ${b}`, answer: a + b };
    }
    if (op === '−') {
      const b = randInt(5, 19, rng);
      const ans = randInt(4, 29, rng);
      return { prompt: `${ans + b} − ${b}`, answer: ans };
    }
    if (op === '×') {
      const a = randInt(3, 12, rng);
      const b = randInt(3, 9, rng);
      return { prompt: `${a} × ${b}`, answer: a * b };
    }
    const b = randInt(2, 9, rng);
    const ans = randInt(3, 12, rng);
    return { prompt: `${b * ans} ÷ ${b}`, answer: ans };
  }

  const op = pick(['+', '−', '×', '÷'] as const, rng);
  if (op === '+') {
    const a = randInt(14, 59, rng);
    const b = randInt(12, 48, rng);
    return { prompt: `${a} + ${b}`, answer: a + b };
  }
  if (op === '−') {
    const b = randInt(9, 36, rng);
    const ans = randInt(10, 58, rng);
    return { prompt: `${ans + b} − ${b}`, answer: ans };
  }
  if (op === '×') {
    const a = randInt(6, 15, rng);
    const b = randInt(4, 12, rng);
    return { prompt: `${a} × ${b}`, answer: a * b };
  }
  const b = randInt(3, 12, rng);
  const ans = randInt(5, 16, rng);
  return { prompt: `${b * ans} ÷ ${b}`, answer: ans };
}

export function spawnRaindrop(params: {
  id: number;
  score: number;
  baseLevel: number;
  existingDrops: readonly RaindropItem[];
  rng?: () => number;
}): RaindropItem {
  const rng = params.rng ?? Math.random;
  const effectiveLevel = clampLevel(params.baseLevel + Math.floor(Math.max(0, params.score) / 450));

  const usedAnswers = new Set(params.existingDrops.map((d) => d.answer));
  let expr = generateDropExpression(effectiveLevel, rng);
  for (let i = 0; i < 10 && usedAnswers.has(expr.answer); i++) {
    expr = generateDropExpression(effectiveLevel, rng);
  }

  const lastLane =
    params.existingDrops.length > 0
      ? params.existingDrops[params.existingDrops.length - 1].lane
      : -1;
  const candidateLanes = [0, 1, 2].filter((lane) => lane !== lastLane);
  const lane = pick(candidateLanes, rng);

  const jitter = (rng() - 0.5) * 4;
  const xPercent = Number((LANE_CENTERS[lane] + jitter).toFixed(1));
  const speedPerSec = getRaindropSpeed(params.score, params.baseLevel);

  return {
    id: params.id,
    prompt: expr.prompt,
    answer: expr.answer,
    lane,
    xPercent,
    y: 0,
    speedPerSec,
    level: effectiveLevel,
  };
}

export function advanceRaindrops(
  drops: readonly RaindropItem[],
  dtSec: number
): { active: RaindropItem[]; missed: RaindropItem[] } {
  const safeDt = Number.isFinite(dtSec) ? Math.max(0, dtSec) : 0;
  const active: RaindropItem[] = [];
  const missed: RaindropItem[] = [];

  for (const drop of drops) {
    const nextY = drop.y + drop.speedPerSec * safeDt;
    const updated = { ...drop, y: nextY };
    if (nextY >= 100) {
      missed.push(updated);
    } else {
      active.push(updated);
    }
  }

  return { active, missed };
}

export function matchRaindropAnswer(
  drops: readonly RaindropItem[],
  rawInput: string
): { matched: RaindropItem | null; remaining: RaindropItem[] } {
  const clean = rawInput.trim().replace(/−/g, '-');
  if (clean.length === 0 || clean === '-') {
    return { matched: null, remaining: drops.slice() };
  }
  const num = Number(clean);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return { matched: null, remaining: drops.slice() };
  }

  let bestIdx = -1;
  let bestY = -Infinity;
  for (let i = 0; i < drops.length; i++) {
    if (drops[i].answer === num && drops[i].y > bestY) {
      bestY = drops[i].y;
      bestIdx = i;
    }
  }

  if (bestIdx === -1) {
    return { matched: null, remaining: drops.slice() };
  }

  const matched = drops[bestIdx];
  const remaining = drops.filter((_, idx) => idx !== bestIdx);
  return { matched, remaining };
}

export function isRaindropPrefixMatch(
  drops: readonly RaindropItem[],
  rawInput: string
): boolean {
  const clean = rawInput.trim().replace(/−/g, '-');
  if (clean.length === 0 || clean === '-') return false;
  return drops.some((drop) => String(drop.answer).startsWith(clean));
}
