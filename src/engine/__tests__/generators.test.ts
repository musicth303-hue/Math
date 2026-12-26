import { describe, expect, it } from 'vitest';
import { generateQuestion, GENERATOR_MAP } from '../generators';
import { createSeededRng, randInt, shuffle, clampLevel } from '../rng';
import type { GeneratorModeId } from '../types';

function evalOperatorExpr(expr: string): number {
  const normalized = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  const tokens = normalized.trim().split(/\s+/);
  // First pass: * and /
  const values: number[] = [Number(tokens[0])];
  const ops: string[] = [];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const next = Number(tokens[i + 1]);
    if (op === '*' || op === '/') {
      const prev = values.pop()!;
      values.push(op === '*' ? prev * next : prev / next);
    } else {
      ops.push(op);
      values.push(next);
    }
  }
  let result = values[0];
  for (let i = 0; i < ops.length; i++) {
    result = ops[i] === '+' ? result + values[i + 1] : result - values[i + 1];
  }
  return result;
}

describe('rng helpers', () => {
  it('randInt stays within inclusive bounds even if args reversed', () => {
    const rng = createSeededRng(42);
    for (let i = 0; i < 100; i++) {
      const n = randInt(10, 3, rng);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(10);
    }
  });

  it('shuffle returns a new permutation without mutating input', () => {
    const rng = createSeededRng(7);
    const input = [1, 2, 3, 4, 5, 6];
    const out = shuffle(input, rng);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
    expect(out.slice().sort((a, b) => a - b)).toEqual(input);
  });

  it('clampLevel bounds integers to 0..40', () => {
    expect(clampLevel(-5)).toBe(0);
    expect(clampLevel(47)).toBe(40);
    expect(clampLevel(15.7)).toBe(16);
    expect(clampLevel(Number.NaN)).toBe(0);
  });
});

describe('plugin generators registry', () => {
  const modes: GeneratorModeId[] = [
    'arithmetic',
    'compare',
    'sequence',
    'operators',
    'estimation',
    'algebra',
    'fractions',
    'numtheory',
  ];

  it('registers all 8 generator plugins in a Map', () => {
    expect(GENERATOR_MAP.size).toBe(8);
    for (const mode of modes) {
      expect(GENERATOR_MAP.has(mode)).toBe(true);
    }
  });

  it('arithmetic always produces clean integer answers across levels 0..40', () => {
    const rng = createSeededRng(101);
    for (let level = 0; level <= 40; level++) {
      for (let k = 0; k < 5; k++) {
        const q = generateQuestion('arithmetic', level, rng);
        expect(q.mode).toBe('arithmetic');
        expect(q.level).toBe(level);
        expect(q.inputType).toBe('number');
        expect(q.prompt.length).toBeGreaterThan(0);
        expect(q.explain.length).toBeGreaterThan(0);
        const parsed = Number(q.answer);
        expect(Number.isInteger(parsed)).toBe(true);
      }
    }
  });

  it('compare never produces identical left and right expressions and uses A / = / B', () => {
    const rng = createSeededRng(202);
    for (let level = 0; level <= 40; level++) {
      for (let k = 0; k < 5; k++) {
        const q = generateQuestion('compare', level, rng);
        expect(q.mode).toBe('compare');
        expect(q.inputType).toBe('choice');
        expect(q.options).toEqual(['A', '=', 'B']);
        expect(['A', '=', 'B']).toContain(q.answer);
        expect(q.subPrompt).toBeDefined();
        const parts = q.subPrompt!.split('|').map((s) => s.trim());
        expect(parts.length).toBe(2);
        expect(parts[0]).not.toBe(parts[1]);
        expect(q.explain.length).toBeGreaterThan(0);
      }
    }
  });

  it('sequence produces integer answers with a question mark and explanation', () => {
    const rng = createSeededRng(303);
    for (let level = 0; level <= 40; level++) {
      for (let k = 0; k < 5; k++) {
        const q = generateQuestion('sequence', level, rng);
        expect(q.mode).toBe('sequence');
        expect(q.inputType).toBe('number');
        expect(q.prompt).toContain('?');
        expect(Number.isInteger(Number(q.answer))).toBe(true);
        expect(q.explain.length).toBeGreaterThan(0);
      }
    }
  });

  it('operators produces a valid unique winning option matching target RHS', () => {
    const rng = createSeededRng(404);
    for (let level = 0; level <= 40; level++) {
      for (let k = 0; k < 5; k++) {
        const q = generateQuestion('operators', level, rng);
        expect(q.mode).toBe('operators');
        expect(q.inputType).toBe('operator');
        expect(q.options).toBeDefined();
        expect(q.options!.length).toBe(4);
        expect(q.options).toContain(q.answer);

        const [lhsTemplate, rhsRaw] = q.prompt.split('=').map((s) => s.trim());
        const target = Number(rhsRaw);
        expect(Number.isInteger(target)).toBe(true);

        const buildExpr = (opt: string) => {
          const ops = opt.split(',').map((s) => s.trim());
          let idx = 0;
          return lhsTemplate.replace(/\?/g, () => ops[idx++]);
        };

        expect(evalOperatorExpr(buildExpr(q.answer))).toBe(target);
        // Other displayed options must not accidentally also evaluate to target
        const matchingOptions = q.options!.filter(
          (opt) => evalOperatorExpr(buildExpr(opt)) === target
        );
        expect(matchingOptions).toEqual([q.answer]);
      }
    }
  });
});
