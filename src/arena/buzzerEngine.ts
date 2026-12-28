import {
  ARENA_SCORING_RULES,
  DEFAULT_ARENA_HANDICAPS,
  PLAYER_IDS,
  type ArenaHandicaps,
  type ArenaScoringRule,
  type PlayerId,
} from './arenaTypes';

export type BuzzerPhase = 'idle' | 'armed' | 'open' | 'tie' | 'answering' | 'resolved';

export interface BuzzerConfig {
  readonly players: readonly PlayerId[];
  readonly scoringRule: ArenaScoringRule;
  readonly tieWindowMs: number;
  readonly lockoutBaseMs: number;
  readonly lockoutStepMs: number;
  readonly lockoutMaxMs: number;
  readonly answerWindowMs: number;
  readonly handicaps: ArenaHandicaps;
  readonly handicappedPlayers: readonly PlayerId[];
  readonly headStartMs: number;
  readonly extraAnswerTimeMs: number;
  readonly bonusCorrectPoints: number;
}

export const LOCKOUT_MIN_MS = 500;
export const LOCKOUT_MAX_LIMIT_MS = 800;
export const ANSWER_MIN_MS = 3500;
export const ANSWER_MAX_MS = 5000;
export const DEFAULT_TIE_WINDOW_MS = 5;

export function createDefaultBuzzerConfig(
  players: readonly PlayerId[],
  overrides: Partial<BuzzerConfig> = {}
): BuzzerConfig {
  return {
    players,
    scoringRule: ARENA_SCORING_RULES.mcq,
    tieWindowMs: DEFAULT_TIE_WINDOW_MS,
    lockoutBaseMs: 550,
    lockoutStepMs: 125,
    lockoutMaxMs: 800,
    answerWindowMs: 4000,
    handicaps: { ...DEFAULT_ARENA_HANDICAPS },
    handicappedPlayers: [],
    headStartMs: 600,
    extraAnswerTimeMs: 1500,
    bonusCorrectPoints: 2,
    ...overrides,
  };
}

export interface BuzzEntry {
  readonly playerId: PlayerId;
  readonly pointerId: number;
  readonly timeStamp: number;
}

export interface BuzzerState {
  readonly phase: BuzzerPhase;
  readonly openAtMs: number;
  readonly eligiblePlayers: readonly PlayerId[];
  readonly activePointers: Readonly<Record<PlayerId, number | null>>;
  readonly pendingBuzzes: readonly BuzzEntry[];
  readonly lockoutUntil: Readonly<Record<PlayerId, number>>;
  readonly lockoutStrikes: Readonly<Record<PlayerId, number>>;
  readonly reboundBlocked: readonly PlayerId[];
  readonly holder: PlayerId | null;
  readonly tiedPlayers: readonly PlayerId[];
  readonly answerDeadlineMs: number | null;
  readonly winner: PlayerId | null;
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly lastEventLabel: string | null;
}

export interface PointerDownInput {
  readonly playerId: PlayerId;
  readonly pointerId: number;
  readonly timeStamp: number;
  readonly insideButton: boolean;
  readonly isDeadZone?: boolean;
}

export type PointerDownOutcome =
  | 'buzzed'
  | 'early_lockout'
  | 'locked_out'
  | 'waiting_head_start'
  | 'ignored_dead_zone'
  | 'ignored_drag_in'
  | 'ignored_inactive_player'
  | 'ignored_second_finger'
  | 'ignored_rebound_blocked'
  | 'ignored_not_eligible'
  | 'ignored_forgiven_early'
  | 'ignored_phase';

export interface PointerDownResult {
  readonly state: BuzzerState;
  readonly outcome: PointerDownOutcome;
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function zeroPlayerNumbers(): Record<PlayerId, number> {
  return { p1: 0, p2: 0, p3: 0, p4: 0 };
}

function emptyPointers(): Record<PlayerId, number | null> {
  return { p1: null, p2: null, p3: null, p4: null };
}

export function isPlayerHandicapped(config: BuzzerConfig, playerId: PlayerId): boolean {
  return config.handicappedPlayers.includes(playerId);
}

/**
 * Returns transparent per-player scoring rule (negative EV + optional transparent handicap).
 */
export function getEffectiveScoring(config: BuzzerConfig, playerId: PlayerId): ArenaScoringRule {
  const handicapped = isPlayerHandicapped(config, playerId);
  const bonus = handicapped && config.handicaps.bonusCorrect2 ? config.bonusCorrectPoints : 0;
  const halve = handicapped && config.handicaps.halveWrongPenalty;

  const wrong = halve ? Math.ceil(config.scoringRule.wrong / 2) : config.scoringRule.wrong;
  const timeout = halve ? Math.ceil(config.scoringRule.timeout / 2) : config.scoringRule.timeout;

  return {
    correct: config.scoringRule.correct + bonus,
    wrong,
    timeout,
  };
}

/**
 * Clamps base answer window strictly to 3.5–5.0 s, then adds transparent handicap time if enabled.
 */
export function getEffectiveAnswerWindowMs(config: BuzzerConfig, playerId: PlayerId): number {
  const baseMs = clampNumber(config.answerWindowMs, ANSWER_MIN_MS, ANSWER_MAX_MS);
  if (isPlayerHandicapped(config, playerId) && config.handicaps.extraAnswerTime1500ms) {
    return baseMs + Math.max(0, config.extraAnswerTimeMs);
  }
  return baseMs;
}

function computeResettingLockoutMs(strikesAfterTap: number, config: BuzzerConfig): number {
  const base = clampNumber(config.lockoutBaseMs, LOCKOUT_MIN_MS, LOCKOUT_MAX_LIMIT_MS);
  const max = clampNumber(config.lockoutMaxMs, base, LOCKOUT_MAX_LIMIT_MS);
  const step = Math.max(0, Number.isFinite(config.lockoutStepMs) ? config.lockoutStepMs : 0);
  const raw = base + Math.max(0, strikesAfterTap - 1) * step;
  return clampNumber(raw, LOCKOUT_MIN_MS, max);
}

export function isPlayerLockedOut(state: BuzzerState, playerId: PlayerId, nowMs: number): boolean {
  return state.lockoutUntil[playerId] > nowMs;
}

export function createBuzzerState(config: BuzzerConfig): BuzzerState {
  return {
    phase: 'idle',
    openAtMs: 0,
    eligiblePlayers: [...config.players],
    activePointers: emptyPointers(),
    pendingBuzzes: [],
    lockoutUntil: zeroPlayerNumbers(),
    lockoutStrikes: zeroPlayerNumbers(),
    reboundBlocked: [],
    holder: null,
    tiedPlayers: [],
    answerDeadlineMs: null,
    winner: null,
    scores: zeroPlayerNumbers(),
    lastEventLabel: null,
  };
}

/**
 * Begins a round in the armed state (locked until openAtMs). Early taps trigger Resetting Lockout.
 */
export function armBuzzerRound(prev: BuzzerState, openAtMs: number, eligible?: readonly PlayerId[]): BuzzerState {
  return {
    ...prev,
    phase: 'armed',
    openAtMs,
    eligiblePlayers: eligible ? [...eligible] : prev.eligiblePlayers,
    activePointers: emptyPointers(),
    pendingBuzzes: [],
    lockoutUntil: zeroPlayerNumbers(),
    lockoutStrikes: zeroPlayerNumbers(),
    reboundBlocked: [],
    holder: null,
    tiedPlayers: [],
    answerDeadlineMs: null,
    winner: null,
    lastEventLabel: 'Sẵn sàng…',
  };
}

/**
 * Opens buzzer immediately at openAtMs (preserves accumulated scores).
 */
export function openBuzzerRound(
  prev: BuzzerState,
  openAtMs: number,
  config: BuzzerConfig,
  eligible?: readonly PlayerId[]
): BuzzerState {
  return {
    ...prev,
    phase: 'open',
    openAtMs,
    eligiblePlayers: eligible ? [...eligible] : [...config.players],
    activePointers: emptyPointers(),
    pendingBuzzes: [],
    lockoutUntil: zeroPlayerNumbers(),
    lockoutStrikes: zeroPlayerNumbers(),
    reboundBlocked: [],
    holder: null,
    tiedPlayers: [],
    answerDeadlineMs: null,
    winner: null,
    lastEventLabel: 'BẤM NGAY!',
  };
}

function getPlayerOpenTimeMs(state: BuzzerState, playerId: PlayerId, config: BuzzerConfig): number {
  if (
    config.handicaps.headStart600ms &&
    config.handicappedPlayers.length > 0 &&
    !isPlayerHandicapped(config, playerId)
  ) {
    return state.openAtMs + Math.max(0, config.headStartMs);
  }
  return state.openAtMs;
}

export function getBuzzWindowDeadlineMs(state: BuzzerState, config: BuzzerConfig): number | null {
  if (state.phase !== 'open' || state.pendingBuzzes.length === 0) return null;
  let earliest = state.pendingBuzzes[0].timeStamp;
  for (let i = 1; i < state.pendingBuzzes.length; i += 1) {
    if (state.pendingBuzzes[i].timeStamp < earliest) {
      earliest = state.pendingBuzzes[i].timeStamp;
    }
  }
  const tieWin = Math.max(0, Number.isFinite(config.tieWindowMs) ? config.tieWindowMs : DEFAULT_TIE_WINDOW_MS);
  return earliest + tieWin;
}

export function handlePointerDown(
  state: BuzzerState,
  input: PointerDownInput,
  config: BuzzerConfig
): PointerDownResult {
  if (input.isDeadZone) {
    return { state, outcome: 'ignored_dead_zone' };
  }
  if (!input.insideButton) {
    return { state, outcome: 'ignored_drag_in' };
  }
  if (!config.players.includes(input.playerId)) {
    return { state, outcome: 'ignored_inactive_player' };
  }

  // Strictly 1 active finger per player zone
  const existingPointer = state.activePointers[input.playerId];
  if (existingPointer !== null && existingPointer !== input.pointerId) {
    return { state, outcome: 'ignored_second_finger' };
  }

  // Claim pointer slot while inside a valid player button
  const claimedState: BuzzerState = {
    ...state,
    activePointers: {
      ...state.activePointers,
      [input.playerId]: input.pointerId,
    },
  };

  const ts = input.timeStamp;
  const isHandicapped = isPlayerHandicapped(config, input.playerId);

  // Advance armed -> open seamlessly if timestamp already passed openAtMs
  const effectivePhase: BuzzerPhase =
    claimedState.phase === 'armed' && ts >= claimedState.openAtMs ? 'open' : claimedState.phase;

  if (effectivePhase === 'armed') {
    if (isHandicapped && config.handicaps.forgiveEarlyTap) {
      return {
        state: {
          ...claimedState,
          lastEventLabel: `${input.playerId.toUpperCase()} chạm sớm (miễn khóa)`,
        },
        outcome: 'ignored_forgiven_early',
      };
    }
    const nextStrikes = claimedState.lockoutStrikes[input.playerId] + 1;
    const lockoutMs = computeResettingLockoutMs(nextStrikes, config);
    return {
      state: {
        ...claimedState,
        lockoutStrikes: { ...claimedState.lockoutStrikes, [input.playerId]: nextStrikes },
        lockoutUntil: { ...claimedState.lockoutUntil, [input.playerId]: ts + lockoutMs },
        lastEventLabel: `Chạm sớm! Khóa ${lockoutMs} ms`,
      },
      outcome: 'early_lockout',
    };
  }

  if (effectivePhase !== 'open') {
    return { state: claimedState, outcome: 'ignored_phase' };
  }

  // Sync phase if armed transitioned to open at this timestamp
  const openState: BuzzerState =
    claimedState.phase === 'open' ? claimedState : { ...claimedState, phase: 'open' };

  if (!openState.eligiblePlayers.includes(input.playerId)) {
    return { state: openState, outcome: 'ignored_not_eligible' };
  }
  if (openState.reboundBlocked.includes(input.playerId)) {
    return { state: openState, outcome: 'ignored_rebound_blocked' };
  }

  // Resetting Lockout: repeat tap while locked resets & extends lockout (500–800 ms)
  if (isPlayerLockedOut(openState, input.playerId, ts)) {
    const nextStrikes = openState.lockoutStrikes[input.playerId] + 1;
    const lockoutMs = computeResettingLockoutMs(nextStrikes, config);
    return {
      state: {
        ...openState,
        lockoutStrikes: { ...openState.lockoutStrikes, [input.playerId]: nextStrikes },
        lockoutUntil: { ...openState.lockoutUntil, [input.playerId]: ts + lockoutMs },
        lastEventLabel: `Đang khóa! Gia hạn ${lockoutMs} ms`,
      },
      outcome: 'locked_out',
    };
  }

  // Transparent head-start gate (no surprise penalty while waiting for headStartMs)
  const playerOpenMs = getPlayerOpenTimeMs(openState, input.playerId, config);
  if (ts < playerOpenMs) {
    return {
      state: {
        ...openState,
        lastEventLabel: `Chờ chấp ${Math.ceil(playerOpenMs - ts)} ms`,
      },
      outcome: 'waiting_head_start',
    };
  }

  // Prevent duplicate candidate entry from same player inside the same tie window
  if (openState.pendingBuzzes.some((b) => b.playerId === input.playerId)) {
    return { state: openState, outcome: 'buzzed' };
  }

  const nextBuzzes: BuzzEntry[] = [
    ...openState.pendingBuzzes,
    { playerId: input.playerId, pointerId: input.pointerId, timeStamp: ts },
  ].sort((a, b) => a.timeStamp - b.timeStamp);

  return {
    state: {
      ...openState,
      pendingBuzzes: nextBuzzes,
      lastEventLabel: `${input.playerId.toUpperCase()} đã bấm!`,
    },
    outcome: 'buzzed',
  };
}

export function handlePointerUp(state: BuzzerState, pointerId: number): BuzzerState {
  return clearPointerId(state, pointerId);
}

export function handlePointerCancel(state: BuzzerState, pointerId: number): BuzzerState {
  return clearPointerId(state, pointerId);
}

function clearPointerId(state: BuzzerState, pointerId: number): BuzzerState {
  let changed = false;
  const next: Record<PlayerId, number | null> = { ...state.activePointers };
  for (const id of PLAYER_IDS) {
    if (next[id] === pointerId) {
      next[id] = null;
      changed = true;
    }
  }
  return changed ? { ...state, activePointers: next } : state;
}

export function handlePointerCancelAll(state: BuzzerState): BuzzerState {
  return {
    ...state,
    activePointers: emptyPointers(),
  };
}

/**
 * Advances armed → open and resolves pending buzzes strictly by event.timeStamp + tieWindowMs.
 */
export function tickBuzzer(state: BuzzerState, nowMs: number, config: BuzzerConfig): BuzzerState {
  if (state.phase === 'armed' && nowMs >= state.openAtMs) {
    return {
      ...state,
      phase: 'open',
      lastEventLabel: 'BẤM NGAY!',
    };
  }

  if (state.phase === 'open' && state.pendingBuzzes.length > 0) {
    const deadline = getBuzzWindowDeadlineMs(state, config);
    if (deadline !== null && nowMs >= deadline) {
      const sorted = [...state.pendingBuzzes].sort((a, b) => a.timeStamp - b.timeStamp);
      const earliestTs = sorted[0].timeStamp;
      const tieWin = Math.max(0, Number.isFinite(config.tieWindowMs) ? config.tieWindowMs : DEFAULT_TIE_WINDOW_MS);
      const contenders = sorted.filter((b) => b.timeStamp - earliestTs <= tieWin);

      if (contenders.length >= 2) {
        return {
          ...state,
          phase: 'tie',
          holder: null,
          tiedPlayers: contenders.map((c) => c.playerId),
          pendingBuzzes: [],
          lastEventLabel: 'CHẠM ĐỒNG THỜI!',
        };
      }

      const winnerId = contenders[0].playerId;
      const answerMs = getEffectiveAnswerWindowMs(config, winnerId);
      return {
        ...state,
        phase: 'answering',
        holder: winnerId,
        tiedPlayers: [],
        pendingBuzzes: [],
        answerDeadlineMs: nowMs + answerMs,
        lastEventLabel: `${winnerId.toUpperCase()} giành quyền!`,
      };
    }
  }

  return state;
}

export function resolveTie(
  state: BuzzerState,
  action: 'reopen_tied' | 'reopen_all',
  nowMs: number,
  config: BuzzerConfig
): BuzzerState {
  if (state.phase !== 'tie') return state;
  const nextEligible = action === 'reopen_tied' ? [...state.tiedPlayers] : [...config.players];
  return {
    ...state,
    phase: 'open',
    openAtMs: nowMs,
    eligiblePlayers: nextEligible,
    activePointers: emptyPointers(),
    pendingBuzzes: [],
    tiedPlayers: [],
    holder: null,
    answerDeadlineMs: null,
    lastEventLabel: action === 'reopen_tied' ? 'Bấm lại nhóm hòa!' : 'Mở lại cho tất cả!',
  };
}

function applyWrongOrTimeout(
  state: BuzzerState,
  playerId: PlayerId,
  penalty: number,
  nowMs: number,
  reasonLabel: string
): BuzzerState {
  const nextScores = {
    ...state.scores,
    [playerId]: state.scores[playerId] + penalty,
  };
  const nextBlocked = state.reboundBlocked.includes(playerId)
    ? state.reboundBlocked
    : [...state.reboundBlocked, playerId];

  const remaining = state.eligiblePlayers.filter((id) => !nextBlocked.includes(id));
  if (remaining.length > 0) {
    return {
      ...state,
      phase: 'open',
      openAtMs: nowMs,
      activePointers: emptyPointers(),
      holder: null,
      pendingBuzzes: [],
      tiedPlayers: [],
      answerDeadlineMs: null,
      reboundBlocked: nextBlocked,
      scores: nextScores,
      lastEventLabel: `${reasonLabel} (${penalty}) · Quyền bấm mở lại!`,
    };
  }

  return {
    ...state,
    phase: 'resolved',
    activePointers: emptyPointers(),
    holder: null,
    pendingBuzzes: [],
    tiedPlayers: [],
    answerDeadlineMs: null,
    reboundBlocked: nextBlocked,
    winner: null,
    scores: nextScores,
    lastEventLabel: `${reasonLabel} (${penalty}) · Hết lượt câu này`,
  };
}

export function submitBuzzerAnswer(
  state: BuzzerState,
  playerId: PlayerId,
  isCorrect: boolean,
  nowMs: number,
  config: BuzzerConfig
): BuzzerState {
  if (state.phase !== 'answering' || state.holder !== playerId) return state;

  const scoring = getEffectiveScoring(config, playerId);
  if (isCorrect) {
    return {
      ...state,
      phase: 'resolved',
      holder: null,
      pendingBuzzes: [],
      answerDeadlineMs: null,
      winner: playerId,
      scores: {
        ...state.scores,
        [playerId]: state.scores[playerId] + scoring.correct,
      },
      lastEventLabel: `${playerId.toUpperCase()} đúng! +${scoring.correct}`,
    };
  }

  return applyWrongOrTimeout(state, playerId, scoring.wrong, nowMs, `${playerId.toUpperCase()} sai`);
}

export function expireBuzzerAnswer(
  state: BuzzerState,
  nowMs: number,
  config: BuzzerConfig
): BuzzerState {
  if (state.phase !== 'answering' || state.holder === null || state.answerDeadlineMs === null) {
    return state;
  }
  if (nowMs < state.answerDeadlineMs) return state;

  const holderId = state.holder;
  const scoring = getEffectiveScoring(config, holderId);
  return applyWrongOrTimeout(
    state,
    holderId,
    scoring.timeout,
    nowMs,
    `${holderId.toUpperCase()} hết giờ`
  );
}
