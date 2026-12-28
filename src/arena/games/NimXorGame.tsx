import { useEffect, useMemo, useRef, useState } from 'react';
import { ArenaLayout, DisambiguatedText, PlayerTokenBadge } from '../ArenaLayout';
import { OKABE_ITO_PLAYERS, type PlayerId } from '../arenaTypes';
import {
  createBuzzerState,
  createDefaultBuzzerConfig,
  expireBuzzerAnswer,
  getBuzzWindowDeadlineMs,
  getEffectiveAnswerWindowMs,
  getEffectiveScoring,
  handlePointerCancel,
  handlePointerDown,
  handlePointerUp,
  isPlayerHandicapped,
  openBuzzerRound,
  resolveTie,
  submitBuzzerAnswer,
  tickBuzzer,
  type BuzzerState,
} from '../buzzerEngine';
import type { ArenaGameRuntimeProps } from '../gameRegistry';
import {
  NIM_SHOT_CLOCK_DEFAULT,
  NIM_XOR_SCORING,
  applyNimMove,
  clampShotClockSec,
  computeNimSum,
  createNimMatchState,
  generateParityRaidRound,
  getBitWeights,
  isPPosition,
  resolveNimShotClockExpiry,
  startNextNimRound,
  toBitColumns,
  validateParityRaidSubset,
  type NimMatchState,
  type NimVariant,
  type ParityRaidRound,
} from './nimXor';

const PARITY_TOTAL_ROUNDS = 5;
const SHOT_CLOCK_OPTIONS = [10, 11, 12] as const;

function zeroScoreMap(): Record<PlayerId, number> {
  return { p1: 0, p2: 0, p3: 0, p4: 0 };
}

function formatBinary(value: number, bitWidth: number): string {
  return toBitColumns(value, bitWidth).join('');
}

export function NimXorGame({
  layoutId,
  players,
  handicaps,
  handicappedPlayers,
  scoring,
  onExit,
  onFinish,
}: ArenaGameRuntimeProps) {
  const defaultVariant: NimVariant = players.length >= 3 ? 'parity-raid' : 'nim';
  const [variant, setVariant] = useState<NimVariant>(defaultVariant);
  // Public transparent handicap: show binary 8-4-2-1 (or 32..1) bit columns
  const [showBitColumns, setShowBitColumns] = useState<boolean>(handicappedPlayers.length > 0);
  const [misere, setMisere] = useState<boolean>(false);
  const [shotClockOption, setShotClockOption] = useState<number>(NIM_SHOT_CLOCK_DEFAULT);

  const effectiveScoring = scoring ?? NIM_XOR_SCORING;

  /* ============================================================
   * MODE 1: NIM (2P · Bo3 alternating first player · Shot clock)
   * ============================================================ */
  const nimPair = useMemo<readonly [PlayerId, PlayerId]>(
    () => [players[0] ?? 'p1', players[1] ?? 'p2'],
    [players]
  );

  const [nimState, setNimState] = useState<NimMatchState>(() =>
    createNimMatchState({
      players: nimPair,
      misere: false,
      shotClockSec: NIM_SHOT_CLOCK_DEFAULT,
      bestOf: 3,
    })
  );
  const [selectedHeap, setSelectedHeap] = useState<number>(0);
  const [removeCount, setRemoveCount] = useState<number>(1);
  const [turnRemainingSec, setTurnRemainingSec] = useState<number>(NIM_SHOT_CLOCK_DEFAULT);

  // Sync selection when heaps or turn change
  useEffect(() => {
    if (variant !== 'nim') return;
    const firstNonEmpty = nimState.heaps.findIndex((h) => h > 0);
    if (firstNonEmpty >= 0) {
      setSelectedHeap(firstNonEmpty);
      setRemoveCount(1);
    }
    setTurnRemainingSec(nimState.shotClockSec);
  }, [variant, nimState.roundIndex, nimState.currentPlayer, nimState.phase, nimState.shotClockSec]);

  // Shot clock countdown for Nim (pure state updates)
  useEffect(() => {
    if (variant !== 'nim' || nimState.phase !== 'playing') return;
    if (turnRemainingSec <= 0) {
      setNimState((s) => resolveNimShotClockExpiry(s));
      return;
    }
    const timer = window.setTimeout(() => {
      setTurnRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [variant, nimState.phase, nimState.roundIndex, nimState.currentPlayer, turnRemainingSec]);

  const handleToggleMisere = () => {
    const next = !misere;
    setMisere(next);
    if (nimState.moveHistory.length === 0 && nimState.phase === 'playing') {
      setNimState((prev) => ({ ...prev, misere: next }));
    }
  };

  const handleSelectShotClock = (sec: number) => {
    const clamped = clampShotClockSec(sec);
    setShotClockOption(clamped);
    setNimState((prev) => ({ ...prev, shotClockSec: clamped }));
    if (nimState.phase === 'playing') {
      setTurnRemainingSec(clamped);
    }
  };

  const handlePickHeap = (idx: number) => {
    if (nimState.phase !== 'playing') return;
    const maxAvail = nimState.heaps[idx] ?? 0;
    if (maxAvail <= 0) return;
    setSelectedHeap(idx);
    setRemoveCount((prev) => (selectedHeap === idx ? Math.min(prev, maxAvail) : 1));
  };

  const handleConfirmNimMove = () => {
    if (nimState.phase !== 'playing') return;
    const maxAvail = nimState.heaps[selectedHeap] ?? 0;
    if (maxAvail <= 0) return;
    const take = Math.max(1, Math.min(maxAvail, removeCount));
    const next = applyNimMove(nimState, selectedHeap, take);
    setNimState(next);
    if (next.phase === 'match-over' && onFinish) {
      onFinish(next.roundWins);
    }
  };

  const handleNextNimRound = () => {
    const next = startNextNimRound({ ...nimState, misere, shotClockSec: shotClockOption });
    setNimState(next);
  };

  const handleResetNimMatch = () => {
    setNimState(
      createNimMatchState({
        players: nimPair,
        misere,
        shotClockSec: shotClockOption,
        bestOf: 3,
      })
    );
  };

  /* ============================================================
   * MODE 2: BITWISE PARITY RAID (3–4P · 4P-C + Buzz)
   * ============================================================ */
  const buzzerConfig = useMemo(
    () =>
      createDefaultBuzzerConfig(players, {
        scoringRule: effectiveScoring,
        answerWindowMs: 5000,
        handicaps,
        handicappedPlayers,
      }),
    [players, effectiveScoring, handicaps, handicappedPlayers]
  );

  const [raidRoundIdx, setRaidRoundIdx] = useState<number>(0);
  const [raidRound, setRaidRound] = useState<ParityRaidRound>(() =>
    generateParityRaidRound({ cardCount: 6, bitWidth: 4 })
  );
  const [buzzerState, setBuzzerState] = useState<BuzzerState>(() =>
    openBuzzerRound(createBuzzerState(buzzerConfig), performance.now(), buzzerConfig, players)
  );
  const [selectedCardIndices, setSelectedCardIndices] = useState<number[]>([]);
  const [raidFeedback, setRaidFeedback] = useState<string | null>(null);
  const [raidMatchOver, setRaidMatchOver] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => performance.now());

  const buzzerConfigRef = useRef(buzzerConfig);
  buzzerConfigRef.current = buzzerConfig;
  const buzzerStateRef = useRef(buzzerState);
  buzzerStateRef.current = buzzerState;

  // High-precision loop for buzzer tie window & answer timeout
  useEffect(() => {
    if (variant !== 'parity-raid' || raidMatchOver) return;
    const id = window.setInterval(() => {
      const ts = performance.now();
      setNowMs(ts);
      const prev = buzzerStateRef.current;
      const cfg = buzzerConfigRef.current;
      const ticked = tickBuzzer(prev, ts, cfg);
      const expired = expireBuzzerAnswer(ticked, ts, cfg);
      if (expired !== prev) {
        setBuzzerState(expired);
      }
      if (expired !== ticked) {
        setSelectedCardIndices([]);
        setRaidFeedback(expired.lastEventLabel);
      }
    }, 40);
    return () => window.clearInterval(id);
  }, [variant, raidMatchOver]);

  const handleSwitchVariant = (next: NimVariant) => {
    setVariant(next);
    if (next === 'parity-raid') {
      const freshRound = generateParityRaidRound({ cardCount: 6, bitWidth: 4 });
      setRaidRoundIdx(0);
      setRaidRound(freshRound);
      setSelectedCardIndices([]);
      setRaidFeedback(null);
      setRaidMatchOver(false);
      setBuzzerState(
        openBuzzerRound(createBuzzerState(buzzerConfig), performance.now(), buzzerConfig, players)
      );
    } else {
      handleResetNimMatch();
    }
  };

  const handleRaidBuzz = (playerId: PlayerId, pointerId: number, timeStamp: number) => {
    if (raidMatchOver) return;
    setBuzzerState((prev) => {
      const res = handlePointerDown(
        prev,
        { playerId, pointerId, timeStamp, insideButton: true },
        buzzerConfig
      );
      if (res.outcome === 'buzzed') {
        const deadline = getBuzzWindowDeadlineMs(res.state, buzzerConfig);
        if (deadline !== null && timeStamp >= deadline) {
          return tickBuzzer(res.state, timeStamp, buzzerConfig);
        }
      }
      return res.state;
    });
  };

  const handleRaidToggleCard = (cardIdx: number) => {
    if (buzzerState.phase !== 'answering') return;
    setSelectedCardIndices((prev) =>
      prev.includes(cardIdx) ? prev.filter((x) => x !== cardIdx) : [...prev, cardIdx]
    );
  };

  const handleRaidSubmit = () => {
    if (buzzerState.phase !== 'answering' || !buzzerState.holder) return;
    const holder = buzzerState.holder;
    const check = validateParityRaidSubset(raidRound.cards, selectedCardIndices);
    const ts = performance.now();
    const next = submitBuzzerAnswer(buzzerState, holder, check.valid, ts, buzzerConfig);
    setBuzzerState(next);
    if (check.valid) {
      const eq = selectedCardIndices.map((i) => raidRound.cards[i]).join(' ⊕ ');
      setRaidFeedback(`${holder.toUpperCase()} đúng! ${eq} = 0`);
    } else {
      setRaidFeedback(`${holder.toUpperCase()} sai: ${check.reason ?? 'XOR ≠ 0'}`);
    }
    setSelectedCardIndices([]);
  };

  const handleNextRaidRound = () => {
    if (raidRoundIdx + 1 >= PARITY_TOTAL_ROUNDS) {
      setRaidMatchOver(true);
      onFinish?.(buzzerState.scores);
      return;
    }
    const nextIdx = raidRoundIdx + 1;
    const nextBitWidth: 4 | 5 | 6 = nextIdx < 2 ? 4 : nextIdx < 4 ? 5 : 6;
    setRaidRoundIdx(nextIdx);
    setRaidRound(generateParityRaidRound({ cardCount: 6, bitWidth: nextBitWidth }));
    setSelectedCardIndices([]);
    setRaidFeedback(null);
    setBuzzerState((prev) => openBuzzerRound(prev, performance.now(), buzzerConfig, players));
  };

  const handleRestartRaid = () => {
    setRaidRoundIdx(0);
    setRaidRound(generateParityRaidRound({ cardCount: 6, bitWidth: 4 }));
    setSelectedCardIndices([]);
    setRaidFeedback(null);
    setRaidMatchOver(false);
    setBuzzerState(
      openBuzzerRound(createBuzzerState(buzzerConfig), performance.now(), buzzerConfig, players)
    );
  };

  /* ============================================================
   * RENDER: NIM MODE
   * ============================================================ */
  if (variant === 'nim') {
    const nimSum = computeNimSum(nimState.heaps);
    const currentIsP = isPPosition(nimState.heaps, nimState.misere);
    const bitWeights = getBitWeights(4);

    const renderNimZone = (playerId: PlayerId, options: { compact: boolean }) => {
      const token = OKABE_ITO_PLAYERS[playerId];
      const isTurn = nimState.phase === 'playing' && nimState.currentPlayer === playerId;
      const maxTake = nimState.heaps[selectedHeap] ?? 0;
      const effectiveTake = Math.max(1, Math.min(maxTake, removeCount));
      const wins = nimState.roundWins[playerId];

      return (
        <div
          className={`flex h-full flex-col justify-between gap-2 rounded-2xl border p-2.5 transition-opacity ${
            isTurn
              ? 'border-white/30 bg-[#0D1628]/95 opacity-100'
              : 'border-white/10 bg-[#09101D]/80 opacity-75'
          }`}
          style={{
            boxShadow: isTurn ? `inset 0 0 0 2px ${token.bgHex}` : undefined,
          }}
        >
          {/* Player header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <PlayerTokenBadge
                playerId={playerId}
                score={wins}
                handicapped={showBitColumns}
                compact={options.compact}
              />
              {isTurn ? (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider"
                  style={{ backgroundColor: token.bgHex, color: token.textHex }}
                >
                  Lượt bạn · {turnRemainingSec}s
                </span>
              ) : (
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  {nimState.phase === 'playing' ? 'Chờ đối thủ' : 'Hết ván'}
                </span>
              )}
            </div>
            <span className="text-[10px] font-bold tabular-nums text-[#CBD5E1]">
              Bo3: {wins}/2
            </span>
          </div>

          {/* Heaps grid (big touch targets >= 48px) */}
          <div
            className="grid gap-2"
            style={{ gridTemplateColumns: `repeat(${nimState.heaps.length}, minmax(0, 1fr))` }}
          >
            {nimState.heaps.map((count, idx) => {
              const isSelected = isTurn && selectedHeap === idx && count > 0;
              const bits = toBitColumns(count, 4);
              const previewTake = isSelected ? effectiveTake : 0;

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!isTurn || count === 0}
                  onClick={() => handlePickHeap(idx)}
                  className={`mr-surface-key flex min-h-[68px] flex-col items-center justify-between rounded-xl border p-1.5 transition active:scale-[0.98] disabled:opacity-45 ${
                    isSelected
                      ? 'border-white/70 bg-[#162440]'
                      : 'border-white/10 bg-[#0B1220]'
                  }`}
                  style={{
                    borderColor: isSelected ? token.bgHex : undefined,
                    touchAction: 'manipulation',
                  }}
                >
                  <span className="text-[9px] font-bold uppercase tracking-wider text-[#94A3B8]">
                    Cọc {idx + 1}
                  </span>

                  {/* Visual stone bars (up to 15 compact stacked dots) */}
                  <div className="flex max-w-[68px] flex-wrap items-center justify-center gap-0.5 py-0.5">
                    {Array.from({ length: count }).map((_, sIdx) => {
                      const willTake = isSelected && sIdx >= count - previewTake;
                      return (
                        <span
                          key={sIdx}
                          className="h-2.5 w-2.5 rounded-full transition-opacity"
                          style={{
                            backgroundColor: willTake ? token.bgHex : '#64748B',
                            opacity: willTake ? 1 : 0.72,
                            transform: willTake ? 'scale(1.12)' : 'scale(1)',
                          }}
                        />
                      );
                    })}
                    {count === 0 && (
                      <span className="text-[10px] font-bold text-[#475569]">Trống</span>
                    )}
                  </div>

                  <span className="text-base font-black text-[#F8FAFC]">
                    <DisambiguatedText text={String(count)} />
                  </span>

                  {/* Transparent public 8-4-2-1 bit column handicap */}
                  {showBitColumns && (
                    <div className="mt-0.5 grid w-full grid-cols-4 gap-0.5 rounded bg-[#050911]/90 px-0.5 py-0.5 text-[9px] font-black tabular-nums">
                      {bits.map((b, bIdx) => (
                        <span
                          key={bIdx}
                          className="rounded text-center"
                          style={{
                            backgroundColor: b === 1 ? 'rgba(56,189,248,0.22)' : 'transparent',
                            color: b === 1 ? '#38BDF8' : '#475569',
                          }}
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Removal controls & distinct CHỐT LƯỢT button */}
          {isTurn ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#070C17] p-1">
                <button
                  type="button"
                  aria-label="Giảm số sỏi bốc"
                  disabled={effectiveTake <= 1}
                  onClick={() => setRemoveCount((c) => Math.max(1, c - 1))}
                  className="mr-surface-key flex min-h-[48px] min-w-[48px] items-center justify-center rounded-lg bg-[#111C30] text-xl font-black text-[#F8FAFC] disabled:opacity-35"
                  style={{ touchAction: 'manipulation' }}
                >
                  −
                </button>
                <div className="flex min-w-[54px] flex-col items-center justify-center px-1 text-center">
                  <span className="text-[9px] font-bold uppercase text-[#94A3B8]">Bốc</span>
                  <span className="text-lg font-black text-[#F8FAFC]">
                    <DisambiguatedText text={String(effectiveTake)} />
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Tăng số sỏi bốc"
                  disabled={effectiveTake >= maxTake}
                  onClick={() => setRemoveCount((c) => Math.min(maxTake, c + 1))}
                  className="mr-surface-key flex min-h-[48px] min-w-[48px] items-center justify-center rounded-lg bg-[#111C30] text-xl font-black text-[#F8FAFC] disabled:opacity-35"
                  style={{ touchAction: 'manipulation' }}
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={handleConfirmNimMove}
                className="flex min-h-[52px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-black tracking-wide uppercase shadow-lg transition active:scale-[0.98]"
                style={{
                  backgroundColor: token.bgHex,
                  color: token.textHex,
                  touchAction: 'manipulation',
                }}
              >
                <span>{token.symbol}</span>
                <span>CHỐT LƯỢT</span>
              </button>
            </div>
          ) : (
            <div className="flex min-h-[52px] items-center justify-center rounded-xl border border-white/10 bg-[#070C17]/70 px-3 text-center text-xs font-bold text-[#94A3B8]">
              {nimState.phase === 'playing'
                ? `Còn ${nimState.heaps.reduce((a, b) => a + b, 0)} viên · Quan sát thế trận`
                : nimState.endReason ?? 'Ván đấu kết thúc'}
            </div>
          )}
        </div>
      );
    };

    const renderNimPrompt = () => (
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-[#E2E8F0]">
        <span className="rounded-md bg-[#0F172A] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#38BDF8]">
          {nimState.misere ? 'Misère: bốc cuối THUA' : 'Nim chuẩn: bốc cuối THẮNG'}
        </span>
        {showBitColumns && (
          <span
            className="rounded-md px-2 py-0.5 text-[10px] font-black tabular-nums"
            style={{
              backgroundColor: currentIsP ? 'rgba(244,63,94,0.2)' : 'rgba(16,185,129,0.2)',
              color: currentIsP ? '#FB7185' : '#34D399',
            }}
          >
            8-4-2-1 · S={nimSum} ({bitWeights.map((_, bi) => toBitColumns(nimSum, 4)[bi]).join('')}) ·{' '}
            {currentIsP ? 'P-pos' : 'N-pos'}
          </span>
        )}
      </div>
    );

    const renderNimCenterControls = () => (
      <div className="flex w-full flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={onExit}
          className="rounded-lg border border-white/15 bg-[#0F172A] px-2.5 py-1 text-[10px] font-bold uppercase text-[#CBD5E1]"
          style={{ touchAction: 'manipulation' }}
        >
          Thoát
        </button>

        <button
          type="button"
          onClick={handleToggleMisere}
          className="rounded-lg border px-2.5 py-1 text-[10px] font-black uppercase"
          style={{
            borderColor: misere ? '#FB7185' : 'rgba(255,255,255,0.18)',
            backgroundColor: misere ? 'rgba(251,113,133,0.22)' : '#0F172A',
            color: misere ? '#FDA4AF' : '#CBD5E1',
            touchAction: 'manipulation',
          }}
        >
          Misère: {misere ? 'BẬT' : 'TẮT'}
        </button>

        <button
          type="button"
          onClick={() => setShowBitColumns((v) => !v)}
          className="rounded-lg border px-2.5 py-1 text-[10px] font-black uppercase"
          style={{
            borderColor: showBitColumns ? '#38BDF8' : 'rgba(255,255,255,0.18)',
            backgroundColor: showBitColumns ? 'rgba(56,189,248,0.22)' : '#0F172A',
            color: showBitColumns ? '#7DD3FC' : '#CBD5E1',
            touchAction: 'manipulation',
          }}
        >
          Bit 8-4-2-1: {showBitColumns ? 'BẬT' : 'TẮT'}
        </button>

        <div className="flex items-center gap-0.5 rounded-lg border border-white/15 bg-[#0F172A] p-0.5">
          {SHOT_CLOCK_OPTIONS.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => handleSelectShotClock(sec)}
              className="rounded px-1.5 py-0.5 text-[10px] font-black tabular-nums"
              style={{
                backgroundColor: shotClockOption === sec ? '#38BDF8' : 'transparent',
                color: shotClockOption === sec ? '#050911' : '#94A3B8',
                touchAction: 'manipulation',
              }}
            >
              {sec}s
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => handleSwitchVariant('parity-raid')}
          className="rounded-lg border border-white/15 bg-[#131F35] px-2 py-1 text-[10px] font-bold uppercase text-[#C4B5FD]"
          style={{ touchAction: 'manipulation' }}
        >
          Parity Raid
        </button>

        {(nimState.phase === 'round-over' || nimState.phase === 'match-over') && (
          <div className="flex w-full items-center justify-center gap-2 pt-1">
            <span className="text-[11px] font-black text-[#FBBF24]">
              {nimState.phase === 'match-over'
                ? `Vô địch Bo3: ${nimState.matchWinner?.toUpperCase()}!`
                : `Ván ${nimState.roundIndex + 1}: ${nimState.roundWinner?.toUpperCase()} thắng`}
            </span>
            {nimState.phase === 'round-over' ? (
              <button
                type="button"
                onClick={handleNextNimRound}
                className="rounded-lg bg-[#E69F00] px-3 py-1 text-[11px] font-black text-black"
                style={{ touchAction: 'manipulation' }}
              >
                Ván tiếp
              </button>
            ) : (
              <button
                type="button"
                onClick={handleResetNimMatch}
                className="rounded-lg bg-[#009E73] px-3 py-1 text-[11px] font-black text-black"
                style={{ touchAction: 'manipulation' }}
              >
                Chơi lại
              </button>
            )}
          </div>
        )}
      </div>
    );

    return (
      <ArenaLayout
        layoutId={layoutId === 'pass-and-play' ? '2p-a' : layoutId}
        renderPlayerZone={(pid, opts) => renderNimZone(pid, { compact: opts.compact })}
        renderPrompt={() => renderNimPrompt()}
        renderCenterControls={renderNimCenterControls}
      />
    );
  }

  /* ============================================================
   * RENDER: BITWISE PARITY RAID (4P-C + Buzzer)
   * ============================================================ */
  const raidBitWeights = getBitWeights(raidRound.bitWidth);
  const currentSelectedXor = selectedCardIndices.reduce(
    (acc, idx) => acc ^ (raidRound.cards[idx] ?? 0),
    0
  );

  const renderRaidPrompt = (opts: { compact: boolean }) => (
    <div className="flex flex-col items-center gap-1">
      <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#A78BFA]">
        <span>Parity Raid {raidRoundIdx + 1}/{PARITY_TOTAL_ROUNDS}</span>
        <span>·</span>
        <span>{raidRound.bitWidth}-bit</span>
        <span>·</span>
        <span>Tìm tập con XOR = 0</span>
      </div>
      <div className={`grid w-full grid-cols-3 gap-1 ${opts.compact ? 'text-[11px]' : 'text-xs'}`}>
        {raidRound.cards.map((val, idx) => {
          const picked = selectedCardIndices.includes(idx);
          return (
            <div
              key={idx}
              className="flex flex-col items-center rounded-lg border px-1 py-0.5 tabular-nums"
              style={{
                borderColor: picked ? '#38BDF8' : 'rgba(255,255,255,0.12)',
                backgroundColor: picked ? 'rgba(56,189,248,0.2)' : '#0B1220',
              }}
            >
              <span className="font-black text-[#F8FAFC]">
                <DisambiguatedText text={String(val)} />
              </span>
              {showBitColumns && (
                <span className="font-mono text-[9px] font-bold tracking-wider text-[#7DD3FC]">
                  {formatBinary(val, raidRound.bitWidth)}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderRaidZone = (playerId: PlayerId, opts: { compact: boolean }) => {
    const token = OKABE_ITO_PLAYERS[playerId];
    const score = buzzerState.scores[playerId];
    const isHolder = buzzerState.phase === 'answering' && buzzerState.holder === playerId;
    const isBlocked = buzzerState.reboundBlocked.includes(playerId);
    const isTied = buzzerState.phase === 'tie' && buzzerState.tiedPlayers.includes(playerId);
    const effective = getEffectiveScoring(buzzerConfig, playerId);
    const ansRemainingSec =
      isHolder && buzzerState.answerDeadlineMs !== null
        ? Math.max(0, (buzzerState.answerDeadlineMs - nowMs) / 1000)
        : getEffectiveAnswerWindowMs(buzzerConfig, playerId) / 1000;

    return (
      <div
        className="flex h-full flex-col justify-between gap-1.5 rounded-2xl border p-2"
        style={{
          borderColor: isHolder ? token.bgHex : isTied ? '#FBBF24' : 'rgba(255,255,255,0.12)',
          backgroundColor: isHolder ? '#111C30' : '#09101D',
        }}
        onPointerCancel={(e) => setBuzzerState((s) => handlePointerCancel(s, e.pointerId))}
      >
        <div className="flex items-center justify-between gap-1">
          <PlayerTokenBadge
            playerId={playerId}
            score={score}
            handicapped={isPlayerHandicapped(buzzerConfig, playerId)}
            compact={opts.compact}
          />
          <span className="text-[9px] font-bold text-[#94A3B8]">
            +{effective.correct}/{effective.wrong}
          </span>
        </div>

        {isHolder ? (
          <div className="flex flex-1 flex-col justify-between gap-1.5">
            <div className="grid grid-cols-3 gap-1">
              {raidRound.cards.map((val, idx) => {
                const picked = selectedCardIndices.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleRaidToggleCard(idx)}
                    className="flex min-h-[40px] flex-col items-center justify-center rounded-lg border text-xs font-black tabular-nums"
                    style={{
                      borderColor: picked ? token.bgHex : 'rgba(255,255,255,0.16)',
                      backgroundColor: picked ? token.bgHex : '#0B1220',
                      color: picked ? token.textHex : '#F8FAFC',
                      touchAction: 'manipulation',
                    }}
                  >
                    <DisambiguatedText text={String(val)} />
                    {showBitColumns && (
                      <span className="font-mono text-[8px] opacity-85">
                        {formatBinary(val, raidRound.bitWidth)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={handleRaidSubmit}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl text-xs font-black uppercase"
              style={{
                backgroundColor: token.bgHex,
                color: token.textHex,
                touchAction: 'manipulation',
              }}
            >
              GỬI XOR=0 ({selectedCardIndices.length >= 2 ? currentSelectedXor : '?'}) ·{' '}
              {ansRemainingSec.toFixed(1)}s
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={
              raidMatchOver ||
              buzzerState.phase === 'resolved' ||
              buzzerState.phase === 'answering' ||
              isBlocked
            }
            onPointerDown={(e) => handleRaidBuzz(playerId, e.pointerId, e.timeStamp)}
            onPointerUp={(e) => setBuzzerState((s) => handlePointerUp(s, e.pointerId))}
            onPointerCancel={(e) => setBuzzerState((s) => handlePointerCancel(s, e.pointerId))}
            className="flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-sm font-black uppercase tracking-wider transition active:scale-[0.98] disabled:opacity-40"
            style={{
              backgroundColor: isBlocked ? '#1E293B' : token.bgHex,
              color: isBlocked ? '#94A3B8' : token.textHex,
              touchAction: 'manipulation',
            }}
          >
            <span className="text-lg">{token.symbol}</span>
            <span>
              {isBlocked
                ? 'Chờ vòng sau'
                : isTied
                ? 'Hòa! Bấm lại'
                : buzzerState.phase === 'answering'
                ? 'Đã khóa'
                : 'BUZZ'}
            </span>
          </button>
        )}
      </div>
    );
  };

  const renderRaidControls = () => (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      <button
        type="button"
        onClick={onExit}
        className="rounded-lg border border-white/15 bg-[#0F172A] px-2 py-1 text-[10px] font-bold uppercase text-[#CBD5E1]"
        style={{ touchAction: 'manipulation' }}
      >
        Thoát
      </button>
      <button
        type="button"
        onClick={() => setShowBitColumns((v) => !v)}
        className="rounded-lg border px-2 py-1 text-[10px] font-black uppercase"
        style={{
          borderColor: showBitColumns ? '#38BDF8' : 'rgba(255,255,255,0.18)',
          backgroundColor: showBitColumns ? 'rgba(56,189,248,0.22)' : '#0F172A',
          color: showBitColumns ? '#7DD3FC' : '#CBD5E1',
          touchAction: 'manipulation',
        }}
      >
        Bit {raidBitWeights.slice(-4).join('-')}: {showBitColumns ? 'BẬT' : 'TẮT'}
      </button>
      {players.length <= 2 && (
        <button
          type="button"
          onClick={() => handleSwitchVariant('nim')}
          className="rounded-lg border border-white/15 bg-[#131F35] px-2 py-1 text-[10px] font-bold uppercase text-[#7DD3FC]"
          style={{ touchAction: 'manipulation' }}
        >
          Về Nim
        </button>
      )}
      {buzzerState.phase === 'tie' && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              setBuzzerState((s) => resolveTie(s, 'reopen_tied', performance.now(), buzzerConfig))
            }
            className="rounded-lg bg-[#E69F00] px-2 py-1 text-[10px] font-black text-black"
            style={{ touchAction: 'manipulation' }}
          >
            Bấm lại nhóm hòa
          </button>
          <button
            type="button"
            onClick={() =>
              setBuzzerState((s) => resolveTie(s, 'reopen_all', performance.now(), buzzerConfig))
            }
            className="rounded-lg bg-[#334155] px-2 py-1 text-[10px] font-black text-white"
            style={{ touchAction: 'manipulation' }}
          >
            Mở lại tất cả
          </button>
        </div>
      )}
      {raidFeedback && (
        <span className="rounded bg-[#0F172A] px-2 py-0.5 text-[10px] font-bold text-[#FBBF24]">
          {raidFeedback}
        </span>
      )}
      {(buzzerState.phase === 'resolved' || raidMatchOver) && (
        <button
          type="button"
          onClick={raidMatchOver ? handleRestartRaid : handleNextRaidRound}
          className="rounded-lg bg-[#009E73] px-2.5 py-1 text-[10px] font-black text-black"
          style={{ touchAction: 'manipulation' }}
        >
          {raidMatchOver
            ? 'Chơi lại'
            : raidRoundIdx + 1 >= PARITY_TOTAL_ROUNDS
            ? 'Xem tổng kết'
            : `Vòng ${raidRoundIdx + 2}`}
        </button>
      )}
      {raidMatchOver && (
        <span className="rounded bg-[#0B1220] px-2 py-0.5 text-[10px] font-black text-[#F8FAFC]">
          Hết trận!{' '}
          {players
            .map((p) => `${p.toUpperCase()}:${(buzzerState.scores ?? zeroScoreMap())[p]}`)
            .join(' · ')}
        </span>
      )}
    </div>
  );

  const raidLayout = players.length >= 4 ? (layoutId === '4p-b' ? '4p-c' : layoutId) : layoutId;

  return (
    <ArenaLayout
      layoutId={raidLayout}
      renderPlayerZone={(pid, opts) => renderRaidZone(pid, { compact: opts.compact })}
      renderPrompt={(opts) => renderRaidPrompt({ compact: opts.compact })}
      renderCenterControls={renderRaidControls}
      onDeadZoneTap={() => {
        setBuzzerState((s) =>
          handlePointerDown(
            s,
            {
              playerId: players[0] ?? 'p1',
              pointerId: -1,
              timeStamp: performance.now(),
              insideButton: false,
              isDeadZone: true,
            },
            buzzerConfig
          ).state
        );
      }}
    />
  );
}
