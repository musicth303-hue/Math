import { clampLevel, pick, randInt, shuffle } from '../rng';
import type { MathQuestion, QuestionGenerator } from '../types';

let counter = 0;

function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter}`;
}

function buildNumericChoices(
  answer: number,
  step: number,
  min: number,
  max: number,
  suffix: string,
  rng: () => number
): string[] {
  const chosen = new Set<number>([answer]);
  // Offset patterns so answer isn't always stuck in the middle
  const candidateOffsets = shuffle(
    [-3, -2, -1, 1, 2, 3].map((k) => k * step),
    rng
  );

  for (const offset of candidateOffsets) {
    if (chosen.size >= 4) break;
    const candidate = answer + offset;
    if (candidate >= min && candidate <= max) {
      chosen.add(candidate);
    }
  }

  let fallback = answer + step;
  while (chosen.size < 4 && fallback <= max) {
    chosen.add(fallback);
    fallback += step;
  }
  fallback = answer - step;
  while (chosen.size < 4 && fallback >= min) {
    chosen.add(fallback);
    fallback -= step;
  }

  return Array.from(chosen)
    .sort((a, b) => a - b)
    .map((v) => `${v}${suffix}`);
}

function makeAngleQuestion(level: number, rng: () => number): MathQuestion {
  // Higher levels tighten the spacing between choices and rotate the base ray
  const step = level <= 12 ? 25 : level <= 26 ? 20 : 15;
  const values =
    level <= 12
      ? [30, 45, 60, 90, 120, 135, 150]
      : level <= 26
        ? [25, 35, 45, 55, 65, 75, 105, 115, 125, 135, 155]
        : [20, 30, 35, 40, 50, 55, 65, 70, 80, 100, 110, 120, 130, 140, 150, 160];

  const degrees = pick(values, rng);
  const startDeg = level <= 10 ? 0 : pick([0, 15, 30, 45, -20, -35], rng);
  const options = buildNumericChoices(degrees, step, 15, 175, '°', rng);

  const anchor =
    degrees < 45
      ? 'nhỏ hơn nửa góc vuông (45°)'
      : degrees === 45
        ? 'đúng nửa góc vuông (45°)'
        : degrees < 85
          ? 'giữa 45° và 90°'
          : degrees <= 95
            ? 'gần góc vuông (90°)'
            : degrees < 135
              ? 'hơn góc vuông nhưng chưa tới 135°'
              : 'gần góc bẹt (180°)';

  return {
    id: nextId('est-ang'),
    mode: 'estimation',
    level,
    prompt: 'Góc này khoảng bao nhiêu độ?',
    subPrompt: 'Ước lượng nhanh theo mốc 45° · 90° · 180°',
    visual: { kind: 'angle', degrees, startDeg },
    inputType: 'choice',
    options,
    answer: `${degrees}°`,
    explain: `Góc ${degrees}° (${anchor}).`,
  };
}

function makeBarQuestion(level: number, rng: () => number): MathQuestion {
  const step = level <= 12 ? 20 : level <= 26 ? 15 : 10;
  const percent =
    level <= 12
      ? pick([15, 25, 35, 50, 65, 75, 85], rng)
      : level <= 26
        ? pick([15, 20, 30, 35, 45, 55, 65, 70, 80, 85], rng)
        : randInt(12, 88, rng);
  const rounded = level <= 26 ? percent : Math.round(percent / 5) * 5;
  const options = buildNumericChoices(rounded, step, 5, 95, '%', rng);

  return {
    id: nextId('est-bar'),
    mode: 'estimation',
    level,
    prompt: 'Phần tô màu chiếm khoảng bao nhiêu %?',
    subPrompt: 'So nhanh với mốc 25% · 50% · 75%',
    visual: { kind: 'bar', percent: rounded },
    inputType: 'choice',
    options,
    answer: `${rounded}%`,
    explain: `Phần tô màu tương đương khoảng ${rounded}% chiều dài thanh.`,
  };
}

function makePieQuestion(level: number, rng: () => number): MathQuestion {
  const step = level <= 12 ? 20 : level <= 26 ? 15 : 10;
  const percent =
    level <= 12
      ? pick([12, 25, 33, 50, 67, 75, 88], rng)
      : level <= 26
        ? pick([15, 20, 30, 35, 40, 60, 65, 70, 80, 85], rng)
        : pick([12, 18, 22, 28, 32, 38, 42, 48, 52, 58, 62, 68, 72, 78, 82, 88], rng);
  const startDeg = level <= 10 ? -90 : pick([-90, -60, -30, 0, 30, 90], rng);
  const options = buildNumericChoices(percent, step, 5, 95, '%', rng);

  return {
    id: nextId('est-pie'),
    mode: 'estimation',
    level,
    prompt: 'Quạt tô màu chiếm khoảng bao nhiêu % hình tròn?',
    subPrompt: 'Dựa vào mốc 1/4 (25%) · 1/3 (33%) · 1/2 (50%)',
    visual: { kind: 'pie', percent, startDeg },
    inputType: 'choice',
    options,
    answer: `${percent}%`,
    explain: `Góc quạt ≈ ${Math.round((percent / 100) * 360)}° nên chiếm khoảng ${percent}% hình tròn.`,
  };
}

function makeAreaQuestion(level: number, rng: () => number): MathQuestion {
  const ratioPool =
    level <= 14
      ? [2, 3, 4]
      : level <= 28
        ? [2, 3, 4, 5, 6]
        : [2, 3, 4, 5, 6, 8, 9];
  const ratio = pick(ratioPool, rng);

  const chosen = new Set<number>([ratio]);
  const offsets = shuffle([-3, -2, -1, 1, 2, 3, 4], rng);
  for (const off of offsets) {
    if (chosen.size >= 4) break;
    const candidate = ratio + off;
    if (candidate >= 2 && candidate <= 12) {
      chosen.add(candidate);
    }
  }
  let extra = 2;
  while (chosen.size < 4) {
    chosen.add(extra);
    extra += 1;
  }

  const options = Array.from(chosen)
    .sort((a, b) => a - b)
    .map((v) => `${v} lần`);

  return {
    id: nextId('est-area'),
    mode: 'estimation',
    level,
    prompt: 'Diện tích hình lớn gấp khoảng mấy lần hình nhỏ?',
    subPrompt: 'Nhẩm số ô vuông nhỏ xếp vừa trong hình lớn',
    visual: { kind: 'area', ratio, labelA: 'S₁', labelB: 'S₂' },
    inputType: 'choice',
    options,
    answer: `${ratio} lần`,
    explain: `Hình lớn có diện tích xấp xỉ ${ratio} lần hình nhỏ (so theo cạnh ≈ √${ratio} ≈ ${Math.sqrt(ratio).toFixed(2)}).`,
  };
}

export const estimationGenerator: QuestionGenerator = {
  mode: 'estimation',
  generate(rawLevel: number, rng: () => number = Math.random): MathQuestion {
    const level = clampLevel(rawLevel);
    const kind = pick(['angle', 'bar', 'pie', 'area'] as const, rng);

    if (kind === 'angle') return makeAngleQuestion(level, rng);
    if (kind === 'bar') return makeBarQuestion(level, rng);
    if (kind === 'pie') return makePieQuestion(level, rng);
    return makeAreaQuestion(level, rng);
  },
};
