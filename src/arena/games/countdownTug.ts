import { pick, randInt, shuffle, type Rng } from '../../engine/rng';
import type { ArenaScoringRule, PlayerId } from '../arenaTypes';

export const COUNTDOWN_LARGE_CARDS: readonly number[] = [25, 50, 75, 100];
export const COUNTDOWN_SMALL_CARDS: readonly number[] = [
  1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10,
];
export const COUNTDOWN_FULL_DECK: readonly number[] = [
  ...COUNTDOWN_LARGE_CARDS,
  ...COUNTDOWN_SMALL_CARDS,
];

export const COUNTDOWN_MIN_TARGET = 100;
export const COUNTDOWN_MAX_TARGET = 999;
export const COUNTDOWN_MIN_DURATION_SEC = 30;
export const COUNTDOWN_MAX_DURATION_SEC = 45;
export const COUNTDOWN_DEFAULT_DURATION_SEC = 40;
export const COUNTDOWN_HANDICAP_BONUS_SEC = 5;

export const COUNTDOWN_SCORING: ArenaScoringRule = {
  correct: 10,
  wrong: 0,
  timeout: 0,
};

export type CountdownOp = '+' | '-' | '*' | '/';

export const COUNTDOWN_OP_SYMBOL: Readonly<Record<CountdownOp, string>> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
};

export interface CountdownStep {
  readonly a: number;
  readonly op: CountdownOp;
  readonly b: number;
  readonly result: number;
}

export interface CountdownSolution {
  readonly value: number;
  readonly steps: readonly CountdownStep[];
  readonly cardsUsed: number;
  readonly peakIntermediate: number;
  readonly expression: string;
}

export interface CountdownRound {
  readonly cards: readonly number[];
  readonly largeCount: number;
  readonly target: number;
  readonly sampleSolution: CountdownSolution;
}

export function clampCountdownDurationSec(sec: number): number {
  if (!Number.isFinite(sec)) return COUNTDOWN_DEFAULT_DURATION_SEC;
  return Math.max(
    COUNTDOWN_MIN_DURATION_SEC,
    Math.min(COUNTDOWN_MAX_DURATION_SEC, Math.round(sec))
  );
}

/**
 * Computes effective player timer including the transparent +5s handicap.
 */
export function getCountdownDurationSec(baseSec: number, hasHandicap: boolean): number {
  const clamped = clampCountdownDurationSec(baseSec);
  return hasHandicap ? clamped + COUNTDOWN_HANDICAP_BONUS_SEC : clamped;
}

/**
 * Rejects the degenerate weak deck {1, 1, 2, 2, 3, 3} (whose maximum achievable value is 81 < 100).
 */
export function isWeakCountdownDeck(cards: readonly number[]): boolean {
  if (cards.length !== 6) return true;
  const sorted = [...cards].sort((a, b) => a - b);
  return (
    sorted[0] === 1 &&
    sorted[1] === 1 &&
    sorted[2] === 2 &&
    sorted[3] === 2 &&
    sorted[4] === 3 &&
    sorted[5] === 3
  );
}

export type PairEvalResult =
  | { readonly ok: true; readonly value: number }
  | { readonly ok: false; readonly reason: string };

/**
 * Strictly validates a single Countdown binary operation:
 * - Both operands and result must be strictly positive safe integers (IEEE-754 double / 53-bit exact).
 * - Never truncates to 16-bit integers (handles up to 937,500,000+ exactly).
 * - Blocks fractional division, division by zero, subtraction yielding <= 0, and digit concatenation.
 */
export function evaluateCountdownPair(a: number, op: CountdownOp, b: number): PairEvalResult {
  if (!Number.isSafeInteger(a) || a <= 0 || !Number.isSafeInteger(b) || b <= 0) {
    return { ok: false, reason: 'Mọi toán hạng phải là số nguyên dương.' };
  }

  let value: number;
  switch (op) {
    case '+':
      value = a + b;
      break;
    case '-':
      if (a <= b) {
        return { ok: false, reason: 'Phép trừ phải cho kết quả nguyên dương (> 0).' };
      }
      value = a - b;
      break;
    case '*':
      value = a * b;
      break;
    case '/':
      if (b === 0 || a % b !== 0) {
        return { ok: false, reason: 'Phép chia phải chia hết (không dư).' };
      }
      value = a / b;
      break;
    default:
      return { ok: false, reason: 'Phép toán không hợp lệ.' };
  }

  if (!Number.isSafeInteger(value) || value <= 0) {
    return { ok: false, reason: 'Kết quả trung gian vượt phạm vi hoặc không dương.' };
  }
  return { ok: true, value };
}

export interface PlanStepInput {
  readonly a: number;
  readonly op: CountdownOp;
  readonly b: number;
}

export type PlanEvalResult =
  | {
      readonly ok: true;
      readonly value: number;
      readonly cardsUsed: number;
      readonly peakIntermediate: number;
      readonly steps: readonly CountdownStep[];
    }
  | { readonly ok: false; readonly reason: string };

interface EvalPoolItem {
  value: number;
  cardsUsed: number;
  peakIntermediate: number;
}

/**
 * Evaluates a sequence of binary steps against a starting multiset of cards,
 * tracking exact U(P) (cardsUsed) and L(P) (peakIntermediate).
 */
export function evaluateCountdownPlan(
  initialCards: readonly number[],
  steps: readonly PlanStepInput[]
): PlanEvalResult {
  if (steps.length === 0) {
    return { ok: false, reason: 'Chưa có bước tính nào.' };
  }

  const pool: EvalPoolItem[] = initialCards.map((value) => ({
    value,
    cardsUsed: 1,
    peakIntermediate: value,
  }));
  const executed: CountdownStep[] = [];
  let lastResult: EvalPoolItem | null = null;

  for (const step of steps) {
    const idxA = pool.findIndex((item) => item.value === step.a);
    if (idxA < 0) {
      return { ok: false, reason: `Không còn thẻ giá trị ${step.a}.` };
    }
    const [nodeA] = pool.splice(idxA, 1);

    const idxB = pool.findIndex((item) => item.value === step.b);
    if (idxB < 0) {
      return { ok: false, reason: `Không còn thẻ giá trị ${step.b}.` };
    }
    const [nodeB] = pool.splice(idxB, 1);

    const res = evaluateCountdownPair(nodeA.value, step.op, nodeB.value);
    if (!res.ok) {
      return res;
    }

    const combined: EvalPoolItem = {
      value: res.value,
      cardsUsed: nodeA.cardsUsed + nodeB.cardsUsed,
      peakIntermediate: Math.max(nodeA.peakIntermediate, nodeB.peakIntermediate, res.value),
    };
    pool.push(combined);
    lastResult = combined;
    executed.push({
      a: nodeA.value,
      op: step.op,
      b: nodeB.value,
      result: res.value,
    });
  }

  if (!lastResult) {
    return { ok: false, reason: 'Không tạo được kết quả.' };
  }

  return {
    ok: true,
    value: lastResult.value,
    cardsUsed: lastResult.cardsUsed,
    peakIntermediate: lastResult.peakIntermediate,
    steps: executed,
  };
}

interface SolverNode {
  readonly value: number;
  readonly expr: string;
  readonly cardsUsed: number;
  readonly peakIntermediate: number;
  readonly steps: readonly CountdownStep[];
}

function canonicalKey(nodes: readonly SolverNode[]): string {
  const vals = nodes.map((n) => n.value);
  vals.sort((a, b) => a - b);
  return vals.join(',');
}

/**
 * Verifies that a CountdownSolution strictly uses cards from `cards`,
 * performs only valid positive-integer operations, and arrives at `target`.
 */
export function verifyCountdownSolution(
  cards: readonly number[],
  target: number,
  solution: CountdownSolution
): boolean {
  if (solution.value !== target) return false;
  if (solution.steps.length === 0) {
    return cards.includes(target);
  }
  const evalRes = evaluateCountdownPlan(cards, solution.steps);
  return evalRes.ok && evalRes.value === target;
}

/**
 * Exact Countdown solver with canonical state memoization & algebraic pruning.
 * Guarantees every intermediate result is a strictly positive safe integer.
 */
export function solveCountdown(cards: readonly number[], target: number): CountdownSolution | null {
  if (!Number.isSafeInteger(target) || target <= 0) return null;

  const initial: SolverNode[] = cards.map((v) => ({
    value: v,
    expr: String(v),
    cardsUsed: 1,
    peakIntermediate: v,
    steps: [],
  }));

  for (const node of initial) {
    if (node.value === target) {
      return {
        value: node.value,
        steps: [],
        cardsUsed: 1,
        peakIntermediate: node.value,
        expression: node.expr,
      };
    }
  }

  const visited = new Set<string>();
  let found: SolverNode | null = null;

  function dfs(nodes: readonly SolverNode[]): boolean {
    if (found) return true;
    const len = nodes.length;
    if (len < 2) return false;

    const key = canonicalKey(nodes);
    if (visited.has(key)) return false;
    visited.add(key);

    for (let i = 0; i < len; i += 1) {
      for (let j = i + 1; j < len; j += 1) {
        const left = nodes[i];
        const right = nodes[j];
        const hi = left.value >= right.value ? left : right;
        const lo = left.value >= right.value ? right : left;

        const rest: SolverNode[] = [];
        for (let k = 0; k < len; k += 1) {
          if (k !== i && k !== j) rest.push(nodes[k]);
        }

        const candidates: Array<{ op: CountdownOp; a: SolverNode; b: SolverNode; value: number }> = [];

        // Addition (commutative)
        candidates.push({ op: '+', a: hi, b: lo, value: hi.value + lo.value });

        // Subtraction (strictly positive only)
        if (hi.value > lo.value) {
          candidates.push({ op: '-', a: hi, b: lo, value: hi.value - lo.value });
        }

        // Multiplication (skip ×1 as strictly redundant)
        if (lo.value > 1) {
          const prod = hi.value * lo.value;
          if (Number.isSafeInteger(prod)) {
            candidates.push({ op: '*', a: hi, b: lo, value: prod });
          }
        }

        // Division (exact integer only, skip ÷1)
        if (lo.value > 1 && hi.value % lo.value === 0) {
          candidates.push({ op: '/', a: hi, b: lo, value: hi.value / lo.value });
        }

        for (const cand of candidates) {
          const step: CountdownStep = {
            a: cand.a.value,
            op: cand.op,
            b: cand.b.value,
            result: cand.value,
          };
          const combined: SolverNode = {
            value: cand.value,
            expr: `(${cand.a.expr} ${COUNTDOWN_OP_SYMBOL[cand.op]} ${cand.b.expr})`,
            cardsUsed: cand.a.cardsUsed + cand.b.cardsUsed,
            peakIntermediate: Math.max(cand.a.peakIntermediate, cand.b.peakIntermediate, cand.value),
            steps: [...cand.a.steps, ...cand.b.steps, step],
          };

          if (cand.value === target) {
            found = combined;
            return true;
          }

          if (rest.length > 0 && dfs([...rest, combined])) {
            return true;
          }
        }
      }
    }
    return false;
  }

  dfs(initial);

  if (!found) return null;
  const sol = found as SolverNode;
  return {
    value: sol.value,
    steps: sol.steps,
    cardsUsed: sol.cardsUsed,
    peakIntermediate: sol.peakIntermediate,
    expression: sol.expr,
  };
}

function drawSixCards(largeCount: number, rng: Rng): number[] {
  const clampedLarge = Math.max(0, Math.min(4, Math.floor(largeCount)));
  const large = shuffle(COUNTDOWN_LARGE_CARDS, rng).slice(0, clampedLarge);
  const small = shuffle(COUNTDOWN_SMALL_CARDS, rng).slice(0, 6 - clampedLarge);
  return [...large, ...small];
}

function buildRandomTargetFromHand(cards: readonly number[], rng: Rng): number | null {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    let pool = [...cards];
    const targetOps = randInt(3, 5, rng);

    for (let step = 0; step < targetOps && pool.length >= 2; step += 1) {
      const i = randInt(0, pool.length - 1, rng);
      const a = pool[i];
      pool.splice(i, 1);
      const j = randInt(0, pool.length - 1, rng);
      const b = pool[j];
      pool.splice(j, 1);

      const hi = Math.max(a, b);
      const lo = Math.min(a, b);
      const validResults: number[] = [hi + lo];
      if (hi > lo) validResults.push(hi - lo);
      if (lo > 1 && Number.isSafeInteger(hi * lo) && hi * lo <= 100_000) {
        validResults.push(hi * lo);
      }
      if (lo > 1 && hi % lo === 0) validResults.push(hi / lo);

      const chosen = pick(validResults, rng);
      pool.push(chosen);
      if (
        chosen >= COUNTDOWN_MIN_TARGET &&
        chosen <= COUNTDOWN_MAX_TARGET &&
        step >= 1
      ) {
        return chosen;
      }
    }

    const hit = pool.find((v) => v >= COUNTDOWN_MIN_TARGET && v <= COUNTDOWN_MAX_TARGET);
    if (hit !== undefined) return hit;
  }
  return null;
}

/**
 * Generates a guaranteed-solvable Countdown round from the standard 24-card deck,
 * excluding weak hands like {1, 1, 2, 2, 3, 3}.
 */
export function generateCountdownRound(options: {
  readonly largeCount?: number;
  readonly rng?: Rng;
} = {}): CountdownRound {
  const rng = options.rng ?? Math.random;
  const largeCount =
    options.largeCount !== undefined ? Math.max(0, Math.min(4, options.largeCount)) : 2;

  for (let attempt = 0; attempt < 80; attempt += 1) {
    const cards = drawSixCards(largeCount, rng);
    if (isWeakCountdownDeck(cards)) continue;

    const candidateTarget = buildRandomTargetFromHand(cards, rng);
    if (candidateTarget === null) continue;

    const solution = solveCountdown(cards, candidateTarget);
    if (solution && verifyCountdownSolution(cards, candidateTarget, solution)) {
      return {
        cards,
        largeCount,
        target: candidateTarget,
        sampleSolution: solution,
      };
    }
  }

  // Deterministic verified fallback respecting requested largeCount
  const fallbackCards =
    largeCount === 0
      ? [10, 9, 8, 7, 6, 5]
      : largeCount === 1
      ? [75, 10, 8, 6, 4, 2]
      : largeCount === 2
      ? [100, 25, 9, 7, 4, 2]
      : largeCount === 3
      ? [100, 50, 25, 8, 5, 3]
      : [100, 75, 50, 25, 6, 4];
  const fallbackTarget =
    largeCount === 0
      ? 514
      : largeCount === 1
      ? 612
      : largeCount === 2
      ? 729
      : largeCount === 3
      ? 846
      : 950;
  const fallbackSol = solveCountdown(fallbackCards, fallbackTarget)!;
  return {
    cards: fallbackCards,
    largeCount,
    target: fallbackTarget,
    sampleSolution: fallbackSol,
  };
}

/* ============================================================
 * Interactive card workspace (tap card -> op -> card + Undo)
 * ============================================================ */

export interface CountdownCardNode {
  readonly id: number;
  readonly value: number;
  readonly isInitial: boolean;
  readonly cardsUsed: number;
  readonly peakIntermediate: number;
  readonly expr: string;
}

export interface CountdownWorkspaceSnapshot {
  readonly cards: readonly CountdownCardNode[];
  readonly steps: readonly CountdownStep[];
}

export interface CountdownWorkspace {
  readonly cards: readonly CountdownCardNode[];
  readonly steps: readonly CountdownStep[];
  readonly history: readonly CountdownWorkspaceSnapshot[];
  readonly nextId: number;
}

export function createCountdownWorkspace(initialValues: readonly number[]): CountdownWorkspace {
  const cards: CountdownCardNode[] = initialValues.map((value, idx) => ({
    id: idx + 1,
    value,
    isInitial: true,
    cardsUsed: 1,
    peakIntermediate: value,
    expr: String(value),
  }));
  return {
    cards,
    steps: [],
    history: [],
    nextId: cards.length + 1,
  };
}

export type WorkspaceOpResult =
  | {
      readonly ok: true;
      readonly workspace: CountdownWorkspace;
      readonly newCardId: number;
      readonly step: CountdownStep;
    }
  | { readonly ok: false; readonly reason: string };

export function applyCountdownWorkspaceOp(
  workspace: CountdownWorkspace,
  leftId: number,
  op: CountdownOp,
  rightId: number
): WorkspaceOpResult {
  if (leftId === rightId) {
    return { ok: false, reason: 'Chọn hai thẻ khác nhau.' };
  }
  const left = workspace.cards.find((c) => c.id === leftId);
  const right = workspace.cards.find((c) => c.id === rightId);
  if (!left || !right) {
    return { ok: false, reason: 'Thẻ không tồn tại.' };
  }

  const evalRes = evaluateCountdownPair(left.value, op, right.value);
  if (!evalRes.ok) {
    return evalRes;
  }

  const newCardId = workspace.nextId;
  const newNode: CountdownCardNode = {
    id: newCardId,
    value: evalRes.value,
    isInitial: false,
    cardsUsed: left.cardsUsed + right.cardsUsed,
    peakIntermediate: Math.max(left.peakIntermediate, right.peakIntermediate, evalRes.value),
    expr: `(${left.expr} ${COUNTDOWN_OP_SYMBOL[op]} ${right.expr})`,
  };
  const step: CountdownStep = {
    a: left.value,
    op,
    b: right.value,
    result: evalRes.value,
  };

  const remaining = workspace.cards.filter((c) => c.id !== leftId && c.id !== rightId);
  return {
    ok: true,
    newCardId,
    step,
    workspace: {
      cards: [...remaining, newNode],
      steps: [...workspace.steps, step],
      history: [...workspace.history, { cards: workspace.cards, steps: workspace.steps }],
      nextId: newCardId + 1,
    },
  };
}

export function undoCountdownWorkspace(workspace: CountdownWorkspace): CountdownWorkspace {
  if (workspace.history.length === 0) return workspace;
  const prev = workspace.history[workspace.history.length - 1];
  return {
    cards: prev.cards,
    steps: prev.steps,
    history: workspace.history.slice(0, -1),
    nextId: workspace.nextId,
  };
}

/* ============================================================
 * Scoring (+10 / +7 / +5) & Elegance Tie-break (U(P), L(P))
 * ============================================================ */

export type CountdownScoreTier = 'exact' | 'close' | 'near' | 'miss';

export interface CountdownScoreResult {
  readonly points: 10 | 7 | 5 | 0;
  readonly diff: number;
  readonly tier: CountdownScoreTier;
}

export function scoreCountdownSubmission(
  target: number,
  submittedValue: number
): CountdownScoreResult {
  const diff = Math.abs(submittedValue - target);
  if (diff === 0) return { points: 10, diff: 0, tier: 'exact' };
  if (diff <= 5) return { points: 7, diff, tier: 'close' };
  if (diff <= 10) return { points: 5, diff, tier: 'near' };
  return { points: 0, diff, tier: 'miss' };
}

export interface CountdownRoundResultEntry {
  readonly playerId: PlayerId;
  readonly points: number;
  readonly diff: number;
  readonly cardsUsed: number;
  readonly peakIntermediate: number;
}

/**
 * Resolves round winner between two players:
 * 1. Higher points (+10 > +7 > +5 > 0)
 * 2. Smaller distance |value - target|
 * 3. Elegance: fewer cards used U(P)
 * 4. Elegance: smaller peak intermediate L(P)
 */
export function compareCountdownRoundResults(
  a: CountdownRoundResultEntry,
  b: CountdownRoundResultEntry
): PlayerId | 'tie' {
  if (a.points !== b.points) return a.points > b.points ? a.playerId : b.playerId;
  if (a.diff !== b.diff) return a.diff < b.diff ? a.playerId : b.playerId;
  if (a.cardsUsed !== b.cardsUsed) return a.cardsUsed < b.cardsUsed ? a.playerId : b.playerId;
  if (a.peakIntermediate !== b.peakIntermediate) {
    return a.peakIntermediate < b.peakIntermediate ? a.playerId : b.playerId;
  }
  return 'tie';
}
