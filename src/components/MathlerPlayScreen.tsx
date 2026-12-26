import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MATHLER_MAX_ATTEMPTS,
  evaluateMathlerGuess,
  formatMathlerDisplay,
  generateMathlerPuzzle,
  toDisplayMathlerChar,
  validateMathlerGuess,
  type MathlerPuzzle,
  type MathlerTileStatus,
} from '../engine/mathlerEngine';
import { getSessionGuide } from '../engine/modeGuides';
import { randInt } from '../engine/rng';
import {
  calculateQuestionScore,
  summarizeSession,
  type QuestionAttempt,
  type SessionSummary,
} from '../engine/sessionEngine';
import type { LevelRange, ModeId } from '../engine/types';
import { ambientAudio } from '../utils/ambientAudio';
import { playCorrect, playSessionEnd, playTap, playWrong } from '../utils/feedback';
import { emitBackdropReaction } from '../utils/mathBackdrop';
import { GuideModal } from './GuideModal';
import { ModeIcon, getModeAccent } from './ModeIcon';

interface MathlerPlayScreenProps {
  ratingBefore: number;
  eloBefore: number;
  rangeId: LevelRange['id'];
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  showFirstTimeIntro: boolean;
  onDismissGuide: (mode: ModeId) => void;
  onFinish: (summary: SessionSummary, attempts: QuestionAttempt[]) => void;
  onExit: () => void;
}

interface GuessRow {
  expr: string;
  statuses: MathlerTileStatus[];
}

const KEY_PRIORITY: Record<MathlerTileStatus, number> = {
  absent: 1,
  present: 2,
  correct: 3,
};

const DIGIT_KEYS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
const OP_KEYS = ['+', '-', '*', '/'] as const;

function pickLevel(rating: number, rangeId: LevelRange['id']): number {
  if (rangeId === '0-10') return randInt(0, 10);
  if (rangeId === '11-20') return randInt(11, 20);
  if (rangeId === '21-30') return randInt(21, 30);
  if (rangeId === '31-40') return randInt(31, 40);
  return Math.max(0, Math.min(40, rating + randInt(-2, 2)));
}

function tileClasses(status?: MathlerTileStatus): string {
  if (status === 'correct') {
    return 'border-[#10B981] bg-[#10B981] text-[#052E1E]';
  }
  if (status === 'present') {
    return 'border-[#F59E0B] bg-[#F59E0B] text-[#291700]';
  }
  if (status === 'absent') {
    return 'border-white/10 bg-[#1E293B] text-[#94A3B8]';
  }
  return 'border-white/12 bg-[#0E1629]/80 text-[#F8FAFC]';
}

function keyClasses(status?: MathlerTileStatus): string {
  if (status === 'correct') {
    return 'border-[#059669] bg-[#10B981] text-[#052E1E]';
  }
  if (status === 'present') {
    return 'border-[#D97706] bg-[#F59E0B] text-[#291700]';
  }
  if (status === 'absent') {
    return 'border-white/5 bg-[#0F172A]/80 text-[#475569]';
  }
  return 'border-white/10 border-b-[#050914] bg-[#141F36] text-[#F1F5F9]';
}

export function MathlerPlayScreen({
  ratingBefore,
  eloBefore,
  rangeId,
  soundEnabled,
  hapticsEnabled,
  showFirstTimeIntro,
  onDismissGuide,
  onFinish,
  onExit,
}: MathlerPlayScreenProps) {
  const guide = useMemo(() => getSessionGuide('mathler'), []);
  const accent = useMemo(() => getModeAccent('mathler'), []);

  const [introOpen, setIntroOpen] = useState(showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);

  const [puzzle, setPuzzle] = useState<MathlerPuzzle>(() =>
    generateMathlerPuzzle(pickLevel(ratingBefore, rangeId))
  );
  const [rows, setRows] = useState<GuessRow[]>([]);
  const [currentGuess, setCurrentGuess] = useState('');
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [score, setScore] = useState(0);
  const [wins, setWins] = useState(0);

  const attemptsRef = useRef<QuestionAttempt[]>([]);
  const roundStartRef = useRef<number>(performance.now());
  const pausedAtRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const endedRef = useRef(false);

  const paused = introOpen || helpOpen;

  useEffect(() => {
    ambientAudio.updateContext({ paused });
  }, [paused]);

  useEffect(() => {
    if (paused) {
      if (pausedAtRef.current === null) pausedAtRef.current = performance.now();
    } else if (pausedAtRef.current !== null) {
      const delta = performance.now() - pausedAtRef.current;
      roundStartRef.current += delta;
      pausedAtRef.current = null;
    }
  }, [paused]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const keyStatusMap = useMemo(() => {
    const map = new Map<string, MathlerTileStatus>();
    for (const row of rows) {
      for (let i = 0; i < row.expr.length; i++) {
        const ch = row.expr[i];
        const st = row.statuses[i];
        const prev = map.get(ch);
        if (!prev || KEY_PRIORITY[st] > KEY_PRIORITY[prev]) {
          map.set(ch, st);
        }
      }
    }
    return map;
  }, [rows]);

  const startNextPuzzle = useCallback(() => {
    endedRef.current = false;
    setPuzzle(generateMathlerPuzzle(pickLevel(ratingBefore, rangeId)));
    setRows([]);
    setCurrentGuess('');
    setStatus('playing');
    setErrorMsg(null);
    roundStartRef.current = performance.now();
  }, [ratingBefore, rangeId]);

  const triggerShake = (msg: string) => {
    setErrorMsg(msg);
    setShake(true);
    if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => {
      shakeTimerRef.current = null;
      setShake(false);
    }, 260);
    playWrong(soundEnabled, hapticsEnabled);
  };

  const handleKey = (ch: string) => {
    if (paused || endedRef.current || status !== 'playing') return;
    if (currentGuess.length >= puzzle.length) return;
    playTap(soundEnabled, hapticsEnabled);
    setErrorMsg(null);
    setCurrentGuess((curr) => curr + ch);
  };

  const handleBackspace = () => {
    if (paused || endedRef.current || status !== 'playing' || currentGuess.length === 0) return;
    playTap(soundEnabled, hapticsEnabled);
    setErrorMsg(null);
    setCurrentGuess((curr) => curr.slice(0, -1));
  };

  const handleSubmit = () => {
    if (paused || endedRef.current || status !== 'playing') return;
    const check = validateMathlerGuess(currentGuess, puzzle.target, puzzle.length);
    if (!check.valid) {
      triggerShake(check.reason ?? 'Biểu thức chưa hợp lệ.');
      return;
    }

    const evalStatuses = evaluateMathlerGuess(puzzle.secret, currentGuess);
    const nextRows = [...rows, { expr: currentGuess, statuses: evalStatuses }];
    const isWin = evalStatuses.every((s) => s === 'correct');
    const isLoss = !isWin && nextRows.length >= MATHLER_MAX_ATTEMPTS;

    setRows(nextRows);
    setCurrentGuess('');
    setErrorMsg(null);

    if (isWin || isLoss) {
      endedRef.current = true;
      const responseMs = Math.max(500, Math.round(performance.now() - roundStartRef.current));
      const bonusTurns = Math.max(1, MATHLER_MAX_ATTEMPTS - nextRows.length + 1);
      const gained = isWin
        ? calculateQuestionScore({
            correct: true,
            combo: bonusTurns,
            responseMs: Math.min(responseMs, 15000),
            level: puzzle.level,
          })
        : 0;

      attemptsRef.current.push({
        question: {
          id: puzzle.id,
          mode: 'mathler',
          level: puzzle.level,
          prompt: `Mathler = ${puzzle.target} (${puzzle.length} ký tự)`,
          inputType: 'choice',
          answer: formatMathlerDisplay(puzzle.secret),
          explain: `Đáp án đúng: ${formatMathlerDisplay(puzzle.secret)} = ${puzzle.target}.`,
        },
        userAnswer: formatMathlerDisplay(currentGuess),
        correct: isWin,
        responseMs,
        score: gained,
      });

      if (isWin) {
        setStatus('won');
        setWins((w) => w + 1);
        setScore((s) => s + gained);
        playSessionEnd(true, soundEnabled, hapticsEnabled);
        emitBackdropReaction({ kind: 'combo', combo: 6, accent: accent.hex });
      } else {
        setStatus('lost');
        playWrong(soundEnabled, hapticsEnabled);
        emitBackdropReaction({ kind: 'wrong', accent: '#FB7185' });
      }
    } else {
      playCorrect(1, soundEnabled, hapticsEnabled);
      emitBackdropReaction({ kind: 'correct', combo: 1, accent: accent.hex });
    }
  };

  const handleFinishSummary = () => {
    const summary = summarizeSession({
      mode: 'mathler',
      ratingBefore,
      eloBefore,
      durationSec: null,
      attempts: attemptsRef.current,
    });
    onFinish(summary, attemptsRef.current);
  };

  const handleIntroClose = (dontShowAgain?: boolean) => {
    if (dontShowAgain) onDismissGuide('mathler');
    setIntroOpen(false);
    roundStartRef.current = performance.now();
  };

  const gridColsStyle = {
    gridTemplateColumns: `repeat(${puzzle.length}, minmax(0, 1fr))`,
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 pt-3 pb-24">
      <header className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          aria-label="Thoát về trang chủ"
          className="mr-surface-key flex h-10 shrink-0 items-center justify-center rounded-xl px-3 text-xs font-bold text-[#E2E8F0]"
        >
          ← Thoát
        </button>

        <div className="mr-surface-badge flex items-center gap-1.5 rounded-full px-3 py-1">
          <ModeIcon mode="mathler" className="h-4 w-4" />
          <span className="text-xs font-extrabold text-[#F8FAFC]">Mathler</span>
          <span
            className="rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
            style={{ backgroundColor: accent.softBg, color: accent.hex }}
          >
            {puzzle.length} ký tự
          </span>
        </div>

        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          aria-label="Xem cách rèn đúng"
          className="mr-surface-key flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-[#CBD5E1]"
        >
          ?
        </button>
      </header>

      {/* Target Banner */}
      <section
        className="mr-surface-raised relative mt-2.5 flex items-center justify-between overflow-hidden rounded-2xl px-4 py-2.5"
        style={{ borderColor: accent.border }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ backgroundColor: accent.hex }}
        />
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#94A3B8]">
            Tìm biểu thức ẩn bằng
          </p>
          <p
            className="text-2xl leading-tight font-extrabold tabular-nums"
            style={{ color: accent.hex }}
          >
            = {puzzle.target}
          </p>
        </div>
        <div className="mr-surface-well rounded-xl px-3 py-1.5 text-right tabular-nums">
          <p className="text-[10px] text-[#94A3B8]">Thắng {wins} · Điểm</p>
          <p className="text-lg font-extrabold text-[#FBBF24]">{score}</p>
        </div>
      </section>

      {/* 6-Row Grid */}
      <section className="mr-surface-raised mx-auto mt-3 flex w-full max-w-[356px] flex-col gap-1.5 rounded-[22px] p-2.5">
        {Array.from({ length: MATHLER_MAX_ATTEMPTS }).map((_, rIdx) => {
          const submitted = rows[rIdx];
          const isCurrent = !submitted && rIdx === rows.length && status === 'playing';
          const text = submitted ? submitted.expr : isCurrent ? currentGuess : '';
          return (
            <div
              key={`row-${rIdx}`}
              className={`grid gap-1.5 ${isCurrent && shake ? 'animate-mr-shake' : ''}`}
              style={gridColsStyle}
            >
              {Array.from({ length: puzzle.length }).map((__, cIdx) => {
                const rawCh = text[cIdx] ?? '';
                const tileStatus = submitted?.statuses[cIdx];
                return (
                  <div
                    key={`tile-${rIdx}-${cIdx}`}
                    className={`flex aspect-square items-center justify-center rounded-xl border text-2xl font-extrabold tabular-nums transition ${
                      tileStatus ? tileClasses(tileStatus) : 'mr-surface-well text-[#F8FAFC]'
                    } ${isCurrent && rawCh ? 'border-[#F97316]/80' : ''}`}
                  >
                    {rawCh ? toDisplayMathlerChar(rawCh) : ''}
                  </div>
                );
              })}
            </div>
          );
        })}
      </section>

      {/* Inline Feedback / Validation Error */}
      <div className="mt-2 min-h-[26px] text-center">
        {errorMsg && (
          <p className="mr-surface-recessed inline-block rounded-lg px-3 py-1 text-xs font-bold text-[#FB7185]" style={{ borderColor: 'rgba(251,113,133,0.4)' }}>
            {errorMsg}
          </p>
        )}
        {status === 'won' && (
          <p className="mr-surface-recessed inline-block rounded-lg px-3 py-1 text-xs font-extrabold text-[#34D399]" style={{ borderColor: 'rgba(52,211,153,0.4)' }}>
            Tuyệt vời! Đoán trúng sau {rows.length}/{MATHLER_MAX_ATTEMPTS} lượt.
          </p>
        )}
        {status === 'lost' && (
          <p className="mr-surface-recessed inline-block rounded-lg px-3 py-1 text-xs font-bold text-[#FB7185] tabular-nums" style={{ borderColor: 'rgba(251,113,133,0.4)' }}>
            Hết lượt! Đáp án là: <span className="font-mono text-[#FBBF24]">{formatMathlerDisplay(puzzle.secret)}</span>
          </p>
        )}
      </div>

      {/* Mini Built-in Mathler Keypad */}
      {status === 'playing' ? (
        <section className="mr-surface-recessed mt-2 select-none space-y-2 rounded-[22px] p-2">
          <div className="grid grid-cols-5 gap-1.5">
            {DIGIT_KEYS.map((d) => {
              const st = keyStatusMap.get(d);
              return (
                <button
                  key={d}
                  type="button"
                  disabled={paused}
                  onClick={() => handleKey(d)}
                  className={`flex min-h-[48px] items-center justify-center rounded-xl text-xl font-extrabold tabular-nums transition active:translate-y-[2px] ${
                    st ? `border border-b-4 active:border-b-2 ${keyClasses(st)}` : 'mr-surface-key text-[#F8FAFC]'
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {OP_KEYS.map((op) => {
              const st = keyStatusMap.get(op);
              return (
                <button
                  key={op}
                  type="button"
                  disabled={paused}
                  onClick={() => handleKey(op)}
                  className={`flex min-h-[50px] items-center justify-center rounded-xl text-xl font-extrabold transition active:translate-y-[2px] ${
                    st ? `border border-b-4 active:border-b-2 ${keyClasses(st)}` : 'mr-surface-key text-[#F8FAFC]'
                  }`}
                >
                  {toDisplayMathlerChar(op)}
                </button>
              );
            })}
            <button
              type="button"
              disabled={paused || currentGuess.length === 0}
              onClick={handleBackspace}
              aria-label="Xóa một ký tự"
              className="mr-surface-key col-span-2 flex min-h-[50px] items-center justify-center rounded-xl text-xs font-extrabold text-[#FB7185] disabled:opacity-45"
            >
              ⌫ Xóa
            </button>
          </div>

          <button
            type="button"
            disabled={paused || currentGuess.length !== puzzle.length}
            onClick={handleSubmit}
            style={
              currentGuess.length === puzzle.length
                ? {
                    backgroundColor: accent.hex,
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45), 0 4px 0 rgba(4,8,16,0.9)',
                  }
                : undefined
            }
            className={`min-h-[52px] w-full rounded-2xl text-base font-extrabold transition-transform ${
              currentGuess.length === puzzle.length
                ? 'text-[#060B14] active:translate-y-[2px]'
                : 'mr-surface-well text-[#64748B]'
            }`}
          >
            Thử ({currentGuess.length}/{puzzle.length})
          </button>
        </section>
      ) : (
        <section className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={startNextPuzzle}
            style={{
              backgroundColor: accent.hex,
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45), 0 4px 0 rgba(4,8,16,0.9)',
            }}
            className="min-h-[52px] rounded-2xl text-sm font-extrabold text-[#060B14] transition-transform active:translate-y-[2px]"
          >
            Ván tiếp theo →
          </button>
          <button
            type="button"
            onClick={handleFinishSummary}
            className="mr-surface-key min-h-[52px] rounded-2xl text-sm font-bold text-[#2DD4BF]"
          >
            Lưu &amp; Tổng kết
          </button>
        </section>
      )}

      {status === 'playing' && (
        <button
          type="button"
          onClick={handleFinishSummary}
          className="mr-surface-key mt-2.5 min-h-[42px] w-full rounded-xl text-xs font-semibold text-[#CBD5E1]"
        >
          Lưu &amp; Tổng kết phiên
        </button>
      )}

      {introOpen && (
        <GuideModal guide={guide} variant="intro" onClose={handleIntroClose} />
      )}
      {helpOpen && (
        <GuideModal guide={guide} variant="info" onClose={() => setHelpOpen(false)} />
      )}
    </div>
  );
}
