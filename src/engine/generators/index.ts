import type { MathQuestion, ModeId, QuestionGenerator } from '../types';
import { arithmeticGenerator } from './arithmetic';
import { compareGenerator } from './compare';
import { operatorsGenerator } from './operators';
import { sequenceGenerator } from './sequence';

export const GENERATOR_MAP: ReadonlyMap<ModeId, QuestionGenerator> = new Map<
  ModeId,
  QuestionGenerator
>([
  ['arithmetic', arithmeticGenerator],
  ['compare', compareGenerator],
  ['sequence', sequenceGenerator],
  ['operators', operatorsGenerator],
]);

export function generateQuestion(
  mode: ModeId,
  level: number,
  rng?: () => number
): MathQuestion {
  const generator = GENERATOR_MAP.get(mode);
  if (!generator) {
    throw new Error(`No generator registered for mode: ${mode}`);
  }
  return generator.generate(level, rng);
}
