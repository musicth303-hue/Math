import type { ArenaHandicaps } from '../arenaTypes';
import { shuffle, type Rng } from '../../engine/rng';

export type Trit = 0 | 1 | 2;
export type AffineAttribute = 'count' | 'color' | 'fill' | 'shape';
export type AffineFill = 'solid' | 'striped' | 'outline';
export type AffineShape = 'circle' | 'diamond' | 'capsule';

export interface AffineCard {
  readonly count: Trit;
  readonly color: Trit;
  readonly fill: Trit;
  readonly shape: Trit;
}

export type TripleIndices = readonly [number, number, number];

export const AFFINE_BOARD_SIZE = 12;
export const AFFINE_LOCK_MS = 3500;
export const AFFINE_DECK_FULL_SIZE = 81;
export const AFFINE_DECK_HANDICAP_SIZE = 27;

/**
 * CVD-safe Okabe-Ito triple paired with solid / striped / outline fills.
 */
export const AFFINE_CARD_COLORS: readonly [string, string, string] = [
  '#E69F00',
  '#0072B2',
  '#009E73',
];

export const AFFINE_CARD_FILLS: readonly [AffineFill, AffineFill, AffineFill] = [
  'solid',
  'striped',
  'outline',
];

/**
 * All 3 silhouettes are 180-degree symmetric so opposite tabletop players see identical shapes.
 */
export const AFFINE_CARD_SHAPES: readonly [AffineShape, AffineShape, AffineShape] = [
  'circle',
  'diamond',
  'capsule',
];

export const AFFINE_SCORING = {
  correct: 10,
  wrong: -4,
  timeout: -4,
  capSetMultiplier: 3,
  falseCapSetPenalty: -6,
} as const;

export type AffineScoreAction =
  | 'correct-triple'
  | 'wrong-triple'
  | 'timeout'
  | 'cap-set-hit'
  | 'cap-set-miss';

export interface AffineDeckOptions {
  readonly fixedAttribute?: AffineAttribute;
  readonly fixedValue?: Trit;
}

const TRITS: readonly Trit[] = [0, 1, 2];

export function cardKey(card: AffineCard): string {
  return `${card.count}${card.color}${card.fill}${card.shape}`;
}

export function cardsEqual(a: AffineCard, b: AffineCard): boolean {
  return (
    a.count === b.count &&
    a.color === b.color &&
    a.fill === b.fill &&
    a.shape === b.shape
  );
}

/**
 * Builds the 81-card affine space F_3^4, or the 27-card hyperplane F_3^3 when 1 attribute is fixed.
 */
export function createAffineDeck(options: AffineDeckOptions = {}): AffineCard[] {
  const { fixedAttribute, fixedValue = 0 } = options;
  const counts = fixedAttribute === 'count' ? [fixedValue] : TRITS;
  const colors = fixedAttribute === 'color' ? [fixedValue] : TRITS;
  const fills = fixedAttribute === 'fill' ? [fixedValue] : TRITS;
  const shapes = fixedAttribute === 'shape' ? [fixedValue] : TRITS;

  const deck: AffineCard[] = [];
  for (const count of counts) {
    for (const color of colors) {
      for (const fill of fills) {
        for (const shape of shapes) {
          deck.push({ count, color, fill, shape });
        }
      }
    }
  }
  return deck;
}

function mod3Complement(a: Trit, b: Trit): Trit {
  return ((6 - a - b) % 3) as Trit;
}

/**
 * Returns the unique third vector z in F_3^4 such that x + y + z ≡ (0,0,0,0) (mod 3).
 */
export function completeTriple(a: AffineCard, b: AffineCard): AffineCard {
  return {
    count: mod3Complement(a.count, b.count),
    color: mod3Complement(a.color, b.color),
    fill: mod3Complement(a.fill, b.fill),
    shape: mod3Complement(a.shape, b.shape),
  };
}

/**
 * Three distinct cards form a collinear triple iff x + y + z ≡ (0,0,0,0) (mod 3).
 */
export function isValidTriple(a: AffineCard, b: AffineCard, c: AffineCard): boolean {
  if (cardsEqual(a, b) || cardsEqual(a, c) || cardsEqual(b, c)) return false;
  return (
    (a.count + b.count + c.count) % 3 === 0 &&
    (a.color + b.color + c.color) % 3 === 0 &&
    (a.fill + b.fill + c.fill) % 3 === 0 &&
    (a.shape + b.shape + c.shape) % 3 === 0
  );
}

/**
 * Finds all collinear triples on a board as sorted index triples [i, j, k] in O(n^2).
 */
export function findAllTriples(cards: readonly AffineCard[]): TripleIndices[] {
  const indexByKey = new Map<string, number>();
  for (let i = 0; i < cards.length; i += 1) {
    indexByKey.set(cardKey(cards[i]), i);
  }

  const results: TripleIndices[] = [];
  for (let i = 0; i < cards.length; i += 1) {
    for (let j = i + 1; j < cards.length; j += 1) {
      if (cardsEqual(cards[i], cards[j])) continue;
      const target = completeTriple(cards[i], cards[j]);
      const k = indexByKey.get(cardKey(target));
      if (k !== undefined && k > j) {
        results.push([i, j, k]);
      }
    }
  }
  return results;
}

export function isCapSet(cards: readonly AffineCard[]): boolean {
  return findAllTriples(cards).length === 0;
}

export function dealAffineBoard(
  deck: readonly AffineCard[],
  boardSize: number = AFFINE_BOARD_SIZE,
  rng: Rng = Math.random
): { board: AffineCard[]; remainingDeck: AffineCard[] } {
  const shuffled = shuffle(deck, rng);
  const count = Math.max(0, Math.min(boardSize, shuffled.length));
  return {
    board: shuffled.slice(0, count),
    remainingDeck: shuffled.slice(count),
  };
}

/**
 * Replaces the selected card indices in-place using the front of remainingDeck.
 * If remainingDeck runs short, remaining indices are dropped cleanly without duplicates.
 */
export function replaceCardsOnBoard(
  board: readonly AffineCard[],
  remainingDeck: readonly AffineCard[],
  indicesToReplace: readonly number[]
): { board: AffineCard[]; remainingDeck: AffineCard[] } {
  const replaceSet = new Set(indicesToReplace);
  let cursor = 0;
  const nextBoard: AffineCard[] = [];

  for (let i = 0; i < board.length; i += 1) {
    if (replaceSet.has(i)) {
      if (cursor < remainingDeck.length) {
        nextBoard.push(remainingDeck[cursor]);
        cursor += 1;
      }
    } else {
      nextBoard.push(board[i]);
    }
  }

  return {
    board: nextBoard,
    remainingDeck: remainingDeck.slice(cursor),
  };
}

export function capSetReward(): number {
  return AFFINE_SCORING.correct * AFFINE_SCORING.capSetMultiplier;
}

export function scoreAffineAction(
  action: AffineScoreAction,
  isHandicapped: boolean,
  handicaps: ArenaHandicaps
): number {
  const bonus = isHandicapped && handicaps.bonusCorrect2 ? 2 : 0;
  const halve = isHandicapped && handicaps.halveWrongPenalty;

  switch (action) {
    case 'correct-triple':
      return AFFINE_SCORING.correct + bonus;
    case 'cap-set-hit':
      return capSetReward() + bonus;
    case 'wrong-triple':
      return halve ? Math.ceil(AFFINE_SCORING.wrong / 2) : AFFINE_SCORING.wrong;
    case 'timeout':
      return halve ? Math.ceil(AFFINE_SCORING.timeout / 2) : AFFINE_SCORING.timeout;
    case 'cap-set-miss':
      return halve
        ? Math.ceil(AFFINE_SCORING.falseCapSetPenalty / 2)
        : AFFINE_SCORING.falseCapSetPenalty;
  }
}
