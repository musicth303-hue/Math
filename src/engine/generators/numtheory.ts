import { clampLevel, makeQuestionId, pick, randInt, shuffle, type Rng } from '../rng';
import type { MathQuestion, QuestionGenerator } from '../types';

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function lcm(a: number, b: number): number {
  return Math.abs(a * b) / gcd(a, b);
}

const DIV_RULE_MAP: ReadonlyMap<number, string> = new Map([
  [3, 'tổng các chữ số chia hết cho 3'],
  [4, '2 chữ số tận cùng chia hết cho 4'],
  [7, 'lấy phần còn lại trừ 2 lần chữ số cuối chia hết cho 7'],
  [8, '3 chữ số tận cùng chia hết cho 8'],
  [9, 'tổng các chữ số chia hết cho 9'],
  [11, 'hiệu tổng chữ số vị trí lẻ và chẵn chia hết cho 11'],
]);

function makeDivisibilityQuestion(level: number, rng: Rng): MathQuestion {
  const divisors = level <= 10 ? [3, 4, 9] : level <= 25 ? [3, 4, 8, 9, 11] : [3, 4, 7, 8, 9, 11];
  const d = pick(divisors, rng);
  const rule = DIV_RULE_MAP.get(d) ?? `chia hết cho ${d}`;

  // At higher levels sometimes ask for a single missing digit with a unique solution (3 or 9)
  if (level >= 18 && (d === 3 || d === 9) && rng() < 0.45 && d === 9) {
    const digits = [randInt(1, 8, rng), randInt(0, 9, rng), randInt(0, 9, rng)];
    const sum = digits[0] + digits[1] + digits[2];
    const x = (9 - (sum % 9)) % 9;
    // If x===0, 9 would also work! Avoid ambiguity by bumping a digit so missing digit is strictly in 1..8
    const safeDigits = [...digits];
    if (x === 0) {
      safeDigits[2] = safeDigits[2] === 9 ? 8 : safeDigits[2] + 1;
    }
    const safeSum = safeDigits[0] + safeDigits[1] + safeDigits[2];
    const ans = (9 - (safeSum % 9)) % 9;
    const shown = `${safeDigits[0]}x${safeDigits[1]}${safeDigits[2]}`;
    return {
      id: makeQuestionId('numtheory', level),
      mode: 'numtheory',
      level,
      prompt: `Tìm x để ${shown} chia hết cho 9`,
      subPrompt: 'Dấu hiệu chia hết cho 9 (0 < x < 9)',
      inputType: 'number',
      answer: String(ans),
      explain: `Tổng chữ số = ${safeSum} + x phải chia hết cho 9 ⇒ x = ${ans}.`,
    };
  }

  const minQ = level <= 12 ? 12 : level <= 26 ? 25 : 45;
  const maxQ = level <= 12 ? 45 : level <= 26 ? 95 : 180;
  const correctVal = randInt(minQ, maxQ, rng) * d;

  const chosen = new Set<string>([String(correctVal)]);
  let guard = 0;
  while (chosen.size < 4 && guard < 60) {
    guard += 1;
    const offset = randInt(1, d - 1, rng);
    const sign = rng() < 0.5 ? 1 : -1;
    const candidate = correctVal + sign * offset;
    if (candidate > 10 && candidate % d !== 0) {
      chosen.add(String(candidate));
    }
  }
  let bump = 1;
  while (chosen.size < 4) {
    const candidate = correctVal + bump;
    if (candidate % d !== 0) chosen.add(String(candidate));
    bump += 1;
  }

  return {
    id: makeQuestionId('numtheory', level),
    mode: 'numtheory',
    level,
    prompt: `Số nào chia hết cho ${d}?`,
    subPrompt: 'Áp dụng dấu hiệu chia hết',
    inputType: 'choice',
    options: shuffle(Array.from(chosen), rng),
    answer: String(correctVal),
    explain: `${correctVal} = ${d} × ${correctVal / d} (${rule}).`,
  };
}

function makeGcdLcmQuestion(level: number, rng: Rng): MathQuestion {
  const askGcd = rng() < 0.52;

  if (askGcd) {
    const g = level <= 10 ? randInt(2, 6, rng) : level <= 24 ? randInt(3, 12, rng) : randInt(4, 18, rng);
    let m1 = randInt(2, 7, rng);
    let m2 = randInt(2, 8, rng);
    while (gcd(m1, m2) !== 1 || m1 === m2) {
      m1 = randInt(2, 7, rng);
      m2 = randInt(2, 9, rng);
    }
    const a = g * m1;
    const b = g * m2;
    return {
      id: makeQuestionId('numtheory', level),
      mode: 'numtheory',
      level,
      prompt: `ƯCLN(${a}, ${b})`,
      subPrompt: 'Ước chung lớn nhất',
      inputType: 'number',
      answer: String(g),
      explain: `${a} = ${g}×${m1}, ${b} = ${g}×${m2} với ƯCLN(${m1}, ${m2}) = 1 ⇒ ƯCLN = ${g}.`,
    };
  }

  const pairs =
    level <= 10
      ? [
          [4, 6],
          [6, 8],
          [6, 9],
          [4, 10],
          [6, 10],
          [8, 12],
          [3, 8],
          [5, 6],
        ]
      : level <= 24
        ? [
            [6, 14],
            [8, 14],
            [10, 12],
            [12, 15],
            [9, 12],
            [12, 16],
            [14, 21],
            [12, 18],
          ]
        : [
            [12, 20],
            [15, 20],
            [14, 18],
            [16, 24],
            [18, 24],
            [12, 28],
            [15, 25],
            [20, 24],
          ];
  const [a, b] = pick(pairs, rng);
  const g = gcd(a, b);
  const ans = lcm(a, b);

  return {
    id: makeQuestionId('numtheory', level),
    mode: 'numtheory',
    level,
    prompt: `BCNN(${a}, ${b})`,
    subPrompt: 'Bội chung nhỏ nhất',
    inputType: 'number',
    answer: String(ans),
    explain: `ƯCLN(${a}, ${b}) = ${g} ⇒ BCNN = (${a} × ${b}) ÷ ${g} = ${ans}.`,
  };
}

function makeBaseConversionQuestion(level: number, rng: Rng): MathQuestion {
  const variant = pick(['dec2bin', 'bin2dec', 'dec2hex', 'hex2dec'] as const, rng);

  if (variant === 'dec2bin') {
    const n = level <= 10 ? randInt(5, 15, rng) : level <= 24 ? randInt(12, 47, rng) : randInt(32, 127, rng);
    const ans = `${n.toString(2)}₂`;
    const chosen = new Set<string>([ans]);
    const offsets = shuffle([-4, -3, -2, -1, 1, 2, 3, 4], rng);
    for (const off of offsets) {
      if (chosen.size >= 4) break;
      const cand = n + off;
      if (cand > 0) chosen.add(`${cand.toString(2)}₂`);
    }
    return {
      id: makeQuestionId('numtheory', level),
      mode: 'numtheory',
      level,
      prompt: `Đổi ${n} sang nhị phân`,
      subPrompt: 'Hệ thập phân (10) → nhị phân (2)',
      inputType: 'choice',
      options: shuffle(Array.from(chosen), rng),
      answer: ans,
      explain: `Phân tích tổng lũy thừa của 2: ${n} = ${n.toString(2)}₂.`,
    };
  }

  if (variant === 'bin2dec') {
    const n = level <= 10 ? randInt(5, 15, rng) : level <= 24 ? randInt(13, 45, rng) : randInt(25, 95, rng);
    const bin = n.toString(2);
    const terms = bin
      .split('')
      .map((ch, i) => (ch === '1' ? String(1 << (bin.length - 1 - i)) : null))
      .filter(Boolean)
      .join(' + ');
    return {
      id: makeQuestionId('numtheory', level),
      mode: 'numtheory',
      level,
      prompt: `${bin}₂ = ? (hệ 10)`,
      subPrompt: 'Cộng các trọng số lũy thừa 2',
      inputType: 'number',
      answer: String(n),
      explain: `${bin}₂ = ${terms} = ${n}.`,
    };
  }

  if (variant === 'dec2hex') {
    const n = level <= 12 ? randInt(16, 47, rng) : level <= 26 ? randInt(28, 127, rng) : randInt(64, 255, rng);
    const ans = `${n.toString(16).toUpperCase()}₁₆`;
    const chosen = new Set<string>([ans]);
    const offsets = shuffle([-16, -2, -1, 1, 2, 3, 16], rng);
    for (const off of offsets) {
      if (chosen.size >= 4) break;
      const cand = n + off;
      if (cand >= 10 && cand <= 255) chosen.add(`${cand.toString(16).toUpperCase()}₁₆`);
    }
    let bump = 1;
    while (chosen.size < 4) {
      chosen.add(`${(n + bump).toString(16).toUpperCase()}₁₆`);
      bump += 1;
    }
    return {
      id: makeQuestionId('numtheory', level),
      mode: 'numtheory',
      level,
      prompt: `Đổi ${n} sang Hex (16)`,
      subPrompt: 'Hệ thập phân (10) → thập lục phân (16)',
      inputType: 'choice',
      options: shuffle(Array.from(chosen), rng),
      answer: ans,
      explain: `${n} = ${Math.floor(n / 16)}×16 + ${n % 16} ⇒ ${ans}.`,
    };
  }

  // hex2dec
  const n = level <= 12 ? randInt(18, 47, rng) : level <= 26 ? randInt(32, 127, rng) : randInt(64, 239, rng);
  const hex = n.toString(16).toUpperCase();
  const hi = Math.floor(n / 16);
  const lo = n % 16;
  return {
    id: makeQuestionId('numtheory', level),
    mode: 'numtheory',
    level,
    prompt: `${hex}₁₆ = ? (hệ 10)`,
    subPrompt: 'Chuyển hệ Hex (16) → thập phân (10)',
    inputType: 'number',
    answer: String(n),
    explain: `${hex}₁₆ = ${hi}×16 + ${lo} = ${n}.`,
  };
}

export const numtheoryGenerator: QuestionGenerator = {
  mode: 'numtheory',
  generate(rawLevel: number, rng: Rng = Math.random): MathQuestion {
    const level = clampLevel(rawLevel);
    const roll = rng();

    if (roll < 0.34) return makeDivisibilityQuestion(level, rng);
    if (roll < 0.64) return makeGcdLcmQuestion(level, rng);
    return makeBaseConversionQuestion(level, rng);
  },
};
