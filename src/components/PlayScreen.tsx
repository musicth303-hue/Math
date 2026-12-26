import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateQuestion } from '../engine/generators';
import { getSessionGuide } from '../engine/modeGuides';
import { randInt } from '../engine/rng';
import {
  calculateQuestionScore,
  checkAnswer,
  evaluateInstantInput,
  selectAdaptiveMode,
  summarizeSession,
  type QuestionAttempt,
  type SessionSummary,
} from '../engine/sessionEngine';
import type { ModeStat } from '../engine/storage';
import {
  LEVEL_RANGE_MAP,
  type GeneratorModeId,
  type InputMode,
  type LevelRange,
  type MathQuestion,
  type ModeId,
} from '../engine/types';
import { ambientAudio } from '../utils/ambientAudio';
import { playCorrect, playTap, playWrong } from '../utils/feedback';
import { EstimationVisual } from './EstimationVisual';
import { GuideModal } from './GuideModal';
import { ModeIcon, getModeAccent } from './ModeIcon';
import { NumericKeypad } from './NumericKeypad';
import { ScratchpadDrawer } from './ScratchpadDrawer';
import { SessionTimer } from './Timer';

interface PlayScreenProps {
  mode: GeneratorModeId | 'adaptive';
  ratings: Record<ModeId, number>;
  modeStats: Record<ModeId, ModeStat>;
  ratingBefore: number;
  eloBefore: number;
  durationSec: number | null;
  rangeId: LevelRange['id'];
  inputMode: InputMode;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  showFirstTimeIntro: boolean;
  onDismissGuide: (mode: ModeId) => void;
  onFinish: (summary: SessionSummary, attempts: QuestionAttempt[]) => void;
  onExit: () => void;
}

function pickQuestionLevel(rating: number, rangeId: LevelRange['id']): number {
  const range = LEVEL_RANGE_MAP.get(rangeId);
  if (range && range.min !== undefined && range.max !== undefined) {
    return randInt(range.min, range.max);
  }
  return Math.max(0, Math.min(40, rating + randInt(-2, 2)));
}

function makeNextQuestion(
  sessionMode: GeneratorModeId | 'adaptive',
  ratings: Record<ModeId, number>,
  modeStats: Record<ModeId, ModeStat>,
  rangeId: LevelRange['id']
): MathQuestion {
  const targetMode: GeneratorModeId =
    sessionMode === 'adaptive' ? selectAdaptiveMode(modeStats, ratings) : sessionMode;
  const level = pickQuestionLevel(ratings[targetMode], rangeId);
  return generateQuestion(targetMode, level);
}

export function PlayScreen({
  mode,
  ratings,
  modeStats,
  ratingBefore,
  eloBefore,
  durationSec,
  rangeId,
  inputMode,
  soundEnabled,
  hapticsEnabled,
  showFirstTimeIntro,
  onDismissGuide,
  onFinish,
  onExit,
}: PlayScreenProps) {
  const sessionGuide = useMemo(() => getSessionGuide(mode), [mode]);

  const [introOpen, setIntroOpen] = useState(mode !== 'adaptive' && showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);
  const [scratchOpen, setScratchOpen] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  const [question, setQuestion] = useState<MathQuestion>(() =>
    makeNextQuestion(mode, ratings, modeStats, rangeId)
  );
  const [inputValue, setInputValue] = useState('');
  const [combo, setCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [scorePop, setScorePop] = useState<{ id: number; gained: number } | null>(null);
  const [feedback, setFeedback] = useState<{
    correct: boolean;
    userAnswer: string;
    explain: string;
  } | null>(null);

  const attemptsRef = useRef<QuestionAttempt[]>([]);
  const questionStartRef = useRef<number>(performance.now());
  const pausedAtRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const finishedRef = useRef(false);
  const scorePopSeqRef = useRef(0);

  const paused = introOpen || helpOpen;
  const activeAccent = getModeAccent(question.mode);
  const activeGuide = getSessionGuide(mode === 'adaptive' ? question.mode : mode);

  const handleCloseScratchpad = useCallback(() => {
    setScratchOpen(false);
  }, []);

  const handleKeypadTap = useCallback(() => {
    playTap(soundEnabled, hapticsEnabled);
  }, [soundEnabled, hapticsEnabled]);

  const handleTickRemaining = useCallback((remainingSec: number) => {
    ambientAudio.updateRemaining(remainingSec);
  }, []);

  useEffect(() => {
    ambientAudio.updateContext({ paused, combo });
  }, [paused, combo]);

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
      ratingBefore,
      eloBefore,
      durationSec,
      attempts: attemptsRef.current,
    });
    onFinish(summary, attemptsRef.current);
  }, [mode, ratingBefore, eloBefore, durationSec, onFinish]);

  const nextQuestion = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    submittedRef.current = false;
    setFeedback(null);
    setInputValue('');
    setQuestion(makeNextQuestion(mode, ratings, modeStats, rangeId));
    questionStartRef.current = performance.now();
  }, [mode, ratings, modeStats, rangeId]);

  const isInstantNumeric = inputMode === 'instant' && question.inputType === 'number';

  const submitAnswer = useCallback(
    (answerRaw: string) => {
      if (submittedRef.current || feedback || paused || finishedRef.current) return;
      submittedRef.current = true;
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

      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }

      if (correct) {
        playCorrect(nextCombo, soundEnabled, hapticsEnabled);
        scorePopSeqRef.current += 1;
        setScorePop({ id: scorePopSeqRef.current, gained });
        advanceTimerRef.current = window.setTimeout(() => {
          nextQuestion();
        }, isInstantNumeric ? 180 : 310);
      } else {
        playWrong(soundEnabled, hapticsEnabled);
        if (isInstantNumeric) {
          advanceTimerRef.current = window.setTimeout(() => {
            nextQuestion();
          }, 420);
        }
      }
    },
    [feedback, paused, question, combo, soundEnabled, hapticsEnabled, nextQuestion, isInstantNumeric]
  );

  const handleInputChange = useCallback(
    (next: string) => {
      if (submittedRef.current || feedback || paused || finishedRef.current) return;
      setInputValue(next);
      if (isInstantNumeric) {
        const result = evaluateInstantInput(question, next);
        if (result === 'correct' || result === 'wrong') {
          submitAnswer(next);
        }
      }
    },
    [feedback, paused, isInstantNumeric, question, submitAnswer]
  );

  const handleIntroClose = (dontShowAgain?: boolean) => {
    if (dontShowAgain && mode !== 'adaptive') {
      onDismissGuide(mode);
    }
    setIntroOpen(false);
    setResetToken((t) => t + 1);
    questionStartRef.current = performance.now();
    pausedAtRef.current = null;
  };

  const compareParts =
    question.options?.length === 3 && question.subPrompt?.includes('|')
      ? question.subPrompt.split('|').map((s) => s.trim())
      : null;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-3 pt-3 pb-16 min-[420px]:px-4">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-1.5 min-[420px]:gap-2">
        <button
          type="button"
          onClick={onExit}
          aria-label="Thoát"
          className="mr-glass-soft flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-semibold text-[#CBD5E1] active:scale-95 min-[420px]:h-10 min-[420px]:w-auto min-[420px]:px-3 min-[420px]:text-xs"
        >
          <span aria-hidden="true">←</span>
          <span className="hidden min-[420px]:inline">&nbsp;Thoát</span>
        </button>

        <div className="flex min-w-0 items-center gap-1 min-[420px]:gap-1.5">
          <span
            className="shrink-0 rounded-lg px-1.5 py-1 text-[11px] font-bold tabular-nums min-[420px]:px-2 min-[420px]:text-xs"
            style={{ backgroundColor: activeAccent.softBg, color: activeAccent.hex }}
          >
            Lv.{question.level}
          </span>
          {combo >= 2 && (
            <span
              className={`shrink-0 rounded-lg px-1.5 py-1 text-[11px] font-extrabold tabular-nums min-[420px]:px-2 min-[420px]:text-xs ${
                combo >= 3
                  ? 'animate-mr-combo border border-[#FBBF24]/50 bg-[#FBBF24]/20 text-[#FBBF24]'
                  : 'bg-[#FBBF24]/15 text-[#FBBF24]'
              }`}
            >
              {combo}×
            </span>
          )}
          <span className="mr-glass-soft truncate rounded-lg px-2 py-1 text-[11px] font-bold text-[#F1F5F9] tabular-nums min-[420px]:px-2.5 min-[420px]:text-xs">
            {score}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1 min-[420px]:gap-1.5">
          <button
            type="button"
            onClick={() => setScratchOpen((v) => !v)}
            aria-label="Mở hoặc đóng bảng nháp tay"
            aria-pressed={scratchOpen}
            className={`relative flex h-9 shrink-0 items-center justify-center rounded-xl border px-2 text-[11px] font-semibold transition active:scale-95 min-[420px]:h-10 min-[420px]:px-2.5 min-[420px]:text-xs ${
              scratchOpen
                ? 'border-[#2DD4BF]/50 bg-[#2DD4BF]/20 text-[#2DD4BF]'
                : question.level >= 30
                  ? 'border-[#FBBF24]/50 bg-[#11192C]/85 text-[#FBBF24]'
                  : 'border-white/10 bg-[#11192C]/80 text-[#CBD5E1]'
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
            className="mr-glass-soft flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-[#94A3B8] active:scale-95 active:text-[#2DD4BF] min-[420px]:h-10 min-[420px]:w-10"
          >
            ?
          </button>
          <button
            type="button"
            onClick={finishSession}
            className="flex h-9 shrink-0 items-center justify-center rounded-xl border border-[#2DD4BF]/35 bg-[#2DD4BF]/15 px-2.5 text-[11px] font-bold whitespace-nowrap text-[#2DD4BF] active:scale-95 min-[420px]:h-10 min-[420px]:text-xs"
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
          onTickRemaining={handleTickRemaining}
        />
      </div>

      {/* Question Stage */}
      <main className="relative flex flex-1 flex-col justify-center py-4">
        {scorePop && (
          <div
            key={scorePop.id}
            aria-hidden="true"
            className="animate-mr-float-up pointer-events-none absolute top-5 left-1/2 z-20 rounded-full border border-[#34D399]/50 bg-[#080E1A]/90 px-3 py-0.5 text-sm font-extrabold text-[#34D399] tabular-nums shadow-lg"
          >
            +{scorePop.gained}
          </div>
        )}

        <div
          key={question.id}
          style={{
            borderColor: feedback
              ? feedback.correct
                ? 'rgba(52, 211, 153, 0.65)'
                : 'rgba(251, 113, 133, 0.65)'
              : activeAccent.border,
          }}
          className={`mr-glass animate-mr-pop relative overflow-hidden rounded-3xl p-5 text-center transition-colors ${
            feedback
              ? feedback.correct
                ? 'bg-[#34D399]/10'
                : 'animate-mr-shake bg-[#FB7185]/10'
              : ''
          }`}
        >
          {/* Top Accent Strip */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[3px]"
            style={{ backgroundColor: activeAccent.hex }}
          />

          <div className="flex items-center justify-center gap-1.5">
            <ModeIcon mode={question.mode} className="h-4 w-4" />
            <p className="text-xs font-semibold" style={{ color: activeAccent.hex }}>
              {mode === 'adaptive' ? `Thích ứng · ${activeAccent.shortTitle}` : activeGuide.title}
            </p>
          </div>

          {compareParts ? (
            <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="rounded-2xl border border-white/5 bg-[#080E1A]/80 px-2 py-4">
                <p className="text-[11px] font-bold text-[#22D3EE]">A</p>
                <p className="mt-1 text-xl font-extrabold text-[#F1F5F9] tabular-nums sm:text-2xl">
                  {compareParts[0]}
                </p>
              </div>
              <span className="text-sm font-bold text-[#64748B]">vs</span>
              <div className="rounded-2xl border border-white/5 bg-[#080E1A]/80 px-2 py-4">
                <p className="text-[11px] font-bold text-[#FBBF24]">B</p>
                <p className="mt-1 text-xl font-extrabold text-[#F1F5F9] tabular-nums sm:text-2xl">
                  {compareParts[1]}
                </p>
              </div>
            </div>
          ) : (
            <>
              <p
                className={`mt-3 font-extrabold tracking-tight text-[#F8FAFC] tabular-nums ${
                  question.visual ? 'text-lg sm:text-xl' : 'text-3xl sm:text-4xl'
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
            <div
              className="mt-4 flex min-h-[56px] items-center justify-center rounded-2xl border bg-[#080E1A]/85 px-4"
              style={{ borderColor: inputValue.length > 0 ? activeAccent.border : 'rgba(255,255,255,0.06)' }}
            >
              <span
                className="text-3xl font-extrabold tabular-nums"
                style={{ color: inputValue.length > 0 ? activeAccent.hex : '#475569' }}
              >
                {inputValue.length > 0 ? inputValue.replace('-', '−') : '…'}
              </span>
            </div>
          )}

          {/* Feedback line */}
          {feedback && (
            <div className="mt-3 rounded-2xl bg-[#080E1A]/85 px-3 py-2 text-left text-xs leading-relaxed">
              {feedback.correct ? (
                <p className="font-semibold text-[#34D399]">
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
        {feedback && !feedback.correct && !isInstantNumeric ? (
          <button
            type="button"
            onClick={nextQuestion}
            className="min-h-[58px] w-full rounded-2xl border-b-4 border-[#0E7490] bg-[#2DD4BF] text-lg font-extrabold text-[#080E1A] transition active:translate-y-0.5 active:border-b-2"
          >
            Tiếp tục →
          </button>
        ) : question.inputType === 'number' ? (
          <NumericKeypad
            value={inputValue}
            disabled={Boolean(feedback) || paused}
            instantMode={isInstantNumeric}
            accentHex={activeAccent.hex}
            onTap={handleKeypadTap}
            onChange={handleInputChange}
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
                  className="min-h-[64px] rounded-2xl border border-white/10 border-b-4 border-b-[#050914] bg-[#141F36] text-xl font-extrabold text-[#F1F5F9] tabular-nums transition active:translate-y-0.5 active:border-b-2 active:bg-[#1C2A47] disabled:opacity-50"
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
                  className={`min-h-[72px] rounded-2xl border border-white/10 border-b-4 border-b-[#050914] bg-[#141F36] text-2xl font-extrabold transition active:translate-y-0.5 active:border-b-2 active:bg-[#1C2A47] disabled:opacity-50 ${
                    opt === 'A'
                      ? 'text-[#22D3EE]'
                      : opt === 'B'
                        ? 'text-[#FBBF24]'
                        : 'text-[#F1F5F9]'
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
                className="min-h-[68px] rounded-2xl border border-white/10 border-b-4 border-b-[#050914] bg-[#141F36] text-2xl font-extrabold text-[#F1F5F9] tabular-nums transition active:translate-y-0.5 active:border-b-2 active:bg-[#1C2A47] disabled:opacity-50"
              >
                {opt}
              </button>
            ))}
          </div>
        )}
      </footer>

      {introOpen && (
        <GuideModal
          guide={sessionGuide}
          variant="intro"
          onClose={handleIntroClose}
        />
      )}

      {helpOpen && (
        <GuideModal
          guide={mode === 'adaptive' ? sessionGuide : activeGuide}
          variant="info"
          onClose={() => setHelpOpen(false)}
        />
      )}
    </div>
  );
}
