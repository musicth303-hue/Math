import { clampLevel, makeQuestionId, pick, randInt, shuffle, type Rng } from '../rng';
import type { MathQuestion, QuestionGenerator } from '../types';

type OpSymbol = '+' | '−' | '×' | '÷';
const ALL_OPS: readonly OpSymbol[] = ['+', '−', '×', '÷'];

function applyOp(a: number, op: OpSymbol, b: number): number | null {
  if (op === '+') return a + b;
  if (op === '−') return a - b;
  if (op === '×') return a * b;
  if (b === 0 || a % b !== 0) return null;
  return a / b;
}

function evalThree(a: number, op1: OpSymbol, b: number, op2: OpSymbol, c: number): number | null {
  const firstHigh = op1 === '×' || op1 === '÷';
  const secondHigh = op2 === '×' || op2 === '÷';

  if (!firstHigh && secondHigh) {
    const right = applyOp(b, op2, c);
    if (right === null) return null;
    return applyOp(a, op1, right);
  }
  const left = applyOp(a, op1, b);
  if (left === null) return null;
  return applyOp(left, op2, c);
}

function evalThreeReal(a: number, op1: OpSymbol, b: number, op2: OpSymbol, c: number): number {
  const applyReal = (x: number, op: OpSymbol, y: number): number => {
    if (op === '+') return x + y;
    if (op === '−') return x - y;
    if (op === '×') return x * y;
    return x / y;
  };
  const firstHigh = op1 === '×' || op1 === '÷';
  const secondHigh = op2 === '×' || op2 === '÷';
  if (!firstHigh && secondHigh) {
    return applyReal(a, op1, applyReal(b, op2, c));
  }
  return applyReal(applyReal(a, op1, b), op2, c);
}

function formatOps(op1: OpSymbol, op2: OpSymbol): string {
  return `${op1} , ${op2}`;
}

export const operatorsGenerator: QuestionGenerator = {
  mode: 'operators',
  generate(rawLevel: number, rng: Rng = Math.random): MathQuestion {
    const level = clampLevel(rawLevel);
    const maxNum = level <= 10 ? 9 : level <= 25 ? 12 : 16;
    const minNum = 2;

    for (let attempt = 0; attempt < 80; attempt++) {
      const a = randInt(minNum, maxNum, rng);
      const b = randInt(minNum, Math.min(12, maxNum), rng);
      const c = randInt(minNum, Math.min(10, maxNum), rng);
      const op1 = pick(ALL_OPS, rng);
      const op2 = pick(ALL_OPS, rng);

      if (level <= 6 && (op1 === '÷' || op2 === '÷')) continue;

      const target = evalThree(a, op1, b, op2, c);
      if (target === null || !Number.isInteger(target)) continue;
      if (Math.abs(target) > (level <= 10 ? 60 : level <= 25 ? 140 : 250)) continue;

      const correctLabel = formatOps(op1, op2);

      // Collect distractors that never match target (even via fractional intermediates)
      const distractors: string[] = [];
      for (const d1 of shuffle(ALL_OPS, rng)) {
        for (const d2 of shuffle(ALL_OPS, rng)) {
          const label = formatOps(d1, d2);
          if (label === correctLabel) continue;
          const realVal = evalThreeReal(a, d1, b, d2, c);
          if (Number.isFinite(realVal) && Math.abs(realVal - target) > 1e-9) {
            distractors.push(label);
            if (distractors.length === 3) break;
          }
        }
        if (distractors.length === 3) break;
      }

      if (distractors.length === 3) {
        return {
          id: makeQuestionId('operators', level),
          mode: 'operators',
          level,
          prompt: `${a} ? ${b} ? ${c} = ${target}`,
          subPrompt: 'Chọn bộ dấu đúng (ưu tiên × ÷ trước + −)',
          inputType: 'operator',
          options: shuffle([correctLabel, ...distractors], rng),
          answer: correctLabel,
          explain: `${a} ${op1} ${b} ${op2} ${c} = ${target}`,
        };
      }
    }

    // Deterministic safe fallback (guaranteed unique answer)
    return {
      id: makeQuestionId('operators', level),
      mode: 'operators',
      level,
      prompt: '8 ? 4 ? 2 = 6',
      subPrompt: 'Chọn bộ dấu đúng (ưu tiên × ÷ trước + −)',
      inputType: 'operator',
      options: shuffle(['− , +', '+ , ×', '× , ÷', '÷ , −'], rng),
      answer: '− , +',
      explain: '8 − 4 + 2 = 6',
    };
  },
};
