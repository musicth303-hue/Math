// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../engine/rng';
import { DEFAULT_ARENA_HANDICAPS, splitDisambiguatedDigits } from '../arenaTypes';
import {
  MOD_CLASH_REBOUND_MS,
  MOD_CLASH_SCORING,
  eulerTotient,
  extendedGcd,
  findModClashLeaders,
  gcd,
  generateModClashRound,
  isPrime,
  modFactorial,
  modInverse,
  modNorm,
  modPow,
  scoreModClashAnswer,
  solveCRT,
  verifyModClashQuestion,
} from '../games/modClash';
import {
  AFFINE_BOARD_SIZE,
  AFFINE_CARD_COLORS,
  AFFINE_CARD_FILLS,
  AFFINE_CARD_SHAPES,
  AFFINE_LOCK_MS,
  AFFINE_SCORING,
  capSetReward,
  cardKey,
  completeTriple,
  createAffineDeck,
  dealAffineBoard,
  findAllTriples,
  isCapSet,
  isValidTriple,
  replaceCardsOnBoard,
  scoreAffineAction,
  type AffineCard,
} from '../games/affineZ3';
import { BRANCH_A_GAMES } from '../games/branchA';

function readRepoFile(relPath: string): string {
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return readFileSync(resolve(cwd, relPath), 'utf8');
}

describe('modClash — number theory primitives', () => {
  it('computes canonical residues, gcd, extendedGcd, inverse, and Euler totient', () => {
    expect(modNorm(-1, 7)).toBe(6);
    expect(modNorm(14, 7)).toBe(0);
    expect(modNorm(-20, 6)).toBe(4);

    expect(gcd(48, 18)).toBe(6);
    expect(gcd(13, 7)).toBe(1);

    const eg = extendedGcd(17, 13);
    expect(eg.g).toBe(1);
    expect(17 * eg.x + 13 * eg.y).toBe(1);

    expect(modInverse(3, 11)).toBe(4);
    expect(modInverse(7, 13)).toBe(2);
    expect(modInverse(6, 9)).toBeNull();

    expect(isPrime(2)).toBe(true);
    expect(isPrime(13)).toBe(true);
    expect(isPrime(2027)).toBe(true);
    expect(isPrime(2026)).toBe(false);
    expect(isPrime(1)).toBe(false);

    expect(eulerTotient(1)).toBe(1);
    expect(eulerTotient(12)).toBe(4);
    expect(eulerTotient(13)).toBe(12);
    expect(eulerTotient(15)).toBe(8);
  });

  it('verifies Fermat, Euler, and Wilson examples from DR2 accurately', () => {
    expect(modPow(7, 2026, 13)).toBe(4);
    expect(modPow(2, 100, 11)).toBe(1);
    expect(modFactorial(2026, 2027)).toBe(2026);
    expect(modFactorial(10, 11)).toBe(10);
    expect(modFactorial(12, 11)).toBe(0);
    expect(modFactorial(4, 7)).toBe(3);
  });

  it('solves CRT systems uniquely within [0, m1*m2 - 1]', () => {
    const x1 = solveCRT(2, 3, 3, 5);
    expect(x1).toBe(8);
    expect(x1! % 3).toBe(2);
    expect(x1! % 5).toBe(3);

    const x2 = solveCRT(1, 4, 5, 7);
    expect(x2).not.toBeNull();
    expect(x2!).toBeGreaterThanOrEqual(0);
    expect(x2!).toBeLessThan(28);
    expect(x2! % 4).toBe(1);
    expect(x2! % 7).toBe(5);

    expect(solveCRT(1, 4, 2, 6)).toBeNull();
  });
});

describe('modClash — generator, verifier, handicap tiers & scoring', () => {
  it('alternates power-factorial and CRT across rounds and passes verification for 150 seeded questions', () => {
    const rng = createSeededRng(202609);
    for (let round = 0; round < 50; round += 1) {
      const std = generateModClashRound({ roundIndex: round, tier: 'standard', rng });
      expect(verifyModClashQuestion(std), `standard round ${round}: ${std.prompt}`).toBe(true);
      expect(std.options).toHaveLength(4);
      expect(new Set(std.options).size).toBe(4);
      expect(std.options).toContain(std.answer);
      expect(std.kind).toBe(round % 2 === 0 ? 'power-factorial' : 'crt');

      const easy = generateModClashRound({ roundIndex: round, tier: 'easy', rng });
      expect(verifyModClashQuestion(easy), `easy round ${round}: ${easy.prompt}`).toBe(true);
      expect(easy.options).toHaveLength(4);
      expect(new Set(easy.options).size).toBe(4);
      expect([5, 7]).toContain(easy.modulus);

      const hard = generateModClashRound({ roundIndex: round, tier: 'hard', rng });
      expect(verifyModClashQuestion(hard), `hard round ${round}: ${hard.prompt}`).toBe(true);
      expect(hard.options).toHaveLength(4);
      expect(new Set(hard.options).size).toBe(4);
    }
  });

  it('produces modular inverse prompts in hard tier when cycled', () => {
    const rng = createSeededRng(991122);
    const inversePrompts = [];
    for (let round = 0; round < 30; round += 1) {
      const q = generateModClashRound({ roundIndex: round, tier: 'hard', rng });
      if (q.subKind === 'inverse') {
        inversePrompts.push(q);
      }
    }
    expect(inversePrompts.length).toBeGreaterThan(0);
    for (const q of inversePrompts) {
      expect(verifyModClashQuestion(q)).toBe(true);
    }
  });

  it('uses +10 / -5 scoring, 2.5s rebound, disambiguated 6/9, and sudden death leader detection', () => {
    expect(MOD_CLASH_SCORING).toEqual({ correct: 10, wrong: -5, timeout: -5 });
    expect(MOD_CLASH_REBOUND_MS).toBe(2500);

    expect(scoreModClashAnswer(true, MOD_CLASH_SCORING, false, DEFAULT_ARENA_HANDICAPS)).toBe(10);
    expect(scoreModClashAnswer(false, MOD_CLASH_SCORING, false, DEFAULT_ARENA_HANDICAPS)).toBe(-5);

    const halved = { ...DEFAULT_ARENA_HANDICAPS, halveWrongPenalty: true, bonusCorrect2: true };
    expect(scoreModClashAnswer(true, MOD_CLASH_SCORING, true, halved)).toBe(12);
    expect(scoreModClashAnswer(false, MOD_CLASH_SCORING, true, halved)).toBe(-2);

    const parts = splitDisambiguatedDigits('2026! mod 2027 = 2026');
    expect(parts.filter((p) => p.underline).map((p) => p.text)).toEqual(['6', '6']);

    expect(findModClashLeaders(['p1', 'p2'], { p1: 30, p2: 30, p3: 0, p4: 0 })).toEqual([
      'p1',
      'p2',
    ]);
    expect(findModClashLeaders(['p1', 'p2', 'p3'], { p1: 20, p2: 35, p3: 35, p4: 0 })).toEqual([
      'p2',
      'p3',
    ]);
    expect(findModClashLeaders(['p1', 'p2'], { p1: 40, p2: 30, p3: 0, p4: 0 })).toEqual(['p1']);
  });
});

describe('affineZ3 — F_3^4 geometry, Cap Set detection & 27-card handicap', () => {
  it('builds 81 unique cards in F_3^4 and 27 unique cards when 1 attribute is fixed', () => {
    const deck81 = createAffineDeck();
    expect(deck81).toHaveLength(81);
    expect(new Set(deck81.map(cardKey)).size).toBe(81);

    const deck27 = createAffineDeck({ fixedAttribute: 'shape', fixedValue: 0 });
    expect(deck27).toHaveLength(27);
    expect(new Set(deck27.map(cardKey)).size).toBe(27);
    expect(deck27.every((c) => c.shape === 0)).toBe(true);
  });

  it('uses CVD-safe Okabe-Ito palette and solid/striped/outline fills with no duplicates', () => {
    expect(AFFINE_CARD_COLORS).toEqual(['#E69F00', '#0072B2', '#009E73']);
    expect(AFFINE_CARD_FILLS).toEqual(['solid', 'striped', 'outline']);
    expect(AFFINE_CARD_SHAPES).toHaveLength(3);
    expect(AFFINE_BOARD_SIZE).toBe(12);
    expect(AFFINE_LOCK_MS).toBe(3500);
  });

  it('validates collinear triples x + y + z ≡ 0 (mod 3) and completes unique 3rd card', () => {
    const a: AffineCard = { count: 0, color: 1, fill: 2, shape: 0 };
    const b: AffineCard = { count: 1, color: 1, fill: 0, shape: 2 };
    const c = completeTriple(a, b);

    expect(c).toEqual({ count: 2, color: 1, fill: 1, shape: 1 });
    expect(isValidTriple(a, b, c)).toBe(true);
    expect(isValidTriple(a, a, a)).toBe(false); // must be 3 distinct cards
    expect(isValidTriple(a, b, { ...c, color: 0 })).toBe(false);
  });

  it('detects a true 12-card Cap Set in F_3^4 and finds valid triples otherwise', () => {
    // Verified 12-card cap set in F_3^4 (no three collinear points in F_3^4)
    const cap12Coords: readonly [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2][] = [
      [0, 0, 0, 0],
      [0, 0, 0, 1],
      [0, 0, 1, 0],
      [0, 1, 0, 0],
      [1, 0, 0, 0],
      [0, 0, 1, 1],
      [0, 1, 0, 1],
      [1, 0, 0, 1],
      [0, 1, 1, 2],
      [1, 0, 1, 2],
      [1, 1, 0, 2],
      [1, 1, 1, 0],
    ];
    const cap12: AffineCard[] = cap12Coords.map(([count, color, fill, shape]) => ({
      count,
      color,
      fill,
      shape,
    }));

    expect(new Set(cap12.map(cardKey)).size).toBe(12);
    expect(findAllTriples(cap12)).toHaveLength(0);
    expect(isCapSet(cap12)).toBe(true);

    // Classic 9-card cap set in F_3^3 (fixed shape = 0)
    const cap9Coords: readonly [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2][] = [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 0],
      [0, 1, 1],
      [1, 0, 0],
      [1, 0, 1],
      [1, 1, 0],
      [1, 1, 1],
      [2, 2, 2],
    ];
    const cap9: AffineCard[] = cap9Coords.map(([count, color, fill]) => ({
      count,
      color,
      fill,
      shape: 0,
    }));
    // Sanity check: notice [0,0,0],[1,1,1],[2,2,2] IS a triple, so swap to genuine 9-card cap set
    expect(findAllTriples(cap9).length).toBeGreaterThan(0);

    // Genuine 9-card cap set in F_3^3 (no 3 points collinear)
    const trueCap9Coords: readonly [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2][] = [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 0],
      [0, 1, 1],
      [1, 0, 0],
      [1, 0, 1],
      [1, 1, 2],
      [1, 2, 2],
      [2, 1, 2],
    ];
    const trueCap9: AffineCard[] = trueCap9Coords.map(([count, color, fill]) => ({
      count,
      color,
      fill,
      shape: 0,
    }));
    expect(new Set(trueCap9.map(cardKey)).size).toBe(9);
    // Double-check every pair's 3rd point is not in trueCap9
    expect(findAllTriples(trueCap9)).toHaveLength(0);
    expect(isCapSet(trueCap9)).toBe(true);
  });

  it('deals 12 unique cards, replaces triples cleanly, and computes Cap Set x3 / false -6 scoring', () => {
    const rng = createSeededRng(424242);
    const { board, remainingDeck } = dealAffineBoard(createAffineDeck(), AFFINE_BOARD_SIZE, rng);
    expect(board).toHaveLength(12);
    expect(remainingDeck).toHaveLength(69);
    expect(new Set([...board, ...remainingDeck].map(cardKey)).size).toBe(81);

    // Guarantee a board with at least 1 triple using F_3^3 (27 cards, max cap set = 9 < 12)
    const deal27 = dealAffineBoard(
      createAffineDeck({ fixedAttribute: 'shape', fixedValue: 0 }),
      12,
      rng
    );
    expect(deal27.board).toHaveLength(12);
    expect(deal27.remainingDeck).toHaveLength(15);
    const triples = findAllTriples(deal27.board);
    expect(triples.length).toBeGreaterThan(0);

    const replaced = replaceCardsOnBoard(deal27.board, deal27.remainingDeck, triples[0]);
    expect(replaced.board).toHaveLength(12);
    expect(replaced.remainingDeck).toHaveLength(12);
    expect(new Set(replaced.board.map(cardKey)).size).toBe(12);

    expect(AFFINE_SCORING).toEqual({
      correct: 10,
      wrong: -4,
      timeout: -4,
      capSetMultiplier: 3,
      falseCapSetPenalty: -6,
    });
    expect(capSetReward()).toBe(30);
    expect(scoreAffineAction('correct-triple', false, DEFAULT_ARENA_HANDICAPS)).toBe(10);
    expect(scoreAffineAction('wrong-triple', false, DEFAULT_ARENA_HANDICAPS)).toBe(-4);
    expect(scoreAffineAction('timeout', false, DEFAULT_ARENA_HANDICAPS)).toBe(-4);
    expect(scoreAffineAction('cap-set-hit', false, DEFAULT_ARENA_HANDICAPS)).toBe(30);
    expect(scoreAffineAction('cap-set-miss', false, DEFAULT_ARENA_HANDICAPS)).toBe(-6);

    const h = { ...DEFAULT_ARENA_HANDICAPS, halveWrongPenalty: true, bonusCorrect2: true };
    expect(scoreAffineAction('wrong-triple', true, h)).toBe(-2);
    expect(scoreAffineAction('cap-set-miss', true, h)).toBe(-3);
    expect(scoreAffineAction('correct-triple', true, h)).toBe(12);
  });
});

describe('branchA — plugin definitions & safety checks', () => {
  it('exports mod-clash and affine-z3 as ready ArenaGameDefinitions', () => {
    expect(BRANCH_A_GAMES.map((g) => g.id)).toEqual(['mod-clash', 'affine-z3']);
    for (const game of BRANCH_A_GAMES) {
      expect(game.status).toBe('ready');
      expect(game.supportedLayouts.length).toBeGreaterThan(0);
      expect(game.renderComponent).toBeDefined();
      expect(game.createPrompt).toBeDefined();
    }

    const mod = BRANCH_A_GAMES.find((g) => g.id === 'mod-clash')!;
    expect(mod.supportedLayouts).toEqual(['2p-a', '4p-c']);
    expect(mod.scoringRule).toEqual({ correct: 10, wrong: -5, timeout: -5 });
    expect(mod.disambiguateDigits).toBe(true);

    const affine = BRANCH_A_GAMES.find((g) => g.id === 'affine-z3')!;
    expect(affine.supportedLayouts).toContain('3p-b');
    expect(affine.supportedLayouts).toContain('4p-b');
    expect(affine.supportedLayouts).toContain('4p-c');
    expect(affine.scoringRule).toEqual({ correct: 10, wrong: -4, timeout: -4 });
  });

  it('keeps all Branch A files free of eval, new Function, preventDefault, touch-none, static SVG ids, and brand trademarks', () => {
    const files = [
      'src/arena/games/modClash.ts',
      'src/arena/games/ModClashGame.tsx',
      'src/arena/games/affineZ3.ts',
      'src/arena/games/AffineZ3Game.tsx',
      'src/arena/games/branchA.ts',
    ];

    for (const file of files) {
      const src = readRepoFile(file);
      expect(src, `${file} must not use eval(`).not.toContain('eval(');
      expect(src, `${file} must not use new Function`).not.toContain('new Function');
      expect(src, `${file} must not use preventDefault`).not.toContain('preventDefault');
      expect(src, `${file} must not use touch-none`).not.toContain('touch-none');
      expect(src, `${file} must not use hardcoded SVG id="..."`).not.toMatch(/<pattern[^>]+id="/);
    }

    const affineFiles = [
      'src/arena/games/affineZ3.ts',
      'src/arena/games/AffineZ3Game.tsx',
      'src/arena/games/branchA.ts',
    ];
    for (const file of affineFiles) {
      const src = readRepoFile(file);
      expect(src, `${file} must not contain trademark SET®`).not.toMatch(/\bSET®|\bSet®|SET game/i);
    }
  });
});
