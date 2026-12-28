import { pick, randInt, shuffle, type Rng } from '../../engine/rng';
import type { ArenaScoringRule, PlayerId } from '../arenaTypes';

export const NIM_XOR_SCORING: ArenaScoringRule = {
  correct: 10,
  wrong: -5,
  timeout: -5,
};

export const NIM_SHOT_CLOCK_MIN = 10;
export const NIM_SHOT_CLOCK_MAX = 12;
export const NIM_SHOT_CLOCK_DEFAULT = 12;

export const NIM_CLASSIC_PRESETS: readonly (readonly number[])[] = [
  [5, 9, 13],
  [4, 7, 9],
  [3, 5, 7],
  [3, 6, 11],
  [2, 5, 8],
  [6, 9, 12],
  [3, 4, 8, 10],
  [5, 7, 10],
  [4, 6, 11],
  [3, 7, 12],
];

export type NimVariant = 'nim' | 'parity-raid';

export interface NimMove {
  readonly heapIndex: number;
  readonly removeCount: number;
}

export interface NimMoveRecord extends NimMove {
  readonly playerId: PlayerId;
  readonly nimSumBefore: number;
  readonly nimSumAfter: number;
}

export interface NimMatchState {
  readonly players: readonly [PlayerId, PlayerId];
  readonly bestOf: number;
  readonly roundIndex: number;
  readonly firstPlayer: PlayerId;
  readonly currentPlayer: PlayerId;
  readonly misere: boolean;
  readonly shotClockSec: number;
  readonly heaps: readonly number[];
  readonly roundWins: Readonly<Record<PlayerId, number>>;
  readonly moveHistory: readonly NimMoveRecord[];
  readonly phase: 'playing' | 'round-over' | 'match-over';
  readonly roundWinner: PlayerId | null;
  readonly matchWinner: PlayerId | null;
  readonly endReason: string | null;
}

export function clampShotClockSec(sec: number): number {
  if (!Number.isFinite(sec)) return NIM_SHOT_CLOCK_DEFAULT;
  return Math.max(NIM_SHOT_CLOCK_MIN, Math.min(NIM_SHOT_CLOCK_MAX, Math.round(sec)));
}

/**
 * Computes Nim-sum: S = h₁ ⊕ h₂ ⊕ ... ⊕ hₖ.
 */
export function computeNimSum(heaps: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < heaps.length; i += 1) {
    s ^= Math.max(0, Math.floor(heaps[i]));
  }
  return s;
}

/**
 * Returns true if the position is a P-position (losing for the player to move).
 * - Normal Nim: S === 0.
 * - Misère Nim (Bouton's theorem):
 *   - If any heap has size >= 2: same as Normal Nim (S === 0).
 *   - If all heaps have size <= 1: odd number of 1-heaps is a P-position (e.g. (1,1,1) loses).
 */
export function isPPosition(heaps: readonly number[], misere: boolean): boolean {
  if (!misere) {
    return computeNimSum(heaps) === 0;
  }

  let hasBigHeap = false;
  let onesCount = 0;
  for (let i = 0; i < heaps.length; i += 1) {
    const h = Math.max(0, Math.floor(heaps[i]));
    if (h >= 2) hasBigHeap = true;
    else if (h === 1) onesCount += 1;
  }

  if (hasBigHeap) {
    return computeNimSum(heaps) === 0;
  }
  return onesCount % 2 === 1;
}

/**
 * Finds an optimal winning move leaving a P-position for the opponent, or null if already in a P-position.
 */
export function findWinningMove(heaps: readonly number[], misere: boolean): NimMove | null {
  if (isPPosition(heaps, misere)) return null;

  if (misere) {
    const bigIndices: number[] = [];
    let onesCount = 0;
    for (let i = 0; i < heaps.length; i += 1) {
      const h = Math.max(0, Math.floor(heaps[i]));
      if (h >= 2) bigIndices.push(i);
      else if (h === 1) onesCount += 1;
    }

    if (bigIndices.length === 0) {
      const idx = heaps.findIndex((h) => h === 1);
      return idx >= 0 ? { heapIndex: idx, removeCount: 1 } : null;
    }

    if (bigIndices.length === 1) {
      const idx = bigIndices[0];
      const leaveValue = onesCount % 2 === 0 ? 1 : 0;
      const removeCount = heaps[idx] - leaveValue;
      return removeCount >= 1 ? { heapIndex: idx, removeCount } : null;
    }
  }

  const s = computeNimSum(heaps);
  if (s === 0) return null;

  for (let i = 0; i < heaps.length; i += 1) {
    const target = heaps[i] ^ s;
    if (target < heaps[i]) {
      return { heapIndex: i, removeCount: heaps[i] - target };
    }
  }
  return null;
}

/**
 * Returns bit weights from MSB to LSB (e.g. [8, 4, 2, 1] for bitWidth = 4).
 */
export function getBitWeights(bitWidth = 4): number[] {
  const width = Math.max(1, Math.min(8, Math.floor(bitWidth)));
  const weights: number[] = [];
  for (let i = width - 1; i >= 0; i -= 1) {
    weights.push(1 << i);
  }
  return weights;
}

/**
 * Converts a non-negative integer into MSB-first bit columns (e.g. 13 -> [1, 1, 0, 1]).
 */
export function toBitColumns(value: number, bitWidth = 4): readonly (0 | 1)[] {
  const width = Math.max(1, Math.min(8, Math.floor(bitWidth)));
  const v = Math.max(0, Math.floor(value));
  const cols: (0 | 1)[] = [];
  for (let i = width - 1; i >= 0; i -= 1) {
    cols.push(((v >> i) & 1) === 1 ? 1 : 0);
  }
  return cols;
}

export function generateNimHeaps(options: {
  readonly rng?: Rng;
  readonly heapCount?: number;
  readonly maxVal?: number;
  readonly requireNonZeroNimSum?: boolean;
} = {}): number[] {
  const rng = options.rng ?? Math.random;
  const maxVal = Math.max(4, Math.min(15, options.maxVal ?? 15));
  const requireNonZero = options.requireNonZeroNimSum ?? true;

  if (!options.heapCount && rng() < 0.35) {
    const preset = [...pick(NIM_CLASSIC_PRESETS, rng)];
    if (!requireNonZero || computeNimSum(preset) !== 0) {
      return shuffle(preset, rng);
    }
  }

  const heapCount = options.heapCount ?? (rng() < 0.65 ? 3 : 4);
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const heaps: number[] = [];
    for (let i = 0; i < heapCount; i += 1) {
      heaps.push(randInt(2, maxVal, rng));
    }
    if (!requireNonZero || computeNimSum(heaps) !== 0) {
      return heaps;
    }
  }

  return [5, 9, 13];
}

function getOpponent(players: readonly [PlayerId, PlayerId], current: PlayerId): PlayerId {
  return current === players[0] ? players[1] : players[0];
}

function zeroScores(): Record<PlayerId, number> {
  return { p1: 0, p2: 0, p3: 0, p4: 0 };
}

export function createNimMatchState(params: {
  readonly players?: readonly [PlayerId, PlayerId];
  readonly misere?: boolean;
  readonly shotClockSec?: number;
  readonly bestOf?: number;
  readonly initialHeaps?: readonly number[];
  readonly rng?: Rng;
}): NimMatchState {
  const players: readonly [PlayerId, PlayerId] = params.players ?? ['p1', 'p2'];
  const bestOf = Math.max(1, params.bestOf ?? 3);
  const heaps = params.initialHeaps
    ? params.initialHeaps.map((h) => Math.max(0, Math.floor(h)))
    : generateNimHeaps({ rng: params.rng });

  return {
    players,
    bestOf,
    roundIndex: 0,
    firstPlayer: players[0],
    currentPlayer: players[0],
    misere: params.misere ?? false,
    shotClockSec: clampShotClockSec(params.shotClockSec ?? NIM_SHOT_CLOCK_DEFAULT),
    heaps,
    roundWins: zeroScores(),
    moveHistory: [],
    phase: 'playing',
    roundWinner: null,
    matchWinner: null,
    endReason: null,
  };
}

export function applyNimMove(
  state: NimMatchState,
  heapIndex: number,
  removeCount: number
): NimMatchState {
  if (state.phase !== 'playing') return state;
  if (heapIndex < 0 || heapIndex >= state.heaps.length) return state;

  const available = state.heaps[heapIndex];
  const take = Math.floor(removeCount);
  if (!Number.isFinite(take) || take < 1 || take > available) return state;

  const nimSumBefore = computeNimSum(state.heaps);
  const nextHeaps = state.heaps.slice();
  nextHeaps[heapIndex] = available - take;
  const nimSumAfter = computeNimSum(nextHeaps);

  const moveRecord: NimMoveRecord = {
    playerId: state.currentPlayer,
    heapIndex,
    removeCount: take,
    nimSumBefore,
    nimSumAfter,
  };
  const nextHistory = [...state.moveHistory, moveRecord];
  const remainingTotal = nextHeaps.reduce((sum, h) => sum + h, 0);

  if (remainingTotal === 0) {
    const winner = state.misere
      ? getOpponent(state.players, state.currentPlayer)
      : state.currentPlayer;
    const winsNeeded = Math.ceil(state.bestOf / 2);
    const nextWins = {
      ...state.roundWins,
      [winner]: state.roundWins[winner] + 1,
    };
    const isMatchOver = nextWins[winner] >= winsNeeded;
    const reason = state.misere
      ? `${state.currentPlayer.toUpperCase()} bốc viên cuối → ${winner.toUpperCase()} thắng (Misère)!`
      : `${winner.toUpperCase()} bốc viên cuối → Thắng ván!`;

    return {
      ...state,
      heaps: nextHeaps,
      moveHistory: nextHistory,
      roundWins: nextWins,
      phase: isMatchOver ? 'match-over' : 'round-over',
      roundWinner: winner,
      matchWinner: isMatchOver ? winner : null,
      endReason: reason,
    };
  }

  return {
    ...state,
    heaps: nextHeaps,
    moveHistory: nextHistory,
    currentPlayer: getOpponent(state.players, state.currentPlayer),
  };
}

export function resolveNimShotClockExpiry(state: NimMatchState): NimMatchState {
  if (state.phase !== 'playing') return state;
  const winner = getOpponent(state.players, state.currentPlayer);
  const winsNeeded = Math.ceil(state.bestOf / 2);
  const nextWins = {
    ...state.roundWins,
    [winner]: state.roundWins[winner] + 1,
  };
  const isMatchOver = nextWins[winner] >= winsNeeded;

  return {
    ...state,
    roundWins: nextWins,
    phase: isMatchOver ? 'match-over' : 'round-over',
    roundWinner: winner,
    matchWinner: isMatchOver ? winner : null,
    endReason: `${state.currentPlayer.toUpperCase()} hết giờ (${state.shotClockSec}s) → ${winner.toUpperCase()} thắng ván!`,
  };
}

export function startNextNimRound(
  state: NimMatchState,
  rng: Rng = Math.random,
  customHeaps?: readonly number[]
): NimMatchState {
  if (state.phase === 'match-over') return state;
  const nextRoundIndex = state.roundIndex + 1;
  const nextFirst = state.players[nextRoundIndex % 2];
  const nextHeaps = customHeaps
    ? customHeaps.map((h) => Math.max(0, Math.floor(h)))
    : generateNimHeaps({ rng });

  return {
    ...state,
    roundIndex: nextRoundIndex,
    firstPlayer: nextFirst,
    currentPlayer: nextFirst,
    heaps: nextHeaps,
    moveHistory: [],
    phase: 'playing',
    roundWinner: null,
    endReason: null,
  };
}

/* ============================================================
 * Bitwise Parity Raid (3–4P · 4P-C + Buzz): find subset XOR = 0
 * ============================================================ */

export interface ParityRaidRound {
  readonly cards: readonly number[];
  readonly bitWidth: 4 | 5 | 6;
  readonly sampleSolutionIndices: readonly number[];
}

export interface ParityRaidValidation {
  readonly valid: boolean;
  readonly xorValue: number;
  readonly reason?: string;
}

/**
 * Enumerates all non-empty subsets of cards whose XOR sum equals 0.
 * Sorted by subset length ascending (shortest proof first).
 */
export function findZeroXorSubsets(cards: readonly number[]): number[][] {
  const n = cards.length;
  const results: number[][] = [];
  const totalMasks = 1 << n;

  for (let mask = 1; mask < totalMasks; mask += 1) {
    let xorSum = 0;
    const indices: number[] = [];
    for (let i = 0; i < n; i += 1) {
      if ((mask & (1 << i)) !== 0) {
        xorSum ^= cards[i];
        indices.push(i);
      }
    }
    if (xorSum === 0 && indices.length >= 2) {
      results.push(indices);
    }
  }

  results.sort((a, b) => a.length - b.length);
  return results;
}

export function validateParityRaidSubset(
  cards: readonly number[],
  selectedIndices: readonly number[]
): ParityRaidValidation {
  if (selectedIndices.length === 0) {
    return { valid: false, xorValue: 0, reason: 'Chưa chọn thẻ nào.' };
  }

  const seen = new Set<number>();
  let xorValue = 0;
  for (const idx of selectedIndices) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= cards.length) {
      return { valid: false, xorValue: 0, reason: 'Chỉ số thẻ không hợp lệ.' };
    }
    if (seen.has(idx)) {
      return { valid: false, xorValue: 0, reason: 'Không được chọn trùng thẻ.' };
    }
    seen.add(idx);
    xorValue ^= cards[idx];
  }

  if (selectedIndices.length < 2) {
    return {
      valid: false,
      xorValue,
      reason: 'Cần chọn ít nhất 2 thẻ để tổng XOR = 0.',
    };
  }

  if (xorValue !== 0) {
    return {
      valid: false,
      xorValue,
      reason: `Tổng XOR = ${xorValue} (≠ 0).`,
    };
  }

  return { valid: true, xorValue: 0 };
}

export function generateParityRaidRound(options: {
  readonly cardCount?: number;
  readonly bitWidth?: 4 | 5 | 6;
  readonly rng?: Rng;
} = {}): ParityRaidRound {
  const rng = options.rng ?? Math.random;
  const bitWidth: 4 | 5 | 6 =
    options.bitWidth === 4 || options.bitWidth === 5 || options.bitWidth === 6
      ? options.bitWidth
      : pick([4, 5, 6] as const, rng);
  const cardCount = Math.max(4, Math.min(6, options.cardCount ?? 6));
  const maxVal = (1 << bitWidth) - 1;
  const minPreferred = bitWidth === 4 ? 1 : 1 << (bitWidth - 2);

  for (let attempt = 0; attempt < 80; attempt += 1) {
    const used = new Set<number>();
    // Seed a guaranteed 3-card XOR=0 triple (a ^ b ^ (a ^ b) = 0)
    const targetLen = rng() < 0.72 ? 3 : 4;
    let seedOk = false;

    for (let sTry = 0; sTry < 30; sTry += 1) {
      const triple: number[] = [];
      let xorAcc = 0;
      for (let k = 0; k < targetLen - 1; k += 1) {
        const val = randInt(minPreferred, maxVal, rng);
        if (val > 0 && !triple.includes(val)) {
          triple.push(val);
          xorAcc ^= val;
        }
      }
      if (
        triple.length === targetLen - 1 &&
        xorAcc >= 1 &&
        xorAcc <= maxVal &&
        !triple.includes(xorAcc)
      ) {
        for (const v of triple) used.add(v);
        used.add(xorAcc);
        seedOk = true;
        break;
      }
    }

    if (!seedOk) continue;

    while (used.size < cardCount) {
      const v = randInt(1, maxVal, rng);
      used.add(v);
    }

    const cards = shuffle(Array.from(used), rng);
    const solutions = findZeroXorSubsets(cards);
    if (solutions.length >= 1) {
      return {
        cards,
        bitWidth,
        sampleSolutionIndices: solutions[0],
      };
    }
  }

  // Deterministic fallback guaranteed valid for 4-bit
  const fallback = [5, 9, 12, 3, 14, 7].slice(0, cardCount);
  const solutions = findZeroXorSubsets(fallback);
  return {
    cards: fallback,
    bitWidth: 4,
    sampleSolutionIndices: solutions[0] ?? [0, 1, 2],
  };
}
