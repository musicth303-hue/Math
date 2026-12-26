import { clampLevel, makeQuestionId, pick, randInt, type Rng } from '../rng';
import type { MathQuestion, QuestionGenerator } from '../types';

function formatSeq(values: number[], blankIndex: number): string {
  return values.map((v, i) => (i === blankIndex ? '?' : String(v))).join(',  ');
}

function genArithmeticSeq(level: number, rng: Rng): MathQuestion {
  const start = randInt(2, 20 + level, rng);
  const stepAbs = randInt(2, 6 + Math.floor(level / 4), rng);
  const step = level >= 4 && randInt(0, 2, rng) === 0 ? -stepAbs : stepAbs;
  const seq = Array.from({ length: 5 }, (_, i) => start + i * step);
  const blankIndex = 4;
  return {
    id: makeQuestionId('sequence', level),
    mode: 'sequence',
    level,
    prompt: formatSeq(seq, blankIndex),
    inputType: 'number',
    answer: String(seq[blankIndex]),
    explain: `Cấp số cộng công sai ${step >= 0 ? `+${step}` : step}`,
  };
}

function genGeometricSeq(level: number, rng: Rng): MathQuestion {
  const start = randInt(1, 5, rng);
  const r = level <= 10 ? pick([2, 3], rng) : pick([2, 3, -2], rng);
  const seq = Array.from({ length: 5 }, (_, i) => start * r ** i);
  const blankIndex = 4;
  return {
    id: makeQuestionId('sequence', level),
    mode: 'sequence',
    level,
    prompt: formatSeq(seq, blankIndex),
    inputType: 'number',
    answer: String(seq[blankIndex]),
    explain: `Cấp số nhân công bội ×(${r})`,
  };
}

function genSecondOrderDiff(level: number, rng: Rng): MathQuestion {
  const first = randInt(1, 12, rng);
  let diff = randInt(1, 5, rng);
  const d2 = randInt(1, 4, rng);
  const seq = [first];
  for (let i = 1; i < 6; i++) {
    seq.push(seq[i - 1] + diff);
    diff += d2;
  }
  const blankIndex = 5;
  return {
    id: makeQuestionId('sequence', level),
    mode: 'sequence',
    level,
    prompt: formatSeq(seq, blankIndex),
    inputType: 'number',
    answer: String(seq[blankIndex]),
    explain: `Hiệu bậc 1 tăng đều +${d2} mỗi bước (hiệu bậc 2 = ${d2})`,
  };
}

function genAlternating(level: number, rng: Rng): MathQuestion {
  const a0 = randInt(2, 12, rng);
  const da = randInt(2, 7, rng);
  const b0 = randInt(5, 20, rng);
  const db = randInt(2, 7, rng) * (randInt(0, 1, rng) === 1 ? 1 : -1);
  const seq = [a0, b0, a0 + da, b0 + db, a0 + 2 * da, b0 + 2 * db];
  const blankIndex = randInt(0, 1, rng) === 0 ? 4 : 5;
  const rule =
    blankIndex === 4
      ? `Vị trí lẻ tăng +${da} (${a0} → ${a0 + da} → ${a0 + 2 * da})`
      : `Vị trí chẵn đổi ${db >= 0 ? `+${db}` : db} (${b0} → ${b0 + db} → ${b0 + 2 * db})`;
  return {
    id: makeQuestionId('sequence', level),
    mode: 'sequence',
    level,
    prompt: formatSeq(seq, blankIndex),
    inputType: 'number',
    answer: String(seq[blankIndex]),
    explain: `Dãy xen kẽ: ${rule}`,
  };
}

function genFibonacciLike(level: number, rng: Rng): MathQuestion {
  const a = randInt(1, 6, rng);
  const b = randInt(2, 8, rng);
  const seq = [a, b];
  for (let i = 2; i < 6; i++) {
    seq.push(seq[i - 1] + seq[i - 2]);
  }
  const blankIndex = 5;
  return {
    id: makeQuestionId('sequence', level),
    mode: 'sequence',
    level,
    prompt: formatSeq(seq, blankIndex),
    inputType: 'number',
    answer: String(seq[blankIndex]),
    explain: `Kiểu Fibonacci: ${seq[3]} + ${seq[4]} = ${seq[5]}`,
  };
}

function genPowerOffset(level: number, rng: Rng): MathQuestion {
  const isCube = level >= 32 && randInt(0, 2, rng) === 0;
  const k = randInt(-3, 5, rng);
  const startN = isCube ? 1 : randInt(1, 4, rng);
  const len = 5;
  const seq = Array.from({ length: len }, (_, i) => {
    const n = startN + i;
    return isCube ? n * n * n + k : n * n + k;
  });
  const blankIndex = len - 1;
  const label = isCube ? 'n³' : 'n²';
  const sign = k === 0 ? '' : k > 0 ? ` + ${k}` : ` − ${Math.abs(k)}`;
  return {
    id: makeQuestionId('sequence', level),
    mode: 'sequence',
    level,
    prompt: formatSeq(seq, blankIndex),
    inputType: 'number',
    answer: String(seq[blankIndex]),
    explain: `Công thức ${label}${sign} (tại n = ${startN + blankIndex})`,
  };
}

export const sequenceGenerator: QuestionGenerator = {
  mode: 'sequence',
  generate(rawLevel: number, rng: Rng = Math.random): MathQuestion {
    const level = clampLevel(rawLevel);
    if (level <= 10) {
      return randInt(0, 3, rng) === 0
        ? genGeometricSeq(level, rng)
        : genArithmeticSeq(level, rng);
    }
    if (level <= 25) {
      const kind = randInt(0, 2, rng);
      if (kind === 0) return genSecondOrderDiff(level, rng);
      if (kind === 1) return genAlternating(level, rng);
      return genGeometricSeq(level, rng);
    }
    const kind = randInt(0, 3, rng);
    if (kind === 0) return genFibonacciLike(level, rng);
    if (kind === 1) return genPowerOffset(level, rng);
    if (kind === 2) return genSecondOrderDiff(level, rng);
    return genAlternating(level, rng);
  },
};
