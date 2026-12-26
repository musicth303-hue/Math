import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSessionGuide } from '../engine/modeGuides';
import {
  calculateQuestionScore,
  summarizeSession,
  type QuestionAttempt,
  type SessionSummary,
} from '../engine/sessionEngine';
import {
  SUMPLETE_SIZES,
  createEmptySumpleteMarks,
  cycleSumpleteMark,
  evaluateSumpleteState,
  formatSumpleteTime,
  generateSumpletePuzzle,
  type SumpleteMark,
  type SumpletePuzzle,
  type SumpleteSize,
} from '../engine/sumpleteEngine';
import type { LevelRange, ModeId } from '../engine/types';
import { ambientAudio } from '../utils/ambientAudio';
import { playCorrect, playSessionEnd, playTap } from '../utils/feedback';
import { emitBackdropReaction } from '../utils/mathBackdrop';
import { GuideModal } from './GuideModal';
import { ModeIcon, getModeAccent } from './ModeIcon';

interface SumpletePlayScreenProps {
  ratingBefore: number;
  eloBefore: number;
  rangeId: LevelRange['id'];
  sumpleteBestTimes?: Partial<Record<'3' | '4' | '5', number>>;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  showFirstTimeIntro: boolean;
  onDismissGuide: (mode: ModeId) => void;
  onRecordBestTime: (size: SumpleteSize, elapsedMs: number) => void;
  onFinish: (summary: SessionSummary, attempts: QuestionAttempt[]) => void;
  onExit: () => void;
}

function defaultSizeForRange(rangeId: LevelRange['id'], rating: number): SumpleteSize {
  if (rangeId === '0-10') return 3;
  if (rangeId === '31-40') return 5;
  if (rangeId === '11-20' || rangeId === '21-30') return 4;
  return rating <= 10 ? 3 : rating <= 26 ? 4 : 5;
}

function cloneMarks(marks: SumpleteMark[][]): SumpleteMark[][] {
  return marks.map((row) => row.slice());
}

export function SumpletePlayScreen({
  ratingBefore,
  eloBefore,
  rangeId,
  sumpleteBestTimes,
  soundEnabled,
  hapticsEnabled,
  showFirstTimeIntro,
  onDismissGuide,
  onRecordBestTime,
  onFinish,
  onExit,
}: SumpletePlayScreenProps) {
  const guide = useMemo(() => getSessionGuide('sumplete'), []);
  const accent = useMemo(() => getModeAccent('sumplete'), []);

  const [size, setSize] = useState<SumpleteSize>(() =>
    defaultSizeForRange(rangeId, ratingBefore)
  );
  const [puzzle, setPuzzle] = useState<SumpletePuzzle>(() =>
    generateSumpletePuzzle(size, ratingBefore)
  );
  const [marks, setMarks] = useState<SumpleteMark[][]>(() =>
    createEmptySumpleteMarks(size)
  );
  const [undoStack, setUndoStack] = useState<SumpleteMark[][][]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [completedMs, setCompletedMs] = useState<number | null>(null);
  const [introOpen, setIntroOpen] = useState(showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);

  const attemptsRef = useRef<QuestionAttempt[]>([]);
  const completedRef = useRef(false);
  const isNewTimeBestRef = useRef(false);

  const paused = introOpen || helpOpen;
  const bestForSize = sumpleteBestTimes?.[String(size) as '3' | '4' | '5'];

  useEffect(() => {
    ambientAudio.updateContext({ paused });
  }, [paused]);

  const evaluation = useMemo(
    () => evaluateSumpleteState(puzzle, marks),
    [puzzle, marks]
  );

  const matchedCount = useMemo(
    () =>
      evaluation.rowMatched.filter(Boolean).length +
      evaluation.colMatched.filter(Boolean).length,
    [evaluation]
  );

  useEffect(() => {
    if (paused || completedMs !== null) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      setElapsedMs((prev) => prev + (now - last));
      last = now;
    }, 100);
    return () => window.clearInterval(id);
  }, [paused, completedMs]);

  const startNewBoard = useCallback(
    (nextSize: SumpleteSize) => {
      completedRef.current = false;
      setSize(nextSize);
      setPuzzle(generateSumpletePuzzle(nextSize, ratingBefore));
      setMarks(createEmptySumpleteMarks(nextSize));
      setUndoStack([]);
      setElapsedMs(0);
      setCompletedMs(null);
      isNewTimeBestRef.current = false;
    },
    [ratingBefore]
  );

  const handleCellTap = (r: number, c: number) => {
    if (paused || completedRef.current || completedMs !== null) return;
    playTap(soundEnabled, hapticsEnabled);

    const prevSnapshot = cloneMarks(marks);
    const nextMarks = cloneMarks(marks);
    nextMarks[r][c] = cycleSumpleteMark(nextMarks[r][c]);

    setUndoStack((stack) => [...stack.slice(-30), prevSnapshot]);
    setMarks(nextMarks);

    const nextEval = evaluateSumpleteState(puzzle, nextMarks);
    if (nextEval.isSolved) {
      completedRef.current = true;
      const totalMs = Math.max(500, Math.round(elapsedMs));
      const levelEq = size === 3 ? 10 : size === 4 ? 22 : 34;
      const gained = calculateQuestionScore({
        correct: true,
        combo: 1,
        responseMs: Math.min(totalMs, 38000),
        level: levelEq,
      });

      attemptsRef.current.push({
        question: {
          id: `sumplete-${size}-${attemptsRef.current.length}`,
          mode: 'sumplete',
          level: levelEq,
          prompt: `Sumplete ${size}×${size}`,
          inputType: 'choice',
          answer: `${size}×${size}`,
          explain: `Hoàn thành lưới ${size}×${size} trong ${formatSumpleteTime(totalMs)}.`,
        },
        userAnswer: formatSumpleteTime(totalMs),
        correct: true,
        responseMs: totalMs,
        score: gained,
      });

      setCompletedMs(totalMs);
      isNewTimeBestRef.current = bestForSize === undefined || totalMs < bestForSize;
      onRecordBestTime(size, totalMs);
      playSessionEnd(isNewTimeBestRef.current, soundEnabled, hapticsEnabled);
      emitBackdropReaction({ kind: 'combo', combo: 6, accent: accent.hex });
    } else if (
      (nextEval.rowMatched[r] && !evaluation.rowMatched[r]) ||
      (nextEval.colMatched[c] && !evaluation.colMatched[c])
    ) {
      playCorrect(2, soundEnabled, hapticsEnabled);
      emitBackdropReaction({ kind: 'correct', combo: 2, accent: accent.hex });
    }
  };

  const handleUndo = () => {
    if (paused || completedMs !== null || undoStack.length === 0) return;
    playTap(soundEnabled, hapticsEnabled);
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setMarks(prev);
  };

  const handleResetMarks = () => {
    if (paused || completedMs !== null) return;
    playTap(soundEnabled, hapticsEnabled);
    setUndoStack((s) => [...s.slice(-30), cloneMarks(marks)]);
    setMarks(createEmptySumpleteMarks(size));
  };

  const handleFinishSummary = () => {
    const summary = summarizeSession({
      mode: 'sumplete',
      ratingBefore,
      eloBefore,
      durationSec: completedMs ? Math.round(completedMs / 1000) : Math.round(elapsedMs / 1000),
      attempts: attemptsRef.current,
    });
    onFinish(summary, attemptsRef.current);
  };

  const handleIntroClose = (dontShowAgain?: boolean) => {
    if (dontShowAgain) onDismissGuide('sumplete');
    setIntroOpen(false);
    setElapsedMs(0);
  };

  const cellTextClass =
    size === 3 ? 'text-2xl' : size === 4 ? 'text-xl' : 'text-lg';
  const targetTextClass =
    size === 3 ? 'text-base' : size === 4 ? 'text-sm' : 'text-xs';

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

        <div className="mr-surface-recessed flex rounded-xl p-1">
          {SUMPLETE_SIZES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => startNewBoard(s)}
              className={`min-h-[30px] rounded-lg px-2.5 text-xs font-bold transition ${
                size === s
                  ? 'mr-bevel-highlight bg-[#14B8A6] text-[#060B14]'
                  : 'text-[#94A3B8] active:text-[#F8FAFC]'
              }`}
            >
              {s}×{s}
            </button>
          ))}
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
      <section className="mr-surface-recessed mt-3 grid grid-cols-3 gap-2 rounded-2xl p-2.5 text-center tabular-nums">
        <div>
          <p className="text-[10px] font-medium text-[#94A3B8]">Khớp tổng</p>
          <p className="text-lg font-extrabold" style={{ color: accent.hex }}>
            {matchedCount}/{size * 2}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-medium text-[#94A3B8]">Thời gian</p>
          <p className="text-lg font-extrabold text-[#F8FAFC]">
            {formatSumpleteTime(completedMs ?? elapsedMs)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-medium text-[#94A3B8]">Kỷ lục {size}×{size}</p>
          <p className="text-base font-extrabold text-[#FBBF24]">
            {bestForSize !== undefined ? formatSumpleteTime(bestForSize) : '—'}
          </p>
        </div>
      </section>

      {/* Board */}
      <main className="mt-4 flex flex-1 flex-col items-center justify-center">
        <div className="mr-surface-badge mb-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold text-[#CBD5E1]">
          <ModeIcon mode="sumplete" className="h-3.5 w-3.5" />
          <span>Chạm: Trống → Gạch đỏ → Giữ xanh ngọc</span>
        </div>

        <div className="mr-surface-raised w-full max-w-[404px] rounded-[24px] p-2.5">
          <div
            className="grid w-full gap-1.5"
            style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr)) 46px` }}
          >
            {puzzle.grid.map((row, r) => (
              <div key={`r-${r}`} className="contents">
                {row.map((val, c) => {
                  const mark = marks[r][c];
                  const isCross = mark === 1;
                  const isKeep = mark === 2;
                  return (
                    <button
                      key={`cell-${r}-${c}`}
                      type="button"
                      disabled={paused || completedMs !== null}
                      onClick={() => handleCellTap(r, c)}
                      aria-label={`Ô hàng ${r + 1} cột ${c + 1} giá trị ${val} trạng thái ${
                        isCross ? 'gạch' : isKeep ? 'giữ' : 'trống'
                      }`}
                      className={`relative flex aspect-square items-center justify-center rounded-xl font-extrabold tabular-nums transition select-none active:scale-95 ${cellTextClass} ${
                        isCross
                          ? 'mr-surface-well text-[#FB7185]/45 line-through'
                          : isKeep
                            ? 'border border-[#14B8A6] bg-[#14B8A6]/22 text-[#5EEAD4] shadow-sm'
                            : 'mr-surface-key text-[#F8FAFC]'
                      }`}
                    >
                      {val}
                      {isKeep && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-1 rounded-lg border-2 border-[#2DD4BF]/80"
                        />
                      )}
                      {isCross && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 flex items-center justify-center text-2xl font-light text-[#FB7185]/70"
                        >
                          ×
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* Row target */}
                <div
                  className={`flex aspect-square items-center justify-center rounded-xl border font-extrabold tabular-nums transition ${targetTextClass} ${
                    evaluation.rowMatched[r]
                      ? 'border-[#34D399]/60 bg-[#34D399]/20 text-[#34D399]'
                      : evaluation.rowSums[r] < puzzle.rowTargets[r]
                        ? 'border-[#FBBF24]/40 bg-[#FBBF24]/12 text-[#FBBF24]'
                        : 'mr-surface-well text-[#CBD5E1]'
                  }`}
                >
                  {puzzle.rowTargets[r]}
                </div>
              </div>
            ))}

            {/* Column targets */}
            {puzzle.colTargets.map((target, c) => (
              <div
                key={`col-${c}`}
                className={`flex min-h-[42px] items-center justify-center rounded-xl border font-extrabold tabular-nums transition ${targetTextClass} ${
                  evaluation.colMatched[c]
                    ? 'border-[#34D399]/60 bg-[#34D399]/20 text-[#34D399]'
                    : evaluation.colSums[c] < target
                      ? 'border-[#FBBF24]/40 bg-[#FBBF24]/12 text-[#FBBF24]'
                      : 'mr-surface-well text-[#CBD5E1]'
                }`}
              >
                {target}
              </div>
            ))}
            <div aria-hidden="true" className="flex items-center justify-center text-[10px] font-bold text-[#64748B]">
              Σ
            </div>
          </div>
        </div>

        {/* Action controls */}
        <div className="mt-4 grid w-full max-w-[404px] grid-cols-3 gap-2">
          <button
            type="button"
            disabled={paused || completedMs !== null || undoStack.length === 0}
            onClick={handleUndo}
            className="mr-surface-key min-h-[46px] rounded-xl text-xs font-bold text-[#E2E8F0] disabled:opacity-40"
          >
            ↶ Hoàn tác
          </button>
          <button
            type="button"
            disabled={paused || completedMs !== null}
            onClick={handleResetMarks}
            className="mr-surface-key min-h-[46px] rounded-xl text-xs font-bold text-[#FBBF24] disabled:opacity-40"
          >
            Đặt lại
          </button>
          <button
            type="button"
            disabled={paused}
            onClick={() => startNewBoard(size)}
            className="mr-surface-key min-h-[46px] rounded-xl text-xs font-bold text-[#14B8A6]"
          >
            Bàn mới
          </button>
        </div>

        {completedMs !== null && (
          <div
            className="mr-surface-raised animate-mr-pop mt-5 w-full rounded-[26px] p-4 text-center"
            style={{ borderColor: accent.border }}
          >
            {isNewTimeBestRef.current && (
              <span className="mr-surface-badge mb-1.5 inline-block rounded-full px-3 py-0.5 text-[11px] font-extrabold text-[#FBBF24]" style={{ borderColor: 'rgba(251, 191, 36, 0.5)', color: '#FBBF24' }}>
                ★ Kỷ lục thời gian mới!
              </span>
            )}
            <p className="text-xs text-[#94A3B8]">Hoàn thành Sumplete {size}×{size}</p>
            <p className="mt-1 text-3xl font-extrabold text-[#34D399] tabular-nums">
              {formatSumpleteTime(completedMs)}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => startNewBoard(size)}
                className="mr-surface-key min-h-[48px] rounded-2xl text-sm font-bold text-[#E2E8F0]"
              >
                Bàn tiếp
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
