import { clampLevel, pick, randInt, shuffle } from './rng';

export type NBackLevel = 1 | 2 | 3;

export interface NBackStep {
  index: number;
  expression: string;
  value: number;
  isMatch: boolean;
  targetIndex: number | null;
}

export interface NBackSequence {
  id: string;
  nLevel: NBackLevel;
  length: number;
  steps: NBackStep[];
  matchCount: number;
}

export const NBACK_LEVELS: readonly NBackLevel[] = [1, 2, 3];

const VALUE_MIN = 3;
const VALUE_MAX = 18;

let seqCounter = 0;

export function defaultNBackLevel(rawLevel: number): NBackLevel {
  const level = clampLevel(rawLevel);
  if (level <= 12) return 1;
  if (level <= 26) return 2;
  return 3;
}

function makeExpressionForValue(
  target: number,
  avoidExpr: string | null,
  rng: () => number
): string {
  for (let attempt = 0; attempt < 16; attempt++) {
    const candidates: string[] = [];

    // Addition
    if (target >= 4) {
      const a = randInt(1, target - 1, rng);
      candidates.push(`${a} + ${target - a}`);
    }

    // Subtraction
    const subB = randInt(2, 9, rng);
    candidates.push(`${target + subB} − ${subB}`);

    // Multiplication (only for small composite numbers)
    for (let d = 2; d <= 6; d++) {
      if (target % d === 0 && target / d >= 2 && target / d <= 9) {
        candidates.push(`${d} × ${target / d}`);
      }
    }

    // Division (exact small quotients)
    if (target <= 9) {
      const divB = randInt(2, 5, rng);
      candidates.push(`${target * divB} ÷ ${divB}`);
    }

    const expr = pick(candidates, rng);
    if (expr !== avoidExpr) {
      return expr;
    }
  }

  return `${target} + 0`;
}

export function generateNBackSequence(
  nLevel: NBackLevel,
  rawLength = 16,
  rng: () => number = Math.random,
  matchRate = 0.35
): NBackSequence {
  const length = Math.max(nLevel + 4, Math.min(30, Math.round(rawLength)));
  const decisionCount = length - nLevel;
  const clampedRate = Math.max(0.2, Math.min(0.5, matchRate));
  const targetMatches = Math.max(
    1,
    Math.min(decisionCount - 1, Math.round(decisionCount * clampedRate))
  );

  const decisionIndices: number[] = [];
  for (let i = nLevel; i < length; i++) {
    decisionIndices.push(i);
  }
  const matchSet = new Set<number>(shuffle(decisionIndices, rng).slice(0, targetMatches));

  const steps: NBackStep[] = [];
  let matchCount = 0;

  for (let i = 0; i < length; i++) {
    if (i < nLevel) {
      const value = randInt(VALUE_MIN, VALUE_MAX, rng);
      steps.push({
        index: i,
        expression: makeExpressionForValue(value, null, rng),
        value,
        isMatch: false,
        targetIndex: null,
      });
      continue;
    }

    const prev = steps[i - nLevel];
    const shouldMatch = matchSet.has(i);
    let value: number;
    let avoidExpr: string | null = null;

    if (shouldMatch) {
      value = prev.value;
      avoidExpr = prev.expression;
      matchCount += 1;
    } else {
      do {
        value = randInt(VALUE_MIN, VALUE_MAX, rng);
      } while (value === prev.value);
    }

    steps.push({
      index: i,
      expression: makeExpressionForValue(value, avoidExpr, rng),
      value,
      isMatch: shouldMatch,
      targetIndex: i - nLevel,
    });
  }

  seqCounter += 1;
  return {
    id: `nback-${nLevel}-${seqCounter}`,
    nLevel,
    length,
    steps,
    matchCount,
  };
}

export function checkNBackResponse(
  step: NBackStep,
  choice: 'match' | 'different'
): { correct: boolean; expected: 'match' | 'different' } {
  const expected: 'match' | 'different' = step.isMatch ? 'match' : 'different';
  return {
    correct: choice === expected,
    expected,
  };
}
