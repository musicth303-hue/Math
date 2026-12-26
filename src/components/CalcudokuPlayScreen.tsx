import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CALCUDOKU_SIZES,
  createEmptyCalcudokuGrid,
  evaluateCalcudokuGrid,
  formatCalcudokuTime,
  generateCalcudokuPuzzle,
  type CalcudokuCage,
  type CalcudokuPuzzle,
  type CalcudokuSize,
} from '../engine/calcudokuEngine';
import { getSessionGuide } from '../engine/modeGuides';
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

interface CalcudokuPlayScreenProps {
  ratingBefore: number;
  eloBefore: number;
  rangeId: LevelRange['id'];
  calcudokuBestTimes?: Partial<Record<'3' | '4', number>>;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  showFirstTimeIntro: boolean;
  onDismissGuide: (mode: ModeId) => void;
  onRecordBestTime: (size: CalcudokuSize, elapsedMs: number) => void;
  onFinish: (summary: SessionSummary, attempts: QuestionAttempt[]) => void;
  onExit: () => void;
}

function defaultSizeForRange(rangeId: LevelRange['id'], rating: number): CalcudokuSize {
  if (rangeId === '0-10') return 3;
  if (rangeId === '11-20' || rangeId === '21-30' || rangeId === '31-40') return 4;
  return rating <= 12 ? 3 : 4;
}

function cloneGrid(grid: number[][]): number[][] {
  return grid.map((row) => row.slice());
}

export function CalcudokuPlayScreen({
  ratingBefore,
  eloBefore,
  rangeId,
  calcudokuBestTimes,
  soundEnabled,
  hapticsEnabled,
  showFirstTimeIntro,
  onDismissGuide,
  onRecordBestTime,
  onFinish,
  onExit,
}: CalcudokuPlayScreenProps) {
  const guide = useMemo(() => getSessionGuide('calcudoku'), []);
  const accent = useMemo(() => getModeAccent('calcudoku'), []);

  const [size, setSize] = useState<CalcudokuSize>(() => defaultSizeForRange(rangeId, ratingBefore));
  const [puzzle, setPuzzle] = useState<CalcudokuPuzzle>(() =>
    generateCalcudokuPuzzle(defaultSizeForRange(rangeId, ratingBefore))
  );
  const [grid, setGrid] = useState<number[][]>(() =>
    createEmptyCalcudokuGrid(defaultSizeForRange(rangeId, ratingBefore))
  );
  const [selected, setSelected] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [undoStack, setUndoStack] = useState<number[][][]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [completedMs, setCompletedMs] = useState<number | null>(null);
  const [checkMsg, setCheckMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [introOpen, setIntroOpen] = useState(showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);

  const attemptsRef = useRef<QuestionAttempt[]>([]);
  const completedRef = useRef(false);
  const isNewTimeBestRef = useRef(false);

  const paused = introOpen || helpOpen;
  const bestForSize = calcudokuBestTimes?.[String(size) as '3' | '4'];

  useEffect(() => {
    ambientAudio.updateContext({ paused });
  }, [paused]);

  const cageById = useMemo(() => {
    const map = new Map<number, CalcudokuCage>();
    for (const cage of puzzle.cages) map.set(cage.id, cage);
    return map;
  }, [puzzle]);

  const evaluation = useMemo(() => evaluateCalcudokuGrid(puzzle, grid), [puzzle, grid]);
  const wrongCageSet = useMemo(() => new Set(evaluation.wrongCageIds), [evaluation.wrongCageIds]);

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

  const startNewBoard = useCallback((nextSize: CalcudokuSize) => {
    completedRef.current = false;
    setSize(nextSize);
    setPuzzle(generateCalcudokuPuzzle(nextSize));
    setGrid(createEmptyCalcudokuGrid(nextSize));
    setSelected({ r: 0, c: 0 });
    setUndoStack([]);
    setElapsedMs(0);
    setCompletedMs(null);
    setCheckMsg(null);
    isNewTimeBestRef.current = false;
  }, []);

  const markSolved = useCallback(
    (totalMs: number) => {
      if (completedRef.current) return;
      completedRef.current = true;
      const levelEq = size === 3 ? 12 : 26;
      const gained = calculateQuestionScore({
        correct: true,
        combo: 1,
        responseMs: Math.min(totalMs, 45000),
        level: levelEq,
      });

      attemptsRef.current.push({
        question: {
          id: `${puzzle.id}-${attemptsRef.current.length}`,
          mode: 'calcudoku',
          level: levelEq,
          prompt: `Calcudoku ${size}×${size}`,
          inputType: 'choice',
          answer: `${size}×${size}`,
          explain: `Hoàn thành Calcudoku ${size}×${size} trong ${formatCalcudokuTime(totalMs)}.`,
        },
        userAnswer: formatCalcudokuTime(totalMs),
        correct: true,
        responseMs: totalMs,
        score: gained,
      });

      setCompletedMs(totalMs);
      setCheckMsg(null);
      isNewTimeBestRef.current = bestForSize === undefined || totalMs < bestForSize;
      onRecordBestTime(size, totalMs);
      playSessionEnd(isNewTimeBestRef.current, soundEnabled, hapticsEnabled);
      emitBackdropReaction({ kind: 'combo', combo: 6, accent: accent.hex });
    },
    [bestForSize, hapticsEnabled, onRecordBestTime, puzzle.id, size, soundEnabled, accent.hex]
  );

  const handleSetValue = (val: number) => {
    if (paused || completedRef.current || completedMs !== null) return;
    const { r, c } = selected;
    if (grid[r][c] === val) return;
    playTap(soundEnabled, hapticsEnabled);

    const next = cloneGrid(grid);
    next[r][c] = val;
    setUndoStack((s) => [...s.slice(-30), cloneGrid(grid)]);
    setGrid(next);
    setCheckMsg(null);

    const nextEval = evaluateCalcudokuGrid(puzzle, next);
    if (nextEval.isSolved) {
      markSolved(Math.max(500, Math.round(elapsedMs)));
    } else if (val > 0 && nextEval.conflictCells[r][c]) {
      playWrong(soundEnabled, hapticsEnabled);
      emitBackdropReaction({ kind: 'wrong', accent: '#FB7185' });
    }
  };

  const handleUndo = () => {
    if (paused || completedRef.current || completedMs !== null || undoStack.length === 0) return;
    playTap(soundEnabled, hapticsEnabled);
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setGrid(prev);
    setCheckMsg(null);
  };

  const handleReset = () => {
    if (paused || completedRef.current || completedMs !== null) return;
    playTap(soundEnabled, hapticsEnabled);
    setUndoStack((s) => [...s.slice(-30), cloneGrid(grid)]);
    setGrid(createEmptyCalcudokuGrid(size));
    setCheckMsg(null);
  };

  const handleCheck = () => {
    if (paused || completedRef.current || completedMs !== null) return;
    if (evaluation.isSolved) {
      markSolved(Math.max(500, Math.round(elapsedMs)));
      return;
    }
    const hasConflict = evaluation.conflictCells.some((row) => row.some(Boolean));
    if (hasConflict) {
      playWrong(soundEnabled, hapticsEnabled);
      emitBackdropReaction({ kind: 'wrong', accent: '#FB7185' });
      setCheckMsg({ ok: false, text: 'Có số bị trùng trong hàng hoặc cột (ô viền đỏ).' });
    } else if (evaluation.wrongCageIds.length > 0) {
      playWrong(soundEnabled, hapticsEnabled);
      emitBackdropReaction({ kind: 'wrong', accent: '#FB7185' });
      setCheckMsg({ ok: false, text: 'Có lồng đã điền đủ nhưng chưa khớp phép toán.' });
    } else if (!evaluation.isComplete) {
      playCorrect(1, soundEnabled, hapticsEnabled);
      emitBackdropReaction({ kind: 'correct', combo: 1, accent: accent.hex });
      setCheckMsg({ ok: true, text: 'Chưa phát hiện lỗi — tiếp tục điền các ô trống!' });
    }
  };

  const handleFinishSummary = () => {
    const summary = summarizeSession({
      mode: 'calcudoku',
      ratingBefore,
      eloBefore,
      durationSec: completedMs ? Math.round(completedMs / 1000) : Math.round(elapsedMs / 1000),
      attempts: attemptsRef.current,
    });
    onFinish(summary, attemptsRef.current);
  };

  const handleIntroClose = (dontShowAgain?: boolean) => {
    if (dontShowAgain) onDismissGuide('calcudoku');
    setIntroOpen(false);
    setElapsedMs(0);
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

        <div className="mr-surface-recessed flex rounded-xl p-1">
          {CALCUDOKU_SIZES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => startNewBoard(s)}
              className={`min-h-[30px] rounded-lg px-3 text-xs font-bold transition ${
                size === s ? 'mr-bevel-highlight bg-[#10B981] text-[#060B14]' : 'text-[#94A3B8]'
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

      <section className="mr-surface-recessed mt-3 grid grid-cols-3 gap-2 rounded-2xl p-2.5 text-center tabular-nums">
        <div>
          <p className="text-[10px] font-medium text-[#94A3B8]">Trạng thái</p>
          <p className="text-sm font-extrabold" style={{ color: accent.hex }}>
            {completedMs !== null ? 'Hoàn tất' : `${puzzle.cages.length} lồng`}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-medium text-[#94A3B8]">Thời gian</p>
          <p className="text-lg font-extrabold text-[#F8FAFC]">
            {formatCalcudokuTime(completedMs ?? elapsedMs)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-medium text-[#94A3B8]">Kỷ lục {size}×{size}</p>
          <p className="text-base font-extrabold text-[#FBBF24]">
            {bestForSize !== undefined ? formatCalcudokuTime(bestForSize) : '—'}
          </p>
        </div>
      </section>

      <main className="mt-3 flex flex-1 flex-col items-center justify-center">
        <div className="mr-surface-badge mb-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold text-[#CBD5E1]">
          <ModeIcon mode="calcudoku" className="h-3.5 w-3.5" />
          <span>Điền 1–{size}, không trùng hàng/cột, khớp từng lồng</span>
        </div>

        {/* Calcudoku Cage Grid */}
        <div className="mr-surface-raised w-full max-w-[358px] rounded-[24px] p-2">
          <div
            className="grid w-full overflow-hidden rounded-2xl border-[3px] border-[#10B981]/80 bg-[#050911]"
            style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
          >
            {grid.map((row, r) =>
              row.map((val, c) => {
                const cageId = puzzle.cellToCage[r][c];
                const cage = cageById.get(cageId)!;
                const isAnchor = cage.anchor.r === r && cage.anchor.c === c;
                const isSelected = selected.r === r && selected.c === c;
                const isConflict = evaluation.conflictCells[r][c];
                const isWrongCage = wrongCageSet.has(cageId);

                const borderTop =
                  r > 0 && puzzle.cellToCage[r - 1][c] !== cageId
                    ? 'border-t-[3px] border-t-[#10B981]/90'
                    : 'border-t border-t-white/10';
                const borderLeft =
                  c > 0 && puzzle.cellToCage[r][c - 1] !== cageId
                    ? 'border-l-[3px] border-l-[#10B981]/90'
                    : 'border-l border-l-white/10';

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    disabled={paused || completedMs !== null}
                    onClick={() => {
                      playTap(soundEnabled, hapticsEnabled);
                      setSelected({ r, c });
                    }}
                    aria-label={`Ô hàng ${r + 1} cột ${c + 1} lồng ${cage.label} giá trị ${val || 'trống'}`}
                    className={`relative flex aspect-square items-center justify-center font-extrabold tabular-nums transition ${borderTop} ${borderLeft} ${
                      isSelected
                        ? 'bg-[#10B981]/28 text-[#F8FAFC] ring-2 ring-inset ring-[#34D399]'
                        : isConflict || isWrongCage
                          ? 'bg-[#FB7185]/22 text-[#FDA4AF]'
                          : 'bg-[#121D33] text-[#F8FAFC]'
                    }`}
                  >
                    {isAnchor && (
                      <span
                        className={`pointer-events-none absolute top-1 left-1.5 text-[10px] leading-none font-extrabold ${
                          isWrongCage ? 'text-[#FB7185]' : 'text-[#6EE7B7]'
                        }`}
                      >
                        {cage.label}
                      </span>
                    )}
                    <span className={size === 3 ? 'text-3xl' : 'text-2xl'}>
                      {val > 0 ? val : ''}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Number Picker 1..size + Clear */}
        <div
          className="mr-surface-recessed mt-3.5 grid w-full max-w-[358px] gap-2 rounded-[20px] p-2"
          style={{ gridTemplateColumns: `repeat(${size + 1}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: size }, (_, i) => i + 1).map((num) => (
            <button
              key={num}
              type="button"
              disabled={paused || completedMs !== null}
              onClick={() => handleSetValue(num)}
              className="mr-surface-key min-h-[54px] rounded-xl text-2xl font-extrabold text-[#F8FAFC] tabular-nums disabled:opacity-40"
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            disabled={paused || completedMs !== null}
            onClick={() => handleSetValue(0)}
            className="mr-surface-key min-h-[54px] rounded-xl text-xs font-extrabold text-[#FB7185] disabled:opacity-40"
            style={{ borderColor: 'rgba(251, 113, 133, 0.35)' }}
          >
            Xóa
          </button>
        </div>

        {/* Actions */}
        <div className="mt-3 grid w-full max-w-[358px] grid-cols-3 gap-2">
          <button
            type="button"
            disabled={paused || completedMs !== null || undoStack.length === 0}
            onClick={handleUndo}
            className="mr-surface-key min-h-[44px] rounded-xl text-xs font-bold text-[#E2E8F0] disabled:opacity-40"
          >
            ↶ Hoàn tác
          </button>
          <button
            type="button"
            disabled={paused || completedMs !== null}
            onClick={handleReset}
            className="mr-surface-key min-h-[44px] rounded-xl text-xs font-bold text-[#FBBF24] disabled:opacity-40"
          >
            Đặt lại
          </button>
          <button
            type="button"
            disabled={paused}
            onClick={completedMs !== null ? () => startNewBoard(size) : handleCheck}
            className="mr-surface-key min-h-[44px] rounded-xl text-xs font-bold text-[#10B981]"
          >
            {completedMs !== null ? 'Bàn mới' : 'Kiểm tra'}
          </button>
        </div>

        {checkMsg && (
          <p
            className={`mr-surface-recessed mt-2.5 max-w-[358px] rounded-xl px-3 py-1.5 text-center text-xs font-bold ${
              checkMsg.ok ? 'text-[#34D399]' : 'text-[#FB7185]'
            }`}
            style={{
              borderColor: checkMsg.ok
                ? 'rgba(52, 211, 153, 0.35)'
                : 'rgba(251, 113, 133, 0.35)',
            }}
          >
            {checkMsg.text}
          </p>
        )}

        {completedMs !== null && (
          <div
            className="mr-surface-raised animate-mr-pop mt-4 w-full max-w-[358px] rounded-[26px] p-4 text-center"
            style={{ borderColor: accent.border }}
          >
            {isNewTimeBestRef.current && (
              <span className="mr-surface-badge mb-1.5 inline-block rounded-full px-3 py-0.5 text-[11px] font-extrabold text-[#FBBF24]" style={{ borderColor: 'rgba(251, 191, 36, 0.5)', color: '#FBBF24' }}>
                ★ Kỷ lục thời gian mới!
              </span>
            )}
            <p className="text-xs text-[#94A3B8]">Hoàn thành Calcudoku {size}×{size}</p>
            <p className="mt-1 text-3xl font-extrabold text-[#34D399] tabular-nums">
              {formatCalcudokuTime(completedMs)}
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

      {introOpen && <GuideModal guide={guide} variant="intro" onClose={handleIntroClose} />}
      {helpOpen && <GuideModal guide={guide} variant="info" onClose={() => setHelpOpen(false)} />}
    </div>
  );
}
