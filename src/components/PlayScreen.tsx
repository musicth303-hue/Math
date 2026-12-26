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
import { emitBackdropReaction } from '../utils/mathBackdrop';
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
        emitBackdropReaction({
          kind: nextCombo >= 3 ? 'combo' : 'correct',
          combo: nextCombo,
          accent: activeAccent.hex,
        });
        scorePopSeqRef.current += 1;
        setScorePop({ id: scorePopSeqRef.current, gained });
        advanceTimerRef.current = window.setTimeout(() => {
          nextQuestion();
        }, isInstantNumeric ? 180 : 310);
      } else {
        playWrong(soundEnabled, hapticsEnabled);
        emitBackdropReaction({ kind: 'wrong', accent: '#FB7185' });
        if (isInstantNumeric) {
          advanceTimerRef.current = window.setTimeout(() => {
            nextQuestion();
          }, 420);
        }
      }
    },
    [feedback, paused, question, combo, soundEnabled, hapticsEnabled, nextQuestion, isInstantNumeric, activeAccent.hex]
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
          className="mr-surface-key flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-[#E2E8F0] min-[420px]:h-10 min-[420px]:w-auto min-[420px]:px-3 min-[420px]:text-xs"
        >
          <span aria-hidden="true">←</span>
          <span className="hidden min-[420px]:inline">&nbsp;Thoát</span>
        </button>

        <div className="mr-surface-recessed flex min-w-0 items-center gap-1 rounded-xl px-1.5 py-1 min-[420px]:gap-1.5 min-[420px]:px-2">
          <span
            className="mr-bevel-highlight shrink-0 rounded-lg px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums min-[420px]:px-2 min-[420px]:text-xs"
            style={{ backgroundColor: activeAccent.softBg, color: activeAccent.hex }}
          >
            Lv.{question.level}
          </span>
          {combo >= 2 && (
            <span
              className={`mr-bevel-highlight shrink-0 rounded-lg px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums min-[420px]:px-2 min-[420px]:text-xs ${
                combo >= 3
                  ? 'animate-mr-combo border border-[#FBBF24]/55 bg-[#FBBF24]/22 text-[#FDE68A]'
                  : 'bg-[#FBBF24]/18 text-[#FBBF24]'
              }`}
            >
              {combo}×
            </span>
          )}
          <span className="truncate px-1 text-[11px] font-extrabold text-[#F8FAFC] tabular-nums min-[420px]:px-1.5 min-[420px]:text-xs">
            {score}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1 min-[420px]:gap-1.5">
          <button
            type="button"
            onClick={() => setScratchOpen((v) => !v)}
            aria-label="Mở hoặc đóng bảng nháp tay"
            aria-pressed={scratchOpen}
            className={`mr-surface-key relative flex h-9 shrink-0 items-center justify-center rounded-xl px-2 text-[11px] font-bold min-[420px]:h-10 min-[420px]:px-2.5 min-[420px]:text-xs ${
              scratchOpen
                ? 'text-[#2DD4BF]'
                : question.level >= 30
                  ? 'text-[#FBBF24]'
                  : 'text-[#E2E8F0]'
            }`}
            style={
              scratchOpen
                ? { borderColor: 'rgba(45, 212, 191, 0.55)' }
                : question.level >= 30
                  ? { borderColor: 'rgba(251, 191, 36, 0.5)' }
                  : undefined
            }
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
            className="mr-surface-key flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-[#CBD5E1] active:text-[#2DD4BF] min-[420px]:h-10 min-[420px]:w-10"
          >
            ?
          </button>
          <button
            type="button"
            onClick={finishSession}
            className="mr-surface-badge flex h-9 shrink-0 items-center justify-center rounded-xl px-2.5 text-[11px] font-extrabold whitespace-nowrap text-[#2DD4BF] transition-[transform,opacity] duration-100 active:translate-y-[1px] min-[420px]:h-10 min-[420px]:text-xs"
            style={{
              borderColor: 'rgba(45, 212, 191, 0.45)',
              color: '#2DD4BF',
            }}
          >
            Xong
          </button>
        </div>
      </header>

      {/* Isolated Timer */}
      <div className="mr-surface-recessed mt-3 rounded-2xl px-3 py-2">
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
            className="mr-surface-badge animate-mr-float-up pointer-events-none absolute top-5 left-1/2 z-20 rounded-full px-3 py-0.5 text-sm font-extrabold text-[#34D399] tabular-nums"
            style={{ borderColor: 'rgba(52, 211, 153, 0.6)', color: '#34D399' }}
          >
            +{scorePop.gained}
          </div>
        )}

        <div
          key={question.id}
          style={{
            borderColor: feedback
              ? feedback.correct
                ? 'rgba(52, 211, 153, 0.72)'
                : 'rgba(251, 113, 133, 0.72)'
              : activeAccent.border,
          }}
          className={`mr-surface-raised animate-mr-pop relative overflow-hidden rounded-[26px] p-5 text-center transition-colors ${
            feedback && !feedback.correct ? 'animate-mr-shake' : ''
          }`}
        >
          {/* Subtle feedback tint overlay preserving 2.5D bevel & specular contrast */}
          {feedback && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 ${
                feedback.correct ? 'bg-[#34D399]/10' : 'bg-[#FB7185]/10'
              }`}
            />
          )}

          {/* Top Accent Strip */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[3px]"
            style={{ backgroundColor: activeAccent.hex }}
          />

          <div className="relative flex items-center justify-center">
            <div className="mr-surface-badge inline-flex items-center gap-1.5 rounded-full px-3 py-1">
              <ModeIcon mode={question.mode} className="h-3.5 w-3.5" />
              <p className="text-[11px] font-bold tracking-wide" style={{ color: activeAccent.hex }}>
                {mode === 'adaptive' ? `Thích ứng · ${activeAccent.shortTitle}` : activeGuide.title}
              </p>
            </div>
          </div>

          <div className="relative">
            {compareParts ? (
              <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="mr-surface-well rounded-2xl px-2 py-4">
                  <p className="text-[11px] font-extrabold text-[#22D3EE]">A</p>
                  <p className="mt-1 text-xl font-extrabold text-[#F8FAFC] tabular-nums sm:text-2xl">
                    {compareParts[0]}
                  </p>
                </div>
                <span className="mr-surface-badge flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-extrabold text-[#CBD5E1]">
                  vs
                </span>
                <div className="mr-surface-well rounded-2xl px-2 py-4">
                  <p className="text-[11px] font-extrabold text-[#FBBF24]">B</p>
                  <p className="mt-1 text-xl font-extrabold text-[#F8FAFC] tabular-nums sm:text-2xl">
                    {compareParts[1]}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <p
                  className={`mt-4 font-extrabold tracking-tight text-[#F8FAFC] tabular-nums ${
                    question.visual ? 'text-lg sm:text-xl' : 'text-[34px] leading-tight sm:text-[40px]'
                  }`}
                >
                  {question.prompt}
                </p>
                {question.visual && <EstimationVisual visual={question.visual} />}
                {question.subPrompt && (
                  <p className="mt-2 text-xs font-medium text-[#CBD5E1]">{question.subPrompt}</p>
                )}
              </>
            )}

            {/* Numeric Display */}
            {question.inputType === 'number' && (
              <div
                className="mr-surface-well mt-4 flex min-h-[60px] items-center justify-center rounded-2xl px-4"
                style={{
                  borderColor:
                    inputValue.length > 0 ? activeAccent.border : 'rgba(255,255,255,0.08)',
                }}
              >
                <span
                  className="text-3xl font-extrabold tracking-tight tabular-nums"
                  style={{ color: inputValue.length > 0 ? activeAccent.hex : '#64748B' }}
                >
                  {inputValue.length > 0 ? inputValue.replace('-', '−') : '…'}
                </span>
              </div>
            )}

            {/* Feedback line */}
            {feedback && (
              <div
                className="mr-surface-recessed mt-3 rounded-2xl px-3.5 py-2.5 text-left text-xs leading-relaxed"
                style={{
                  borderColor: feedback.correct
                    ? 'rgba(52, 211, 153, 0.35)'
                    : 'rgba(251, 113, 133, 0.35)',
                }}
              >
                {feedback.correct ? (
                  <p className="font-bold text-[#34D399]">
                    Chính xác! {feedback.explain}
                  </p>
                ) : (
                  <div className="flex flex-col gap-1">
                    <p className="font-bold text-[#FB7185]">
                      Chưa đúng (bạn chọn: {feedback.userAnswer}) · Đáp án:{' '}
                      <span className="text-[#2DD4BF]">{question.answer}</span>
                    </p>
                    <p className="text-[#E2E8F0]">{feedback.explain}</p>
                  </div>
                )}
              </div>
            )}
          </div>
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
            className="mr-surface-cta min-h-[58px] w-full rounded-2xl text-lg font-extrabold tracking-wide"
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
            <div className="mr-surface-recessed grid grid-cols-2 gap-2.5 rounded-[22px] p-2">
              {question.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  disabled={Boolean(feedback) || paused}
                  onClick={() => submitAnswer(opt)}
                  className="mr-surface-key min-h-[64px] rounded-[14px] text-xl font-extrabold text-[#F8FAFC] tabular-nums disabled:opacity-50"
                >
                  {opt}
                </button>
              ))}
            </div>
          ) : (
            <div className="mr-surface-recessed grid grid-cols-3 gap-2.5 rounded-[22px] p-2">
              {(question.options ?? ['A', '=', 'B']).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  disabled={Boolean(feedback) || paused}
                  onClick={() => submitAnswer(opt)}
                  className={`mr-surface-key min-h-[72px] rounded-[14px] text-2xl font-extrabold disabled:opacity-50 ${
                    opt === 'A'
                      ? 'text-[#22D3EE]'
                      : opt === 'B'
                        ? 'text-[#FBBF24]'
                        : 'text-[#F8FAFC]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          )
        ) : (
          <div className="mr-surface-recessed grid grid-cols-2 gap-2.5 rounded-[22px] p-2">
            {(question.options ?? []).map((opt) => (
              <button
                key={opt}
                type="button"
                disabled={Boolean(feedback) || paused}
                onClick={() => submitAnswer(opt)}
                className="mr-surface-key min-h-[68px] rounded-[14px] text-2xl font-extrabold text-[#F8FAFC] tabular-nums disabled:opacity-50"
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
