export interface Point {
  x: number;
  y: number;
}

export type Stroke = Point[];

export function startStroke(strokes: Stroke[], point: Point): Stroke[] {
  return [...strokes, [point]];
}

export function appendPoint(strokes: Stroke[], point: Point): Stroke[] {
  if (strokes.length === 0) return [[point]];
  const last = strokes[strokes.length - 1];
  const nextLast = [...last, point];
  return [...strokes.slice(0, -1), nextLast];
}

export function undoStroke(strokes: Stroke[]): Stroke[] {
  if (strokes.length === 0) return [];
  return strokes.slice(0, -1);
}

export function clearStrokes(): Stroke[] {
  return [];
}
