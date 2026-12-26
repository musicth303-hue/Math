import { clampLevel, pick, randInt, shuffle } from '../rng';
import type { MathQuestion, QuestionGenerator } from '../types';

let counter = 0;

function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter}`;
}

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

function fmtSigned(n: number): string {
  return n >= 0 ? `+ ${n}` : `− ${Math.abs(n)}`;
}

function lastDigitPow(base: number, exp: number): number {
  const b = ((base % 10) + 10) % 10;
  if (exp === 0) return 1;
  const r = exp % 4 === 0 ? 4 : exp % 4;
  return Math.pow(b, r) % 10;
}

function makeVietaQuestion(level: number, rng: () => number): MathQuestion {
  const r1 = level <= 15 ? randInt(1, 7, rng) : randInt(-6, 9, rng);
  const r2 = level <= 15 ? randInt(1, 7, rng) : randInt(-6, 9, rng);
  const s = r1 + r2;
  const p = r1 * r2;

  const eq =
    s === 0
      ? `x² ${p === 0 ? '' : fmtSigned(p)} = 0`.trim()
      : p === 0
        ? `x² ${fmtSigned(-s)}x = 0`
        : `x² ${fmtSigned(-s)}x ${fmtSigned(p)} = 0`;

  if (level >= 24 && rng() < 0.55) {
    const ans = s * s - 2 * p;
    return {
      id: nextId('alg-vie'),
      mode: 'algebra',
      level,
      prompt: `x₁² + x₂² = ?`,
      subPrompt: `Với ${eq}`,
      inputType: 'number',
      answer: String(ans),
      explain: `Vi-ét: S = ${s}, P = ${p} ⇒ x₁² + x₂² = S² − 2P = ${s * s} − 2·(${p}) = ${ans}.`,
    };
  }

  const askSum = rng() < 0.5;
  if (askSum) {
    return {
      id: nextId('alg-vie'),
      mode: 'algebra',
      level,
      prompt: 'x₁ + x₂ = ?',
      subPrompt: `Với ${eq}`,
      inputType: 'number',
      answer: String(s),
      explain: `Theo Vi-ét cho x² − Sx + P = 0: tổng hai nghiệm x₁ + x₂ = ${s}.`,
    };
  }

  return {
    id: nextId('alg-vie'),
    mode: 'algebra',
    level,
    prompt: 'x₁ · x₂ = ?',
    subPrompt: `Với ${eq}`,
    inputType: 'number',
    answer: String(p),
    explain: `Theo Vi-ét cho x² − Sx + P = 0: tích hai nghiệm x₁ · x₂ = ${p}.`,
  };
}

function makeIdentityQuestion(level: number, rng: () => number): MathQuestion {
  const variant = level <= 14 ? pick([0, 1] as const, rng) : pick([0, 1, 2, 3] as const, rng);

  if (variant === 0) {
    // a² - b² = (a - b)(a + b)
    const diff = level <= 14 ? pick([1, 2, 3], rng) : pick([2, 3, 4, 5, 6], rng);
    const b = level <= 14 ? randInt(6, 18, rng) : randInt(15, 48, rng);
    const a = b + diff;
    const ans = a * a - b * b;
    return {
      id: nextId('alg-id'),
      mode: 'algebra',
      level,
      prompt: `${a}² − ${b}²`,
      subPrompt: 'Hằng đẳng thức hiệu hai bình phương',
      inputType: 'number',
      answer: String(ans),
      explain: `${a}² − ${b}² = (${a} − ${b})(${a} + ${b}) = ${diff} × ${a + b} = ${ans}.`,
    };
  }

  if (variant === 1) {
    // (n - d)(n + d) = n² - d²
    const base =
      level <= 14
        ? pick([10, 20, 30, 40], rng)
        : pick([20, 30, 40, 50, 60, 70, 80, 100], rng);
    const d = level <= 14 ? randInt(1, 3, rng) : randInt(1, 5, rng);
    const ans = base * base - d * d;
    return {
      id: nextId('alg-id'),
      mode: 'algebra',
      level,
      prompt: `${base - d} × ${base + d}`,
      subPrompt: 'Nhận dạng (n − d)(n + d)',
      inputType: 'number',
      answer: String(ans),
      explain: `(${base} − ${d})(${base} + ${d}) = ${base}² − ${d}² = ${base * base} − ${d * d} = ${ans}.`,
    };
  }

  if (variant === 2) {
    // Reverse square: a² + 2ab + b² = (a + b)²
    const b = randInt(1, 5, rng);
    const a = pick([10, 20, 30, 40, 50], rng) - b;
    const sum = a + b;
    const ans = sum * sum;
    return {
      id: nextId('alg-id'),
      mode: 'algebra',
      level,
      prompt: `${a}² + 2·${a}·${b} + ${b}²`,
      subPrompt: 'Gom hằng đẳng thức ngược',
      inputType: 'number',
      answer: String(ans),
      explain: `Nhận dạng (a + b)² = (${a} + ${b})² = ${sum}² = ${ans}.`,
    };
  }

  // Given a + b = S, ab = P => a² + b²
  const a = randInt(3, 12, rng);
  const b = randInt(2, 10, rng);
  const s = a + b;
  const p = a * b;
  const ans = a * a + b * b;
  return {
    id: nextId('alg-id'),
    mode: 'algebra',
    level,
    prompt: `a² + b² = ?`,
    subPrompt: `Biết a + b = ${s}, ab = ${p}`,
    inputType: 'number',
    answer: String(ans),
    explain: `a² + b² = (a + b)² − 2ab = ${s}² − 2·${p} = ${ans}.`,
  };
}

function makeLastDigitQuestion(level: number, rng: () => number): MathQuestion {
  const bases = level <= 15 ? [2, 3, 4, 7, 8, 9] : [2, 3, 4, 7, 8, 9, 12, 13, 17, 18, 23, 27];
  const base = pick(bases, rng);
  const exp = level <= 15 ? randInt(5, 25, rng) : randInt(20, 2026, rng);
  const ans = lastDigitPow(base, exp);
  const r = exp % 4 === 0 ? 4 : exp % 4;
  const d = base % 10;

  return {
    id: nextId('alg-mod'),
    mode: 'algebra',
    level,
    prompt: `Tận cùng của ${base}^${exp}`,
    subPrompt: 'Tính nhanh aⁿ mod 10',
    inputType: 'number',
    answer: String(ans),
    explain: `Lấy tận cùng ${d}, chu kỳ 4: ${exp} ≡ ${r} (mod 4) ⇒ ${d}^${r} ≡ ${ans} (mod 10).`,
  };
}

function makeFractionSimplifyQuestion(level: number, rng: () => number): MathQuestion {
  const maxBase = level <= 14 ? 7 : level <= 28 ? 11 : 15;
  let num = randInt(1, maxBase - 1, rng);
  let den = randInt(num + 1, maxBase, rng);
  while (gcd(num, den) !== 1) {
    num = randInt(1, maxBase - 1, rng);
    den = randInt(num + 1, maxBase, rng);
  }

  const k = level <= 14 ? randInt(2, 5, rng) : level <= 28 ? randInt(3, 8, rng) : randInt(4, 12, rng);
  const rawNum = num * k;
  const rawDen = den * k;
  const correct = `${num}/${den}`;

  const options = new Set<string>([correct]);
  const distractors: [number, number][] = [
    [num + 1, den],
    [num, den + 1],
    [num + 1, den + 1],
    [Math.max(1, num - 1), den],
    [num, Math.max(num + 1, den - 1)],
    [num + 2, den + 1],
  ];

  for (const [dn, dd] of shuffle(distractors, rng)) {
    if (options.size >= 4) break;
    const g = gcd(dn, dd);
    const sn = dn / g;
    const sd = dd / g;
    if (sn > 0 && sd > sn) {
      options.add(`${sn}/${sd}`);
    }
  }

  let fallbackDen = den + 2;
  while (options.size < 4) {
    const g = gcd(num, fallbackDen);
    options.add(`${num / g}/${fallbackDen / g}`);
    fallbackDen += 1;
  }

  return {
    id: nextId('alg-frac'),
    mode: 'algebra',
    level,
    prompt: `Rút gọn ${rawNum}/${rawDen}`,
    subPrompt: 'Chia tử và mẫu cho ước chung lớn nhất',
    inputType: 'choice',
    options: shuffle(Array.from(options), rng),
    answer: correct,
    explain: `ƯCLN(${rawNum}, ${rawDen}) = ${k} ⇒ ${rawNum}/${rawDen} = ${correct}.`,
  };
}

export const algebraGenerator: QuestionGenerator = {
  mode: 'algebra',
  generate(rawLevel: number, rng: () => number = Math.random): MathQuestion {
    const level = clampLevel(rawLevel);
    const roll = rng();

    if (roll < 0.3) return makeVietaQuestion(level, rng);
    if (roll < 0.58) return makeIdentityQuestion(level, rng);
    if (roll < 0.8) return makeLastDigitQuestion(level, rng);
    return makeFractionSimplifyQuestion(level, rng);
  },
};
