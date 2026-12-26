export type GeneratorModeId =
  | 'arithmetic'
  | 'compare'
  | 'sequence'
  | 'operators'
  | 'estimation'
  | 'algebra'
  | 'fractions'
  | 'numtheory';

export type MiniGameModeId = 'prime' | 'schulte' | 'flash';

export type V6GameModeId = 'game24' | 'sumplete' | 'mathler' | 'balance';

export type V7GameModeId = 'angles' | 'nback' | 'raindrops' | 'calcudoku';

export type ModeId = GeneratorModeId | MiniGameModeId | V6GameModeId | V7GameModeId;

export type SessionModeId = ModeId | 'adaptive';

export type HubCategoryId = 'all' | 'reflex' | 'visual' | 'logic' | 'hsg' | 'memory';

export type InputType = 'number' | 'choice' | 'operator';

export type InputMode = 'standard' | 'instant';

export type AmbientTrack = 'off' | 'breeze' | 'marimba' | 'groove' | 'dew';

export type AmbientMode = AmbientTrack | 'auto';

export type VisualSpec =
  | { kind: 'angle'; degrees: number; startDeg: number }
  | { kind: 'bar'; percent: number }
  | { kind: 'pie'; percent: number; startDeg: number }
  | { kind: 'area'; ratio: number; labelA: string; labelB: string };

export interface MathQuestion {
  id: string;
  mode: ModeId;
  level: number;
  prompt: string;
  subPrompt?: string;
  visual?: VisualSpec;
  inputType: InputType;
  options?: string[];
  answer: string;
  hint?: string;
  explain: string;
}

export interface ModeGuide {
  mode: SessionModeId;
  title: string;
  shortDesc: string;
  goal: string;
  doList: string[];
  avoidList: string[];
  quickTip: string;
}

export interface QuestionGenerator {
  mode: GeneratorModeId;
  generate(level: number, rng?: () => number): MathQuestion;
}

export interface LevelRange {
  id: 'auto' | '0-10' | '11-20' | '21-30' | '31-40';
  label: string;
  min?: number;
  max?: number;
}

export const LEVEL_RANGES: readonly LevelRange[] = [
  { id: 'auto', label: 'Theo Rating' },
  { id: '0-10', label: '0–10', min: 0, max: 10 },
  { id: '11-20', label: '11–20', min: 11, max: 20 },
  { id: '21-30', label: '21–30', min: 21, max: 30 },
  { id: '31-40', label: '31–40', min: 31, max: 40 },
];

export const LEVEL_RANGE_MAP: ReadonlyMap<string, LevelRange> = new Map(
  LEVEL_RANGES.map((r) => [r.id, r])
);

export const DURATION_OPTIONS: readonly { value: number | null; label: string }[] = [
  { value: 60, label: '60s' },
  { value: 90, label: '90s' },
  { value: null, label: 'Zen' },
];
