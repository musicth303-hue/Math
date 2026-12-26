import type { GeneratorModeId, MathQuestion, QuestionGenerator } from '../types';
import { algebraGenerator } from './algebra';
import { arithmeticGenerator } from './arithmetic';
import { compareGenerator } from './compare';
import { estimationGenerator } from './estimation';
import { fractionsGenerator } from './fractions';
import { numtheoryGenerator } from './numtheory';
import { operatorsGenerator } from './operators';
import { sequenceGenerator } from './sequence';

export const GENERATOR_MAP: ReadonlyMap<GeneratorModeId, QuestionGenerator> = new Map<
  GeneratorModeId,
  QuestionGenerator
>([
  ['arithmetic', arithmeticGenerator],
  ['compare', compareGenerator],
  ['sequence', sequenceGenerator],
  ['operators', operatorsGenerator],
  ['estimation', estimationGenerator],
  ['algebra', algebraGenerator],
  ['fractions', fractionsGenerator],
  ['numtheory', numtheoryGenerator],
]);

export function generateQuestion(
  mode: GeneratorModeId,
  level: number,
  rng?: () => number
): MathQuestion {
  const generator = GENERATOR_MAP.get(mode);
  if (!generator) {
    throw new Error(`No generator registered for mode: ${mode}`);
  }
  return generator.generate(level, rng);
}
