import {
  normalizeArithmeticSymbols,
  safeEvaluateExpression,
} from './game24Engine';
import { clampLevel, pick, randInt, type Rng } from './rng';

export const MATHLER_MAX_ATTEMPTS = 6;

export type MathlerTileStatus = 'correct' | 'present' | 'absent';

export interface MathlerPuzzle {
  id: string;
  secret: string;
  target: number;
  length: 5 | 6;
  level: number;
}

export interface MathlerValidation {
  valid: boolean;
  value: number | null;
  reason?: string;
}

const EPSILON = 1e-9;

export function toDisplayMathlerChar(ch: string): string {
  if (ch === '-') return '−';
  if (ch === '*') return '×';
  if (ch === '/') return '÷';
  return ch;
}

export function formatMathlerDisplay(expr: string): string {
  return expr
    .split('')
    .map(toDisplayMathlerChar)
    .join('');
}

const ALLOWED_RE = /^[0-9+\-*/]+$/;
const LEADING_ZERO_RE = /(^|[+\-*/])0\d/;
const CONSECUTIVE_OP_RE = /[+\-*/]{2,}/;

export function validateMathlerGuess(
  rawGuess: string,
  target: number,
  length: number
): MathlerValidation {
  const guess = normalizeArithmeticSymbols(rawGuess);
  if (guess.length !== length) {
    return {
      valid: false,
      value: null,
      reason: `Biểu thức cần đúng ${length} ký tự.`,
    };
  }
  if (!ALLOWED_RE.test(guess)) {
    return {
      valid: false,
      value: null,
      reason: 'Chỉ được dùng chữ số 0–9 và dấu + − × ÷.',
    };
  }
  if (/^[+\-*/]/.test(guess) || /[+\-*/]$/.test(guess)) {
    return {
      valid: false,
      value: null,
      reason: 'Không bắt đầu hoặc kết thúc bằng phép toán.',
    };
  }
  if (CONSECUTIVE_OP_RE.test(guess)) {
    return {
      valid: false,
      value: null,
      reason: 'Không đặt hai phép toán liền nhau.',
    };
  }
  if (LEADING_ZERO_RE.test(guess)) {
    return {
      valid: false,
      value: null,
      reason: 'Không dùng số 0 thừa ở đầu (vd: 05).',
    };
  }

  const evalRes = safeEvaluateExpression(guess);
  if (!evalRes.ok) {
    return { valid: false, value: null, reason: evalRes.error };
  }
  if (Math.abs(evalRes.value - target) >= EPSILON) {
    const shown = Number.isInteger(evalRes.value)
      ? String(evalRes.value)
      : Number(evalRes.value.toFixed(2)).toString();
    return {
      valid: false,
      value: evalRes.value,
      reason: `Biểu thức bằng ${shown}, chưa khớp mục tiêu ${target}.`,
    };
  }

  return { valid: true, value: evalRes.value };
}

/**
 * Standard 2-pass Wordle evaluation accurately handling duplicate characters.
 */
export function evaluateMathlerGuess(
  rawSecret: string,
  rawGuess: string
): MathlerTileStatus[] {
  const secret = normalizeArithmeticSymbols(rawSecret);
  const guess = normalizeArithmeticSymbols(rawGuess);
  const n = secret.length;
  const result: MathlerTileStatus[] = Array(n).fill('absent');
  const remaining = new Map<string, number>();

  for (let i = 0; i < n; i++) {
    if (guess[i] === secret[i]) {
      result[i] = 'correct';
    } else {
      const ch = secret[i];
      remaining.set(ch, (remaining.get(ch) ?? 0) + 1);
    }
  }

  for (let i = 0; i < n; i++) {
    if (result[i] === 'correct') continue;
    const ch = guess[i];
    const count = remaining.get(ch) ?? 0;
    if (count > 0) {
      result[i] = 'present';
      remaining.set(ch, count - 1);
    }
  }

  return result;
}

const FALLBACK_LEN5: readonly string[] = [
  '12+35',
  '48-19',
  '6*7+3',
  '9*8-5',
  '8/2+5',
  '9/3+7',
  '6/2+8',
  '14+27',
];

const FALLBACK_LEN6: readonly string[] = [
  '8*6-19',
  '12*3+7',
  '96/4-8',
  '14*3-5',
  '84/6+9',
  '42-9*3',
  '15*4-7',
  '72/9+8',
];

let puzzleCounter = 0;

function tryBuildLen5(level: number, rng: Rng): string | null {
  const pattern = level <= 10 ? randInt(0, 2, rng) : randInt(0, 4, rng);
  if (pattern === 0) {
    // ab+cd
    const a = randInt(11, 49, rng);
    const b = randInt(11, 49, rng);
    return `${a}+${b}`;
  }
  if (pattern === 1) {
    // ab-cd (> 0)
    const a = randInt(25, 95, rng);
    const b = randInt(11, a - 5, rng);
    return `${a}-${b}`;
  }
  if (pattern === 2) {
    // a*b+c
    const a = randInt(2, 9, rng);
    const b = randInt(2, 9, rng);
    const c = randInt(1, 9, rng);
    return `${a}*${b}+${c}`;
  }
  if (pattern === 3) {
    // a*b-c (> 0)
    const a = randInt(3, 9, rng);
    const b = randInt(3, 9, rng);
    const c = randInt(1, Math.min(9, a * b - 2), rng);
    return `${a}*${b}-${c}`;
  }
  // a/c+d (single-digit exact division so length is exactly 5)
  const c = randInt(2, 4, rng);
  const q = randInt(2, Math.floor(9 / c), rng);
  const a = c * q;
  if (a < 4 || a > 9) return null;
  const d = randInt(1, 9, rng);
  return `${a}/${c}+${d}`;
}

function tryBuildLen6(rng: Rng): string | null {
  const pattern = randInt(0, 4, rng);
  if (pattern === 0) {
    // a*b-cd (> 0)
    const a = randInt(4, 9, rng);
    const b = randInt(5, 9, rng);
    if (a * b <= 15) return null;
    const cd = randInt(11, Math.min(49, a * b - 3), rng);
    return `${a}*${b}-${cd}`;
  }
  if (pattern === 1) {
    // ab*c+d
    const ab = randInt(11, 29, rng);
    const c = randInt(2, 9, rng);
    const d = randInt(1, 9, rng);
    return `${ab}*${c}+${d}`;
  }
  if (pattern === 2) {
    // ab*c-d
    const ab = randInt(11, 29, rng);
    const c = randInt(2, 9, rng);
    const d = randInt(1, 9, rng);
    return `${ab}*${c}-${d}`;
  }
  if (pattern === 3) {
    // ab/c+d (where ab is 2 digits, q >= 2, d is 1 digit -> length 6 if we use ab/c+d? No, 2+1+1+1+1 = 6!)
    const c = randInt(2, 9, rng);
    const q = randInt(3, Math.floor(99 / c), rng);
    const ab = c * q;
    if (ab < 10 || ab > 99) return null;
    const d = randInt(1, 9, rng);
    return `${ab}/${c}+${d}`;
  }
  // ab-c*d (> 0)
  const c = randInt(2, 9, rng);
  const d = randInt(2, 9, rng);
  const ab = randInt(c * d + 3, 99, rng);
  if (ab > 99 || ab <= c * d) return null;
  return `${ab}-${c}*${d}`;
}

export function generateMathlerPuzzle(
  level: number,
  rng: Rng = Math.random
): MathlerPuzzle {
  const lv = clampLevel(level);
  const length: 5 | 6 = lv <= 20 ? 5 : 6;
  puzzleCounter = (puzzleCounter + 1) % 1_000_000;

  for (let attempt = 0; attempt < 60; attempt++) {
    const candidate = length === 5 ? tryBuildLen5(lv, rng) : tryBuildLen6(rng);
    if (!candidate || candidate.length !== length) continue;
    const res = safeEvaluateExpression(candidate);
    if (res.ok && Number.isInteger(res.value) && res.value > 0 && res.value < 500) {
      return {
        id: `mathler-${lv}-${puzzleCounter}`,
        secret: candidate,
        target: res.value,
        length,
        level: lv,
      };
    }
  }

  const fallback = pick(length === 5 ? FALLBACK_LEN5 : FALLBACK_LEN6, rng);
  const res = safeEvaluateExpression(fallback);
  return {
    id: `mathler-${lv}-${puzzleCounter}`,
    secret: fallback,
    target: res.ok ? Math.round(res.value) : 0,
    length,
    level: lv,
  };
}
