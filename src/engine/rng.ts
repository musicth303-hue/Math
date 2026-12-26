export type Rng = () => number;

export function createSeededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(min: number, max: number, rng: Rng = Math.random): number {
  const low = Math.ceil(Math.min(min, max));
  const high = Math.floor(Math.max(min, max));
  if (low === high) return low;
  return low + Math.floor(rng() * (high - low + 1));
}

export function pick<T>(items: readonly T[], rng: Rng = Math.random): T {
  const idx = randInt(0, items.length - 1, rng);
  return items[idx];
}

export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randInt(0, i, rng);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.max(0, Math.min(40, Math.round(level)));
}

let seqCounter = 0;

export function makeQuestionId(mode: string, level: number): string {
  seqCounter = (seqCounter + 1) % 1_000_000;
  return `${mode}-${level}-${seqCounter}-${Math.floor(Math.random() * 10000)}`;
}
