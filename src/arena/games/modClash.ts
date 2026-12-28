import {
  ARENA_SCORING_RULES,
  type ArenaHandicaps,
  type ArenaScoringRule,
  type PlayerId,
} from '../arenaTypes';
import { pick, randInt, shuffle, type Rng } from '../../engine/rng';

export type ModClashTier = 'easy' | 'standard' | 'hard';
export type ModClashKind = 'power-factorial' | 'crt';
export type ModClashSubKind = 'basic' | 'fermat' | 'euler' | 'wilson' | 'crt' | 'inverse';

export const MOD_CLASH_SCORING: ArenaScoringRule = ARENA_SCORING_RULES.mod;
export const MOD_CLASH_REBOUND_MS = 2500;
export const MOD_CLASH_DEFAULT_ROUNDS = 10;
export const MOD_CLASH_TIE_WINDOW_MS = 5;

export interface ModClashResidueHighlight {
  readonly label: string;
  readonly value: number;
  readonly role: 'answer' | 'r1' | 'r2' | 'base' | 'minus1';
}

export interface ModClashQuestion {
  readonly id: string;
  readonly kind: ModClashKind;
  readonly subKind: ModClashSubKind;
  readonly tier: ModClashTier;
  readonly prompt: string;
  readonly theoremLabel: string;
  readonly explanation: string;
  readonly modulus: number;
  readonly answer: number;
  readonly options: readonly number[];
  readonly highlights: readonly ModClashResidueHighlight[];
  readonly powerMeta?: {
    readonly base: number;
    readonly exp: number;
    readonly mod: number;
  };
  readonly factorialMeta?: {
    readonly n: number;
    readonly mod: number;
  };
  readonly crtMeta?: {
    readonly r1: number;
    readonly m1: number;
    readonly r2: number;
    readonly m2: number;
  };
  readonly inverseMeta?: {
    readonly a: number;
    readonly mod: number;
  };
}

export interface GenerateModClashOptions {
  readonly roundIndex: number;
  readonly tier?: ModClashTier;
  readonly rng?: Rng;
}

/**
 * Returns the canonical non-negative residue in [0, m - 1].
 */
export function modNorm(value: number, mod: number): number {
  const r = value % mod;
  return r < 0 ? r + mod : r;
}

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export function extendedGcd(a: number, b: number): { g: number; x: number; y: number } {
  let oldR = Math.trunc(a);
  let r = Math.trunc(b);
  let oldS = 1;
  let s = 0;
  let oldT = 0;
  let t = 1;

  while (r !== 0) {
    const q = Math.trunc(oldR / r);
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
    [oldT, t] = [t, oldT - q * t];
  }

  if (oldR < 0) {
    return { g: -oldR, x: -oldS, y: -oldT };
  }
  return { g: oldR, x: oldS, y: oldT };
}

export function modInverse(a: number, mod: number): number | null {
  if (!Number.isInteger(mod) || mod <= 1) return null;
  const normA = modNorm(a, mod);
  const { g, x } = extendedGcd(normA, mod);
  if (g !== 1) return null;
  return modNorm(x, mod);
}

export function isPrime(n: number): boolean {
  const x = Math.trunc(n);
  if (x < 2) return false;
  if (x === 2 || x === 3) return true;
  if (x % 2 === 0 || x % 3 === 0) return false;
  for (let i = 5; i * i <= x; i += 6) {
    if (x % i === 0 || x % (i + 2) === 0) return false;
  }
  return true;
}

export function eulerTotient(n: number): number {
  let value = Math.trunc(n);
  if (value <= 0) return 0;
  if (value === 1) return 1;
  let result = value;
  for (let p = 2; p * p <= value; p += 1) {
    if (value % p === 0) {
      while (value % p === 0) {
        value = Math.trunc(value / p);
      }
      result -= Math.trunc(result / p);
    }
  }
  if (value > 1) {
    result -= Math.trunc(result / value);
  }
  return result;
}

/**
 * Exact modular exponentiation using BigInt to avoid overflow on large exponents.
 */
export function modPow(base: number, exp: number, mod: number): number {
  if (!Number.isInteger(mod) || mod <= 0) {
    throw new Error('Modulus must be a positive integer');
  }
  if (mod === 1) return 0;
  if (exp < 0) {
    const inv = modInverse(base, mod);
    if (inv === null) throw new Error('Base is not invertible modulo mod');
    return modPow(inv, -exp, mod);
  }

  let result = 1n;
  let b = BigInt(modNorm(base, mod));
  let e = BigInt(Math.trunc(exp));
  const m = BigInt(mod);

  while (e > 0n) {
    if ((e & 1n) === 1n) {
      result = (result * b) % m;
    }
    e >>= 1n;
    b = (b * b) % m;
  }
  return Number(result);
}

/**
 * Computes n! mod m using Wilson's theorem shortcut for primes and BigInt otherwise.
 */
export function modFactorial(n: number, mod: number): number {
  if (!Number.isInteger(mod) || mod <= 0) {
    throw new Error('Modulus must be a positive integer');
  }
  if (mod === 1) return 0;
  const k = Math.trunc(n);
  if (k <= 1) return 1;
  if (k >= mod) return 0;
  if (isPrime(mod)) {
    if (k === mod - 1) return mod - 1;
    if (k === mod - 2) return 1;
  }

  let result = 1n;
  const m = BigInt(mod);
  for (let i = 2; i <= k; i += 1) {
    result = (result * BigInt(i)) % m;
    if (result === 0n) return 0;
  }
  return Number(result);
}

/**
 * Solves x ≡ r1 (mod m1), x ≡ r2 (mod m2) uniquely in [0, m1*m2 - 1] when gcd(m1, m2) = 1.
 */
export function solveCRT(r1: number, m1: number, r2: number, m2: number): number | null {
  if (m1 <= 0 || m2 <= 0) return null;
  if (gcd(m1, m2) !== 1) return null;
  const a1 = modNorm(r1, m1);
  const a2 = modNorm(r2, m2);
  const inv = modInverse(m1, m2);
  if (inv === null) return null;
  const k = modNorm((a2 - a1) * inv, m2);
  return a1 + m1 * k;
}

function buildOptions(
  answer: number,
  modulus: number,
  preferred: readonly number[],
  rng: Rng
): number[] {
  const chosen = new Set<number>([answer]);
  for (const cand of preferred) {
    if (chosen.size >= 4) break;
    const norm = modNorm(cand, modulus);
    if (norm !== answer) {
      chosen.add(norm);
    }
  }

  const offsets = [1, -1, 2, -2, 3, -3, 4, 5, Math.max(1, Math.floor(modulus / 2))];
  for (const off of offsets) {
    if (chosen.size >= 4) break;
    chosen.add(modNorm(answer + off, modulus));
  }

  let fallback = 0;
  while (chosen.size < 4 && fallback < modulus) {
    chosen.add(fallback);
    fallback += 1;
  }

  return shuffle([...chosen], rng);
}

const FERMAT_PRIMES = [7, 11, 13, 17, 19, 23] as const;
const EULER_COMPOSITES = [8, 9, 10, 12, 14, 15, 16, 18, 20, 21] as const;
const WILSON_PRIMES = [7, 11, 13, 17, 19, 23, 29, 97, 101, 2027] as const;
const STANDARD_CRT_PAIRS: readonly (readonly [number, number])[] = [
  [3, 5],
  [3, 7],
  [4, 5],
  [4, 7],
  [5, 6],
  [3, 8],
  [5, 7],
  [4, 9],
];
const HARD_CRT_PAIRS: readonly (readonly [number, number])[] = [
  [5, 7],
  [4, 9],
  [5, 8],
  [3, 11],
  [5, 9],
  [7, 8],
  [4, 11],
  [5, 11],
];
const INVERSE_PRIMES = [11, 13, 17, 19, 23, 29] as const;

function makeEasyQuestion(roundIndex: number, rng: Rng): ModClashQuestion {
  const mod = pick([5, 7] as const, rng);
  if (roundIndex % 3 === 1) {
    const n = randInt(3, mod, rng);
    const answer = modFactorial(n, mod);
    return {
      id: `mod-easy-${roundIndex}-f-${n}-${mod}`,
      kind: 'power-factorial',
      subKind: 'basic',
      tier: 'easy',
      prompt: `${n}! mod ${mod} = ?`,
      theoremLabel: `Chấp · Mod ${mod}`,
      explanation: `${n}! mod ${mod} = ${answer}`,
      modulus: mod,
      answer,
      options: buildOptions(answer, mod, [1, mod - 1, 0, answer + 1], rng),
      highlights: [{ label: `${answer}`, value: answer, role: 'answer' }],
      factorialMeta: { n, mod },
    };
  }

  const base = randInt(2, mod + 5, rng);
  const exp = randInt(2, mod * 3 + 2, rng);
  const answer = modPow(base, exp, mod);
  const redExp = exp % (mod - 1);
  return {
    id: `mod-easy-${roundIndex}-p-${base}-${exp}-${mod}`,
    kind: 'power-factorial',
    subKind: 'basic',
    tier: 'easy',
    prompt: `${base}^${exp} mod ${mod} = ?`,
    theoremLabel: `Chấp · Mod ${mod}`,
    explanation: `Fermat: ${base}^${mod - 1} ≡ 1 (mod ${mod}) ⇒ ${base}^${redExp} ≡ ${answer}`,
    modulus: mod,
    answer,
    options: buildOptions(answer, mod, [1, mod - 1, modNorm(base, mod), answer + 2], rng),
    highlights: [
      { label: 'b', value: modNorm(base, mod), role: 'base' },
      { label: '=', value: answer, role: 'answer' },
    ],
    powerMeta: { base, exp, mod },
  };
}

function makePowerFactorialQuestion(
  roundIndex: number,
  tier: 'standard' | 'hard',
  rng: Rng
): ModClashQuestion {
  const roll = roundIndex % 6;

  // Classic Fermat showcase or randomized Fermat
  if (roll === 0) {
    const useShowcase = roundIndex === 0 && tier === 'standard';
    if (useShowcase) {
      const answer = modPow(7, 2026, 13);
      return {
        id: `mod-${tier}-${roundIndex}-fermat-showcase`,
        kind: 'power-factorial',
        subKind: 'fermat',
        tier,
        prompt: `7^2026 mod 13 = ?`,
        theoremLabel: 'Fermat',
        explanation: `7^12 ≡ 1 (mod 13), 2026 ≡ 10 (mod 12) ⇒ 7^10 ≡ ${answer}`,
        modulus: 13,
        answer,
        options: buildOptions(answer, 13, [1, 7, 12, 9], rng),
        highlights: [
          { label: '7', value: 7, role: 'base' },
          { label: '=', value: answer, role: 'answer' },
        ],
        powerMeta: { base: 7, exp: 2026, mod: 13 },
      };
    }

    const p = pick(tier === 'hard' ? [13, 17, 19, 23] : FERMAT_PRIMES, rng);
    let base = randInt(2, p - 2, rng);
    while (gcd(base, p) !== 1) base = randInt(2, p - 2, rng);
    const phi = p - 1;
    const rem = pick([0, 1, 2, 3, phi - 1, phi - 2], rng);
    const k = tier === 'hard' ? randInt(120, 220, rng) : randInt(10, 180, rng);
    const exp = k * phi + rem;
    const answer = modPow(base, exp, p);
    return {
      id: `mod-${tier}-${roundIndex}-fermat-${base}-${exp}-${p}`,
      kind: 'power-factorial',
      subKind: 'fermat',
      tier,
      prompt: `${base}^${exp} mod ${p} = ?`,
      theoremLabel: 'Fermat',
      explanation: `${base}^${phi} ≡ 1 (mod ${p}), ${exp} ≡ ${rem} (mod ${phi}) ⇒ ${answer}`,
      modulus: p,
      answer,
      options: buildOptions(answer, p, [1, p - 1, base, modNorm(base * base, p)], rng),
      highlights: [
        { label: `${base}`, value: base, role: 'base' },
        { label: '=', value: answer, role: 'answer' },
      ],
      powerMeta: { base, exp, mod: p },
    };
  }

  // Wilson's Theorem
  if (roll === 2) {
    const p = roundIndex === 2 && tier === 'standard' ? 2027 : pick(WILSON_PRIMES, rng);
    const offset = roundIndex === 2 && tier === 'standard' ? -1 : pick([-1, -2, 0] as const, rng);
    const n = p + offset;
    const answer = modFactorial(n, p);
    const desc =
      offset === -1
        ? `(p−1)! ≡ p−1 (mod p)`
        : offset === -2
          ? `(p−2)! ≡ 1 (mod p)`
          : `p! ≡ 0 (mod p)`;
    return {
      id: `mod-${tier}-${roundIndex}-wilson-${n}-${p}`,
      kind: 'power-factorial',
      subKind: 'wilson',
      tier,
      prompt: `${n}! mod ${p} = ?`,
      theoremLabel: 'Wilson',
      explanation: `Định lý Wilson: ${desc} ⇒ ${answer}`,
      modulus: p,
      answer,
      options: buildOptions(answer, p, [p - 1, 1, 0, p - 2], rng),
      highlights: [
        { label: 'p−1', value: p - 1, role: 'minus1' },
        { label: '=', value: answer, role: 'answer' },
      ],
      factorialMeta: { n, mod: p },
    };
  }

  // Euler's Theorem
  const m = pick(EULER_COMPOSITES, rng);
  const phi = eulerTotient(m);
  const coprimes: number[] = [];
  for (let a = 2; a < m - 1; a += 1) {
    if (gcd(a, m) === 1) coprimes.push(a);
  }
  const base = coprimes.length > 0 ? pick(coprimes, rng) : m - 1;
  const rem = pick([0, 1, 2, Math.max(0, phi - 1)], rng);
  const k = tier === 'hard' ? randInt(30, 140, rng) : randInt(6, 40, rng);
  const exp = k * phi + rem;
  const answer = modPow(base, exp, m);
  return {
    id: `mod-${tier}-${roundIndex}-euler-${base}-${exp}-${m}`,
    kind: 'power-factorial',
    subKind: 'euler',
    tier,
    prompt: `${base}^${exp} mod ${m} = ?`,
    theoremLabel: `Euler φ(${m})=${phi}`,
    explanation: `φ(${m})=${phi}, ${exp} ≡ ${rem} (mod ${phi}) ⇒ ${base}^${rem} ≡ ${answer}`,
    modulus: m,
    answer,
    options: buildOptions(answer, m, [1, m - 1, base, modNorm(base * base, m)], rng),
    highlights: [
      { label: `${base}`, value: base, role: 'base' },
      { label: '=', value: answer, role: 'answer' },
    ],
    powerMeta: { base, exp, mod: m },
  };
}

function makeCrtQuestion(
  roundIndex: number,
  tier: 'standard' | 'hard',
  rng: Rng
): ModClashQuestion {
  const [m1, m2] = pick(tier === 'hard' ? HARD_CRT_PAIRS : STANDARD_CRT_PAIRS, rng);
  const mod = m1 * m2;
  const r1 = randInt(0, m1 - 1, rng);
  const r2 = randInt(0, m2 - 1, rng);
  const answer = solveCRT(r1, m1, r2, m2);
  if (answer === null) {
    throw new Error(`CRT moduli ${m1} and ${m2} must be coprime`);
  }

  return {
    id: `mod-${tier}-${roundIndex}-crt-${r1}-${m1}-${r2}-${m2}`,
    kind: 'crt',
    subKind: 'crt',
    tier,
    prompt: `x ≡ ${r1} (mod ${m1}), x ≡ ${r2} (mod ${m2})`,
    theoremLabel: `Khóa CRT · mod ${mod}`,
    explanation: `x ∈ [0, ${mod - 1}]: ${answer} mod ${m1} = ${r1}, ${answer} mod ${m2} = ${r2}`,
    modulus: mod,
    answer,
    options: buildOptions(
      answer,
      mod,
      [answer + m1, answer - m1, answer + m2, r1 + r2],
      rng
    ),
    highlights: [
      { label: `r₁`, value: r1, role: 'r1' },
      { label: `r₂`, value: r2, role: 'r2' },
      { label: `x`, value: answer, role: 'answer' },
    ],
    crtMeta: { r1, m1, r2, m2 },
  };
}

function makeInverseQuestion(roundIndex: number, rng: Rng): ModClashQuestion {
  const p = pick(INVERSE_PRIMES, rng);
  const a = randInt(2, p - 2, rng);
  const answer = modInverse(a, p);
  if (answer === null) {
    throw new Error(`Expected ${a} invertible mod prime ${p}`);
  }

  return {
    id: `mod-hard-${roundIndex}-inv-${a}-${p}`,
    kind: 'power-factorial',
    subKind: 'inverse',
    tier: 'hard',
    prompt: `${a}⁻¹ mod ${p} = ?`,
    theoremLabel: `Nghịch đảo · mod ${p}`,
    explanation: `${a} × ${answer} = ${a * answer} ≡ 1 (mod ${p})`,
    modulus: p,
    answer,
    options: buildOptions(answer, p, [p - answer, modNorm(answer + 1, p), modNorm(answer - 1, p), 1], rng),
    highlights: [
      { label: 'a', value: a, role: 'base' },
      { label: 'a⁻¹', value: answer, role: 'answer' },
    ],
    inverseMeta: { a, mod: p },
  };
}

/**
 * Generates a round question alternating between power/factorial theorems and CRT locks.
 * Transparent handicap tiers:
 * - 'easy': small modulus 5 or 7
 * - 'standard': alternates power-factorial (even) and CRT (odd)
 * - 'hard': larger exponents, harder CRT, and modular inverse a⁻¹ mod p
 */
export function generateModClashRound(options: GenerateModClashOptions): ModClashQuestion {
  const rng = options.rng ?? Math.random;
  const tier = options.tier ?? 'standard';
  const roundIndex = Math.max(0, Math.trunc(options.roundIndex));

  if (tier === 'easy') {
    return makeEasyQuestion(roundIndex, rng);
  }

  if (roundIndex % 2 === 1) {
    return makeCrtQuestion(roundIndex, tier, rng);
  }

  if (tier === 'hard' && roundIndex % 4 === 2) {
    return makeInverseQuestion(roundIndex, rng);
  }

  return makePowerFactorialQuestion(roundIndex, tier, rng);
}

/**
 * Independently recomputes the expected answer from question metadata and validates options.
 */
export function verifyModClashQuestion(q: ModClashQuestion): boolean {
  if (q.options.length !== 4) return false;
  if (new Set(q.options).size !== 4) return false;
  if (!q.options.includes(q.answer)) return false;
  if (q.answer < 0 || q.answer >= q.modulus) return false;

  if (q.powerMeta) {
    return modPow(q.powerMeta.base, q.powerMeta.exp, q.powerMeta.mod) === q.answer;
  }
  if (q.factorialMeta) {
    return modFactorial(q.factorialMeta.n, q.factorialMeta.mod) === q.answer;
  }
  if (q.crtMeta) {
    const solved = solveCRT(q.crtMeta.r1, q.crtMeta.m1, q.crtMeta.r2, q.crtMeta.m2);
    if (solved === null || solved !== q.answer) return false;
    return (
      modNorm(q.answer, q.crtMeta.m1) === modNorm(q.crtMeta.r1, q.crtMeta.m1) &&
      modNorm(q.answer, q.crtMeta.m2) === modNorm(q.crtMeta.r2, q.crtMeta.m2)
    );
  }
  if (q.inverseMeta) {
    const inv = modInverse(q.inverseMeta.a, q.inverseMeta.mod);
    if (inv === null || inv !== q.answer) return false;
    return modNorm(q.inverseMeta.a * q.answer, q.inverseMeta.mod) === 1;
  }
  return false;
}

export function scoreModClashAnswer(
  isCorrect: boolean,
  scoringRule: ArenaScoringRule,
  isHandicapped: boolean,
  handicaps: ArenaHandicaps
): number {
  if (isCorrect) {
    return scoringRule.correct + (isHandicapped && handicaps.bonusCorrect2 ? 2 : 0);
  }
  return isHandicapped && handicaps.halveWrongPenalty
    ? Math.ceil(scoringRule.wrong / 2)
    : scoringRule.wrong;
}

export function findModClashLeaders(
  players: readonly PlayerId[],
  scores: Readonly<Record<PlayerId, number>>
): PlayerId[] {
  if (players.length === 0) return [];
  let maxScore = -Infinity;
  for (const id of players) {
    if (scores[id] > maxScore) maxScore = scores[id];
  }
  return players.filter((id) => scores[id] === maxScore);
}
