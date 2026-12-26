import { clampLevel, makeQuestionId, pick, randInt, type Rng } from '../rng';
import type { MathQuestion, QuestionGenerator } from '../types';

function answerFor(leftVal: number, rightVal: number): 'A' | '=' | 'B' {
  if (Math.abs(leftVal - rightVal) < 1e-9) return '=';
  return leftVal > rightVal ? 'A' : 'B';
}

function makeCompareQuestion(
  level: number,
  leftExpr: string,
  rightExpr: string,
  leftVal: number,
  rightVal: number,
  explain: string
): MathQuestion {
  return {
    id: makeQuestionId('compare', level),
    mode: 'compare',
    level,
    prompt: 'So sánh A và B',
    subPrompt: `${leftExpr} | ${rightExpr}`,
    inputType: 'choice',
    options: ['A', '=', 'B'],
    answer: answerFor(leftVal, rightVal),
    explain,
  };
}

function genBasic(level: number, rng: Rng): MathQuestion {
  const kind = randInt(0, 2, rng);

  // Cộng gần nhau hoặc bằng nhau khác cấu trúc
  if (kind === 0) {
    const a = randInt(10, 45 + level * 2, rng);
    const b = randInt(8, 35, rng);
    const shift = pick([-2, -1, 0, 1, 2], rng);
    const offset = randInt(1, 5, rng);
    const c = a + offset;
    const d = b - offset + shift;
    const leftVal = a + b;
    const rightVal = c + d;
    return makeCompareQuestion(
      level,
      `${a} + ${b}`,
      `${c} + ${d}`,
      leftVal,
      rightVal,
      `So bù trừ: A = ${leftVal}, B = ${rightVal} (chênh ${Math.abs(leftVal - rightVal)})`
    );
  }

  // Nhân gần nhau: a*b vs (a+1)*(b-1) hoặc (a+k)*b
  if (kind === 1) {
    const a = randInt(5, 14 + Math.floor(level / 2), rng);
    const b = randInt(5, 14, rng);
    const isEqualSwap = randInt(0, 3, rng) === 0 && a !== b;
    if (isEqualSwap) {
      return makeCompareQuestion(
        level,
        `${a} × ${b}`,
        `${b} × ${a}`,
        a * b,
        b * a,
        'Tính chất giao hoán: hai tích bằng nhau'
      );
    }
    const c = a + 1;
    const d = Math.max(2, b - 1);
    const leftExpr = `${a} × ${b}`;
    const rightExpr = `${c} × ${d}`;
    if (leftExpr === rightExpr) {
      return makeCompareQuestion(
        level,
        `${a} × ${b + 1}`,
        `${a + 1} × ${b}`,
        a * (b + 1),
        (a + 1) * b,
        `Bớt chung ${a}×${b}: so sánh ${a} với ${b}`
      );
    }
    return makeCompareQuestion(
      level,
      leftExpr,
      rightExpr,
      a * b,
      c * d,
      `(${a}×${b}) − (${c}×${d}) = ${a - d} → chọn ${answerFor(a * b, c * d)}`
    );
  }

  // Hiệu chung
  const base = randInt(30, 80, rng);
  const sub1 = randInt(6, 20, rng);
  const delta = pick([-3, -2, -1, 1, 2, 3], rng);
  const sub2 = Math.max(2, sub1 + delta);
  const leftVal = base - sub1;
  const rightVal = base - sub2;
  return makeCompareQuestion(
    level,
    `${base} − ${sub1}`,
    `${base} − ${sub2}`,
    leftVal,
    rightVal,
    `Cùng số bị trừ ${base}: trừ càng ít thì hiệu càng lớn`
  );
}

function genIntermediate(level: number, rng: Rng): MathQuestion {
  const kind = randInt(0, 2, rng);

  // (n - d)(n + d) vs n²
  if (kind === 0) {
    const n = randInt(12, 35 + (level - 10) * 2, rng);
    const d = randInt(1, 5, rng);
    const flip = randInt(0, 1, rng) === 1;
    const prod = (n - d) * (n + d);
    const sq = n * n;
    const explain = `(${n}−${d})(${n}+${d}) = ${n}² − ${d}² < ${n}²`;
    return flip
      ? makeCompareQuestion(level, `${n}²`, `${n - d} × ${n + d}`, sq, prod, explain)
      : makeCompareQuestion(level, `${n - d} × ${n + d}`, `${n}²`, prod, sq, explain);
  }

  // So sánh 2 phân số bằng mốc trung gian hoặc nhân chéo nhỏ
  if (kind === 1) {
    const q1 = randInt(5, 13, rng);
    const p1 = randInt(2, q1 - 1, rng);
    const q2 = randInt(5, 13, rng);
    const p2 = randInt(2, q2 - 1, rng);
    const leftExpr = `${p1}/${q1}`;
    const rightExpr = `${p2}/${q2}`;
    if (leftExpr === rightExpr) {
      return makeCompareQuestion(
        level,
        `${p1}/${q1}`,
        `${p1 + 1}/${q1 + 1}`,
        p1 / q1,
        (p1 + 1) / (q1 + 1),
        `Phân số < 1: cộng cùng 1 vào tử và mẫu làm tăng giá trị`
      );
    }
    const leftVal = p1 / q1;
    const rightVal = p2 / q2;
    return makeCompareQuestion(
      level,
      leftExpr,
      rightExpr,
      leftVal,
      rightVal,
      `Nhân chéo nhanh: ${p1}×${q2}=${p1 * q2} vs ${p2}×${q1}=${p2 * q1}`
    );
  }

  // So sánh hai tích gần nhau cùng tổng a+b = c+d (càng gần nhau tích càng lớn)
  const mid = randInt(15, 35, rng);
  const d1 = randInt(1, 5, rng);
  const d2 = d1 + randInt(1, 4, rng);
  const a1 = mid - d1;
  const b1 = mid + d1;
  const a2 = mid - d2;
  const b2 = mid + d2;
  const flip = randInt(0, 1, rng) === 1;
  const explain = `Cùng tổng ${mid * 2}: cặp càng sát nhau tích càng lớn (${mid}²−${d1}² > ${mid}²−${d2}²)`;
  return flip
    ? makeCompareQuestion(level, `${a2} × ${b2}`, `${a1} × ${b1}`, a2 * b2, a1 * b1, explain)
    : makeCompareQuestion(level, `${a1} × ${b1}`, `${a2} × ${b2}`, a1 * b1, a2 * b2, explain);
}

function genAdvanced(level: number, rng: Rng): MathQuestion {
  const kind = randInt(0, 3, rng);

  // Lũy thừa & mốc tròn
  if (kind === 0) {
    const presets: Array<[string, string, number, number, string]> = [
      ['2¹⁰', '1000', 1024, 1000, '2¹⁰ = 1024 > 1000'],
      ['3⁴', '2⁶', 81, 64, '3⁴ = 81, 2⁶ = 64'],
      ['5³', '11²', 125, 121, '5³ = 125, 11² = 121'],
      ['2⁸', '16²', 256, 256, '16² = (2⁴)² = 2⁸'],
      ['4⁵', '2¹⁰', 1024, 1024, '4⁵ = (2²)⁵ = 2¹⁰'],
      ['7³', '19²', 343, 361, '7³ = 343 < 19² = 361'],
      ['6³', '15²', 216, 225, '6³ = 216 < 15² = 225'],
      ['3⁵', '15²', 243, 225, '3⁵ = 243 > 15² = 225'],
      ['2¹¹', '2000', 2048, 2000, '2¹¹ = 2048 > 2000'],
      ['9³', '27²', 729, 729, '9³ = 3⁶ = (3³)² = 27²'],
    ];
    const [l, r, lv, rv, ex] = pick(presets, rng);
    return randInt(0, 1, rng) === 1
      ? makeCompareQuestion(level, r, l, rv, lv, ex)
      : makeCompareQuestion(level, l, r, lv, rv, ex);
  }

  // (n - d)(n + d) vs n² số lớn
  if (kind === 1) {
    const n = randInt(90, 220 + (level - 25) * 8, rng);
    const d = randInt(2, 7, rng);
    const flip = randInt(0, 1, rng) === 1;
    const explain = `(${n}−${d})(${n}+${d}) = ${n}² − ${d}² < ${n}²`;
    return flip
      ? makeCompareQuestion(level, `${n}²`, `${n - d} × ${n + d}`, n * n, (n - d) * (n + d), explain)
      : makeCompareQuestion(level, `${n - d} × ${n + d}`, `${n}²`, (n - d) * (n + d), n * n, explain);
  }

  // So sánh phân số sát nhau dạng k/(k+d)
  if (kind === 2) {
    const d = pick([1, 2, 3], rng);
    const k1 = randInt(7, 19, rng);
    const k2 = k1 + randInt(1, 5, rng);
    const flip = randInt(0, 1, rng) === 1;
    const explain = `1 − ${d}/${k2 + d} > 1 − ${d}/${k1 + d} vì mẫu lớn hơn → phần bù nhỏ hơn`;
    return flip
      ? makeCompareQuestion(level, `${k2}/${k2 + d}`, `${k1}/${k1 + d}`, k2 / (k2 + d), k1 / (k1 + d), explain)
      : makeCompareQuestion(level, `${k1}/${k1 + d}`, `${k2}/${k2 + d}`, k1 / (k1 + d), k2 / (k2 + d), explain);
  }

  // Phần trăm nhanh: p% của a vs q% của b
  const a = pick([120, 160, 200, 240, 300, 400, 500], rng);
  const p = pick([15, 20, 25, 30, 40], rng);
  const valA = (p * a) / 100;
  const shift = pick([-10, -5, 0, 5, 10], rng);
  const b = Math.max(50, a + (shift === 0 ? 50 : shift * 4));
  const q = shift === 0 ? Math.round((valA * 100) / b) : pick([15, 20, 25, 30, 35], rng);
  const valB = (q * b) / 100;
  return makeCompareQuestion(
    level,
    `${p}% của ${a}`,
    `${q}% của ${b}`,
    valA,
    valB,
    `Ước lượng: A = ${valA}, B = ${valB}`
  );
}

export const compareGenerator: QuestionGenerator = {
  mode: 'compare',
  generate(rawLevel: number, rng: Rng = Math.random): MathQuestion {
    const level = clampLevel(rawLevel);
    if (level <= 10) return genBasic(level, rng);
    if (level <= 25) return genIntermediate(level, rng);
    return genAdvanced(level, rng);
  },
};
