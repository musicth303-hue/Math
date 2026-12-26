import { clampLevel, makeQuestionId, pick, randInt, type Rng } from '../rng';
import type { MathQuestion, QuestionGenerator } from '../types';

function genBasic(level: number, rng: Rng): MathQuestion {
  const kind = level <= 4 ? randInt(0, 1, rng) : randInt(0, 2, rng);

  if (kind === 0) {
    const maxVal = 12 + level * 4;
    const a = randInt(3, maxVal, rng);
    const b = randInt(2, Math.max(8, Math.floor(maxVal * 0.8)), rng);
    const ans = a + b;
    return {
      id: makeQuestionId('arithmetic', level),
      mode: 'arithmetic',
      level,
      prompt: `${a} + ${b}`,
      inputType: 'number',
      answer: String(ans),
      explain: `Tách tròn chục: ${a} + ${b} = ${ans}`,
    };
  }

  if (kind === 1) {
    const maxVal = 15 + level * 4;
    const a = randInt(5, maxVal, rng);
    const b = randInt(2, level >= 8 ? maxVal : a, rng);
    const ans = a - b;
    return {
      id: makeQuestionId('arithmetic', level),
      mode: 'arithmetic',
      level,
      prompt: `${a} − ${b}`,
      inputType: 'number',
      answer: String(ans),
      explain: `${a} − ${b} = ${ans}`,
    };
  }

  const a = randInt(2, Math.min(12, 4 + Math.floor(level / 1.2)), rng);
  const b = randInt(2, 12, rng);
  const ans = a * b;
  return {
    id: makeQuestionId('arithmetic', level),
    mode: 'arithmetic',
    level,
    prompt: `${a} × ${b}`,
    inputType: 'number',
    answer: String(ans),
    explain: `${a} × ${b} = ${ans}`,
  };
}

function genIntermediate(level: number, rng: Rng): MathQuestion {
  const kind = randInt(0, 3, rng);

  // Nhân mẹo (gần tròn chục, ×11, ×25, ×15)
  if (kind === 0) {
    const trick = randInt(0, 2, rng);
    if (trick === 0) {
      const base = pick([19, 21, 29, 31, 49, 51, 99], rng);
      const b = randInt(3, level >= 18 ? 14 : 9, rng);
      const near = Math.round(base / 10) * 10;
      const diff = base - near;
      const ans = base * b;
      return {
        id: makeQuestionId('arithmetic', level),
        mode: 'arithmetic',
        level,
        prompt: `${base} × ${b}`,
        inputType: 'number',
        answer: String(ans),
        explain: `${near}×${b} ${diff > 0 ? '+' : '−'} ${Math.abs(diff)}×${b} = ${ans}`,
      };
    }
    if (trick === 1) {
      const a = randInt(12, 18 + level, rng);
      const ans = a * 11;
      return {
        id: makeQuestionId('arithmetic', level),
        mode: 'arithmetic',
        level,
        prompt: `${a} × 11`,
        inputType: 'number',
        answer: String(ans),
        explain: `${a} × 10 + ${a} = ${a * 10} + ${a} = ${ans}`,
      };
    }
    const q = randInt(4, 10 + Math.floor(level / 2), rng);
    const a = q * 4;
    const ans = a * 25;
    return {
      id: makeQuestionId('arithmetic', level),
      mode: 'arithmetic',
      level,
      prompt: `${a} × 25`,
      inputType: 'number',
      answer: String(ans),
      explain: `(${a} ÷ 4) × 100 = ${q} × 100 = ${ans}`,
    };
  }

  // Chia hết sạch
  if (kind === 1) {
    const divisor = randInt(4, 16, rng);
    const quotient = randInt(7, 15 + level, rng);
    const dividend = divisor * quotient;
    return {
      id: makeQuestionId('arithmetic', level),
      mode: 'arithmetic',
      level,
      prompt: `${dividend} ÷ ${divisor}`,
      inputType: 'number',
      answer: String(quotient),
      explain: `${divisor} × ${quotient} = ${dividend}`,
    };
  }

  // Bình phương
  if (kind === 2) {
    const n = randInt(11, 14 + Math.floor((level - 10) * 1.1), rng);
    const ans = n * n;
    return {
      id: makeQuestionId('arithmetic', level),
      mode: 'arithmetic',
      level,
      prompt: `${n}²`,
      inputType: 'number',
      answer: String(ans),
      explain: `${n}² = (${n - (n % 10)} + ${n % 10})² = ${ans}`,
    };
  }

  // Căn bậc hai nguyên
  const root = randInt(9, 14 + Math.floor((level - 10) * 1.2), rng);
  return {
    id: makeQuestionId('arithmetic', level),
    mode: 'arithmetic',
    level,
    prompt: `√${root * root}`,
    inputType: 'number',
    answer: String(root),
    explain: `${root} × ${root} = ${root * root}`,
  };
}

function genAdvanced(level: number, rng: Rng): MathQuestion {
  const kind = randInt(0, 3, rng);

  // Đồng dư: a mod m
  if (kind === 0) {
    const m = pick([6, 7, 8, 9, 11, 12, 13], rng);
    const k = randInt(6, 10 + Math.floor((level - 20) * 0.9), rng);
    const rem = randInt(0, m - 1, rng);
    const a = m * k + rem;
    return {
      id: makeQuestionId('arithmetic', level),
      mode: 'arithmetic',
      level,
      prompt: `${a} mod ${m}`,
      subPrompt: 'Tìm số dư khi chia cho ' + m,
      inputType: 'number',
      answer: String(rem),
      explain: `${a} = ${m} × ${k} + ${rem} → dư ${rem}`,
    };
  }

  // Chuỗi 2 phép tính ưu tiên nhân trước
  if (kind === 1) {
    const a = randInt(6, 18 + Math.floor((level - 25) * 0.6), rng);
    const b = randInt(3, 12, rng);
    const c = randInt(5, 45, rng);
    const isPlus = randInt(0, 1, rng) === 1;
    const prod = a * b;
    const ans = isPlus ? prod + c : prod - c;
    return {
      id: makeQuestionId('arithmetic', level),
      mode: 'arithmetic',
      level,
      prompt: `${a} × ${b} ${isPlus ? '+' : '−'} ${c}`,
      inputType: 'number',
      answer: String(ans),
      explain: `${prod} ${isPlus ? '+' : '−'} ${c} = ${ans}`,
    };
  }

  // Chuỗi 3 phép tính có ngoặc chia hết
  if (kind === 2) {
    const d = pick([2, 3, 4, 5, 6], rng);
    const m = randInt(3, 9, rng);
    const sum = d * randInt(3, 10, rng);
    const a = randInt(2, sum - 2, rng);
    const b = sum - a;
    const ans = (sum * m) / d;
    return {
      id: makeQuestionId('arithmetic', level),
      mode: 'arithmetic',
      level,
      prompt: `(${a} + ${b}) × ${m} ÷ ${d}`,
      inputType: 'number',
      answer: String(ans),
      explain: `(${sum} ÷ ${d}) × ${m} = ${sum / d} × ${m} = ${ans}`,
    };
  }

  // Hiệu hai bình phương nhanh: a² - b²
  const b = randInt(6, 22, rng);
  const diff = pick([1, 2, 3, 4, 5], rng);
  const a = b + diff;
  const ans = a * a - b * b;
  return {
    id: makeQuestionId('arithmetic', level),
    mode: 'arithmetic',
    level,
    prompt: `${a}² − ${b}²`,
    inputType: 'number',
    answer: String(ans),
    explain: `(${a} − ${b})(${a} + ${b}) = ${diff} × ${a + b} = ${ans}`,
  };
}

export const arithmeticGenerator: QuestionGenerator = {
  mode: 'arithmetic',
  generate(rawLevel: number, rng: Rng = Math.random): MathQuestion {
    const level = clampLevel(rawLevel);
    if (level <= 10) return genBasic(level, rng);
    if (level <= 25) return genIntermediate(level, rng);
    return genAdvanced(level, rng);
  },
};
