import { describe, expect, it } from 'vitest';
import {
  createBuzzerState,
  armBuzzerRound,
  openBuzzerRound,
  handlePointerDown,
  handlePointerUp,
  handlePointerCancel,
  handlePointerCancelAll,
  tickBuzzer,
  submitBuzzerAnswer,
  expireBuzzerAnswer,
  resolveTie,
  getEffectiveScoring,
  getEffectiveAnswerWindowMs,
  isPlayerLockedOut,
  type BuzzerConfig,
} from '../buzzerEngine';
import { ARENA_SCORING_RULES, DEFAULT_ARENA_HANDICAPS } from '../arenaTypes';

function makeConfig(overrides: Partial<BuzzerConfig> = {}): BuzzerConfig {
  return {
    players: ['p1', 'p2'],
    scoringRule: ARENA_SCORING_RULES.mcq,
    tieWindowMs: 5,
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

describe('buzzerEngine — timestamp ordering & simultaneous tie (≤ 5 ms)', () => {
  it('picks the earliest event.timeStamp even when events arrive out of order', () => {
    const config = makeConfig({ players: ['p1', 'p2', 'p3'] });
    let state = openBuzzerRound(createBuzzerState(config), 1000, config);

    // P2 arrives first in JS call order, but P1 has an earlier hardware event.timeStamp (Δ = 12 ms > 5 ms)
    const r1 = handlePointerDown(
      state,
      { playerId: 'p2', pointerId: 2, timeStamp: 1120, insideButton: true },
      config
    );
    expect(r1.outcome).toBe('buzzed');
    state = r1.state;

    const r2 = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 1, timeStamp: 1108, insideButton: true },
      config
    );
    expect(r2.outcome).toBe('buzzed');
    state = r2.state;

    // Advance past tie window (1108 + 5 = 1113)
    state = tickBuzzer(state, 1126, config);
    expect(state.phase).toBe('answering');
    expect(state.holder).toBe('p1');
    expect(state.tiedPlayers).toEqual([]);
  });

  it('declares simultaneous tie (CHẠM ĐỒNG THỜI) when timestamp difference is ≤ 5 ms', () => {
    const config = makeConfig({ players: ['p1', 'p2', 'p3'] });
    let state = openBuzzerRound(createBuzzerState(config), 1000, config);

    state = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 10, timeStamp: 1500.0, insideButton: true },
      config
    ).state;
    // Exact boundary: 5.0 ms difference
    state = handlePointerDown(
      state,
      { playerId: 'p2', pointerId: 11, timeStamp: 1505.0, insideButton: true },
      config
    ).state;
    // Outside boundary: 6.0 ms difference should NOT be included in tie
    state = handlePointerDown(
      state,
      { playerId: 'p3', pointerId: 12, timeStamp: 1506.0, insideButton: true },
      config
    ).state;

    state = tickBuzzer(state, 1511, config);
    expect(state.phase).toBe('tie');
    expect(state.holder).toBeNull();
    expect(state.tiedPlayers).toEqual(['p1', 'p2']);

    // Resolving tie reopens only for tied players or full reset
    const resolved = resolveTie(state, 'reopen_tied', 1600, config);
    expect(resolved.phase).toBe('open');
    expect(resolved.eligiblePlayers).toEqual(['p1', 'p2']);
  });

  it('does not declare a tie when difference is 5.1 ms', () => {
    const config = makeConfig({ players: ['p1', 'p2'] });
    let state = openBuzzerRound(createBuzzerState(config), 1000, config);

    state = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 1, timeStamp: 2000.0, insideButton: true },
      config
    ).state;
    state = handlePointerDown(
      state,
      { playerId: 'p2', pointerId: 2, timeStamp: 2005.1, insideButton: true },
      config
    ).state;

    state = tickBuzzer(state, 2006, config);
    expect(state.phase).toBe('answering');
    expect(state.holder).toBe('p1');
  });
});

describe('buzzerEngine — Resetting Lockout (500–800 ms)', () => {
  it('locks early tapper for 500–800 ms and resets/extends lockout on repeated mashing', () => {
    const config = makeConfig({ lockoutBaseMs: 550, lockoutStepMs: 125, lockoutMaxMs: 800 });
    // Armed until 1000 ms
    let state = armBuzzerRound(createBuzzerState(config), 1000);
    expect(state.phase).toBe('armed');

    // First early tap at 800 ms → locked until 800 + 550 = 1350 ms
    const first = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 1, timeStamp: 800, insideButton: true },
      config
    );
    expect(first.outcome).toBe('early_lockout');
    state = first.state;
    expect(state.lockoutUntil.p1).toBe(1350);
    expect(state.lockoutStrikes.p1).toBe(1);
    expect(isPlayerLockedOut(state, 'p1', 1000)).toBe(true);

    // Release finger and mash again while locked at 1100 ms → resets & extends to 1100 + 675 = 1775 ms
    state = handlePointerUp(state, 1);
    state = tickBuzzer(state, 1100, config);
    expect(state.phase).toBe('open'); // Round opened for P2, but P1 is still locked!

    const second = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 2, timeStamp: 1100, insideButton: true },
      config
    );
    expect(second.outcome).toBe('locked_out');
    state = second.state;
    expect(state.lockoutUntil.p1).toBe(1775);
    expect(state.lockoutStrikes.p1).toBe(2);

    // Third mash caps extension at 800 ms → 1200 + 800 = 2000 ms
    state = handlePointerUp(state, 2);
    const third = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 3, timeStamp: 1200, insideButton: true },
      config
    );
    expect(third.outcome).toBe('locked_out');
    expect(third.state.lockoutUntil.p1).toBe(2000);
    expect(third.state.lockoutStrikes.p1).toBe(3);

    // Fourth mash stays capped at 800 ms
    state = handlePointerUp(third.state, 3);
    const fourth = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 4, timeStamp: 1300, insideButton: true },
      config
    );
    expect(fourth.state.lockoutUntil.p1).toBe(2100);

    // P2 is NOT locked out and can buzz cleanly
    const p2Buzz = handlePointerDown(
      fourth.state,
      { playerId: 'p2', pointerId: 5, timeStamp: 1310, insideButton: true },
      config
    );
    expect(p2Buzz.outcome).toBe('buzzed');
  });

  it('clamps lockout durations strictly within 500–800 ms', () => {
    const config = makeConfig({ lockoutBaseMs: 200, lockoutStepMs: 500, lockoutMaxMs: 2000 });
    const state = armBuzzerRound(createBuzzerState(config), 1000);
    const first = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 1, timeStamp: 500, insideButton: true },
      config
    );
    expect(first.state.lockoutUntil.p1).toBe(1000); // clamped to 500 ms min

    const released = handlePointerUp(first.state, 1);
    const second = handlePointerDown(
      released,
      { playerId: 'p1', pointerId: 2, timeStamp: 600, insideButton: true },
      config
    );
    expect(second.state.lockoutUntil.p1).toBe(1400); // clamped to 800 ms max
  });
});

describe('buzzerEngine — Rebound & Negative EV scoring', () => {
  it('blocks wrong answerer, deducts negative EV, and reopens buzzer for other players', () => {
    const config = makeConfig({
      players: ['p1', 'p2', 'p3'],
      scoringRule: ARENA_SCORING_RULES.mcq, // +10 / -5
    });
    let state = openBuzzerRound(createBuzzerState(config), 1000, config);

    state = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 1, timeStamp: 1100, insideButton: true },
      config
    ).state;
    state = tickBuzzer(state, 1110, config);
    expect(state.phase).toBe('answering');
    expect(state.holder).toBe('p1');

    // P1 answers wrong → -5 and rebound opens for P2/P3
    state = submitBuzzerAnswer(state, 'p1', false, 1500, config);
    expect(state.scores.p1).toBe(-5);
    expect(state.phase).toBe('open');
    expect(state.holder).toBeNull();
    expect(state.reboundBlocked).toContain('p1');

    // P1 cannot buzz again on the same question
    const p1Retry = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 9, timeStamp: 1600, insideButton: true },
      config
    );
    expect(p1Retry.outcome).toBe('ignored_rebound_blocked');

    // P2 steals rebound and answers correctly → +10
    state = handlePointerDown(
      state,
      { playerId: 'p2', pointerId: 2, timeStamp: 1700, insideButton: true },
      config
    ).state;
    state = tickBuzzer(state, 1710, config);
    state = submitBuzzerAnswer(state, 'p2', true, 2100, config);
    expect(state.scores.p2).toBe(10);
    expect(state.phase).toBe('resolved');
    expect(state.winner).toBe('p2');
  });

  it('triggers rebound on answer timeout (3.5–5 s) and applies compare3/mod negative EV penalties', () => {
    const compareConfig = makeConfig({
      players: ['p1', 'p2'],
      scoringRule: ARENA_SCORING_RULES.compare3, // +10 / -6
      answerWindowMs: 3500,
    });
    let state = openBuzzerRound(createBuzzerState(compareConfig), 0, compareConfig);
    state = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 1, timeStamp: 100, insideButton: true },
      compareConfig
    ).state;
    state = tickBuzzer(state, 106, compareConfig);
    expect(state.answerDeadlineMs).toBe(3606);

    // Timeout before deadline does nothing
    const before = expireBuzzerAnswer(state, 3600, compareConfig);
    expect(before.phase).toBe('answering');

    // At/after deadline → -6 and rebound to P2
    state = expireBuzzerAnswer(state, 3606, compareConfig);
    expect(state.scores.p1).toBe(-6);
    expect(state.phase).toBe('open');
    expect(state.reboundBlocked).toEqual(['p1']);

    // Mod scoring check (+10 / -5)
    expect(ARENA_SCORING_RULES.mod).toEqual({ correct: 10, wrong: -5, timeout: -5 });

    // P2 also times out → all blocked → resolved with no winner
    state = handlePointerDown(
      state,
      { playerId: 'p2', pointerId: 2, timeStamp: 3800, insideButton: true },
      compareConfig
    ).state;
    state = tickBuzzer(state, 3810, compareConfig);
    state = expireBuzzerAnswer(state, 7310, compareConfig);
    expect(state.scores.p2).toBe(-6);
    expect(state.phase).toBe('resolved');
    expect(state.winner).toBeNull();
  });

  it('clamps answer window strictly within 3500–5000 ms (before transparent handicap)', () => {
    const low = makeConfig({ answerWindowMs: 1000 });
    expect(getEffectiveAnswerWindowMs(low, 'p1')).toBe(3500);

    const high = makeConfig({ answerWindowMs: 9000 });
    expect(getEffectiveAnswerWindowMs(high, 'p1')).toBe(5000);
  });
});

describe('buzzerEngine — pointerId filter, drag-in, dead zone & pointercancel', () => {
  it('allows only 1 active finger per player zone and ignores second pointerId', () => {
    const config = makeConfig({ players: ['p1', 'p2'] });
    let state = openBuzzerRound(createBuzzerState(config), 1000, config);

    const first = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 101, timeStamp: 1100, insideButton: true },
      config
    );
    expect(first.outcome).toBe('buzzed');
    state = first.state;
    expect(state.activePointers.p1).toBe(101);

    // Second finger on P1 zone must be ignored
    const second = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 102, timeStamp: 1101, insideButton: true },
      config
    );
    expect(second.outcome).toBe('ignored_second_finger');
    expect(second.state.activePointers.p1).toBe(101);
    expect(second.state.pendingBuzzes).toHaveLength(1);
  });

  it('ignores drag-in from outside button and swallows dead zone taps', () => {
    const config = makeConfig({ players: ['p1', 'p2'] });
    const state = openBuzzerRound(createBuzzerState(config), 1000, config);

    const dragIn = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 5, timeStamp: 1100, insideButton: false },
      config
    );
    expect(dragIn.outcome).toBe('ignored_drag_in');
    expect(dragIn.state.pendingBuzzes).toHaveLength(0);
    expect(dragIn.state.activePointers.p1).toBeNull();

    const deadZone = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 6, timeStamp: 1101, insideButton: true, isDeadZone: true },
      config
    );
    expect(deadZone.outcome).toBe('ignored_dead_zone');
    expect(deadZone.state.pendingBuzzes).toHaveLength(0);
  });

  it('resets active pointers cleanly on pointercancel and pointercancelAll', () => {
    const config = makeConfig({ players: ['p1', 'p2'] });
    let state = openBuzzerRound(createBuzzerState(config), 1000, config);

    state = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 7, timeStamp: 1100, insideButton: true },
      config
    ).state;
    state = handlePointerDown(
      state,
      { playerId: 'p2', pointerId: 8, timeStamp: 1102, insideButton: true },
      config
    ).state;

    // Cancel single pointer
    state = handlePointerCancel(state, 7);
    expect(state.activePointers.p1).toBeNull();
    expect(state.activePointers.p2).toBe(8);

    // Cancel all pointers (e.g. accidental system gesture / visibility loss)
    state = handlePointerCancelAll(state);
    expect(state.activePointers.p1).toBeNull();
    expect(state.activePointers.p2).toBeNull();
  });
});

describe('buzzerEngine — 5 transparent handicap switches (zero hidden balancing)', () => {
  it('applies each transparent handicap strictly when enabled for designated player', () => {
    const config = makeConfig({
      players: ['p1', 'p2'],
      scoringRule: ARENA_SCORING_RULES.mcq, // +10 / -5
      answerWindowMs: 4000,
      handicappedPlayers: ['p2'],
      handicaps: {
        headStart600ms: true,
        extraAnswerTime1500ms: true,
        halveWrongPenalty: true,
        bonusCorrect2: true,
        forgiveEarlyTap: true,
      },
    });

    // Scoring & answer window transparently reflect handicaps only for P2
    expect(getEffectiveScoring(config, 'p1')).toEqual({ correct: 10, wrong: -5, timeout: -5 });
    expect(getEffectiveScoring(config, 'p2')).toEqual({ correct: 12, wrong: -2, timeout: -2 });
    expect(getEffectiveAnswerWindowMs(config, 'p1')).toBe(4000);
    expect(getEffectiveAnswerWindowMs(config, 'p2')).toBe(5500);

    // Early tap forgiven for P2, penalized for P1
    let state = armBuzzerRound(createBuzzerState(config), 1000);
    const p2Early = handlePointerDown(
      state,
      { playerId: 'p2', pointerId: 2, timeStamp: 800, insideButton: true },
      config
    );
    expect(p2Early.outcome).toBe('ignored_forgiven_early');
    expect(p2Early.state.lockoutUntil.p2).toBe(0);

    const p1Early = handlePointerDown(
      handlePointerUp(p2Early.state, 2),
      { playerId: 'p1', pointerId: 1, timeStamp: 850, insideButton: true },
      config
    );
    expect(p1Early.outcome).toBe('early_lockout');
    expect(p1Early.state.lockoutUntil.p1).toBe(1400);

    // Head start 600ms: when open at 1000, P1 waits until 1600, P2 can buzz at 1100
    state = openBuzzerRound(createBuzzerState(config), 1000, config);
    const p1Wait = handlePointerDown(
      state,
      { playerId: 'p1', pointerId: 1, timeStamp: 1200, insideButton: true },
      config
    );
    expect(p1Wait.outcome).toBe('waiting_head_start');

    const p2Go = handlePointerDown(
      p1Wait.state,
      { playerId: 'p2', pointerId: 2, timeStamp: 1250, insideButton: true },
      config
    );
    expect(p2Go.outcome).toBe('buzzed');
    state = tickBuzzer(p2Go.state, 1260, config);
    expect(state.holder).toBe('p2');
    state = submitBuzzerAnswer(state, 'p2', true, 2000, config);
    expect(state.scores.p2).toBe(12);
  });
});
