// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../engine/rng';
import { createArenaRegistry } from '../gameRegistry';
import { BRANCH_B_GAMES } from '../games/branchB';
import {
  applyNimMove,
  clampShotClockSec,
  computeNimSum,
  createNimMatchState,
  findWinningMove,
  findZeroXorSubsets,
  generateNimHeaps,
  generateParityRaidRound,
  isPPosition,
  resolveNimShotClockExpiry,
  startNextNimRound,
  toBitColumns,
  validateParityRaidSubset,
} from '../games/nimXor';
import {
  COUNTDOWN_FULL_DECK,
  COUNTDOWN_LARGE_CARDS,
  COUNTDOWN_SMALL_CARDS,
  applyCountdownWorkspaceOp,
  clampCountdownDurationSec,
  compareCountdownRoundResults,
  createCountdownWorkspace,
  evaluateCountdownPair,
  evaluateCountdownPlan,
  generateCountdownRound,
  getCountdownDurationSec,
  isWeakCountdownDeck,
  scoreCountdownSubmission,
  solveCountdown,
  undoCountdownWorkspace,
  verifyCountdownSolution,
} from '../games/countdownTug';

function readRepoFile(relPath: string): string {
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return readFileSync(resolve(cwd, relPath), 'utf8');
}

describe('nimXor — Normal Nim, Misère Nim, Bo3 & Bitwise Parity Raid', () => {
  it('computes Nim-sum XOR and classifies P-positions accurately', () => {
    expect(computeNimSum([5, 9, 13])).toBe(1);
    expect(isPPosition([5, 9, 13], false)).toBe(false);

    expect(computeNimSum([3, 5, 6])).toBe(0);
    expect(isPPosition([3, 5, 6], false)).toBe(true);

    expect(computeNimSum([0, 0, 0])).toBe(0);
    expect(isPPosition([0, 0, 0], false)).toBe(true);
  });

  it('handles Misère Nim endgame inversions accurately', () => {
    // (1, 1, 1): XOR = 1 (N-position in normal Nim), but P-position (losing) in Misère!
    expect(computeNimSum([1, 1, 1])).toBe(1);
    expect(isPPosition([1, 1, 1], false)).toBe(false);
    expect(isPPosition([1, 1, 1], true)).toBe(true);
    expect(findWinningMove([1, 1, 1], true)).toBeNull();

    // (1, 1): N-position in Misère (leave 1 stone so opponent takes last stone)
    expect(isPPosition([1, 1], true)).toBe(false);
    const mv11 = findWinningMove([1, 1], true);
    expect(mv11).not.toBeNull();
    if (mv11) {
      const next = [1, 1];
      next[mv11.heapIndex] -= mv11.removeCount;
      expect(isPPosition(next, true)).toBe(true);
    }

    // All zeros in Misère means previous player took the last stone and lost
    expect(isPPosition([0, 0, 0], true)).toBe(false);

    // One heap >= 2: reduce big heap to leave ODD number of 1-heaps
    const mv115 = findWinningMove([1, 1, 5], true);
    expect(mv115).toEqual({ heapIndex: 2, removeCount: 4 }); // leaves (1, 1, 1)

    const mv15 = findWinningMove([1, 5], true);
    expect(mv15).toEqual({ heapIndex: 1, removeCount: 5 }); // leaves (1, 0)
  });

  it('finds winning moves that always land on a P-position in both Normal & Misère Nim', () => {
    const rng = createSeededRng(2026);
    for (let i = 0; i < 60; i += 1) {
      const heaps = generateNimHeaps({ rng });
      for (const misere of [false, true]) {
        const move = findWinningMove(heaps, misere);
        if (isPPosition(heaps, misere)) {
          expect(move).toBeNull();
        } else {
          expect(move).not.toBeNull();
          if (move) {
            expect(move.removeCount).toBeGreaterThanOrEqual(1);
            expect(move.removeCount).toBeLessThanOrEqual(heaps[move.heapIndex]);
            const next = [...heaps];
            next[move.heapIndex] -= move.removeCount;
            expect(isPPosition(next, misere)).toBe(true);
          }
        }
      }
    }
  });

  it('clamps shot clock strictly to 10–12 seconds and formats 8-4-2-1 bit columns', () => {
    expect(clampShotClockSec(5)).toBe(10);
    expect(clampShotClockSec(10)).toBe(10);
    expect(clampShotClockSec(11)).toBe(11);
    expect(clampShotClockSec(12)).toBe(12);
    expect(clampShotClockSec(20)).toBe(12);

    expect(toBitColumns(13, 4)).toEqual([1, 1, 0, 1]); // 8 + 4 + 0 + 1
    expect(toBitColumns(5, 4)).toEqual([0, 1, 0, 1]);
    expect(toBitColumns(42, 6)).toEqual([1, 0, 1, 0, 1, 0]);
  });

  it('runs a Bo3 Nim match alternating first player and supporting Misère win inversion', () => {
    const rng = createSeededRng(77);
    let state = createNimMatchState({
      players: ['p1', 'p2'],
      misere: false,
      shotClockSec: 12,
      initialHeaps: [1, 1],
      rng,
    });

    expect(state.firstPlayer).toBe('p1');
    expect(state.currentPlayer).toBe('p1');

    // Normal Nim: p1 takes 1, p2 takes last stone -> p2 wins round 1
    state = applyNimMove(state, 0, 1);
    expect(state.currentPlayer).toBe('p2');
    state = applyNimMove(state, 1, 1);
    expect(state.phase).toBe('round-over');
    expect(state.roundWinner).toBe('p2');
    expect(state.roundWins.p2).toBe(1);

    // Round 2 swaps first player to p2
    state = startNextNimRound(state, rng, [1]);
    expect(state.roundIndex).toBe(1);
    expect(state.firstPlayer).toBe('p2');
    expect(state.currentPlayer).toBe('p2');

    // Shot clock expiry gives round to opponent
    state = resolveNimShotClockExpiry(state);
    expect(state.roundWinner).toBe('p1');
    expect(state.roundWins.p1).toBe(1);

    // Round 3 swaps back to p1 with Misère ON: taking last stone makes p1 LOSE!
    state = { ...startNextNimRound(state, rng, [1]), misere: true };
    expect(state.firstPlayer).toBe('p1');
    state = applyNimMove(state, 0, 1);
    expect(state.phase).toBe('match-over');
    expect(state.roundWinner).toBe('p2');
    expect(state.matchWinner).toBe('p2');
    expect(state.roundWins.p2).toBe(2);
  });

  it('generates Bitwise Parity Raid rounds (4–6 bit) with guaranteed XOR=0 subset', () => {
    const rng = createSeededRng(991);
    for (let i = 0; i < 40; i += 1) {
      const round = generateParityRaidRound({
        cardCount: i % 2 === 0 ? 6 : 5,
        bitWidth: i % 3 === 0 ? 4 : i % 3 === 1 ? 5 : 6,
        rng,
      });

      const maxVal = (1 << round.bitWidth) - 1;
      expect(new Set(round.cards).size).toBe(round.cards.length);
      for (const c of round.cards) {
        expect(c).toBeGreaterThanOrEqual(1);
        expect(c).toBeLessThanOrEqual(maxVal);
      }

      const subsets = findZeroXorSubsets(round.cards);
      expect(subsets.length).toBeGreaterThanOrEqual(1);
      for (const subset of subsets) {
        expect(subset.length).toBeGreaterThanOrEqual(2);
        const xorSum = subset.reduce((acc, idx) => acc ^ round.cards[idx], 0);
        expect(xorSum).toBe(0);
        expect(validateParityRaidSubset(round.cards, subset).valid).toBe(true);
      }

      // Reject empty, singleton, and duplicate index selections
      expect(validateParityRaidSubset(round.cards, []).valid).toBe(false);
      expect(validateParityRaidSubset(round.cards, [0]).valid).toBe(false);
      expect(validateParityRaidSubset(round.cards, [0, 0]).valid).toBe(false);
    }
  });
});

describe('countdownTug — Standard 24-card deck, solver, evaluator & tie-breaks', () => {
  it('defines the exact standard 24-card deck (4 large + 2 sets of 1..10)', () => {
    expect(COUNTDOWN_LARGE_CARDS).toEqual([25, 50, 75, 100]);
    expect(COUNTDOWN_SMALL_CARDS).toHaveLength(20);
    expect(COUNTDOWN_FULL_DECK).toHaveLength(24);
    for (let v = 1; v <= 10; v += 1) {
      expect(COUNTDOWN_SMALL_CARDS.filter((x) => x === v)).toHaveLength(2);
    }
  });

  it('rejects weak deck {1,1,2,2,3,3} and generates 100% solvable rounds', () => {
    expect(isWeakCountdownDeck([1, 1, 2, 2, 3, 3])).toBe(true);
    expect(isWeakCountdownDeck([3, 1, 2, 3, 2, 1])).toBe(true);
    expect(isWeakCountdownDeck([25, 50, 7, 3, 8, 2])).toBe(false);

    const rng = createSeededRng(4242);
    for (let i = 0; i < 40; i += 1) {
      const round = generateCountdownRound({
        largeCount: i % 5, // covers 0, 1, 2, 3, 4 large cards
        rng,
      });

      expect(round.cards).toHaveLength(6);
      expect(isWeakCountdownDeck(round.cards)).toBe(false);
      expect(round.target).toBeGreaterThanOrEqual(100);
      expect(round.target).toBeLessThanOrEqual(999);

      // Verify card multiplicities respect the 24-card deck
      const deckCounts = new Map<number, number>();
      for (const c of COUNTDOWN_FULL_DECK) {
        deckCounts.set(c, (deckCounts.get(c) ?? 0) + 1);
      }
      const handCounts = new Map<number, number>();
      for (const c of round.cards) {
        handCounts.set(c, (handCounts.get(c) ?? 0) + 1);
      }
      for (const [card, count] of handCounts.entries()) {
        expect(count).toBeLessThanOrEqual(deckCounts.get(card) ?? 0);
      }

      // Every generated round must be 100% verified solvable
      expect(verifyCountdownSolution(round.cards, round.target, round.sampleSolution)).toBe(true);
      const solved = solveCountdown(round.cards, round.target);
      expect(solved).not.toBeNull();
      if (solved) {
        expect(solved.value).toBe(round.target);
        expect(verifyCountdownSolution(round.cards, round.target, solved)).toBe(true);
      }
    }
  });

  it('blocks fractional division, division by zero, negative/zero results and keeps 937,500,000 exact', () => {
    expect(evaluateCountdownPair(7, '/', 2).ok).toBe(false);
    expect(evaluateCountdownPair(10, '/', 3).ok).toBe(false);
    expect(evaluateCountdownPair(10, '/', 0).ok).toBe(false);
    expect(evaluateCountdownPair(5, '-', 5).ok).toBe(false);
    expect(evaluateCountdownPair(3, '-', 8).ok).toBe(false);
    expect(evaluateCountdownPair(0, '+', 5).ok).toBe(false);
    expect(evaluateCountdownPair(-4, '+', 9).ok).toBe(false);

    // Worst-case Countdown intermediate product: 100 * 75 * 50 * 25 * 10 * 10 = 937,500,000
    const plan = evaluateCountdownPlan(
      [100, 75, 50, 25, 10, 10],
      [
        { a: 100, op: '*', b: 75 },
        { a: 7500, op: '*', b: 50 },
        { a: 375000, op: '*', b: 25 },
        { a: 9375000, op: '*', b: 10 },
        { a: 93750000, op: '*', b: 10 },
      ]
    );
    expect(plan.ok).toBe(true);
    if (plan.ok) {
      expect(plan.value).toBe(937_500_000);
      expect(plan.peakIntermediate).toBe(937_500_000);
      expect(plan.cardsUsed).toBe(6);
    }
  });

  it('tracks U(P) and L(P) accurately through interactive workspace and undo', () => {
    let ws = createCountdownWorkspace([100, 6, 4, 2, 1, 10]);
    const c100 = ws.cards[0].id;
    const c6 = ws.cards[1].id;
    const c4 = ws.cards[2].id;
    const c2 = ws.cards[3].id;

    // 6 + 4 = 10 -> uses 2 cards, peak 10
    const r1 = applyCountdownWorkspaceOp(ws, c6, '+', c4);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    ws = r1.workspace;
    const cSum = r1.newCardId;
    expect(ws.cards.find((c) => c.id === cSum)).toMatchObject({
      value: 10,
      cardsUsed: 2,
      peakIntermediate: 10,
    });

    // 100 * 10 = 1000 -> uses 3 cards, peak 1000
    const r2 = applyCountdownWorkspaceOp(ws, c100, '*', cSum);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    ws = r2.workspace;
    const cProd = r2.newCardId;
    expect(ws.cards.find((c) => c.id === cProd)).toMatchObject({
      value: 1000,
      cardsUsed: 3,
      peakIntermediate: 1000,
    });

    // Undo restores previous card pool cleanly
    ws = undoCountdownWorkspace(ws);
    expect(ws.cards.some((c) => c.id === c100)).toBe(true);
    expect(ws.cards.some((c) => c.id === cSum)).toBe(true);
    expect(ws.cards.some((c) => c.id === c2)).toBe(true);

    // Invalid division does not mutate workspace
    const bad = applyCountdownWorkspaceOp(ws, cSum, '/', c2);
    expect(bad.ok).toBe(true); // 10 / 2 = 5 OK
    const bad2 = applyCountdownWorkspaceOp(ws, ws.cards.find((c) => c.value === 1)!.id, '/', c2);
    expect(bad2.ok).toBe(false);
  });

  it('scores +10 / +7 / +5 / 0 and breaks ties by distance, U(P), then L(P)', () => {
    expect(scoreCountdownSubmission(500, 500)).toEqual({ points: 10, diff: 0, tier: 'exact' });
    expect(scoreCountdownSubmission(500, 501)).toEqual({ points: 7, diff: 1, tier: 'close' });
    expect(scoreCountdownSubmission(500, 495)).toEqual({ points: 7, diff: 5, tier: 'close' });
    expect(scoreCountdownSubmission(500, 506)).toEqual({ points: 5, diff: 6, tier: 'near' });
    expect(scoreCountdownSubmission(500, 490)).toEqual({ points: 5, diff: 10, tier: 'near' });
    expect(scoreCountdownSubmission(500, 511)).toEqual({ points: 0, diff: 11, tier: 'miss' });

    // Same exact score (+10): fewer cards U(P) wins
    expect(
      compareCountdownRoundResults(
        { playerId: 'p1', points: 10, diff: 0, cardsUsed: 3, peakIntermediate: 500 },
        { playerId: 'p2', points: 10, diff: 0, cardsUsed: 4, peakIntermediate: 400 }
      )
    ).toBe('p1');

    // Same points, diff, and U(P): smaller peak L(P) wins
    expect(
      compareCountdownRoundResults(
        { playerId: 'p1', points: 10, diff: 0, cardsUsed: 4, peakIntermediate: 900 },
        { playerId: 'p2', points: 10, diff: 0, cardsUsed: 4, peakIntermediate: 450 }
      )
    ).toBe('p2');

    // Same points (+7), smaller diff wins
    expect(
      compareCountdownRoundResults(
        { playerId: 'p1', points: 7, diff: 2, cardsUsed: 5, peakIntermediate: 900 },
        { playerId: 'p2', points: 7, diff: 4, cardsUsed: 3, peakIntermediate: 300 }
      )
    ).toBe('p1');

    // Completely identical metrics -> tie
    expect(
      compareCountdownRoundResults(
        { playerId: 'p1', points: 10, diff: 0, cardsUsed: 3, peakIntermediate: 500 },
        { playerId: 'p2', points: 10, diff: 0, cardsUsed: 3, peakIntermediate: 500 }
      )
    ).toBe('tie');
  });

  it('clamps round duration to 30–45s and applies transparent +5s handicap', () => {
    expect(clampCountdownDurationSec(20)).toBe(30);
    expect(clampCountdownDurationSec(40)).toBe(40);
    expect(clampCountdownDurationSec(60)).toBe(45);

    expect(getCountdownDurationSec(40, false)).toBe(40);
    expect(getCountdownDurationSec(40, true)).toBe(45);
  });
});

describe('BRANCH_B_GAMES plugin contract & static safety', () => {
  it('exports nim-xor and countdown-tug ready for createArenaRegistry', () => {
    expect(BRANCH_B_GAMES.map((g) => g.id)).toEqual(['nim-xor', 'countdown-tug']);
    const registry = createArenaRegistry(BRANCH_B_GAMES);
    const nim = registry.getById('nim-xor');
    const countdown = registry.getById('countdown-tug');

    expect(nim?.status).toBe('ready');
    expect(nim?.renderComponent).toBeDefined();
    expect(nim?.createPrompt).toBeDefined();

    expect(countdown?.status).toBe('ready');
    expect(countdown?.renderComponent).toBeDefined();
    expect(countdown?.createPrompt).toBeDefined();
  });

  it('contains no unsafe eval, 16-bit typed arrays, native inputs, preventDefault, touch-none, or duplicate SVG ids', () => {
    const files = [
      'src/arena/games/nimXor.ts',
      'src/arena/games/NimXorGame.tsx',
      'src/arena/games/countdownTug.ts',
      'src/arena/games/CountdownTugGame.tsx',
      'src/arena/games/branchB.ts',
    ];
    const seenSvgIds = new Set<string>();

    for (const relPath of files) {
      const src = readRepoFile(relPath);
      expect(src, `${relPath} must not use eval(`).not.toContain('eval(');
      expect(src, `${relPath} must not use new Function`).not.toContain('new Function');
      expect(src, `${relPath} must not use preventDefault`).not.toContain('preventDefault');
      expect(src, `${relPath} must not use touch-none`).not.toContain('touch-none');
      expect(src, `${relPath} must not use Int16Array`).not.toContain('Int16Array');
      expect(src, `${relPath} must not use Uint16Array`).not.toContain('Uint16Array');
      expect(src, `${relPath} must not render native <input`).not.toMatch(/<input[\s>]/);

      for (const match of src.matchAll(/\bid="([^"]+)"/g)) {
        const id = match[1];
        expect(seenSvgIds.has(id), `duplicate static id="${id}" in ${relPath}`).toBe(false);
        seenSvgIds.add(id);
      }
    }
  });
});
