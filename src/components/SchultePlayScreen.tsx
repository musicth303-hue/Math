import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSessionGuide } from '../engine/modeGuides';
import {
  SCHULTE_SIZES,
  checkSchulteTap,
  formatSchulteTime,
  generateSchulteGrid,
  type SchulteGrid,
  type SchulteSize,
} from '../engine/schulteEngine';
import {
  calculateQuestionScore,
  summarizeSession,
  type QuestionAttempt,
  type SessionSummary,
} from '../engine/sessionEngine';
import type { LevelRange, ModeId } from '../engine/types';
import { ambientAudio } from '../utils/ambientAudio';
import { playCorrect, playSessionEnd, playWrong } from '../utils/feedback';
import { emitBackdropReaction } from '../utils/mathBackdrop';
import { GuideModal } from './GuideModal';
import { ModeIcon, getModeAccent } from './ModeIcon';

interface SchultePlayScreenProps {
  ratingBefore: number;
  eloBefore: number;
  rangeId: LevelRange['id'];
  schulteBestTimes?: Partial<Record<'3' | '4' | '5', number>>;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  showFirstTimeIntro: boolean;
  onDismissGuide: (mode: ModeId) => void;
  onRecordBestTime: (size: SchulteSize, elapsedMs: number) => void;
  onFinish: (summary: SessionSummary, attempts: QuestionAttempt[]) => void;
  onExit: () => void;
}

function defaultSizeForRange(rangeId: LevelRange['id'], rating: number): SchulteSize {
  if (rangeId === '0-10') return 3;
  if (rangeId === '31-40') return 5;
  if (rangeId === '11-20' || rangeId === '21-30') return 4;
  return rating <= 10 ? 3 : rating <= 26 ? 4 : 5;
}

export function SchultePlayScreen({
  ratingBefore,
  eloBefore,
  rangeId,
  schulteBestTimes,
  soundEnabled,
  hapticsEnabled,
  showFirstTimeIntro,
  onDismissGuide,
  onRecordBestTime,
  onFinish,
  onExit,
}: SchultePlayScreenProps) {
  const guide = useMemo(() => getSessionGuide('schulte'), []);
  const accent = useMemo(() => getModeAccent('schulte'), []);

  const [size, setSize] = useState<SchulteSize>(() =>
    defaultSizeForRange(rangeId, ratingBefore)
  );
  const [grid, setGrid] = useState<SchulteGrid>(() => generateSchulteGrid(size));
  const [expected, setExpected] = useState(1);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [completedMs, setCompletedMs] = useState<number | null>(null);
  const [wrongCell, setWrongCell] = useState<number | null>(null);
  const [errors, setErrors] = useState(0);
  const [introOpen, setIntroOpen] = useState(showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);

  const attemptsRef = useRef<QuestionAttempt[]>([]);
  const runStartRef = useRef<number>(performance.now());
  const tapStartRef = useRef<number>(performance.now());
  const pausedAtRef = useRef<number | null>(null);
  const wrongTimerRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const isNewTimeBestRef = useRef(false);

  const paused = introOpen || helpOpen;
  const bestForSize = schulteBestTimes?.[String(size) as '3' | '4' | '5'];

  useEffect(() => {
    ambientAudio.updateContext({ paused });
  }, [paused]);

  // Stopwatch loop (stops when paused or completed)
  useEffect(() => {
    if (paused || completedMs !== null) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      setElapsedMs((prev) => prev + (now - last));
      last = now;
    }, 50);
    return () => window.clearInterval(id);
  }, [paused, completedMs]);

  useEffect(() => {
    if (paused) {
      if (pausedAtRef.current === null) pausedAtRef.current = performance.now();
    } else if (pausedAtRef.current !== null) {
      const delta = performance.now() - pausedAtRef.current;
      runStartRef.current += delta;
      tapStartRef.current += delta;
      pausedAtRef.current = null;
    }
  }, [paused]);

  useEffect(() => {
    return () => {
      if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current);
    };
  }, []);

  const resetBoard = useCallback((nextSize: SchulteSize) => {
    if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current);
    completedRef.current = false;
    setSize(nextSize);
    setGrid(generateSchulteGrid(nextSize));
    setExpected(1);
    setElapsedMs(0);
    setCompletedMs(null);
    setWrongCell(null);
    setErrors(0);
    isNewTimeBestRef.current = false;
    attemptsRef.current = [];
    runStartRef.current = performance.now();
    tapStartRef.current = performance.now();
  }, []);

  const handleCellTap = (num: number) => {
    if (paused || completedRef.current || completedMs !== null) return;

    const now = performance.now();
    const tapMs = Math.max(100, Math.round(now - tapStartRef.current));
    const res = checkSchulteTap(expected, num, grid.total);
    const levelEq = size === 3 ? 8 : size === 4 ? 20 : 32;

    if (res.ok) {
      const gained = calculateQuestionScore({
        correct: true,
        combo: Math.min(10, expected),
        responseMs: tapMs,
        level: levelEq,
      });

      attemptsRef.current.push({
        question: {
          id: `schulte-${size}-${expected}`,
          mode: 'schulte',
          level: levelEq,
          prompt: `Bảng ${size}×${size} · ô ${expected}`,
          inputType: 'choice',
          answer: String(expected),
          explain: `Tìm ô ${expected} trong ${(tapMs / 1000).toFixed(2)}s.`,
        },
        userAnswer: String(num),
        correct: true,
        responseMs: tapMs,
        score: gained,
      });

      tapStartRef.current = now;
      setExpected(res.nextExpected);

      if (res.completed) {
        completedRef.current = true;
        const totalMs = Math.max(100, Math.round(elapsedMs));
        setCompletedMs(totalMs);
        isNewTimeBestRef.current = bestForSize === undefined || totalMs < bestForSize;
        onRecordBestTime(size, totalMs);
        playSessionEnd(isNewTimeBestRef.current, soundEnabled, hapticsEnabled);
        emitBackdropReaction({ kind: 'combo', combo: 6, accent: accent.hex });
      } else {
        playCorrect(expected, soundEnabled, hapticsEnabled);
        emitBackdropReaction({ kind: expected >= 3 ? 'combo' : 'correct', combo: expected, accent: accent.hex });
      }
    } else {
      attemptsRef.current.push({
        question: {
          id: `schulte-err-${size}-${expected}-${errors + 1}`,
          mode: 'schulte',
          level: levelEq,
          prompt: `Bảng ${size}×${size} · cần ô ${expected}`,
          inputType: 'choice',
          answer: String(expected),
          explain: `Bạn chạm nhầm ô ${num} khi đang cần ${expected}.`,
        },
        userAnswer: String(num),
        correct: false,
        responseMs: tapMs,
        score: 0,
      });

      playWrong(soundEnabled, hapticsEnabled);
      emitBackdropReaction({ kind: 'wrong', accent: '#FB7185' });
      setErrors((e) => e + 1);
      setWrongCell(num);
      if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = window.setTimeout(() => setWrongCell(null), 240);
    }
  };

  const handleFinishSummary = () => {
    const summary = summarizeSession({
      mode: 'schulte',
      ratingBefore,
      eloBefore,
      durationSec: completedMs ? Math.round(completedMs / 1000) : Math.round(elapsedMs / 1000),
      attempts: attemptsRef.current,
    });
    onFinish(summary, attemptsRef.current);
  };

  const handleIntroClose = (dontShowAgain?: boolean) => {
    if (dontShowAgain) onDismissGuide('schulte');
    setIntroOpen(false);
    resetBoard(size);
  };

  const gridColsClass =
    size === 3 ? 'grid-cols-3' : size === 4 ? 'grid-cols-4' : 'grid-cols-5';
  const cellTextClass =
    size === 3 ? 'text-4xl' : size === 4 ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl';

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

        <div className="flex items-center gap-1.5">
          <div className="mr-surface-recessed flex rounded-xl p-1">
            {SCHULTE_SIZES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => resetBoard(s)}
                className={`min-h-[30px] rounded-lg px-2.5 text-xs font-bold transition ${
                  size === s
                    ? 'mr-bevel-highlight bg-[#4ADE80] text-[#060B14]'
                    : 'text-[#94A3B8] active:text-[#F8FAFC]'
                }`}
              >
                {s}×{s}
              </button>
            ))}
          </div>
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

      {/* Status Bar */}
      <section className="mr-surface-recessed mt-3 grid grid-cols-3 gap-2 rounded-2xl p-3 text-center">
        <div>
          <p className="text-[10px] font-medium text-[#94A3B8]">Tìm số</p>
          <p
            className="mt-0.5 text-xl font-extrabold tabular-nums"
            style={{ color: accent.hex }}
          >
            {completedMs !== null ? '✓' : `${expected}/${grid.total}`}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-medium text-[#94A3B8]">Thời gian</p>
          <p className="mt-0.5 text-xl font-extrabold text-[#F8FAFC] tabular-nums">
            {formatSchulteTime(completedMs ?? elapsedMs)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-medium text-[#94A3B8]">Kỷ lục {size}×{size}</p>
          <p className="mt-0.5 text-base font-extrabold text-[#FBBF24] tabular-nums">
            {bestForSize !== undefined ? formatSchulteTime(bestForSize) : '—'}
          </p>
        </div>
      </section>

      {/* Schulte Grid */}
      <main className="mt-4 flex flex-1 flex-col items-center justify-center">
        <div className="mr-surface-badge mb-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold" style={{ color: accent.hex }}>
          <ModeIcon mode="schulte" className="h-3.5 w-3.5" />
          <span>
            Giữ mắt gần tâm · Chạm 1 → {grid.total}
            {errors > 0 ? ` · Nhầm ${errors}` : ''}
          </span>
        </div>

        <div className="mr-surface-raised w-full max-w-[392px] rounded-[24px] p-2.5">
          <div className={`grid w-full gap-2 ${gridColsClass}`}>
            {grid.cells.map((num) => {
              const done = num < expected;
              const isWrong = wrongCell === num;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={paused || completedMs !== null || done}
                  onClick={() => handleCellTap(num)}
                  className={`flex aspect-square items-center justify-center rounded-2xl font-extrabold tabular-nums transition select-none ${cellTextClass} ${
                    done
                      ? 'mr-surface-recessed text-[#4ADE80]/60'
                      : isWrong
                        ? 'animate-mr-shake border border-[#FB7185] bg-[#FB7185]/25 text-[#FB7185]'
                        : 'mr-surface-key text-[#F8FAFC]'
                  }`}
                >
                  {num}
                </button>
              );
            })}
          </div>
        </div>

        {completedMs !== null && (
          <div className="mr-surface-raised animate-mr-pop mt-5 w-full rounded-[26px] p-4 text-center" style={{ borderColor: accent.border }}>
            {isNewTimeBestRef.current && (
              <span className="mr-surface-badge mb-1.5 inline-block rounded-full px-3 py-0.5 text-[11px] font-extrabold text-[#FBBF24]" style={{ borderColor: 'rgba(251, 191, 36, 0.5)', color: '#FBBF24' }}>
                ★ Kỷ lục thời gian mới!
              </span>
            )}
            <p className="text-xs text-[#94A3B8]">Hoàn thành bảng {size}×{size}</p>
            <p className="mt-1 text-4xl font-extrabold text-[#4ADE80] tabular-nums">
              {formatSchulteTime(completedMs)}
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Số lần chạm nhầm: <span className="font-bold text-[#E2E8F0]">{errors}</span>
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => resetBoard(size)}
                className="mr-surface-key min-h-[48px] rounded-2xl text-sm font-bold text-[#E2E8F0]"
              >
                Lưới mới
              </button>
              <button
                type="button"
                onClick={handleFinishSummary}
                style={{
                  backgroundColor: accent.hex,
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45), 0 4px 0 rgba(4,8,16,0.9)',
                }}
                className="min-h-[48px] rounded-2xl text-sm font-extrabold text-[#060B14] transition-transform active:translate-y-[2px]"
              >
                Lưu &amp; Tổng kết
              </button>
            </div>
          </div>
        )}
      </main>

      {introOpen && (
        <GuideModal guide={guide} variant="intro" onClose={handleIntroClose} />
      )}
      {helpOpen && (
        <GuideModal guide={guide} variant="info" onClose={() => setHelpOpen(false)} />
      )}
    </div>
  );
}
