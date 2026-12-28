import { useEffect, useMemo, useState } from 'react';
import { ArenaLayout, DisambiguatedText, PlayerTokenBadge } from '../ArenaLayout';
import { OKABE_ITO_PLAYERS, type PlayerId } from '../arenaTypes';
import type { ArenaGameRuntimeProps } from '../gameRegistry';
import {
  COUNTDOWN_DEFAULT_DURATION_SEC,
  COUNTDOWN_HANDICAP_BONUS_SEC,
  COUNTDOWN_OP_SYMBOL,
  applyCountdownWorkspaceOp,
  clampCountdownDurationSec,
  compareCountdownRoundResults,
  createCountdownWorkspace,
  generateCountdownRound,
  getCountdownDurationSec,
  scoreCountdownSubmission,
  undoCountdownWorkspace,
  type CountdownOp,
  type CountdownRound,
  type CountdownWorkspace,
} from './countdownTug';

const DURATION_CHOICES = [30, 35, 40, 45] as const;
const ROPE_WIN_THRESHOLD = 2;
const OPS: readonly CountdownOp[] = ['+', '-', '*', '/'];

interface PlayerWorkspaceState {
  readonly workspace: CountdownWorkspace;
  readonly firstCardId: number | null;
  readonly selectedOp: CountdownOp | null;
  readonly previewCardId: number | null;
  readonly message: string | null;
  readonly submitted: boolean;
  readonly submittedCardId: number | null;
  readonly autoSubmitted: boolean;
}

function createInitialPlayerState(cards: readonly number[]): PlayerWorkspaceState {
  const workspace = createCountdownWorkspace(cards);
  return {
    workspace,
    firstCardId: null,
    selectedOp: null,
    previewCardId: workspace.cards[0]?.id ?? null,
    message: null,
    submitted: false,
    submittedCardId: null,
    autoSubmitted: false,
  };
}

function findClosestCardId(workspace: CountdownWorkspace, target: number): number | null {
  if (workspace.cards.length === 0) return null;
  let best = workspace.cards[0];
  let bestDiff = Math.abs(best.value - target);
  for (let i = 1; i < workspace.cards.length; i += 1) {
    const c = workspace.cards[i];
    const d = Math.abs(c.value - target);
    if (
      d < bestDiff ||
      (d === bestDiff && c.cardsUsed < best.cardsUsed) ||
      (d === bestDiff && c.cardsUsed === best.cardsUsed && c.peakIntermediate < best.peakIntermediate)
    ) {
      best = c;
      bestDiff = d;
    }
  }
  return best.id;
}

export function CountdownTugGame({
  players,
  handicappedPlayers,
  onExit,
  onFinish,
}: ArenaGameRuntimeProps) {
  const pBottom: PlayerId = players[0] ?? 'p1';
  const pTop: PlayerId = players[1] ?? 'p2';
  const pair = useMemo<readonly [PlayerId, PlayerId]>(() => [pBottom, pTop], [pBottom, pTop]);

  const [baseDurationSec, setBaseDurationSec] = useState<number>(COUNTDOWN_DEFAULT_DURATION_SEC);
  const [largeCount, setLargeCount] = useState<number>(2);
  const [roundIndex, setRoundIndex] = useState<number>(0);
  const [round, setRound] = useState<CountdownRound>(() => generateCountdownRound({ largeCount: 2 }));
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  // ropePos: negative pulls toward pTop (P2), positive pulls toward pBottom (P1)
  const [ropePos, setRopePos] = useState<number>(0);
  const [scores, setScores] = useState<Record<PlayerId, number>>({ p1: 0, p2: 0, p3: 0, p4: 0 });
  const [phase, setPhase] = useState<'playing' | 'round-over' | 'match-over'>('playing');
  const [roundWinner, setRoundWinner] = useState<PlayerId | 'tie' | null>(null);
  const [roundSummary, setRoundSummary] = useState<string | null>(null);

  const [playerStates, setPlayerStates] = useState<Record<PlayerId, PlayerWorkspaceState>>(() => ({
    p1: createInitialPlayerState(round.cards),
    p2: createInitialPlayerState(round.cards),
    p3: createInitialPlayerState(round.cards),
    p4: createInitialPlayerState(round.cards),
  }));

  const getPlayerLimit = (pid: PlayerId) =>
    getCountdownDurationSec(baseDurationSec, handicappedPlayers.includes(pid));

  const finalizeRound = (latestStates: Record<PlayerId, PlayerWorkspaceState>) => {
    const evalPlayer = (pid: PlayerId) => {
      const ps = latestStates[pid];
      const chosenId =
        ps.submittedCardId ?? ps.previewCardId ?? findClosestCardId(ps.workspace, round.target);
      const node = ps.workspace.cards.find((c) => c.id === chosenId) ?? ps.workspace.cards[0];
      const sc = node
        ? scoreCountdownSubmission(round.target, node.value)
        : { points: 0 as const, diff: round.target, tier: 'miss' as const };
      return {
        playerId: pid,
        value: node?.value ?? 0,
        cardsUsed: node?.cardsUsed ?? 6,
        peakIntermediate: node?.peakIntermediate ?? 0,
        ...sc,
      };
    };

    const resA = evalPlayer(pBottom);
    const resB = evalPlayer(pTop);
    const winner = compareCountdownRoundResults(resA, resB);

    const nextScores = {
      ...scores,
      [pBottom]: scores[pBottom] + resA.points,
      [pTop]: scores[pTop] + resB.points,
    };
    const nextRope =
      winner === pBottom
        ? Math.min(ROPE_WIN_THRESHOLD, ropePos + 1)
        : winner === pTop
        ? Math.max(-ROPE_WIN_THRESHOLD, ropePos - 1)
        : ropePos;

    setScores(nextScores);
    setRopePos(nextRope);
    setRoundWinner(winner);

    const tieReason =
      resA.points === resB.points && resA.diff === resB.diff && winner !== 'tie'
        ? resA.cardsUsed !== resB.cardsUsed
          ? ` (thanh thoát hơn: U=${winner === pBottom ? resA.cardsUsed : resB.cardsUsed})`
          : ` (đỉnh nhỏ hơn: L=${winner === pBottom ? resA.peakIntermediate : resB.peakIntermediate})`
        : '';

    setRoundSummary(
      winner === 'tie'
        ? `Hòa vòng! ${pBottom.toUpperCase()}:${resA.value} (+${resA.points}) · ${pTop.toUpperCase()}:${resB.value} (+${resB.points})`
        : `${winner.toUpperCase()} kéo dây${tieReason}! ${pBottom.toUpperCase()}:+${resA.points} · ${pTop.toUpperCase()}:+${resB.points}`
    );

    const isMatchOver = Math.abs(nextRope) >= ROPE_WIN_THRESHOLD || roundIndex + 1 >= 5;
    setPhase(isMatchOver ? 'match-over' : 'round-over');
    if (isMatchOver) {
      onFinish?.(nextScores);
    }
  };

  // Pure 1s ticker while playing
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setTimeout(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearTimeout(id);
  }, [phase, elapsedSec]);

  // Handle per-player timeout auto-submission (+5s handicap respected transparently)
  useEffect(() => {
    if (phase !== 'playing') return;
    let changed = false;
    let nextStates = playerStates;

    for (const pid of pair) {
      const limit = getPlayerLimit(pid);
      if (elapsedSec >= limit && !nextStates[pid].submitted) {
        const closestId = findClosestCardId(nextStates[pid].workspace, round.target);
        if (!changed) {
          nextStates = { ...nextStates };
          changed = true;
        }
        nextStates[pid] = {
          ...nextStates[pid],
          submitted: true,
          submittedCardId: closestId,
          previewCardId: closestId,
          autoSubmitted: true,
          message: 'Hết giờ — tự chốt thẻ gần nhất',
        };
      }
    }

    if (changed) {
      setPlayerStates(nextStates);
      if (nextStates[pBottom].submitted && nextStates[pTop].submitted) {
        finalizeRound(nextStates);
      }
    }
  }, [phase, elapsedSec, pair, pBottom, pTop, round.target]);

  const updatePlayer = (pid: PlayerId, updater: (prev: PlayerWorkspaceState) => PlayerWorkspaceState) => {
    setPlayerStates((prev) => ({ ...prev, [pid]: updater(prev[pid]) }));
  };

  const handleCardTap = (pid: PlayerId, cardId: number) => {
    if (phase !== 'playing') return;
    const ps = playerStates[pid];
    if (ps.submitted) return;

    // First tap or replacing first operand when no op selected
    if (ps.firstCardId === null || ps.selectedOp === null) {
      updatePlayer(pid, (prev) => ({
        ...prev,
        firstCardId: prev.firstCardId === cardId ? null : cardId,
        previewCardId: cardId,
        message: null,
      }));
      return;
    }

    // Tapping same card cancels selection
    if (ps.firstCardId === cardId) {
      updatePlayer(pid, (prev) => ({
        ...prev,
        firstCardId: null,
        selectedOp: null,
        message: null,
      }));
      return;
    }

    // Complete binary operation: card -> op -> card
    const res = applyCountdownWorkspaceOp(ps.workspace, ps.firstCardId, ps.selectedOp, cardId);
    if (!res.ok) {
      updatePlayer(pid, (prev) => ({
        ...prev,
        message: res.reason,
        selectedOp: null,
      }));
      return;
    }

    updatePlayer(pid, () => ({
      workspace: res.workspace,
      firstCardId: res.newCardId,
      selectedOp: null,
      previewCardId: res.newCardId,
      message: `${res.step.a} ${COUNTDOWN_OP_SYMBOL[res.step.op]} ${res.step.b} = ${res.step.result}`,
      submitted: false,
      submittedCardId: null,
      autoSubmitted: false,
    }));
  };

  const handleOpTap = (pid: PlayerId, op: CountdownOp) => {
    if (phase !== 'playing') return;
    const ps = playerStates[pid];
    if (ps.submitted) return;
    if (ps.firstCardId === null) {
      updatePlayer(pid, (prev) => ({ ...prev, message: 'Chạm 1 thẻ trước rồi chọn phép toán.' }));
      return;
    }
    updatePlayer(pid, (prev) => ({ ...prev, selectedOp: op, message: null }));
  };

  const handleUndo = (pid: PlayerId) => {
    if (phase !== 'playing') return;
    updatePlayer(pid, (prev) => {
      if (prev.submitted) return prev;
      const nextWs = undoCountdownWorkspace(prev.workspace);
      return {
        ...prev,
        workspace: nextWs,
        firstCardId: null,
        selectedOp: null,
        previewCardId: findClosestCardId(nextWs, round.target),
        message: 'Đã hoàn tác 1 bước.',
      };
    });
  };

  const handleResetWorkspace = (pid: PlayerId) => {
    if (phase !== 'playing') return;
    updatePlayer(pid, (prev) =>
      prev.submitted ? prev : createInitialPlayerState(round.cards)
    );
  };

  const handleSubmit = (pid: PlayerId) => {
    if (phase !== 'playing') return;
    const ps = playerStates[pid];
    if (ps.submitted) return;
    const chosenId = ps.previewCardId ?? findClosestCardId(ps.workspace, round.target);
    const updated: Record<PlayerId, PlayerWorkspaceState> = {
      ...playerStates,
      [pid]: {
        ...ps,
        submitted: true,
        submittedCardId: chosenId,
        previewCardId: chosenId,
        message: 'Đã chốt!',
      },
    };
    setPlayerStates(updated);
    if (updated[pBottom].submitted && updated[pTop].submitted) {
      finalizeRound(updated);
    }
  };

  const startFreshRound = (nextIdx: number, nextLarge: number, resetMatch: boolean) => {
    const newRound = generateCountdownRound({ largeCount: nextLarge });
    setRoundIndex(nextIdx);
    setRound(newRound);
    setElapsedSec(0);
    setPhase('playing');
    setRoundWinner(null);
    setRoundSummary(null);
    if (resetMatch) {
      setRopePos(0);
      setScores({ p1: 0, p2: 0, p3: 0, p4: 0 });
    }
    setPlayerStates({
      p1: createInitialPlayerState(newRound.cards),
      p2: createInitialPlayerState(newRound.cards),
      p3: createInitialPlayerState(newRound.cards),
      p4: createInitialPlayerState(newRound.cards),
    });
  };

  const renderPlayerZone = (playerId: PlayerId) => {
    const token = OKABE_ITO_PLAYERS[playerId];
    const ps = playerStates[playerId];
    const hasHandicap = handicappedPlayers.includes(playerId);
    const limitSec = getPlayerLimit(playerId);
    const remainingSec = Math.max(0, limitSec - elapsedSec);
    const previewNode =
      ps.workspace.cards.find((c) => c.id === ps.previewCardId) ?? ps.workspace.cards[0];
    const previewScore = previewNode
      ? scoreCountdownSubmission(round.target, previewNode.value)
      : { points: 0, diff: round.target, tier: 'miss' as const };

    return (
      <div
        className="flex h-full flex-col justify-between gap-2 rounded-2xl border p-2.5"
        style={{
          borderColor: ps.submitted ? token.bgHex : 'rgba(255,255,255,0.12)',
          backgroundColor: ps.submitted ? '#0E192D' : '#09101D',
        }}
      >
        {/* Top bar: Player token + timer + preview distance */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <PlayerTokenBadge
              playerId={playerId}
              score={scores[playerId]}
              handicapped={hasHandicap}
              compact
            />
            {hasHandicap && (
              <span className="rounded bg-[#0F172A] px-1.5 py-0.5 text-[9px] font-black text-[#38BDF8]">
                +{COUNTDOWN_HANDICAP_BONUS_SEC}s
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs font-black tabular-nums">
            <span
              className="rounded-md px-2 py-0.5"
              style={{
                backgroundColor:
                  previewScore.diff === 0
                    ? 'rgba(16,185,129,0.22)'
                    : previewScore.diff <= 10
                    ? 'rgba(251,191,36,0.18)'
                    : 'rgba(100,116,139,0.2)',
                color:
                  previewScore.diff === 0
                    ? '#34D399'
                    : previewScore.diff <= 10
                    ? '#FBBF24'
                    : '#CBD5E1',
              }}
            >
              Δ={previewScore.diff} · U={previewNode?.cardsUsed ?? 0}
            </span>
            <span
              className="rounded-md px-2 py-0.5"
              style={{
                backgroundColor: remainingSec <= 10 ? 'rgba(239,68,68,0.25)' : '#0F172A',
                color: remainingSec <= 10 ? '#FCA5A5' : '#F8FAFC',
              }}
            >
              {remainingSec}s
            </span>
          </div>
        </div>

        {/* Interactive card pool */}
        <div className="grid grid-cols-3 gap-1.5">
          {ps.workspace.cards.map((card) => {
            const isFirst = ps.firstCardId === card.id;
            const isPreview = ps.previewCardId === card.id;
            return (
              <button
                key={card.id}
                type="button"
                disabled={ps.submitted || phase !== 'playing'}
                onClick={() => handleCardTap(playerId, card.id)}
                className="mr-surface-key flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-1.5 py-1 transition active:scale-[0.97] disabled:opacity-55"
                style={{
                  borderColor: isFirst
                    ? token.bgHex
                    : isPreview
                    ? 'rgba(255,255,255,0.45)'
                    : 'rgba(255,255,255,0.12)',
                  backgroundColor: isFirst
                    ? token.bgHex
                    : card.isInitial
                    ? card.value >= 25
                      ? '#17253D'
                      : '#0F172A'
                    : '#132B2E',
                  color: isFirst ? token.textHex : '#F8FAFC',
                  touchAction: 'manipulation',
                }}
              >
                <span className="text-base font-black leading-none">
                  <DisambiguatedText text={String(card.value)} />
                </span>
                {!card.isInitial && (
                  <span className="mt-0.5 text-[8px] font-bold opacity-75 tabular-nums">
                    U={card.cardsUsed}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Inline feedback / selected equation */}
        <div className="flex min-h-[18px] items-center justify-between px-0.5 text-[10px] font-bold text-[#94A3B8]">
          <span className="truncate">
            {ps.message ??
              (ps.firstCardId !== null && ps.selectedOp
                ? `Chọn thẻ thứ 2 cho phép ${COUNTDOWN_OP_SYMBOL[ps.selectedOp]}`
                : 'Chạm: thẻ → phép toán → thẻ')}
          </span>
          {previewNode && (
            <span className="shrink-0 tabular-nums text-[#CBD5E1]">
              L={previewNode.peakIntermediate.toLocaleString('en-US')}
            </span>
          )}
        </div>

        {/* Operator row + Undo / Reset / Submit */}
        <div className="flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-4 gap-1">
            {OPS.map((op) => {
              const active = ps.selectedOp === op;
              return (
                <button
                  key={op}
                  type="button"
                  disabled={ps.submitted || phase !== 'playing'}
                  onClick={() => handleOpTap(playerId, op)}
                  className="mr-surface-key flex min-h-[48px] items-center justify-center rounded-xl border text-lg font-black transition active:scale-[0.97] disabled:opacity-45"
                  style={{
                    borderColor: active ? token.bgHex : 'rgba(255,255,255,0.16)',
                    backgroundColor: active ? token.bgHex : '#0F172A',
                    color: active ? token.textHex : '#F8FAFC',
                    touchAction: 'manipulation',
                  }}
                >
                  {COUNTDOWN_OP_SYMBOL[op]}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={ps.submitted || phase !== 'playing' || ps.workspace.history.length === 0}
            onClick={() => handleUndo(playerId)}
            className="flex min-h-[48px] items-center justify-center rounded-xl border border-white/15 bg-[#111C30] px-2.5 text-[10px] font-black uppercase text-[#CBD5E1] disabled:opacity-35"
            style={{ touchAction: 'manipulation' }}
          >
            Hoàn tác
          </button>
          <button
            type="button"
            disabled={ps.submitted || phase !== 'playing'}
            onClick={() => handleResetWorkspace(playerId)}
            className="flex min-h-[48px] items-center justify-center rounded-xl border border-white/15 bg-[#111C30] px-2 text-[10px] font-black uppercase text-[#94A3B8] disabled:opacity-35"
            style={{ touchAction: 'manipulation' }}
          >
            Đặt lại
          </button>
          <button
            type="button"
            disabled={ps.submitted || phase !== 'playing'}
            onClick={() => handleSubmit(playerId)}
            className="flex min-h-[48px] items-center justify-center rounded-xl px-3 text-xs font-black uppercase tracking-wide disabled:opacity-50"
            style={{
              backgroundColor: token.bgHex,
              color: token.textHex,
              touchAction: 'manipulation',
            }}
          >
            {ps.submitted ? '✓' : 'CHỐT'}
          </button>
        </div>
      </div>
    );
  };

  // Tug-of-war knot offset in px mapped from [-2..+2]
  const knotPercent = ((ropePos + ROPE_WIN_THRESHOLD) / (ROPE_WIN_THRESHOLD * 2)) * 100;

  const renderCenterControls = () => (
    <div className="flex w-full flex-col items-center gap-1">
      {/* Tug-of-war rope bar (pure CSS/SVG without duplicate IDs) */}
      <div className="flex w-full items-center gap-2 px-1">
        <span
          className="rounded px-1.5 py-0.5 text-[9px] font-black uppercase"
          style={{
            backgroundColor: OKABE_ITO_PLAYERS[pTop].bgHex,
            color: OKABE_ITO_PLAYERS[pTop].textHex,
          }}
        >
          {OKABE_ITO_PLAYERS[pTop].symbol} {pTop.toUpperCase()}
        </span>

        <div className="relative h-5 flex-1 overflow-hidden rounded-full border border-white/15 bg-[#0B1220]">
          {/* Dashed rope */}
          <svg viewBox="0 0 200 20" className="h-full w-full" preserveAspectRatio="none">
            <line
              x1="4"
              y1="10"
              x2="196"
              y2="10"
              stroke="#94A3B8"
              strokeWidth="3"
              strokeDasharray="6 4"
            />
            <line x1="100" y1="2" x2="100" y2="18" stroke="#475569" strokeWidth="1.5" />
          </svg>
          {/* Animated knot */}
          <div
            className="absolute top-1/2 h-4 w-4 rounded-full border-2 border-white shadow-md transition-transform duration-300"
            style={{
              left: `${knotPercent}%`,
              transform: 'translate3d(-50%, -50%, 0)',
              backgroundColor:
                ropePos < 0
                  ? OKABE_ITO_PLAYERS[pTop].bgHex
                  : ropePos > 0
                  ? OKABE_ITO_PLAYERS[pBottom].bgHex
                  : '#FBBF24',
            }}
          />
        </div>

        <span
          className="rounded px-1.5 py-0.5 text-[9px] font-black uppercase"
          style={{
            backgroundColor: OKABE_ITO_PLAYERS[pBottom].bgHex,
            color: OKABE_ITO_PLAYERS[pBottom].textHex,
          }}
        >
          {pBottom.toUpperCase()} {OKABE_ITO_PLAYERS[pBottom].symbol}
        </span>
      </div>

      {/* Controls row */}
      <div className="flex w-full flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={onExit}
          className="rounded-lg border border-white/15 bg-[#0F172A] px-2 py-0.5 text-[10px] font-bold uppercase text-[#CBD5E1]"
          style={{ touchAction: 'manipulation' }}
        >
          Thoát
        </button>

        <span className="rounded-lg bg-[#0F172A] px-2 py-0.5 text-[10px] font-black text-[#FBBF24] tabular-nums">
          Mục tiêu: <DisambiguatedText text={String(round.target)} />
        </span>

        <div className="flex items-center gap-0.5 rounded-lg border border-white/15 bg-[#0F172A] p-0.5">
          {DURATION_CHOICES.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setBaseDurationSec(clampCountdownDurationSec(sec))}
              className="rounded px-1.5 py-0.5 text-[9px] font-black tabular-nums"
              style={{
                backgroundColor: baseDurationSec === sec ? '#FBBF24' : 'transparent',
                color: baseDurationSec === sec ? '#050911' : '#94A3B8',
                touchAction: 'manipulation',
              }}
            >
              {sec}s
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            const nextLarge = (largeCount + 1) % 5;
            setLargeCount(nextLarge);
            startFreshRound(roundIndex, nextLarge, false);
          }}
          className="rounded-lg border border-white/15 bg-[#131F35] px-2 py-0.5 text-[10px] font-bold text-[#7DD3FC]"
          style={{ touchAction: 'manipulation' }}
        >
          {largeCount} lớn
        </button>
      </div>

      {/* Round over / Match over banner */}
      {phase !== 'playing' && (
        <div className="flex w-full flex-col items-center gap-1 rounded-xl border border-amber-400/40 bg-[#0F172A]/95 px-2 py-1 text-center">
          <p className="text-[11px] font-black text-[#FBBF24]">
            {phase === 'match-over'
              ? `Hết trận! ${
                  ropePos > 0
                    ? `${pBottom.toUpperCase()} thắng kéo co!`
                    : ropePos < 0
                    ? `${pTop.toUpperCase()} thắng kéo co!`
                    : 'Hòa kéo co!'
                }`
              : roundSummary}
          </p>
          <p className="text-[9px] font-bold text-[#94A3B8] tabular-nums">
            Nghiệm mẫu: {round.sampleSolution.expression} = {round.target} (U=
            {round.sampleSolution.cardsUsed}, L={round.sampleSolution.peakIntermediate})
          </p>
          <div className="flex items-center gap-2">
            {phase === 'round-over' ? (
              <button
                type="button"
                onClick={() => startFreshRound(roundIndex + 1, largeCount, false)}
                className="rounded-lg bg-[#E69F00] px-3 py-1 text-[10px] font-black text-black"
                style={{ touchAction: 'manipulation' }}
              >
                Ván {roundIndex + 2}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startFreshRound(0, largeCount, true)}
                className="rounded-lg bg-[#009E73] px-3 py-1 text-[10px] font-black text-black"
                style={{ touchAction: 'manipulation' }}
              >
                Chơi lại
              </button>
            )}
            <span className="text-[9px] font-bold text-[#CBD5E1]">
              {roundWinner === 'tie' ? 'Hòa lực' : roundWinner ? `Kéo về ${roundWinner.toUpperCase()}` : ''}
            </span>
          </div>
        </div>
      )}
    </div>
  );

  const renderTargetPrompt = () => (
    <div className="flex items-center justify-center gap-2">
      <span className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8]">
        Ván {roundIndex + 1} · Mục tiêu
      </span>
      <span className="text-2xl font-black tracking-tight text-[#FBBF24]">
        <DisambiguatedText text={String(round.target)} />
      </span>
      <span className="rounded bg-[#0F172A] px-1.5 py-0.5 text-[9px] font-bold text-[#CBD5E1]">
        +10 / +7 / +5
      </span>
    </div>
  );

  return (
    <ArenaLayout
      layoutId="2p-a"
      renderPlayerZone={(pid) => renderPlayerZone(pid)}
      renderPrompt={renderTargetPrompt}
      renderCenterControls={renderCenterControls}
    />
  );
}
