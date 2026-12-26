import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatGame24Value,
  pickGame24Puzzle,
  safeEvaluateExpression,
  validateGame24Attempt,
  type Game24Puzzle,
} from '../engine/game24Engine';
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
import { playCorrect, playTap, playWrong } from '../utils/feedback';
import { GuideModal } from './GuideModal';
import { ModeIcon, getModeAccent } from './ModeIcon';

interface Game24PlayScreenProps {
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

type ExprToken =
  | { kind: 'num'; cardIndex: number; text: string }
  | { kind: 'op'; text: string };

const OPERATORS = ['+', '−', '×', '÷', '(', ')'] as const;

const DIFF_LABEL: Record<Game24Puzzle['difficulty'], string> = {
  easy: 'Dễ',
  medium: 'Vừa',
  hard: 'Khó',
};

function pickLevel(rating: number, rangeId: LevelRange['id']): number {
  if (rangeId === '0-10') return randInt(0, 10);
  if (rangeId === '11-20') return randInt(11, 20);
  if (rangeId === '21-30') return randInt(21, 30);
  if (rangeId === '31-40') return randInt(31, 40);
  return Math.max(0, Math.min(40, rating + randInt(-2, 2)));
}

function formatSolution(sol: string): string {
  return sol.replace(/-/g, ' − ').replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\+/g, ' + ');
}

export function Game24PlayScreen({
  ratingBefore,
  eloBefore,
  rangeId,
  soundEnabled,
  hapticsEnabled,
  showFirstTimeIntro,
  onDismissGuide,
  onFinish,
  onExit,
}: Game24PlayScreenProps) {
  const guide = useMemo(() => getSessionGuide('game24'), []);
  const accent = useMemo(() => getModeAccent('game24'), []);

  const [introOpen, setIntroOpen] = useState(showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const [puzzle, setPuzzle] = useState<Game24Puzzle>(() => {
    const first = pickGame24Puzzle(pickLevel(ratingBefore, rangeId));
    seenIdsRef.current.add(first.id);
    return first;
  });

  const [tokens, setTokens] = useState<ExprToken[]>([]);
  const [hintStep, setHintStep] = useState<0 | 1 | 2>(0);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [shake, setShake] = useState(false);
  const [score, setScore] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);
  const [combo, setCombo] = useState(0);

  const attemptsRef = useRef<QuestionAttempt[]>([]);
  const roundStartRef = useRef<number>(performance.now());
  const pausedAtRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const solvedRef = useRef(false);

  const paused = introOpen || helpOpen;

  useEffect(() => {
    ambientAudio.updateContext({ paused, combo });
  }, [paused, combo]);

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

  const usedCardSet = useMemo(() => {
    const s = new Set<number>();
    for (const t of tokens) {
      if (t.kind === 'num') s.add(t.cardIndex);
    }
    return s;
  }, [tokens]);

  const exprString = useMemo(() => tokens.map((t) => t.text).join(''), [tokens]);

  const draftEval = useMemo(() => {
    if (tokens.length === 0) return null;
    return safeEvaluateExpression(exprString);
  }, [tokens, exprString]);

  const levelEq = puzzle.difficulty === 'easy' ? 10 : puzzle.difficulty === 'medium' ? 22 : 34;

  const loadNextPuzzle = useCallback(() => {
    solvedRef.current = false;
    const next = pickGame24Puzzle(
      pickLevel(ratingBefore, rangeId),
      Math.random,
      seenIdsRef.current
    );
    if (seenIdsRef.current.size > 20) seenIdsRef.current.clear();
    seenIdsRef.current.add(next.id);
    setPuzzle(next);
    setTokens([]);
    setHintStep(0);
    setSolved(false);
    setFeedback(null);
    roundStartRef.current = performance.now();
  }, [ratingBefore, rangeId]);

  const handleTapCard = (cardIndex: number, value: number) => {
    if (paused || solved || usedCardSet.has(cardIndex)) return;
    // Prevent placing two numbers back-to-back without operator
    const prev = tokens[tokens.length - 1];
    if (prev && (prev.kind === 'num' || prev.text === ')')) return;
    playTap(soundEnabled, hapticsEnabled);
    setFeedback(null);
    setTokens((curr) => [...curr, { kind: 'num', cardIndex, text: String(value) }]);
  };

  const handleTapOp = (op: string) => {
    if (paused || solved) return;
    playTap(soundEnabled, hapticsEnabled);
    setFeedback(null);
    setTokens((curr) => [...curr, { kind: 'op', text: op }]);
  };

  const handleBackspace = () => {
    if (paused || solved || tokens.length === 0) return;
    playTap(soundEnabled, hapticsEnabled);
    setFeedback(null);
    setTokens((curr) => curr.slice(0, -1));
  };

  const handleClear = () => {
    if (paused || solved) return;
    playTap(soundEnabled, hapticsEnabled);
    setFeedback(null);
    setTokens([]);
  };

  const handleHint = () => {
    if (paused) return;
    playTap(soundEnabled, hapticsEnabled);
    setHintStep((s) => (s === 0 ? 1 : 2));
  };

  const handleSubmit = () => {
    if (paused || solvedRef.current || solved) return;
    const check = validateGame24Attempt(puzzle.numbers, exprString, puzzle.target);
    const responseMs = Math.max(400, Math.round(performance.now() - roundStartRef.current));

    if (check.valid) {
      solvedRef.current = true;
      const nextCombo = combo + 1;
      const penalty = hintStep === 2 ? 0.5 : hintStep === 1 ? 0.8 : 1;
      const base = calculateQuestionScore({
        correct: true,
        combo: nextCombo,
        responseMs: Math.min(responseMs, 18000),
        level: levelEq,
      });
      const gained = Math.max(10, Math.round(base * penalty));

      attemptsRef.current.push({
        question: {
          id: `game24-${puzzle.id}-${attemptsRef.current.length}`,
          mode: 'game24',
          level: levelEq,
          prompt: `Game 24: ${puzzle.numbers.join(' · ')}`,
          inputType: 'choice',
          answer: formatSolution(puzzle.solution),
          explain: `Mẫu: ${formatSolution(puzzle.solution)} = 24`,
        },
        userAnswer: exprString,
        correct: true,
        responseMs,
        score: gained,
      });

      setCombo(nextCombo);
      setScore((s) => s + gained);
      setSolvedCount((c) => c + 1);
      setSolved(true);
      setFeedback({ ok: true, text: `Chính xác! +${gained} điểm` });
      playCorrect(nextCombo, soundEnabled, hapticsEnabled);
    } else {
      setCombo(0);
      setShake(true);
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = window.setTimeout(() => {
        shakeTimerRef.current = null;
        setShake(false);
      }, 260);
      setFeedback({ ok: false, text: check.reason ?? 'Biểu thức chưa bằng 24.' });
      playWrong(soundEnabled, hapticsEnabled);
    }
  };

  const handleSkipAndReveal = () => {
    if (paused || solvedRef.current || solved) return;
    const responseMs = Math.max(400, Math.round(performance.now() - roundStartRef.current));
    attemptsRef.current.push({
      question: {
        id: `game24-skip-${puzzle.id}-${attemptsRef.current.length}`,
        mode: 'game24',
        level: levelEq,
        prompt: `Game 24: ${puzzle.numbers.join(' · ')}`,
        inputType: 'choice',
        answer: formatSolution(puzzle.solution),
        explain: `Lời giải: ${formatSolution(puzzle.solution)} = 24`,
      },
      userAnswer: exprString || 'Bỏ qua',
      correct: false,
      responseMs,
      score: 0,
    });
    setCombo(0);
    setHintStep(2);
    loadNextPuzzle();
  };

  const handleFinishSession = () => {
    const summary = summarizeSession({
      mode: 'game24',
      ratingBefore,
      eloBefore,
      durationSec: null,
      attempts: attemptsRef.current,
    });
    onFinish(summary, attemptsRef.current);
  };

  const handleIntroClose = (dontShowAgain?: boolean) => {
    if (dontShowAgain) onDismissGuide('game24');
    setIntroOpen(false);
    roundStartRef.current = performance.now();
  };

  const allCardsUsed = usedCardSet.size === 4;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 pt-3 pb-24">
      <header className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          aria-label="Thoát về trang chủ"
          className="mr-glass-soft flex h-10 items-center justify-center rounded-xl px-3 text-xs font-semibold text-[#CBD5E1] active:scale-95"
        >
          ← Thoát
        </button>

        <div className="flex items-center gap-1.5">
          <ModeIcon mode="game24" className="h-4 w-4" />
          <span className="text-sm font-extrabold text-[#F8FAFC]">Game 24</span>
          <span
            className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
            style={{ backgroundColor: accent.softBg, color: accent.hex }}
          >
            {DIFF_LABEL[puzzle.difficulty]}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          aria-label="Xem cách rèn đúng"
          className="mr-glass-soft flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold text-[#94A3B8] active:scale-95"
        >
          ?
        </button>
      </header>

      {/* Stats Strip */}
      <section className="mr-glass-soft mt-3 grid grid-cols-3 gap-2 rounded-2xl p-2.5 text-center tabular-nums">
        <div>
          <p className="text-[10px] text-[#94A3B8]">Điểm</p>
          <p className="text-lg font-extrabold text-[#FBBF24]">{score}</p>
        </div>
        <div>
          <p className="text-[10px] text-[#94A3B8]">Đã giải</p>
          <p className="text-lg font-extrabold" style={{ color: accent.hex }}>
            {solvedCount}
          </p>
        </div>
        <div>
          <p className="text-[10px] text-[#94A3B8]">Mục tiêu</p>
          <p className="text-lg font-extrabold text-[#34D399]">= 24</p>
        </div>
      </section>

      {/* Expression Display */}
      <section
        className={`mr-glass mt-3 rounded-3xl p-4 ${shake ? 'animate-mr-shake border-[#FB7185]' : ''}`}
        style={!shake ? { borderColor: solved ? '#34D399' : accent.border } : undefined}
      >
        <div className="flex min-h-[60px] flex-wrap items-center justify-center gap-1 rounded-2xl bg-[#080E1A]/85 px-3 py-2 text-center font-mono text-2xl font-extrabold text-[#F8FAFC] tabular-nums">
          {tokens.length > 0 ? (
            tokens.map((t, idx) => (
              <span
                key={`${idx}-${t.text}`}
                className={
                  t.kind === 'num' ? 'text-[#F8FAFC]' : 'px-0.5 text-[#F472B6]'
                }
              >
                {t.text}
              </span>
            ))
          ) : (
            <span className="font-sans text-sm font-medium text-[#64748B]">
              Chạm 4 thẻ số &amp; dấu để tạo 24
            </span>
          )}
        </div>

        <div className="mt-2 flex min-h-[22px] items-center justify-between text-xs">
          <span className="text-[#94A3B8] tabular-nums">
            Đã dùng {usedCardSet.size}/4 số
          </span>
          {draftEval ? (
            draftEval.ok ? (
              <span
                className={`font-extrabold tabular-nums ${
                  Math.abs(draftEval.value - 24) < 1e-9
                    ? 'text-[#34D399]'
                    : 'text-[#CBD5E1]'
                }`}
              >
                = {formatGame24Value(draftEval.value)}
                {Math.abs(draftEval.value - 24) < 1e-9 && allCardsUsed ? ' ✓' : ''}
              </span>
            ) : (
              <span className="text-[11px] font-medium text-[#FBBF24]">
                {draftEval.error}
              </span>
            )
          ) : (
            <span className="text-[#64748B]">Nháp tức thời</span>
          )}
        </div>

        {feedback && (
          <p
            className={`mt-2 rounded-xl px-3 py-1.5 text-center text-xs font-bold ${
              feedback.ok
                ? 'bg-[#34D399]/15 text-[#34D399]'
                : 'bg-[#FB7185]/15 text-[#FB7185]'
            }`}
          >
            {feedback.text}
          </p>
        )}

        {hintStep > 0 && (
          <div className="mt-2 rounded-xl border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-3 py-2 text-xs text-[#FDE68A]">
            <p className="font-semibold">Gợi ý: {puzzle.hint}</p>
            {hintStep === 2 && (
              <p className="mt-1 font-mono text-sm font-extrabold text-[#FBBF24] tabular-nums">
                Lời giải mẫu: {formatSolution(puzzle.solution)} = 24
              </p>
            )}
          </div>
        )}
      </section>

      {/* 4 Number Cards */}
      <section className="mt-4 grid grid-cols-4 gap-2.5">
        {puzzle.numbers.map((num, idx) => {
          const used = usedCardSet.has(idx);
          return (
            <button
              key={`${puzzle.id}-${idx}`}
              type="button"
              disabled={paused || solved || used}
              onClick={() => handleTapCard(idx, num)}
              className={`flex min-h-[72px] items-center justify-center rounded-2xl border text-3xl font-extrabold tabular-nums transition select-none ${
                used
                  ? 'border-white/5 bg-[#0D1426]/60 text-[#475569] opacity-50'
                  : 'border-[#F472B6]/40 border-b-4 border-b-[#9D174D]/70 bg-[#1B2642] text-[#F8FAFC] shadow-md active:translate-y-0.5 active:border-b-2'
              }`}
            >
              {num}
            </button>
          );
        })}
      </section>

      {/* Operator Row */}
      <section className="mt-3 grid grid-cols-6 gap-1.5">
        {OPERATORS.map((op) => (
          <button
            key={op}
            type="button"
            disabled={paused || solved}
            onClick={() => handleTapOp(op)}
            className="flex min-h-[52px] items-center justify-center rounded-xl border border-white/10 border-b-4 border-b-[#050914] bg-[#141F36] text-xl font-extrabold text-[#F472B6] transition active:translate-y-0.5 active:border-b-2 disabled:opacity-45"
          >
            {op}
          </button>
        ))}
      </section>

      {/* Controls */}
      <section className="mt-3 grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={paused || solved || tokens.length === 0}
          onClick={handleBackspace}
          className="mr-glass-soft min-h-[48px] rounded-xl text-xs font-bold text-[#FB7185] active:scale-[0.98] disabled:opacity-40"
        >
          ⌫ Xóa 1
        </button>
        <button
          type="button"
          disabled={paused || solved || tokens.length === 0}
          onClick={handleClear}
          className="mr-glass-soft min-h-[48px] rounded-xl text-xs font-bold text-[#CBD5E1] active:scale-[0.98] disabled:opacity-40"
        >
          Làm lại
        </button>
        <button
          type="button"
          disabled={paused}
          onClick={handleHint}
          className="mr-glass-soft min-h-[48px] rounded-xl text-xs font-bold text-[#FBBF24] active:scale-[0.98]"
        >
          {hintStep === 0 ? 'Gợi ý' : hintStep === 1 ? 'Lời giải' : 'Đã mở'}
        </button>
      </section>

      {!solved ? (
        <button
          type="button"
          disabled={paused || !allCardsUsed}
          onClick={handleSubmit}
          style={allCardsUsed ? { backgroundColor: accent.hex } : undefined}
          className={`mt-3 min-h-[54px] w-full rounded-2xl text-base font-extrabold transition active:translate-y-0.5 ${
            allCardsUsed
              ? 'border-b-4 border-black/30 text-[#080E1A] shadow-lg active:border-b-2'
              : 'border border-white/10 bg-[#11192C]/80 text-[#64748B]'
          }`}
        >
          Chốt đáp án
        </button>
      ) : (
        <button
          type="button"
          onClick={loadNextPuzzle}
          style={{ backgroundColor: accent.hex }}
          className="mt-3 min-h-[54px] w-full rounded-2xl border-b-4 border-black/30 text-base font-extrabold text-[#080E1A] shadow-lg active:translate-y-0.5 active:border-b-2"
        >
          Bàn tiếp theo →
        </button>
      )}

      {/* Secondary Footer Actions */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleSkipAndReveal}
          disabled={paused || solved}
          className="mr-glass-soft min-h-[44px] rounded-xl text-xs font-semibold text-[#94A3B8] active:scale-[0.98] disabled:opacity-40"
        >
          Đổi bộ số khác
        </button>
        <button
          type="button"
          onClick={handleFinishSession}
          className="mr-glass-soft min-h-[44px] rounded-xl text-xs font-bold text-[#2DD4BF] active:scale-[0.98]"
        >
          Lưu &amp; Tổng kết
        </button>
      </div>

      {introOpen && (
        <GuideModal guide={guide} variant="intro" onClose={handleIntroClose} />
      )}
      {helpOpen && (
        <GuideModal guide={guide} variant="info" onClose={() => setHelpOpen(false)} />
      )}
    </div>
  );
}
