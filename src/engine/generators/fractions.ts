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

function fmtFrac(num: number, den: number): string {
  const g = gcd(num, den);
  const n = num / g;
  const d = den / g;
  return d === 1 ? String(n) : `${n}/${d}`;
}

function buildFractionChoices(
  num: number,
  den: number,
  rng: Rng
): { options: string[]; answer: string } {
  const g = gcd(num, den);
  const sn = num / g;
  const sd = den / g;
  const answer = fmtFrac(sn, sd);
  const chosen = new Set<string>([answer]);

  const candidates: [number, number][] = [
    [sn + 1, sd],
    [sn - 1, sd],
    [sn, sd + 1],
    [sn + 1, sd + 1],
    [sn, Math.max(2, sd - 1)],
    [sn + 2, sd],
    [sn - 1, sd + 1],
    [sn + 1, Math.max(2, sd - 1)],
  ];

  for (const [cn, cd] of shuffle(candidates, rng)) {
    if (chosen.size >= 4) break;
    if (cn <= 0 || cd <= 0) continue;
    chosen.add(fmtFrac(cn, cd));
  }

  let extra = 1;
  while (chosen.size < 4) {
    chosen.add(fmtFrac(sn + extra, sd + 2));
    extra += 1;
  }

  return { options: shuffle(Array.from(chosen), rng), answer };
}

function makeFracAddSub(level: number, rng: Rng): MathQuestion {
  const maxDen = level <= 10 ? 6 : level <= 25 ? 10 : 12;
  const d1 = randInt(2, maxDen, rng);
  let d2 = randInt(2, maxDen, rng);
  if (level <= 8 && rng() < 0.5) d2 = d1;

  const n1 = randInt(1, d1 - 1, rng);
  const n2 = randInt(1, d2 - 1, rng);
  const isAdd = rng() < 0.58;

  let resNum: number;
  const resDen = (d1 * d2) / gcd(d1, d2);
  const a1 = n1 * (resDen / d1);
  const a2 = n2 * (resDen / d2);

  let left = `${n1}/${d1}`;
  let right = `${n2}/${d2}`;
  if (!isAdd && a1 < a2) {
    // Keep result positive & clean
    const tmp = left;
    left = right;
    right = tmp;
    resNum = a2 - a1;
  } else {
    resNum = isAdd ? a1 + a2 : a1 - a2;
  }

  if (resNum === 0) {
    resNum = a1 + a2;
    const { options, answer } = buildFractionChoices(resNum, resDen, rng);
    return {
      id: makeQuestionId('fractions', level),
      mode: 'fractions',
      level,
      prompt: `${left} + ${right}`,
      subPrompt: 'Chọn kết quả rút gọn',
      inputType: 'choice',
      options,
      answer,
      explain: `Mẫu chung ${resDen}: ${a1}/${resDen} + ${a2}/${resDen} = ${resNum}/${resDen} = ${answer}.`,
    };
  }

  const { options, answer } = buildFractionChoices(resNum, resDen, rng);
  const op = isAdd ? '+' : '−';
  const expLeft = isAdd ? a1 : Math.max(a1, a2);
  const expRight = isAdd ? a2 : Math.min(a1, a2);

  return {
    id: makeQuestionId('fractions', level),
    mode: 'fractions',
    level,
    prompt: `${left} ${op} ${right}`,
    subPrompt: 'Chọn kết quả rút gọn',
    inputType: 'choice',
    options,
    answer,
    explain: `Mẫu chung ${resDen}: (${expLeft} ${op} ${expRight})/${resDen} = ${resNum}/${resDen} = ${answer}.`,
  };
}

function makeFracCompare(level: number, rng: Rng): MathQuestion {
  const maxDen = level <= 12 ? 9 : level <= 26 ? 14 : 21;
  let d1 = randInt(2, maxDen, rng);
  let d2 = randInt(2, maxDen, rng);
  let n1 = randInt(1, d1 - 1, rng);
  let n2 = randInt(1, d2 - 1, rng);

  // Occasionally force an equivalent fraction with different raw terms
  if (rng() < 0.2) {
    const k = randInt(2, 4, rng);
    n1 = randInt(1, 5, rng);
    d1 = randInt(n1 + 1, 7, rng);
    n2 = n1 * k;
    d2 = d1 * k;
  } else if (`${n1}/${d1}` === `${n2}/${d2}`) {
    d2 += 1;
  }

  const lhs = n1 * d2;
  const rhs = n2 * d1;
  const answer = lhs > rhs ? 'A' : lhs < rhs ? 'B' : '=';
  const explain =
    answer === '='
      ? `${n1}/${d1} = ${n2}/${d2} (nhân chéo đều bằng ${lhs}).`
      : `Nhân chéo: ${n1}×${d2} = ${lhs} ${lhs > rhs ? '>' : '<'} ${n2}×${d1} = ${rhs} ⇒ ${answer} lớn hơn.`;

  return {
    id: makeQuestionId('fractions', level),
    mode: 'fractions',
    level,
    prompt: 'So sánh hai phân số',
    subPrompt: `${n1}/${d1} | ${n2}/${d2}`,
    inputType: 'choice',
    options: ['A', '=', 'B'],
    answer,
    explain,
  };
}

function makePercentQuestion(level: number, rng: Rng): MathQuestion {
  const pctPool =
    level <= 10
      ? [10, 20, 25, 50, 75]
      : level <= 24
        ? [5, 10, 15, 20, 25, 30, 40, 60, 75]
        : [5, 12, 15, 18, 25, 35, 45, 55, 65, 80, 125];

  const pct = pick(pctPool, rng);
  const g = gcd(pct, 100);
  const step = 100 / g;
  const maxMult = Math.max(2, Math.floor((level <= 10 ? 200 : level <= 24 ? 400 : 800) / step));
  const mult = randInt(2, maxMult, rng);
  const base = step * mult;
  const ans = (pct * base) / 100;

  let tip = `(${pct} × ${base}) ÷ 100 = ${ans}`;
  if (pct === 15) tip = `10% = ${base / 10}, 5% = ${base / 20} ⇒ cộng lại = ${ans}`;
  else if (pct === 25) tip = `${base} ÷ 4 = ${ans}`;
  else if (pct === 50) tip = `${base} ÷ 2 = ${ans}`;
  else if (pct === 75) tip = `3/4 của ${base} = ${base} − ${base / 4} = ${ans}`;
  else if (pct === 5) tip = `10% = ${base / 10} ⇒ chia đôi = ${ans}`;

  return {
    id: makeQuestionId('fractions', level),
    mode: 'fractions',
    level,
    prompt: `${pct}% của ${base}`,
    subPrompt: 'Tách theo mốc 10% · 5% · 1/4',
    inputType: 'number',
    answer: String(ans),
    explain: tip,
  };
}

function makeTrickQuestion(level: number, rng: Rng): MathQuestion {
  const kind = pick(['x11', 'x99', 'sq5', 'dh'] as const, rng);

  if (kind === 'x11') {
    const a = level <= 15 ? randInt(12, 48, rng) : randInt(23, 98, rng);
    const ans = a * 11;
    const tens = Math.floor(a / 10);
    const ones = a % 10;
    const mid = tens + ones;
    const explain =
      mid < 10
        ? `Mẹo ×11: chèn (${tens}+${ones})=${mid} vào giữa ${tens} và ${ones} → ${ans}.`
        : `Mẹo ×11: ${tens}+${ones}=${mid} (nhớ 1 sang hàng trăm) → ${ans}.`;
    return {
      id: makeQuestionId('fractions', level),
      mode: 'fractions',
      level,
      prompt: `${a} × 11`,
      subPrompt: 'Mẹo nhân 11',
      inputType: 'number',
      answer: String(ans),
      explain,
    };
  }

  if (kind === 'x99') {
    const a = level <= 15 ? randInt(3, 18, rng) : randInt(12, 68, rng);
    const ans = a * 99;
    return {
      id: makeQuestionId('fractions', level),
      mode: 'fractions',
      level,
      prompt: `${a} × 99`,
      subPrompt: 'Mẹo nhân 99 = ×100 − chính nó',
      inputType: 'number',
      answer: String(ans),
      explain: `${a} × 99 = ${a * 100} − ${a} = ${ans}.`,
    };
  }

  if (kind === 'sq5') {
    const k = level <= 14 ? randInt(1, 5, rng) : level <= 28 ? randInt(2, 9, rng) : randInt(4, 12, rng);
    const n = k * 10 + 5;
    const ans = n * n;
    return {
      id: makeQuestionId('fractions', level),
      mode: 'fractions',
      level,
      prompt: `${n}²`,
      subPrompt: 'Bình phương tận cùng 5',
      inputType: 'number',
      answer: String(ans),
      explain: `Mẹo tận cùng 5: lấy ${k} × ${k + 1} = ${k * (k + 1)}, ghép thêm 25 → ${ans}.`,
    };
  }

  // Double and half: even * multiple-of-5
  const half = level <= 15 ? randInt(3, 9, rng) : randInt(6, 16, rng);
  const a = half * 2;
  const b = pick(level <= 15 ? [15, 25, 35, 45] : [15, 25, 35, 45, 55, 65], rng);
  const ans = a * b;
  return {
    id: makeQuestionId('fractions', level),
    mode: 'fractions',
    level,
    prompt: `${a} × ${b}`,
    subPrompt: 'Mẹo nhân đôi – chia đôi',
    inputType: 'number',
    answer: String(ans),
    explain: `(${a} ÷ 2) × (${b} × 2) = ${half} × ${b * 2} = ${ans}.`,
  };
}

export const fractionsGenerator: QuestionGenerator = {
  mode: 'fractions',
  generate(rawLevel: number, rng: Rng = Math.random): MathQuestion {
    const level = clampLevel(rawLevel);
    const roll = rng();

    if (roll < 0.28) return makeFracAddSub(level, rng);
    if (roll < 0.5) return makeFracCompare(level, rng);
    if (roll < 0.75) return makePercentQuestion(level, rng);
    return makeTrickQuestion(level, rng);
  },
};
