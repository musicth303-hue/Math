import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  DEAD_ZONE_MM_2PA,
  GAP_MM_STANDARD,
  OKABE_ITO_PLAYERS,
  PROMPT_PAD_MM,
  type PlayerId,
} from '../arenaTypes';
import {
  createBuzzerState,
  createDefaultBuzzerConfig,
  expireBuzzerAnswer,
  getBuzzWindowDeadlineMs,
  getEffectiveAnswerWindowMs,
  handlePointerCancel,
  handlePointerCancelAll,
  handlePointerDown,
  handlePointerUp,
  openBuzzerRound,
  resolveTie,
  submitBuzzerAnswer,
  tickBuzzer,
  type BuzzerState,
} from '../buzzerEngine';
import { ArenaDeadZone, PlayerTokenBadge } from '../ArenaLayout';
import type { ArenaGameRuntimeProps } from '../gameRegistry';
import { playCorrect, playTap, playWrong } from '../../utils/feedback';
import {
  AFFINE_BOARD_SIZE,
  AFFINE_CARD_COLORS,
  AFFINE_CARD_FILLS,
  AFFINE_CARD_SHAPES,
  AFFINE_LOCK_MS,
  AFFINE_SCORING,
  cardKey,
  createAffineDeck,
  dealAffineBoard,
  findAllTriples,
  isValidTriple,
  replaceCardsOnBoard,
  scoreAffineAction,
  type AffineCard,
  type TripleIndices,
} from './affineZ3';

interface AffineGlyphCardProps {
  readonly card: AffineCard;
  readonly selected: boolean;
  readonly highlighted: boolean;
  readonly selectable: boolean;
  readonly accentHex?: string;
  readonly patternPrefix: string;
  readonly onTap: () => void;
}

/**
 * Pure non-verbal CVD-safe card in F_3^4 (Okabe-Ito colors + solid/striped/outline + 180-deg symmetric shapes).
 * Pattern IDs are scoped by React useId() so zero SVG IDs collide across renders.
 */
function AffineGlyphCard({
  card,
  selected,
  highlighted,
  selectable,
  accentHex,
  patternPrefix,
  onTap,
}: AffineGlyphCardProps) {
  const colorHex = AFFINE_CARD_COLORS[card.color];
  const fillMode = AFFINE_CARD_FILLS[card.fill];
  const shapeKind = AFFINE_CARD_SHAPES[card.shape];
  const count = card.count + 1; // 1 | 2 | 3
  const renderShape = (idx: number) => {
    const strokeW = fillMode === 'outline' ? 3 : 2.2;
    const stripeId = `${patternPrefix}-stripe-${card.color}-${idx}`;
    const svgFill =
      fillMode === 'solid'
        ? colorHex
        : fillMode === 'striped'
          ? `url(#${stripeId})`
          : 'none';
    return (
      <svg
        key={idx}
        viewBox="0 0 36 28"
        className="h-5 w-7 shrink-0 min-[400px]:h-6 min-[400px]:w-8"
        aria-hidden="true"
      >
        {fillMode === 'striped' && (
          <defs>
            <pattern
              id={stripeId}
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="2.4" height="6" fill={colorHex} />
            </pattern>
          </defs>
        )}
        {shapeKind === 'circle' && (
          <circle
            cx="18"
            cy="14"
            r="10.5"
            fill={svgFill}
            stroke={colorHex}
            strokeWidth={strokeW}
          />
        )}
        {shapeKind === 'diamond' && (
          <polygon
            points="18,3 32,14 18,25 4,14"
            fill={svgFill}
            stroke={colorHex}
            strokeWidth={strokeW}
            strokeLinejoin="round"
          />
        )}
        {shapeKind === 'capsule' && (
          <rect
            x="4"
            y="6"
            width="28"
            height="16"
            rx="8"
            ry="8"
            fill={svgFill}
            stroke={colorHex}
            strokeWidth={strokeW}
          />
        )}
      </svg>
    );
  };

  return (
    <button
      type="button"
      disabled={!selectable}
      onClick={onTap}
      aria-label={`Thẻ ${count}-${card.color}-${card.fill}-${card.shape}`}
      style={{
        borderColor: highlighted
          ? '#FBBF24'
          : selected
            ? accentHex ?? '#F8FAFC'
            : 'rgba(255,255,255,0.14)',
        boxShadow: highlighted
          ? '0 0 0 2px rgba(251,191,36,0.55)'
          : selected
            ? `0 0 0 2px ${accentHex ?? '#F8FAFC'}`
            : undefined,
        touchAction: 'manipulation',
      }}
      className={`flex min-h-[68px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 bg-[#0B1322] p-1.5 transition active:scale-[0.96] disabled:opacity-95 min-[400px]:min-h-[76px] ${
        selected ? 'scale-[1.03] bg-[#142038]' : ''
      } ${highlighted ? 'bg-[#1D1B12]' : ''}`}
    >
      {Array.from({ length: count }).map((_, idx) => renderShape(idx))}
    </button>
  );
}

export function AffineZ3Game({
  layoutId,
  players,
  handicaps,
  handicappedPlayers,
  onExit,
  onFinish,
}: ArenaGameRuntimeProps) {
  const svgUid = useId().replace(/:/g, '');
  const handicappedSet = useMemo(() => new Set(handicappedPlayers), [handicappedPlayers]);
  const [reduced27, setReduced27] = useState(false);

  const buzzerConfig = useMemo(
    () =>
      createDefaultBuzzerConfig(players, {
        scoringRule: {
          correct: AFFINE_SCORING.correct,
          wrong: AFFINE_SCORING.wrong,
          timeout: AFFINE_SCORING.timeout,
        },
        answerWindowMs: AFFINE_LOCK_MS,
        handicaps,
        handicappedPlayers,
      }),
    [handicappedPlayers, handicaps, players]
  );

  const initialDeal = useMemo(() => {
    const deck = createAffineDeck();
    return dealAffineBoard(deck, AFFINE_BOARD_SIZE);
  }, []);

  const [board, setBoard] = useState<AffineCard[]>(initialDeal.board);
  const [remainingDeck, setRemainingDeck] = useState<AffineCard[]>(initialDeal.remainingDeck);
  const [buzzer, setBuzzer] = useState<BuzzerState>(() =>
    openBuzzerRound(createBuzzerState(buzzerConfig), 0, buzzerConfig, players)
  );
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [highlightTriple, setHighlightTriple] = useState<TripleIndices | null>(null);
  const [statusLabel, setStatusLabel] = useState<string>('Bấm chuông để khóa bàn 3.5 s');
  const [clockNow, setClockNow] = useState<number>(() => performance.now());
  const [finished, setFinished] = useState(false);

  const highlightTimerRef = useRef<number | null>(null);
  const buzzerRef = useRef<BuzzerState>(buzzer);
  const boardRef = useRef<AffineCard[]>(board);
  const deckRef = useRef<AffineCard[]>(remainingDeck);
  const selectedRef = useRef<number[]>(selectedIndices);

  buzzerRef.current = buzzer;
  boardRef.current = board;
  deckRef.current = remainingDeck;
  selectedRef.current = selectedIndices;

  const clearHighlightTimer = useCallback(() => {
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearHighlightTimer();
      setBuzzer((prev) => handlePointerCancelAll(prev));
    };
  }, [clearHighlightTimer]);

  const startFreshMatch = useCallback(
    (use27Cards: boolean) => {
      clearHighlightTimer();
      const deck = createAffineDeck(
        use27Cards ? { fixedAttribute: 'shape', fixedValue: 0 } : undefined
      );
      const dealt = dealAffineBoard(deck, AFFINE_BOARD_SIZE);
      setReduced27(use27Cards);
      setBoard(dealt.board);
      setRemainingDeck(dealt.remainingDeck);
      boardRef.current = dealt.board;
      deckRef.current = dealt.remainingDeck;
      setSelectedIndices([]);
      selectedRef.current = [];
      setHighlightTriple(null);
      setFinished(false);
      const opened = openBuzzerRound(
        createBuzzerState(buzzerConfig),
        performance.now(),
        buzzerConfig,
        players
      );
      setBuzzer(opened);
      buzzerRef.current = opened;
      setStatusLabel(
        use27Cards
          ? 'Chấp 𝔽₃³ (27 thẻ · cố định hình)'
          : '𝔽₃⁴ (81 thẻ) · Bấm chuông khóa 3.5 s'
      );
    },
    [buzzerConfig, clearHighlightTimer, players]
  );

  const applyBoardAdvance = useCallback(
    (indicesToReplace: readonly number[], nextScores: Record<PlayerId, number>) => {
      const next = replaceCardsOnBoard(boardRef.current, deckRef.current, indicesToReplace);
      setBoard(next.board);
      setRemainingDeck(next.remainingDeck);
      boardRef.current = next.board;
      deckRef.current = next.remainingDeck;
      setSelectedIndices([]);
      selectedRef.current = [];

      const stillHasTriple = findAllTriples(next.board).length > 0;
      if (next.remainingDeck.length === 0 && !stillHasTriple) {
        setFinished(true);
        setStatusLabel('Hết bộ 3 trên bàn!');
        onFinish?.(nextScores);
        return;
      }

      const reopened = openBuzzerRound(
        { ...buzzerRef.current, scores: nextScores },
        performance.now(),
        buzzerConfig,
        players
      );
      setBuzzer(reopened);
      buzzerRef.current = reopened;
    },
    [buzzerConfig, onFinish, players]
  );

  // Drive buzzer tie window + 3.5 s solo lock countdown
  useEffect(() => {
    if (finished) return;
    if (
      buzzer.phase !== 'open' &&
      buzzer.phase !== 'answering'
    ) {
      return;
    }

    const needsTick =
      buzzer.phase === 'answering' || buzzer.pendingBuzzes.length > 0;
    if (!needsTick) return;

    const id = window.setInterval(() => {
      const now = performance.now();
      setClockNow(now);

      const cur = buzzerRef.current;
      if (cur.phase === 'open' && cur.pendingBuzzes.length > 0) {
        const deadline = getBuzzWindowDeadlineMs(cur, buzzerConfig);
        if (deadline !== null && now >= deadline) {
          const ticked = tickBuzzer(cur, now, buzzerConfig);
          setBuzzer(ticked);
          buzzerRef.current = ticked;
          if (ticked.phase === 'answering' && ticked.holder) {
            setSelectedIndices([]);
            selectedRef.current = [];
            setHighlightTriple(null);
            setStatusLabel(`${OKABE_ITO_PLAYERS[ticked.holder].label} chọn 3 thẻ!`);
            playTap(true, true);
          } else if (ticked.phase === 'tie') {
            setStatusLabel('CHẠM ĐỒNG THỜI (≤5 ms)!');
          }
        }
      } else if (cur.phase === 'answering') {
        const expired = expireBuzzerAnswer(cur, now, buzzerConfig);
        if (expired !== cur) {
          playWrong(true, true);
          setSelectedIndices([]);
          selectedRef.current = [];
          if (expired.phase === 'resolved') {
            const reopened = openBuzzerRound(expired, now, buzzerConfig, players);
            setBuzzer(reopened);
            buzzerRef.current = reopened;
            setStatusLabel('Hết giờ 3.5s · Mở lại bàn!');
          } else {
            setBuzzer(expired);
            buzzerRef.current = expired;
            setStatusLabel(expired.lastEventLabel ?? 'Hết giờ · Rebound!');
          }
        }
      }
    }, 50);

    return () => window.clearInterval(id);
  }, [buzzer.pendingBuzzes.length, buzzer.phase, buzzerConfig, finished, players]);

  const handleBuzzPointerDown = useCallback(
    (playerId: PlayerId, pointerId: number, timeStamp: number) => {
      if (finished) return;
      const now = performance.now();
      const res = handlePointerDown(
        buzzerRef.current,
        { playerId, pointerId, timeStamp, insideButton: true },
        buzzerConfig
      );
      setBuzzer(res.state);
      buzzerRef.current = res.state;
      if (res.outcome === 'buzzed') {
        setClockNow(now);
        playTap(true, true);
      } else if (res.outcome === 'early_lockout' || res.outcome === 'locked_out') {
        playWrong(true, true);
        setStatusLabel(res.state.lastEventLabel ?? 'Đang khóa!');
      }
    },
    [buzzerConfig, finished]
  );

  const handleClaimCapSet = useCallback(
    (playerId: PlayerId) => {
      if (finished) return;
      const cur = buzzerRef.current;
      if (cur.phase !== 'open' && cur.phase !== 'idle') return;

      const triples = findAllTriples(boardRef.current);
      const isHandi = handicappedSet.has(playerId);

      if (triples.length === 0) {
        const reward = scoreAffineAction('cap-set-hit', isHandi, handicaps);
        const nextScores = {
          ...cur.scores,
          [playerId]: cur.scores[playerId] + reward,
        };
        playCorrect(3, true, true);
        setStatusLabel(
          `CAP SET! ${OKABE_ITO_PLAYERS[playerId].label} +${reward} (×${AFFINE_SCORING.capSetMultiplier})`
        );
        // Replace 3 cards so play continues cleanly
        applyBoardAdvance([0, 1, 2], nextScores);
      } else {
        const penalty = scoreAffineAction('cap-set-miss', isHandi, handicaps);
        const nextScores = {
          ...cur.scores,
          [playerId]: cur.scores[playerId] + penalty,
        };
        const updated = {
          ...cur,
          scores: nextScores,
        };
        setBuzzer(updated);
        buzzerRef.current = updated;
        setHighlightTriple(triples[0]);
        clearHighlightTimer();
        highlightTimerRef.current = window.setTimeout(() => {
          setHighlightTriple(null);
        }, 2600);
        playWrong(true, true);
        setStatusLabel(
          `Chưa Cap Set! ${OKABE_ITO_PLAYERS[playerId].label} ${penalty} (tô sáng 1 bộ 3)`
        );
      }
    },
    [applyBoardAdvance, clearHighlightTimer, finished, handicappedSet, handicaps]
  );

  const handleCardTap = useCallback(
    (idx: number) => {
      const cur = buzzerRef.current;
      if (cur.phase !== 'answering' || cur.holder === null) return;
      const holderId = cur.holder;
      const prevSel = selectedRef.current;

      let nextSel: number[];
      if (prevSel.includes(idx)) {
        nextSel = prevSel.filter((i) => i !== idx);
      } else if (prevSel.length < 3) {
        nextSel = [...prevSel, idx];
      } else {
        return;
      }

      setSelectedIndices(nextSel);
      selectedRef.current = nextSel;
      playTap(true, true);

      if (nextSel.length < 3) return;

      const [i, j, k] = nextSel;
      const valid = isValidTriple(boardRef.current[i], boardRef.current[j], boardRef.current[k]);
      const now = performance.now();

      if (valid) {
        const nextState = submitBuzzerAnswer(cur, holderId, true, now, buzzerConfig);
        const delta = nextState.scores[holderId] - cur.scores[holderId];
        playCorrect(2, true, true);
        setStatusLabel(`${OKABE_ITO_PLAYERS[holderId].label} đồng tuyến! +${delta}`);
        applyBoardAdvance(nextSel, nextState.scores);
      } else {
        const nextState = submitBuzzerAnswer(cur, holderId, false, now, buzzerConfig);
        const delta = nextState.scores[holderId] - cur.scores[holderId];
        playWrong(true, true);
        setSelectedIndices([]);
        selectedRef.current = [];
        if (nextState.phase === 'resolved') {
          const reopened = openBuzzerRound(nextState, now, buzzerConfig, players);
          setBuzzer(reopened);
          buzzerRef.current = reopened;
          setStatusLabel(`${OKABE_ITO_PLAYERS[holderId].label} sai (${delta}) · Mở lại!`);
        } else {
          setBuzzer(nextState);
          buzzerRef.current = nextState;
          setStatusLabel(`${OKABE_ITO_PLAYERS[holderId].label} sai (${delta}) · Rebound!`);
        }
      }
    },
    [applyBoardAdvance, buzzerConfig, players]
  );

  const handleFinishNow = useCallback(() => {
    clearHighlightTimer();
    setFinished(true);
    onFinish?.(buzzerRef.current.scores);
  }, [clearHighlightTimer, onFinish]);

  const holder = buzzer.phase === 'answering' ? buzzer.holder : null;
  const holderToken = holder ? OKABE_ITO_PLAYERS[holder] : null;
  const holderIsTop = holder === 'p2' || holder === 'p3';
  const lockRemainMs =
    holder && buzzer.answerDeadlineMs !== null
      ? Math.max(0, buzzer.answerDeadlineMs - clockNow)
      : 0;
  const lockTotalMs = holder ? getEffectiveAnswerWindowMs(buzzerConfig, holder) : AFFINE_LOCK_MS;
  const lockPct = holder ? Math.min(100, (lockRemainMs / lockTotalMs) * 100) : 0;

  if (finished) {
    const ranked = [...players].sort((a, b) => buzzer.scores[b] - buzzer.scores[a]);
    const winner = OKABE_ITO_PLAYERS[ranked[0]];
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-between gap-4 bg-[#080E1A] p-4 pb-24">
        <div className="mr-surface-raised rounded-[28px] p-5 text-center">
          <p className="text-xs font-extrabold tracking-widest uppercase text-[#009E73]">
            Không Gian Affine Z₃⁴ · Kết quả
          </p>
          <div
            className="mx-auto mt-3 flex h-16 w-16 items-center justify-center rounded-2xl text-3xl font-black shadow-lg"
            style={{ backgroundColor: winner.bgHex, color: winner.textHex }}
          >
            {winner.symbol}
          </div>
          <h2 className="mt-3 text-2xl font-black text-[#F8FAFC]">
            {winner.label} dẫn đầu!
          </h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            {reduced27 ? 'Chế độ chấp 𝔽₃³ (27 thẻ)' : 'Không gian đầy đủ 𝔽₃⁴ (81 thẻ)'}
          </p>

          <div className="mt-4 space-y-2">
            {ranked.map((pid, idx) => (
              <div
                key={pid}
                className="mr-surface-recessed flex items-center justify-between rounded-2xl px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className="w-5 text-xs font-black text-[#94A3B8]">#{idx + 1}</span>
                  <PlayerTokenBadge playerId={pid} handicapped={handicappedSet.has(pid)} />
                </div>
                <span
                  className="text-lg font-black tabular-nums"
                  style={{ color: buzzer.scores[pid] >= 0 ? '#F8FAFC' : '#FB7185' }}
                >
                  {buzzer.scores[pid] > 0 ? `+${buzzer.scores[pid]}` : buzzer.scores[pid]}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onExit}
            className="mr-surface-key rounded-2xl px-4 py-3 text-sm font-black text-[#E2E8F0]"
          >
            ← Đấu trường
          </button>
          <button
            type="button"
            onClick={() => startFreshMatch(reduced27)}
            className="mr-surface-cta rounded-2xl px-4 py-3 text-sm font-black"
          >
            Chơi lại
          </button>
        </div>
      </div>
    );
  }

  const topPlayers = players.filter((p) => p === 'p2' || p === 'p3');
  const bottomPlayers = players.filter((p) => p === 'p1' || p === 'p4');

  const renderPlayerPad = (pid: PlayerId, compact: boolean) => {
    const token = OKABE_ITO_PLAYERS[pid];
    const isHolder = holder === pid;
    const isBlocked = buzzer.reboundBlocked.includes(pid);
    const isLocked = buzzer.lockoutUntil[pid] > clockNow;
    const buzzDisabled = holder !== null && !isHolder;

    return (
      <div
        key={pid}
        className="flex flex-1 flex-col gap-1.5 rounded-2xl border p-2"
        style={{
          backgroundColor: 'rgba(12,20,36,0.9)',
          borderColor: isHolder ? token.bgHex : 'rgba(255,255,255,0.1)',
        }}
      >
        <div className="flex items-center justify-between gap-1">
          <PlayerTokenBadge
            playerId={pid}
            score={buzzer.scores[pid]}
            handicapped={handicappedSet.has(pid)}
            compact={compact}
          />
          <button
            type="button"
            disabled={buzzer.phase !== 'open' || isBlocked}
            onClick={() => handleClaimCapSet(pid)}
            className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-2 py-1 text-[10px] font-black text-amber-200 transition active:scale-95 disabled:opacity-40"
            style={{ touchAction: 'manipulation' }}
          >
            CAP SET! ×3
          </button>
        </div>

        <button
          type="button"
          disabled={buzzDisabled || isBlocked}
          onPointerDown={(e) => {
            e.stopPropagation();
            handleBuzzPointerDown(pid, e.pointerId, e.timeStamp);
          }}
          onPointerUp={(e) => {
            setBuzzer((prev) => handlePointerUp(prev, e.pointerId));
          }}
          onPointerCancel={(e) => {
            setBuzzer((prev) => handlePointerCancel(prev, e.pointerId));
          }}
          style={{
            backgroundColor: isHolder ? token.bgHex : isBlocked || isLocked ? '#1E293B' : token.bgHex,
            color: isBlocked || isLocked ? '#94A3B8' : token.textHex,
            touchAction: 'manipulation',
          }}
          className={`flex flex-1 items-center justify-center rounded-xl font-black tracking-tight transition active:scale-[0.98] disabled:opacity-45 ${
            compact ? 'min-h-[44px] text-xs' : 'min-h-[54px] text-sm'
          }`}
        >
          {isHolder
            ? `${token.symbol} ĐANG CHỌN (${selectedIndices.length}/3)`
            : isBlocked
              ? 'ĐÃ SAI LƯỢT NÀY'
              : isLocked
                ? 'ĐANG KHÓA'
                : `${token.symbol} BUZZ KHÓA 3.5s`}
        </button>
      </div>
    );
  };

  return (
    <div
      data-arena-layout={layoutId}
      className="flex min-h-dvh w-full flex-col justify-between bg-[#080E1A] p-2.5 pb-4"
      style={{
        rowGap: layoutId === '2p-a' ? `${DEAD_ZONE_MM_2PA * 0.45}mm` : `${GAP_MM_STANDARD * 0.65}mm`,
      }}
    >
      {/* Top rotated 180° player zones */}
      <section
        className={`grid rotate-180 ${topPlayers.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}
        style={{ columnGap: `${PROMPT_PAD_MM}mm` }}
      >
        {topPlayers.map((pid) => renderPlayerPad(pid, topPlayers.length > 1))}
      </section>

      {/* Center shared non-verbal 12-card board in F_3^4 */}
      <ArenaDeadZone className="flex-1 rounded-[24px] border border-white/10 px-2.5 py-2">
        <div className="flex w-full max-w-md flex-col gap-2">
          {/* Controls bar */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={onExit}
              className="mr-surface-key rounded-xl px-2.5 py-1 text-[11px] font-black text-[#E2E8F0]"
            >
              ← Thoát
            </button>

            <button
              type="button"
              onClick={() => startFreshMatch(!reduced27)}
              className="rounded-xl border px-2 py-1 text-[10px] font-black transition active:scale-95"
              style={{
                borderColor: reduced27 ? '#009E73' : 'rgba(255,255,255,0.16)',
                backgroundColor: reduced27 ? 'rgba(0,158,115,0.2)' : 'rgba(255,255,255,0.05)',
                color: reduced27 ? '#34D399' : '#CBD5E1',
              }}
            >
              {reduced27 ? '𝔽₃³ · 27 thẻ' : '𝔽₃⁴ · 81 thẻ'}
            </button>

            <button
              type="button"
              onClick={handleFinishNow}
              className="mr-surface-key rounded-xl px-2.5 py-1 text-[11px] font-bold text-[#94A3B8]"
            >
              Kết thúc
            </button>
          </div>

          {/* Status & 3.5 s lock countdown */}
          <div className="flex items-center justify-between gap-2 px-0.5 text-[11px]">
            <span className="truncate font-extrabold text-[#E2E8F0]">{statusLabel}</span>
            <span className="shrink-0 font-bold text-[#94A3B8] tabular-nums">
              Còn {remainingDeck.length}
            </span>
          </div>

          {holder && holderToken && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${lockPct}%`,
                  backgroundColor: holderToken.bgHex,
                }}
              />
            </div>
          )}

          {buzzer.phase === 'tie' && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5">
              <span className="text-[11px] font-black text-amber-200">CHẠM ĐỒNG THỜI!</span>
              <button
                type="button"
                onClick={() => {
                  const next = resolveTie(buzzer, 'reopen_tied', performance.now(), buzzerConfig);
                  setBuzzer(next);
                  buzzerRef.current = next;
                  setStatusLabel('Bấm lại nhóm hòa!');
                }}
                className="rounded-lg bg-amber-400 px-2 py-0.5 text-[10px] font-black text-black"
              >
                Bấm lại
              </button>
            </div>
          )}

          {/* 12-card grid (rotates 180° when a top player holds the lock!) */}
          <div
            className={`grid grid-cols-3 gap-1.5 rounded-2xl border-2 p-1.5 transition-transform duration-200 min-[390px]:grid-cols-4 ${
              holderIsTop ? 'rotate-180' : ''
            }`}
            style={{
              borderColor: holderToken ? holderToken.bgHex : 'rgba(255,255,255,0.08)',
              backgroundColor: 'rgba(5,9,17,0.85)',
            }}
          >
            {board.map((card, idx) => (
              <AffineGlyphCard
                key={`${cardKey(card)}-${idx}`}
                card={card}
                selected={selectedIndices.includes(idx)}
                highlighted={highlightTriple !== null && highlightTriple.includes(idx)}
                selectable={holder !== null}
                accentHex={holderToken?.bgHex}
                patternPrefix={`${svgUid}-${idx}`}
                onTap={() => handleCardTap(idx)}
              />
            ))}
          </div>

          <p className="text-center text-[10px] font-semibold text-[#64748B]">
            x + y + z ≡ (0,0,0,0) mod 3 · Đúng +10 · Sai/hết giờ −4 · Cap Set sai −6
            {reduced27 ? ' · (27 thẻ: luôn có bộ 3)' : ''}
          </p>
        </div>
      </ArenaDeadZone>

      {/* Bottom 0° player zones */}
      <section
        className={`grid ${bottomPlayers.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}
        style={{ columnGap: `${PROMPT_PAD_MM}mm` }}
      >
        {bottomPlayers.map((pid) => renderPlayerPad(pid, bottomPlayers.length > 1))}
      </section>
    </div>
  );
}
