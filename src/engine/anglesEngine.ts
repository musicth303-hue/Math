import { clampLevel, pick, randInt } from './rng';

export type AngleKind =
  | 'supplementary'
  | 'triangle'
  | 'parallel'
  | 'quadrilateral'
  | 'regular_polygon'
  | 'circle_inscribed';

export type ParallelRelation = 'alternate' | 'corresponding' | 'co_interior';

export type AngleVisualSpec =
  | {
      kind: 'supplementary';
      given: number;
    }
  | {
      kind: 'triangle';
      angleA: number;
      angleB: number;
      missingVertex: 'A' | 'B' | 'C';
    }
  | {
      kind: 'parallel';
      relation: ParallelRelation;
      given: number;
      /** Corner indices: top intersection 0..3 (TL, TR, BR, BL), bottom 4..7 (TL, TR, BR, BL) */
      givenCorner: number;
      targetCorner: number;
    }
  | {
      kind: 'quadrilateral';
      a: number;
      b: number;
      c: number;
    }
  | {
      kind: 'regular_polygon';
      sides: number;
      name: string;
    }
  | {
      kind: 'circle_inscribed';
      centralDeg: number;
      inscribedDeg: number;
      ask: 'inscribed' | 'central';
    };

export interface AnglePuzzle {
  id: string;
  kind: AngleKind;
  level: number;
  prompt: string;
  answer: number;
  theorem: string;
  explain: string;
  spec: AngleVisualSpec;
}

const POLYGON_OPTIONS: readonly { sides: number; name: string }[] = [
  { sides: 5, name: 'Ngũ giác đều' },
  { sides: 6, name: 'Lục giác đều' },
  { sides: 8, name: 'Bát giác đều' },
  { sides: 9, name: 'Cửu giác đều' },
  { sides: 10, name: 'Thập giác đều' },
  { sides: 12, name: 'Đa giác đều 12 cạnh' },
];

let puzzleCounter = 0;

function nextId(kind: AngleKind): string {
  puzzleCounter += 1;
  return `ang-${kind}-${puzzleCounter}`;
}

function makeSupplementary(level: number, rng: () => number): AnglePuzzle {
  const given = randInt(7, 29, rng) * 5; // 35..145
  const answer = 180 - given;
  return {
    id: nextId('supplementary'),
    kind: 'supplementary',
    level,
    prompt: 'Tìm góc ?° trên đường thẳng',
    answer,
    theorem: 'Hai góc kề bù có tổng bằng 180°.',
    explain: `Hai góc kề bù: ?° = 180° − ${given}° = ${answer}°.`,
    spec: { kind: 'supplementary', given },
  };
}

function makeTriangle(level: number, rng: () => number): AnglePuzzle {
  const step = level <= 10 ? 5 : 1;
  let angleA: number;
  let angleB: number;
  let answer: number;
  if (step === 5) {
    angleA = randInt(6, 17, rng) * 5;
    angleB = randInt(6, 17, rng) * 5;
    answer = 180 - angleA - angleB;
    if (answer < 20) {
      angleB -= 20;
      answer = 180 - angleA - angleB;
    }
  } else {
    angleA = randInt(28, 82, rng);
    angleB = randInt(28, Math.min(82, 150 - angleA), rng);
    answer = 180 - angleA - angleB;
  }
  const missingVertex = pick(['A', 'B', 'C'] as const, rng);
  return {
    id: nextId('triangle'),
    kind: 'triangle',
    level,
    prompt: 'Tìm góc ?° trong tam giác',
    answer,
    theorem: 'Tổng ba góc trong tam giác bằng 180°.',
    explain: `Trong tam giác: ?° = 180° − ${angleA}° − ${angleB}° = ${answer}°.`,
    spec: { kind: 'triangle', angleA, angleB, missingVertex },
  };
}

function makeParallel(level: number, rng: () => number): AnglePuzzle {
  const relation = pick(['alternate', 'corresponding', 'co_interior'] as const, rng);
  const acute = level <= 16 ? randInt(8, 15, rng) * 5 : randInt(38, 76, rng);
  const useObtuse = rng() < 0.4;
  const given = useObtuse ? 180 - acute : acute;

  // Corners on transversal sloping from top-right to bottom-left:
  // Acute corners: TR (1), BL (3) at top; TR (5), BL (7) at bottom.
  // Obtuse corners: TL (0), BR (2) at top; TL (4), BR (6) at bottom.
  let givenCorner: number;
  let targetCorner: number;
  let answer: number;
  let theorem: string;
  let explain: string;

  if (relation === 'alternate') {
    // Sole trong: BL (3) <-> TR (5) or BR (2) <-> TL (4)
    givenCorner = useObtuse ? 2 : 3;
    targetCorner = useObtuse ? 4 : 5;
    answer = given;
    theorem = 'a ∥ b: hai góc sole trong bằng nhau.';
    explain = `Hai góc sole trong bằng nhau nên ?° = ${given}°.`;
  } else if (relation === 'corresponding') {
    // Đồng vị: TR (1) <-> TR (5) or TL (0) <-> TL (4)
    givenCorner = useObtuse ? 0 : 1;
    targetCorner = useObtuse ? 4 : 5;
    answer = given;
    theorem = 'a ∥ b: hai góc đồng vị bằng nhau.';
    explain = `Hai góc đồng vị bằng nhau nên ?° = ${given}°.`;
  } else {
    // Trong cùng phía: BR (2) <-> TR (5) or BL (3) <-> TL (4)
    givenCorner = useObtuse ? 2 : 3;
    targetCorner = useObtuse ? 5 : 4;
    answer = 180 - given;
    theorem = 'a ∥ b: hai góc trong cùng phía bù nhau (tổng 180°).';
    explain = `Hai góc trong cùng phía: ?° = 180° − ${given}° = ${answer}°.`;
  }

  return {
    id: nextId('parallel'),
    kind: 'parallel',
    level,
    prompt: 'Biết a ∥ b, tìm góc ?°',
    answer,
    theorem,
    explain,
    spec: { kind: 'parallel', relation, given, givenCorner, targetCorner },
  };
}

function makeQuadrilateral(level: number, rng: () => number): AnglePuzzle {
  const step = level <= 18 ? 5 : 1;
  let a: number;
  let b: number;
  let c: number;
  let answer: number;

  do {
    if (step === 5) {
      a = randInt(12, 24, rng) * 5;
      b = randInt(12, 24, rng) * 5;
      c = randInt(12, 24, rng) * 5;
    } else {
      a = randInt(60, 122, rng);
      b = randInt(60, 122, rng);
      c = randInt(60, 122, rng);
    }
    answer = 360 - a - b - c;
  } while (answer < 55 || answer > 140);

  return {
    id: nextId('quadrilateral'),
    kind: 'quadrilateral',
    level,
    prompt: 'Tìm góc ?° trong tứ giác',
    answer,
    theorem: 'Tổng bốn góc trong tứ giác bằng 360°.',
    explain: `Trong tứ giác: ?° = 360° − (${a}° + ${b}° + ${c}°) = ${answer}°.`,
    spec: { kind: 'quadrilateral', a, b, c },
  };
}

function makeRegularPolygon(level: number, rng: () => number): AnglePuzzle {
  const polyPool = level <= 26 ? POLYGON_OPTIONS.slice(0, 4) : POLYGON_OPTIONS;
  const poly = pick(polyPool, rng);
  const answer = ((poly.sides - 2) * 180) / poly.sides;
  return {
    id: nextId('regular_polygon'),
    kind: 'regular_polygon',
    level,
    prompt: `Mỗi góc trong của ${poly.name.toLowerCase()} bằng ?°`,
    answer,
    theorem: 'Góc trong đa giác đều n cạnh = (n−2) × 180° ÷ n.',
    explain: `${poly.name}: (${poly.sides}−2) × 180° ÷ ${poly.sides} = ${answer}°.`,
    spec: { kind: 'regular_polygon', sides: poly.sides, name: poly.name },
  };
}

function makeCircleInscribed(level: number, rng: () => number): AnglePuzzle {
  const inscribedDeg = level <= 26 ? randInt(4, 13, rng) * 5 : randInt(22, 74, rng);
  const centralDeg = inscribedDeg * 2;
  const ask = rng() < 0.5 ? 'inscribed' : 'central';
  const answer = ask === 'inscribed' ? inscribedDeg : centralDeg;
  return {
    id: nextId('circle_inscribed'),
    kind: 'circle_inscribed',
    level,
    prompt:
      ask === 'inscribed'
        ? `Góc ở tâm bằng ${centralDeg}°. Tìm góc nội tiếp ?°`
        : `Góc nội tiếp bằng ${inscribedDeg}°. Tìm góc ở tâm ?°`,
    answer,
    theorem: 'Góc nội tiếp bằng nửa góc ở tâm cùng chắn một cung.',
    explain:
      ask === 'inscribed'
        ? `Góc nội tiếp = ${centralDeg}° ÷ 2 = ${inscribedDeg}°.`
        : `Góc ở tâm = 2 × ${inscribedDeg}° = ${centralDeg}°.`,
    spec: { kind: 'circle_inscribed', centralDeg, inscribedDeg, ask },
  };
}

export function generateAnglePuzzle(
  rawLevel: number,
  rng: () => number = Math.random
): AnglePuzzle {
  const level = clampLevel(rawLevel);
  let pool: readonly AngleKind[];
  if (level <= 10) {
    pool = ['supplementary', 'triangle'];
  } else if (level <= 20) {
    pool = ['triangle', 'parallel', 'quadrilateral'];
  } else if (level <= 30) {
    pool = ['parallel', 'quadrilateral', 'regular_polygon', 'circle_inscribed'];
  } else {
    pool = ['parallel', 'regular_polygon', 'circle_inscribed'];
  }

  const kind = pick(pool, rng);
  switch (kind) {
    case 'supplementary':
      return makeSupplementary(level, rng);
    case 'triangle':
      return makeTriangle(level, rng);
    case 'parallel':
      return makeParallel(level, rng);
    case 'quadrilateral':
      return makeQuadrilateral(level, rng);
    case 'regular_polygon':
      return makeRegularPolygon(level, rng);
    case 'circle_inscribed':
      return makeCircleInscribed(level, rng);
  }
}
