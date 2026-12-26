import { clampLevel, randInt, type Rng } from './rng';

export type BalanceShape = 'circle' | 'triangle';

export interface BalancePan {
  circles: number;
  triangles: number;
  weight: number;
}

export interface BalanceScaleSpec {
  left: BalancePan;
  right: BalancePan;
}

export interface BalancePuzzle {
  id: string;
  level: number;
  scales: BalanceScaleSpec[];
  askShape: BalanceShape;
  circleValue: number;
  triangleValue?: number;
  answer: number;
  equationText: string;
  explain: string;
}

let balanceCounter = 0;

function formatPanText(pan: BalancePan): string {
  const parts: string[] = [];
  if (pan.circles > 0) {
    parts.push(pan.circles === 1 ? '●' : `${pan.circles}●`);
  }
  if (pan.triangles > 0) {
    parts.push(pan.triangles === 1 ? '▲' : `${pan.triangles}▲`);
  }
  if (pan.weight > 0 || parts.length === 0) {
    parts.push(String(pan.weight));
  }
  return parts.join(' + ');
}

export function formatScaleEquation(scale: BalanceScaleSpec): string {
  return `${formatPanText(scale.left)} = ${formatPanText(scale.right)}`;
}

export function generateBalancePuzzle(
  level: number,
  rng: Rng = Math.random
): BalancePuzzle {
  const lv = clampLevel(level);
  balanceCounter = (balanceCounter + 1) % 1_000_000;

  // Easy (0..15): 1 scale, 1 unknown (●)
  if (lv <= 15) {
    const circleValue = lv <= 6 ? randInt(2, 9, rng) : randInt(3, 14, rng);
    const useBothSides = lv >= 6 && rng() < 0.5;

    if (!useBothSides) {
      const a = randInt(2, lv <= 6 ? 3 : 5, rng);
      const b = randInt(1, lv <= 6 ? 10 : 18, rng);
      const rightWeight = a * circleValue + b;
      const scale: BalanceScaleSpec = {
        left: { circles: a, triangles: 0, weight: b },
        right: { circles: 0, triangles: 0, weight: rightWeight },
      };
      return {
        id: `balance-${lv}-${balanceCounter}`,
        level: lv,
        scales: [scale],
        askShape: 'circle',
        circleValue,
        answer: circleValue,
        equationText: formatScaleEquation(scale),
        explain: `Bớt ${b} ở hai bên: ${a}● = ${rightWeight - b} ⇒ ● = ${circleValue}.`,
      };
    }

    const leftCircles = randInt(2, 4, rng);
    const rightCircles = randInt(1, leftCircles - 1, rng);
    const diffCircles = leftCircles - rightCircles;
    const leftWeight = randInt(1, 10, rng);
    const rightWeight = diffCircles * circleValue + leftWeight;
    const scale: BalanceScaleSpec = {
      left: { circles: leftCircles, triangles: 0, weight: leftWeight },
      right: { circles: rightCircles, triangles: 0, weight: rightWeight },
    };
    return {
      id: `balance-${lv}-${balanceCounter}`,
      level: lv,
      scales: [scale],
      askShape: 'circle',
      circleValue,
      answer: circleValue,
      equationText: formatScaleEquation(scale),
      explain: `Bớt ${rightCircles}● và ${leftWeight} ở hai bên: ${diffCircles === 1 ? '●' : `${diffCircles}●`} = ${rightWeight - leftWeight} ⇒ ● = ${circleValue}.`,
    };
  }

  // Medium / Hard (16..40): 2 scales, 2 unknowns (● and ▲), clean positive integers
  const maxVal = lv <= 28 ? 10 : 14;
  let circleValue = randInt(2, maxVal, rng);
  let triangleValue = randInt(2, maxVal, rng);
  if (circleValue === triangleValue) {
    circleValue += 2;
  }

  const askShape: BalanceShape = rng() < 0.5 ? 'circle' : 'triangle';
  const answer = askShape === 'circle' ? circleValue : triangleValue;
  const variant = lv <= 26 ? randInt(0, 1, rng) : randInt(0, 2, rng);

  let scale1: BalanceScaleSpec;
  let scale2: BalanceScaleSpec;
  let explain: string;

  if (variant === 0) {
    // Difference + Sum: ● = ▲ + d (or ▲ = ● + d) and ● + ▲ = S
    const diff = Math.abs(circleValue - triangleValue);
    const sum = circleValue + triangleValue;
    if (circleValue > triangleValue) {
      scale1 = {
        left: { circles: 1, triangles: 0, weight: 0 },
        right: { circles: 0, triangles: 1, weight: diff },
      };
      scale2 = {
        left: { circles: 1, triangles: 1, weight: 0 },
        right: { circles: 0, triangles: 0, weight: sum },
      };
      explain = `Thay ● = ▲ + ${diff} vào cân 2: 2▲ + ${diff} = ${sum} ⇒ ▲ = ${triangleValue}, ● = ${circleValue}.`;
    } else {
      scale1 = {
        left: { circles: 0, triangles: 1, weight: 0 },
        right: { circles: 1, triangles: 0, weight: diff },
      };
      scale2 = {
        left: { circles: 1, triangles: 1, weight: 0 },
        right: { circles: 0, triangles: 0, weight: sum },
      };
      explain = `Thay ▲ = ● + ${diff} vào cân 2: 2● + ${diff} = ${sum} ⇒ ● = ${circleValue}, ▲ = ${triangleValue}.`;
    }
  } else if (variant === 1) {
    // Multiple relation: ● = 2▲ (or 3▲) and ● + ▲ = S
    const k = lv <= 26 ? 2 : pickFactor(rng);
    triangleValue = randInt(2, lv <= 28 ? 7 : 9, rng);
    circleValue = k * triangleValue;
    const sum = circleValue + triangleValue;
    scale1 = {
      left: { circles: 1, triangles: 0, weight: 0 },
      right: { circles: 0, triangles: k, weight: 0 },
    };
    scale2 = {
      left: { circles: 1, triangles: 1, weight: 0 },
      right: { circles: 0, triangles: 0, weight: sum },
    };
    const finalAns = askShape === 'circle' ? circleValue : triangleValue;
    return {
      id: `balance-${lv}-${balanceCounter}`,
      level: lv,
      scales: [scale1, scale2],
      askShape,
      circleValue,
      triangleValue,
      answer: finalAns,
      equationText: `${formatScaleEquation(scale1)} · ${formatScaleEquation(scale2)}`,
      explain: `Thay ● = ${k}▲ vào cân 2: ${k + 1}▲ = ${sum} ⇒ ▲ = ${triangleValue}, ● = ${circleValue}.`,
    };
  } else {
    // Hard elimination: ● + ▲ = S1 and 2● + ▲ + w = S2 (eliminating ▲ instantly gives ●!)
    const extraWeight = randInt(1, 8, rng);
    const s1 = circleValue + triangleValue;
    const s2 = 2 * circleValue + triangleValue + extraWeight;
    scale1 = {
      left: { circles: 1, triangles: 1, weight: 0 },
      right: { circles: 0, triangles: 0, weight: s1 },
    };
    scale2 = {
      left: { circles: 2, triangles: 1, weight: extraWeight },
      right: { circles: 0, triangles: 0, weight: s2 },
    };
    explain = `Lấy cân 2 trừ cân 1: ● + ${extraWeight} = ${s2 - s1} ⇒ ● = ${circleValue}, ▲ = ${triangleValue}.`;
  }

  return {
    id: `balance-${lv}-${balanceCounter}`,
    level: lv,
    scales: [scale1, scale2],
    askShape,
    circleValue,
    triangleValue,
    answer,
    equationText: `${formatScaleEquation(scale1)} · ${formatScaleEquation(scale2)}`,
    explain,
  };
}

function pickFactor(rng: Rng): number {
  return rng() < 0.65 ? 2 : 3;
}
