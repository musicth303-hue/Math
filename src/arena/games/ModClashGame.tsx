import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  OKABE_ITO_PLAYERS,
  splitDisambiguatedDigits,
  type PlayerId,
} from '../arenaTypes';
import { ArenaLayout, PlayerTokenBadge } from '../ArenaLayout';
import type { ArenaGameRuntimeProps } from '../gameRegistry';
import { playCorrect, playTap, playWrong } from '../../utils/feedback';
import {
  MOD_CLASH_DEFAULT_ROUNDS,
  MOD_CLASH_REBOUND_MS,
  MOD_CLASH_TIE_WINDOW_MS,
  findModClashLeaders,
  generateModClashRound,
  scoreModClashAnswer,
  type ModClashQuestion,
  type ModClashResidueHighlight,
} from './modClash';

function DisambiguatedModText({
  text,
  className = '',
}: {
  readonly text: string;
  readonly className?: string;
}) {
  const parts = splitDisambiguatedDigits(text);
  return (
    <span className={`tabular-nums ${className}`}>
      {parts.map((part, idx) =>
        part.underline ? (
          <span key={idx} className="mr-digit-underlined">
            {part.text}
          </span>
        ) : (
          <span key={idx}>{part.text}</span>
        )
      )}
    </span>
  );
}

interface ModClockWheelProps {
  readonly modulus: number;
  readonly highlights: readonly ModClashResidueHighlight[];
  readonly revealAnswer: boolean;
  readonly size: number;
}

function getHighlightColor(role: ModClashResidueHighlight['role']): string {
  switch (role) {
    case 'answer':
      return '#009E73';
    case 'r1':
      return '#E69F00';
    case 'r2':
      return '#0072B2';
    case 'minus1':
      return '#D55E00';
    case 'base':
    default:
      return '#38BDF8';
  }
}

/**
 * Pure geometric modular clock wheel (no static SVG id attributes).
 */
function ModClockWheel({ modulus, highlights, revealAnswer, size }: ModClockWheelProps) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.36;
  const tickCount = modulus <= 24 ? modulus : 12;
  const showAllLabels = modulus <= 13;

  const visibleHighlights = revealAnswer
    ? highlights
    : highlights.filter((h) => h.role !== 'answer');

  const markerForValue = (value: number): { x: number; y: number } => {
    const angle = (value / modulus) * Math.PI * 2 - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
    };
  };

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-label={`Vòng tròn đồng dư mod ${modulus}`}
        className="overflow-visible"
      >
        <circle
          cx={cx}
          cy={cy}
          r={radius + 6}
          fill="#0C1424"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth={1.5}
        />
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="rgba(148,163,184,0.35)"
          strokeWidth={1.5}
          strokeDasharray={modulus > 24 ? '3 3' : undefined}
        />

        {Array.from({ length: tickCount }).map((_, idx) => {
          const angle = (idx / tickCount) * Math.PI * 2 - Math.PI / 2;
          const x1 = cx + Math.cos(angle) * (radius - 3);
          const y1 = cy + Math.sin(angle) * (radius - 3);
          const x2 = cx + Math.cos(angle) * (radius + 3);
          const y2 = cy + Math.sin(angle) * (radius + 3);
          const lx = cx + Math.cos(angle) * (radius - 11);
          const ly = cy + Math.sin(angle) * (radius - 11);
          const labelVal = modulus <= 24 ? idx : Math.round((idx / tickCount) * modulus);
          return (
            <g key={idx}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(226,232,240,0.4)" strokeWidth={1.2} />
              {showAllLabels && size >= 66 && (
                <text
                  x={lx}
                  y={ly}
                  fill="#94A3B8"
                  fontSize={7.5}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {labelVal}
                </text>
              )}
            </g>
          );
        })}

        {visibleHighlights.map((hl, idx) => {
          const pos = markerForValue(hl.value);
          const color = getHighlightColor(hl.role);
          return (
            <g key={`${hl.role}-${hl.value}-${idx}`}>
              <line
                x1={cx}
                y1={cy}
                x2={pos.x}
                y2={pos.y}
                stroke={color}
                strokeWidth={hl.role === 'answer' ? 2.4 : 1.5}
                strokeOpacity={0.85}
              />
              <circle
                cx={pos.x}
                cy={pos.y}
                r={hl.role === 'answer' ? 5.5 : 4}
                fill={color}
                stroke="#050911"
                strokeWidth={1.2}
              />
            </g>
          );
        })}

        <circle cx={cx} cy={cy} r={size * 0.16} fill="#050911" stroke="rgba(255,255,255,0.16)" strokeWidth={1} />
        <text
          x={cx}
          y={cy}
          fill="#F8FAFC"
          fontSize={size >= 68 ? 9 : 7.5}
          fontWeight={900}
          textAnchor="middle"
          dominantBaseline="central"
        >
          {modulus > 99 ? 'mod' : `m=${modulus}`}
        </text>
      </svg>
    </div>
  );
}

type RoundPhase = 'playing' | 'rebound' | 'resolved' | 'finished';

interface PendingCorrectTap {
  readonly playerId: PlayerId;
  readonly timeStamp: number;
}

function zeroScores(): Record<PlayerId, number> {
  return { p1: 0, p2: 0, p3: 0, p4: 0 };
}

function buildRoundQuestions(
  roundIndex: number,
  suddenDeath: boolean,
  hasHandicapSplit: boolean
): {
  readonly easy: ModClashQuestion;
  readonly standard: ModClashQuestion;
  readonly hard: ModClashQuestion;
} {
  return {
    easy: generateModClashRound({ roundIndex, tier: 'easy' }),
    standard: generateModClashRound({
      roundIndex,
      tier: suddenDeath ? 'hard' : 'standard',
    }),
    hard: generateModClashRound({
      roundIndex,
      tier: hasHandicapSplit || suddenDeath ? 'hard' : 'standard',
    }),
  };
}

export function ModClashGame({
  layoutId,
  players,
  handicaps,
  handicappedPlayers,
  scoring,
  onExit,
  onFinish,
}: ArenaGameRuntimeProps) {
  const effectiveLayout = layoutId === '4p-c' ? '4p-c' : '2p-a';
  const handicappedSet = useMemo(() => new Set(handicappedPlayers), [handicappedPlayers]);
  const hasHandicapSplit = useMemo(
    () =>
      handicappedPlayers.some((id) => players.includes(id)) &&
      players.some((id) => !handicappedSet.has(id)),
    [handicappedPlayers, handicappedSet, players]
  );

  const [roundIndex, setRoundIndex] = useState(0);
  const [suddenDeath, setSuddenDeath] = useState(false);
  const [eligiblePlayers, setEligiblePlayers] = useState<readonly PlayerId[]>(() => [...players]);
  const [questions, setQuestions] = useState(() =>
    buildRoundQuestions(0, false, hasHandicapSplit)
  );
  const [scores, setScores] = useState<Record<PlayerId, number>>(() => zeroScores());
  const [phase, setPhase] = useState<RoundPhase>('playing');
  const [blockedPlayers, setBlockedPlayers] = useState<readonly PlayerId[]>([]);
  const [wrongChoiceByPlayer, setWrongChoiceByPlayer] = useState<Partial<Record<PlayerId, number>>>({});
  const [roundWinner, setRoundWinner] = useState<PlayerId | null>(null);
  const [bannerText, setBannerText] = useState<string>('Lũy thừa / Giai thừa');
  const [reboundLeftMs, setReboundLeftMs] = useState<number>(0);

  const pendingCorrectRef = useRef<PendingCorrectTap[]>([]);
  const tieTimerRef = useRef<number | null>(null);
  const reboundDeadlineRef = useRef<number | null>(null);
  const activePointersRef = useRef<Map<PlayerId, number>>(new Map());
  const phaseRef = useRef<RoundPhase>('playing');
  const blockedRef = useRef<readonly PlayerId[]>([]);
  const eligibleRef = useRef<readonly PlayerId[]>(players);
  const scoresRef = useRef<Record<PlayerId, number>>(zeroScores());

  phaseRef.current = phase;
  blockedRef.current = blockedPlayers;
  eligibleRef.current = eligiblePlayers;
  scoresRef.current = scores;

  const getPlayerQuestion = useCallback(
    (playerId: PlayerId): ModClashQuestion => {
      if (hasHandicapSplit) {
        return handicappedSet.has(playerId) ? questions.easy : questions.hard;
      }
      return suddenDeath ? questions.hard : questions.standard;
    },
    [handicappedSet, hasHandicapSplit, questions, suddenDeath]
  );

  const clearTimers = useCallback(() => {
    if (tieTimerRef.current !== null) {
      window.clearTimeout(tieTimerRef.current);
      tieTimerRef.current = null;
    }
    pendingCorrectRef.current = [];
    reboundDeadlineRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  // Smooth rebound countdown (2.5 s)
  useEffect(() => {
    if (phase !== 'rebound' || reboundDeadlineRef.current === null) return;
    const intervalId = window.setInterval(() => {
      const deadline = reboundDeadlineRef.current;
      if (deadline === null) return;
      const remain = Math.max(0, deadline - performance.now());
      setReboundLeftMs(remain);
      if (remain <= 0) {
        reboundDeadlineRef.current = null;
        setPhase('resolved');
        setRoundWinner(null);
        setBannerText('Hết giờ rebound!');
      }
    }, 60);
    return () => window.clearInterval(intervalId);
  }, [phase]);

  const startRound = useCallback(
    (nextIndex: number, isSudden: boolean, nextEligible: readonly PlayerId[]) => {
      clearTimers();
      activePointersRef.current.clear();
      const nextQuestions = buildRoundQuestions(nextIndex, isSudden, hasHandicapSplit);
      setRoundIndex(nextIndex);
      setSuddenDeath(isSudden);
      setEligiblePlayers(nextEligible);
      setQuestions(nextQuestions);
      setBlockedPlayers([]);
      setWrongChoiceByPlayer({});
      setRoundWinner(null);
      setReboundLeftMs(0);
      setPhase('playing');
      setBannerText(
        isSudden
          ? 'SUDDEN DEATH · Đồng dư!'
          : nextQuestions.standard.kind === 'crt'
            ? 'Khóa CRT'
            : nextQuestions.standard.theoremLabel
      );
    },
    [clearTimers, hasHandicapSplit]
  );

  const handleNextOrFinish = useCallback(() => {
    playTap(true, true);
    const nextIdx = roundIndex + 1;
    if (nextIdx >= MOD_CLASH_DEFAULT_ROUNDS) {
      const leaders = findModClashLeaders(players, scoresRef.current);
      if (leaders.length >= 2) {
        startRound(nextIdx, true, leaders);
        return;
      }
      clearTimers();
      setPhase('finished');
      onFinish?.(scoresRef.current);
      return;
    }
    startRound(nextIdx, false, players);
  }, [clearTimers, onFinish, players, roundIndex, startRound]);

  const handleRestart = useCallback(() => {
    playTap(true, true);
    const empty = zeroScores();
    setScores(empty);
    scoresRef.current = empty;
    startRound(0, false, players);
  }, [players, startRound]);

  const commitCorrectWindow = useCallback(() => {
    tieTimerRef.current = null;
    const taps = [...pendingCorrectRef.current].sort((a, b) => a.timeStamp - b.timeStamp);
    pendingCorrectRef.current = [];
    if (taps.length === 0 || (phaseRef.current !== 'playing' && phaseRef.current !== 'rebound')) {
      return;
    }

    const earliest = taps[0].timeStamp;
    const winners = taps.filter((t) => t.timeStamp - earliest <= MOD_CLASH_TIE_WINDOW_MS);
    if (winners.length >= 2) {
      reboundDeadlineRef.current = null;
      setReboundLeftMs(0);
      setPhase('resolved');
      setRoundWinner(null);
      setBannerText('CHẠM ĐỒNG THỜI (≤5 ms)!');
      playTap(true, true);
      return;
    }

    const winnerId = winners[0].playerId;
    const delta = scoreModClashAnswer(true, scoring, handicappedSet.has(winnerId), handicaps);
    setScores((prev) => {
      const next = { ...prev, [winnerId]: prev[winnerId] + delta };
      scoresRef.current = next;
      return next;
    });
    reboundDeadlineRef.current = null;
    setReboundLeftMs(0);
    setRoundWinner(winnerId);
    setPhase('resolved');
    setBannerText(`${OKABE_ITO_PLAYERS[winnerId].label} +${delta}!`);
    playCorrect(1, true, true);
  }, [handicappedSet, handicaps, scoring]);

  const handleOptionPointerDown = useCallback(
    (playerId: PlayerId, pointerId: number, timeStamp: number, chosenValue: number) => {
      const currentPhase = phaseRef.current;
      if (currentPhase !== 'playing' && currentPhase !== 'rebound') return;
      if (!eligibleRef.current.includes(playerId)) return;
      if (blockedRef.current.includes(playerId)) return;

      const existingPointer = activePointersRef.current.get(playerId);
      if (existingPointer !== undefined && existingPointer !== pointerId) return;
      activePointersRef.current.set(playerId, pointerId);

      const q = getPlayerQuestion(playerId);
      if (chosenValue === q.answer) {
        if (!pendingCorrectRef.current.some((entry) => entry.playerId === playerId)) {
          pendingCorrectRef.current.push({ playerId, timeStamp });
        }
        if (tieTimerRef.current === null) {
          tieTimerRef.current = window.setTimeout(commitCorrectWindow, MOD_CLASH_TIE_WINDOW_MS + 1);
        }
        return;
      }

      // Wrong answer: penalize & grant 2.5 s rebound to remaining eligible players
      const delta = scoreModClashAnswer(false, scoring, handicappedSet.has(playerId), handicaps);
      setScores((prev) => {
        const next = { ...prev, [playerId]: prev[playerId] + delta };
        scoresRef.current = next;
        return next;
      });
      setWrongChoiceByPlayer((prev) => ({ ...prev, [playerId]: chosenValue }));

      const nextBlocked = blockedRef.current.includes(playerId)
        ? blockedRef.current
        : [...blockedRef.current, playerId];
      blockedRef.current = nextBlocked;
      setBlockedPlayers(nextBlocked);
      playWrong(true, true);

      const remaining = eligibleRef.current.filter((id) => !nextBlocked.includes(id));
      if (remaining.length === 0) {
        reboundDeadlineRef.current = null;
        setReboundLeftMs(0);
        setPhase('resolved');
        setRoundWinner(null);
        setBannerText(`${OKABE_ITO_PLAYERS[playerId].label} ${delta} · Hết lượt!`);
      } else {
        reboundDeadlineRef.current = performance.now() + MOD_CLASH_REBOUND_MS;
        setReboundLeftMs(MOD_CLASH_REBOUND_MS);
        setPhase('rebound');
        setBannerText(`${OKABE_ITO_PLAYERS[playerId].label} ${delta} · Rebound 2.5s!`);
      }
    },
    [commitCorrectWindow, getPlayerQuestion, handicappedSet, handicaps, scoring]
  );

  const releasePointer = useCallback((pointerId: number) => {
    for (const [pid, activeId] of activePointersRef.current.entries()) {
      if (activeId === pointerId) {
        activePointersRef.current.delete(pid);
      }
    }
  }, []);

  const centerQuestion = hasHandicapSplit
    ? questions.standard
    : suddenDeath
      ? questions.hard
      : questions.standard;

  if (phase === 'finished') {
    const ranked = [...players].sort((a, b) => scores[b] - scores[a]);
    const winner = OKABE_ITO_PLAYERS[ranked[0]];
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-between gap-4 bg-[#080E1A] p-4 pb-24">
        <div className="mr-surface-raised rounded-[28px] p-5 text-center">
          <p className="text-xs font-extrabold tracking-widest uppercase text-[#009E73]">
            Đồng Dư Tốc Chiến · Kết quả
          </p>
          <div
            className="mx-auto mt-3 flex h-16 w-16 items-center justify-center rounded-2xl text-3xl font-black shadow-lg"
            style={{ backgroundColor: winner.bgHex, color: winner.textHex }}
          >
            {winner.symbol}
          </div>
          <h2 className="mt-3 text-2xl font-black text-[#F8FAFC]">
            {winner.label} chiến thắng!
          </h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Hoàn thành {roundIndex + 1} câu{suddenDeath ? ' (gồm Sudden Death)' : ''}
          </p>

          <div className="mt-4 space-y-2">
            {ranked.map((pid, idx) => (
              <div
                key={pid}
                className="mr-surface-recessed flex items-center justify-between rounded-2xl px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className="w-5 text-xs font-black text-[#94A3B8]">#{idx + 1}</span>
                  <PlayerTokenBadge
                    playerId={pid}
                    handicapped={handicappedSet.has(pid)}
                  />
                </div>
                <span
                  className="text-lg font-black tabular-nums"
                  style={{ color: scores[pid] >= 0 ? '#F8FAFC' : '#FB7185' }}
                >
                  <DisambiguatedModText
                    text={scores[pid] > 0 ? `+${scores[pid]}` : `${scores[pid]}`}
                  />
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
            onClick={handleRestart}
            className="mr-surface-cta rounded-2xl px-4 py-3 text-sm font-black"
          >
            Chơi lại
          </button>
        </div>
      </div>
    );
  }

  const reboundPct =
    phase === 'rebound' ? Math.max(0, Math.min(100, (reboundLeftMs / MOD_CLASH_REBOUND_MS) * 100)) : 0;

  return (
    <ArenaLayout
      layoutId={effectiveLayout}
      renderPrompt={({ compact }) => (
        <div className="flex flex-col items-center gap-0.5 text-center">
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider"
              style={{
                backgroundColor: suddenDeath
                  ? 'rgba(213,94,0,0.22)'
                  : 'rgba(0,158,115,0.18)',
                color: suddenDeath ? '#FBBF24' : '#34D399',
              }}
            >
              {suddenDeath
                ? 'SUDDEN DEATH'
                : `Câu ${roundIndex + 1}/${MOD_CLASH_DEFAULT_ROUNDS}`}
            </span>
            <span className="text-[10px] font-bold text-[#94A3B8]">{bannerText}</span>
          </div>
          {phase === 'resolved' && !hasHandicapSplit && (
            <p className={`text-[#CBD5E1] ${compact ? 'text-[10px]' : 'text-xs'}`}>
              <DisambiguatedModText text={centerQuestion.explanation} />
            </p>
          )}
        </div>
      )}
      renderCenterControls={() => (
        <div className="flex w-full items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={onExit}
            className="mr-surface-key shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-black text-[#E2E8F0]"
          >
            ← Thoát
          </button>

          <div className="flex items-center gap-2">
            <ModClockWheel
              modulus={centerQuestion.modulus}
              highlights={centerQuestion.highlights}
              revealAnswer={phase === 'resolved'}
              size={effectiveLayout === '4p-c' ? 54 : 74}
            />
            {phase === 'rebound' && (
              <div className="flex flex-col items-start gap-1">
                <span className="text-[10px] font-black text-[#FBBF24] tabular-nums">
                  {(reboundLeftMs / 1000).toFixed(1)}s
                </span>
                <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-[#E69F00] transition-all duration-75"
                    style={{ width: `${reboundPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {phase === 'resolved' ? (
            <button
              type="button"
              onClick={handleNextOrFinish}
              className="mr-surface-cta shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-black"
            >
              {roundIndex + 1 >= MOD_CLASH_DEFAULT_ROUNDS ? 'Tổng kết' : 'Tiếp →'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRestart}
              className="mr-surface-key shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-[#94A3B8]"
            >
              Mới
            </button>
          )}
        </div>
      )}
      renderPlayerZone={(playerId, { compact }) => {
        const token = OKABE_ITO_PLAYERS[playerId];
        const q = getPlayerQuestion(playerId);
        const isEligible = eligiblePlayers.includes(playerId);
        const isBlocked = blockedPlayers.includes(playerId);
        const isWinner = roundWinner === playerId;
        const wrongVal = wrongChoiceByPlayer[playerId];

        return (
          <div
            className="flex h-full flex-col justify-between gap-2 rounded-2xl border p-2"
            style={{
              backgroundColor: 'rgba(12,20,36,0.88)',
              borderColor: isWinner
                ? token.bgHex
                : isBlocked
                  ? 'rgba(251,113,133,0.45)'
                  : 'rgba(255,255,255,0.1)',
            }}
          >
            {/* Player Header + own question (ensures clean rotation & transparent handicap prompt) */}
            <div className="flex items-center justify-between gap-1.5">
              <PlayerTokenBadge
                playerId={playerId}
                score={scores[playerId]}
                handicapped={handicappedSet.has(playerId)}
                compact={compact}
              />
              <span className="truncate rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-extrabold text-[#CBD5E1]">
                {!isEligible
                  ? 'Chờ hòa'
                  : isBlocked
                    ? 'Đã khóa'
                    : q.theoremLabel}
              </span>
            </div>

            <div className="mr-surface-well rounded-xl px-2.5 py-2 text-center">
              <div
                className={`font-black leading-tight text-[#F8FAFC] ${
                  compact ? 'text-sm' : 'text-lg min-[400px]:text-xl'
                }`}
              >
                <DisambiguatedModText text={q.prompt} />
              </div>
              {phase === 'resolved' && hasHandicapSplit && (
                <p className="mt-1 text-[10px] text-[#94A3B8]">
                  <DisambiguatedModText text={q.explanation} />
                </p>
              )}
            </div>

            {/* 4 MCQ Choices */}
            <div className="grid grid-cols-2 gap-1.5">
              {q.options.map((opt) => {
                const isAnswer = phase === 'resolved' && opt === q.answer;
                const isWrongPick = wrongVal === opt;
                const disabled = !isEligible || isBlocked || phase === 'resolved';

                let bg = 'rgba(24,34,53,0.94)';
                let fg = '#F8FAFC';
                let border = 'rgba(255,255,255,0.12)';
                if (isAnswer) {
                  bg = '#009E73';
                  fg = '#000000';
                  border = '#34D399';
                } else if (isWrongPick) {
                  bg = 'rgba(213,94,0,0.28)';
                  fg = '#FDBA74';
                  border = '#D55E00';
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={disabled}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      handleOptionPointerDown(playerId, e.pointerId, e.timeStamp, opt);
                    }}
                    onPointerUp={(e) => releasePointer(e.pointerId)}
                    onPointerCancel={(e) => releasePointer(e.pointerId)}
                    style={{
                      backgroundColor: bg,
                      color: fg,
                      borderColor: border,
                      touchAction: 'manipulation',
                    }}
                    className={`flex items-center justify-center rounded-xl border-2 font-black tabular-nums transition active:scale-[0.97] disabled:opacity-65 ${
                      compact ? 'min-h-[44px] text-base' : 'min-h-[52px] text-xl'
                    }`}
                  >
                    <DisambiguatedModText text={String(opt)} />
                  </button>
                );
              })}
            </div>
          </div>
        );
      }}
    />
  );
}
