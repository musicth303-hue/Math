import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateQuestion } from '../engine/generators';
import { MODE_GUIDE_MAP } from '../engine/modeGuides';
import { randInt } from '../engine/rng';
import {
  calculateQuestionScore,
  checkAnswer,
  summarizeSession,
  type QuestionAttempt,
  type SessionSummary,
} from '../engine/sessionEngine';
import {
  LEVEL_RANGE_MAP,
  type LevelRange,
  type MathQuestion,
  type ModeId,
} from '../engine/types';
import { EstimationVisual } from './EstimationVisual';
import { GuideModal } from './GuideModal';
import { NumericKeypad } from './NumericKeypad';
import { ScratchpadDrawer } from './ScratchpadDrawer';
import { SessionTimer } from './Timer';

interface PlayScreenProps {
  mode: ModeId;
  rating: number;
  durationSec: number | null;
  rangeId: LevelRange['id'];
  showFirstTimeIntro: boolean;
  onDismissGuide: (mode: ModeId) => void;
  onFinish: (summary: SessionSummary) => void;
  onExit: () => void;
}

function pickQuestionLevel(rating: number, rangeId: LevelRange['id']): number {
  const range = LEVEL_RANGE_MAP.get(rangeId);
  if (range && range.min !== undefined && range.max !== undefined) {
    return randInt(range.min, range.max);
  }
  return Math.max(0, Math.min(40, rating + randInt(-2, 2)));
}

export function PlayScreen({
  mode,
  rating,
  durationSec,
  rangeId,
  showFirstTimeIntro,
  onDismissGuide,
  onFinish,
  onExit,
}: PlayScreenProps) {
  const guide = useMemo(() => MODE_GUIDE_MAP.get(mode)!, [mode]);

  const [introOpen, setIntroOpen] = useState(showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);
  const [scratchOpen, setScratchOpen] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  const handleCloseScratchpad = useCallback(() => {
    setScratchOpen(false);
  }, []);

  const [question, setQuestion] = useState<MathQuestion>(() =>
    generateQuestion(mode, pickQuestionLevel(rating, rangeId))
  );
  const [inputValue, setInputValue] = useState('');
  const [combo, setCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState<{
    correct: boolean;
    userAnswer: string;
    explain: string;
  } | null>(null);

  const attemptsRef = useRef<QuestionAttempt[]>([]);
  const questionStartRef = useRef<number>(performance.now());
  const pausedAtRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const paused = introOpen || helpOpen;

  // Preserve response time accurately across guide pauses
  useEffect(() => {
    if (paused) {
      if (pausedAtRef.current === null) {
        pausedAtRef.current = performance.now();
      }
    } else if (pausedAtRef.current !== null) {
      const pauseDelta = performance.now() - pausedAtRef.current;
      questionStartRef.current += pauseDelta;
      pausedAtRef.current = null;
    }
  }, [paused]);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
      }
    };
  }, []);

  const finishSession = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
    }
    const summary = summarizeSession({
      mode,
      ratingBefore: rating,
      durationSec,
      attempts: attemptsRef.current,
    });
    onFinish(summary);
  }, [mode, rating, durationSec, onFinish]);

  const nextQuestion = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setFeedback(null);
    setInputValue('');
    setQuestion(generateQuestion(mode, pickQuestionLevel(rating, rangeId)));
    questionStartRef.current = performance.now();
  }, [mode, rating, rangeId]);

  const submitAnswer = useCallback(
    (answerRaw: string) => {
      if (feedback || paused || finishedRef.current) return;
      const responseMs = Math.max(150, Math.round(performance.now() - questionStartRef.current));
      const correct = checkAnswer(question, answerRaw);
      const nextCombo = correct ? combo + 1 : 0;
      const gained = calculateQuestionScore({
        correct,
        combo: nextCombo,
        responseMs,
        level: question.level,
      });

      attemptsRef.current.push({
        question,
        userAnswer: answerRaw,
        correct,
        responseMs,
        score: gained,
      });

      setCombo(nextCombo);
      setScore((prev) => prev + gained);
      setFeedback({
        correct,
        userAnswer: answerRaw,
        explain: question.explain,
      });

      if (correct) {
        advanceTimerRef.current = window.setTimeout(() => {
          nextQuestion();
        }, 280);
      }
    },
    [feedback, paused, question, combo, nextQuestion]
  );

  const handleIntroClose = (dontShowAgain?: boolean) => {
    if (dontShowAgain) {
      onDismissGuide(mode);
    }
    setIntroOpen(false);
    setResetToken((t) => t + 1);
    questionStartRef.current = performance.now();
    pausedAtRef.current = null;
  };

  const compareParts =
    question.mode === 'compare' && question.subPrompt
      ? question.subPrompt.split('|').map((s) => s.trim())
      : null;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 pt-3 pb-5">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          aria-label="Thoát về trang chủ"
          className="flex h-10 items-center justify-center rounded-xl bg-[#131C31] px-3 text-sm font-medium text-[#CBD5E1] active:bg-[#1A2642]"
        >
          ← Thoát
        </button>

        <div className="flex items-center gap-1.5">
          <span className="rounded-lg bg-[#131C31] px-2.5 py-1 text-xs font-semibold text-[#2DD4BF] tabular-nums">
            Lv.{question.level}
          </span>
          {combo >= 2 && (
            <span className="rounded-lg bg-[#FBBF24]/15 px-2.5 py-1 text-xs font-bold text-[#FBBF24] tabular-nums">
              {combo}×
            </span>
          )}
          <span className="rounded-lg bg-[#131C31] px-2.5 py-1 text-xs font-bold text-[#E2E8F0] tabular-nums">
            {score}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScratchOpen((v) => !v)}
            aria-label="Mở hoặc đóng bảng nháp tay"
            aria-pressed={scratchOpen}
            className={`relative flex h-10 items-center justify-center rounded-xl px-2.5 text-xs font-semibold transition active:bg-[#1A2642] ${
              scratchOpen
                ? 'bg-[#2DD4BF]/20 text-[#2DD4BF]'
                : question.level >= 30
                  ? 'border border-[#FBBF24]/50 bg-[#131C31] text-[#FBBF24]'
                  : 'bg-[#131C31] text-[#CBD5E1]'
            }`}
          >
            Nháp
            {!scratchOpen && question.level >= 30 && (
              <span
                aria-hidden="true"
                className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-[#FBBF24]"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            aria-label="Xem cách rèn đúng"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#131C31] text-sm font-bold text-[#94A3B8] active:bg-[#1A2642] active:text-[#2DD4BF]"
          >
            ?
          </button>
          <button
            type="button"
            onClick={finishSession}
            className="flex h-10 items-center justify-center rounded-xl bg-[#131C31] px-2.5 text-xs font-semibold text-[#2DD4BF] active:bg-[#1A2642]"
          >
            Xong
          </button>
        </div>
      </header>

      {/* Isolated Timer */}
      <div className="mt-3">
        <SessionTimer
          durationSec={durationSec}
          paused={paused}
          resetToken={resetToken}
          onExpire={finishSession}
        />
      </div>

      {/* Prompt Card */}
      <main className="flex flex-1 flex-col justify-center py-4">
        <div
          key={question.id}
          className={`animate-mr-pop rounded-2xl border p-5 text-center transition-colors ${
            feedback
              ? feedback.correct
                ? 'border-[#2DD4BF]/60 bg-[#2DD4BF]/10'
                : 'animate-mr-shake border-[#FB7185]/60 bg-[#FB7185]/10'
              : 'border-white/5 bg-[#131C31]'
          }`}
        >
          <p className="text-xs font-medium text-[#94A3B8]">{guide.title}</p>

          {compareParts ? (
            <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="rounded-xl bg-[#0B1120] px-2 py-4">
                <p className="text-[11px] font-semibold text-[#2DD4BF]">A</p>
                <p className="mt-1 text-xl font-bold text-[#E2E8F0] tabular-nums sm:text-2xl">
                  {compareParts[0]}
                </p>
              </div>
              <span className="text-sm font-bold text-[#64748B]">vs</span>
              <div className="rounded-xl bg-[#0B1120] px-2 py-4">
                <p className="text-[11px] font-semibold text-[#FBBF24]">B</p>
                <p className="mt-1 text-xl font-bold text-[#E2E8F0] tabular-nums sm:text-2xl">
                  {compareParts[1]}
                </p>
              </div>
            </div>
          ) : (
            <>
              <p
                className={`mt-3 font-bold tracking-tight text-[#E2E8F0] tabular-nums ${
                  question.visual
                    ? 'text-lg sm:text-xl'
                    : 'text-3xl sm:text-4xl'
                }`}
              >
                {question.prompt}
              </p>
              {question.visual && <EstimationVisual visual={question.visual} />}
              {question.subPrompt && (
                <p className="mt-2 text-xs text-[#94A3B8]">{question.subPrompt}</p>
              )}
            </>
          )}

          {/* Numeric Display */}
          {question.inputType === 'number' && (
            <div className="mt-4 flex min-h-[54px] items-center justify-center rounded-xl bg-[#0B1120] px-4">
              <span
                className={`text-3xl font-bold tabular-nums ${
                  inputValue.length > 0 ? 'text-[#2DD4BF]' : 'text-[#475569]'
                }`}
              >
                {inputValue.length > 0 ? inputValue.replace('-', '−') : '…'}
              </span>
            </div>
          )}

          {/* Feedback line */}
          {feedback && (
            <div className="mt-3 rounded-xl bg-[#0B1120]/80 px-3 py-2 text-left text-xs leading-relaxed">
              {feedback.correct ? (
                <p className="font-semibold text-[#2DD4BF]">
                  Chính xác! {feedback.explain}
                </p>
              ) : (
                <div className="flex flex-col gap-1">
                  <p className="font-semibold text-[#FB7185]">
                    Chưa đúng (bạn chọn: {feedback.userAnswer}) · Đáp án:{' '}
                    <span className="text-[#2DD4BF]">{question.answer}</span>
                  </p>
                  <p className="text-[#CBD5E1]">{feedback.explain}</p>
                </div>
              )}
            </div>
          )}
        </div>

        <ScratchpadDrawer
          open={scratchOpen}
          questionId={question.id}
          onClose={handleCloseScratchpad}
        />
      </main>

      {/* Bottom Input Area (Thumb-friendly) */}
      <footer className="mt-auto">
        {feedback && !feedback.correct ? (
          <button
            type="button"
            onClick={nextQuestion}
            className="min-h-[58px] w-full rounded-2xl bg-[#2DD4BF] text-lg font-bold text-[#0B1120] transition active:scale-[0.985]"
          >
            Tiếp tục →
          </button>
        ) : question.inputType === 'number' ? (
          <NumericKeypad
            value={inputValue}
            disabled={Boolean(feedback) || paused}
            onChange={setInputValue}
            onSubmit={() => submitAnswer(inputValue)}
          />
        ) : question.inputType === 'choice' ? (
          question.options && question.options.length === 4 ? (
            <div className="grid grid-cols-2 gap-2.5">
              {question.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  disabled={Boolean(feedback) || paused}
                  onClick={() => submitAnswer(opt)}
                  className="min-h-[64px] rounded-2xl bg-[#131C31] text-xl font-bold text-[#E2E8F0] tabular-nums transition active:scale-[0.97] active:bg-[#1A2642] disabled:opacity-60"
                >
                  {opt}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5">
              {(question.options ?? ['A', '=', 'B']).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  disabled={Boolean(feedback) || paused}
                  onClick={() => submitAnswer(opt)}
                  className={`min-h-[72px] rounded-2xl text-2xl font-bold transition active:scale-[0.96] disabled:opacity-60 ${
                    opt === 'A'
                      ? 'bg-[#131C31] text-[#2DD4BF]'
                      : opt === 'B'
                        ? 'bg-[#131C31] text-[#FBBF24]'
                        : 'bg-[#131C31] text-[#E2E8F0]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          )
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {(question.options ?? []).map((opt) => (
              <button
                key={opt}
                type="button"
                disabled={Boolean(feedback) || paused}
                onClick={() => submitAnswer(opt)}
                className="min-h-[68px] rounded-2xl bg-[#131C31] text-2xl font-bold text-[#E2E8F0] tabular-nums transition active:scale-[0.97] active:bg-[#1A2642] disabled:opacity-60"
              >
                {opt}
              </button>
            ))}
          </div>
        )}
      </footer>

      {introOpen && (
        <GuideModal
          guide={guide}
          variant="intro"
          onClose={handleIntroClose}
        />
      )}

      {helpOpen && (
        <GuideModal
          guide={guide}
          variant="info"
          onClose={() => setHelpOpen(false)}
        />
      )}
    </div>
  );
}
