import { clampLevel, randInt, type Rng } from './rng';

export interface FlashSequence {
  numbers: number[];
  sum: number;
  displayMs: number;
  gapMs: number;
  level: number;
}

export function generateFlashSequence(
  rawLevel: number,
  rng: Rng = Math.random
): FlashSequence {
  const level = clampLevel(rawLevel);

  let count: number;
  let minVal: number;
  let maxVal: number;
  let displayMs: number;
  let gapMs: number;

  if (level <= 8) {
    count = randInt(3, 4, rng);
    minVal = 1;
    maxVal = 9;
    displayMs = 1150;
    gapMs = 220;
  } else if (level <= 16) {
    count = randInt(4, 5, rng);
    minVal = 2;
    maxVal = 14;
    displayMs = 980;
    gapMs = 200;
  } else if (level <= 26) {
    count = randInt(5, 6, rng);
    minVal = 4;
    maxVal = 24;
    displayMs = 820;
    gapMs = 180;
  } else if (level <= 34) {
    count = randInt(6, 7, rng);
    minVal = 6;
    maxVal = 39;
    displayMs = 700;
    gapMs = 170;
  } else {
    count = randInt(7, 8, rng);
    minVal = 10;
    maxVal = 65;
    displayMs = 620;
    gapMs = 160;
  }

  const numbers: number[] = [];
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const n = randInt(minVal, maxVal, rng);
    numbers.push(n);
    sum += n;
  }

  return {
    numbers,
    sum,
    displayMs,
    gapMs,
    level,
  };
}
