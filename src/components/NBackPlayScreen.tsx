import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSessionGuide } from '../engine/modeGuides';
import {
  NBACK_LEVELS,
  checkNBackResponse,
  defaultNBackLevel,
  generateNBackSequence,
  type NBackLevel,
  type NBackSequence,
} from '../engine/nbackEngine';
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

interface NBackPlayScreenProps {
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

const SEQUENCE_LENGTH = 16;

function pickInitialN(rangeId: LevelRange['id'], rating: number): NBackLevel {
  if (rangeId === '0-10') return 1;
  if (rangeId === '11-20') return 2;
  if (rangeId === '21-30' || rangeId === '31-40') return 3;
  return defaultNBackLevel(rating);
}

export function NBackPlayScreen({
  ratingBefore,
  eloBefore,
  rangeId,
  soundEnabled,
  hapticsEnabled,
  showFirstTimeIntro,
  onDismissGuide,
  onFinish,
  onExit,
}: NBackPlayScreenProps) {
  const guide = useMemo(() => getSessionGuide('nback'), []);
  const accent = useMemo(() => getModeAccent('nback'), []);

  const [nLevel, setNLevel] = useState<NBackLevel>(() => pickInitialN(rangeId, ratingBefore));
  const [sequence, setSequence] = useState<NBackSequence>(() =>
    generateNBackSequence(pickInitialN(rangeId, ratingBefore), SEQUENCE_LENGTH)
  );
  const [stepIdx, setStepIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string } | null>(null);
  const [done, setDone] = useState(false);
  const [introOpen, setIntroOpen] = useState(showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);

  const attemptsRef = useRef<QuestionAttempt[]>([]);
  const stepStartRef = useRef<number>(performance.now());
  const pausedAtRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const correctCountRef = useRef(0);

  const paused = introOpen || helpOpen;
  const currentStep = sequence.steps[stepIdx];

  useEffect(() => {
    ambientAudio.updateContext({ paused, combo });
  }, [paused, combo]);
  const isWarmup = stepIdx < nLevel;
  const totalDecisions = sequence.length - nLevel;

  useEffect(() => {
    if (paused) {
      if (pausedAtRef.current === null) pausedAtRef.current = performance.now();
    } else if (pausedAtRef.current !== null) {
      stepStartRef.current += performance.now() - pausedAtRef.current;
      pausedAtRef.current = null;
    }
  }, [paused]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const startNewRun = useCallback((nextN: NBackLevel) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    submittedRef.current = false;
    correctCountRef.current = 0;
    setNLevel(nextN);
    setSequence(generateNBackSequence(nextN, SEQUENCE_LENGTH));
    setStepIdx(0);
    setScore(0);
    setCombo(0);
    setCorrectCount(0);
    setAnsweredCount(0);
    setFeedback(null);
    setDone(false);
    attemptsRef.current = [];
    stepStartRef.current = performance.now();
  }, []);

  const advanceStep = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    submittedRef.current = false;
    setFeedback(null);
    if (stepIdx + 1 >= sequence.length) {
      setDone(true);
      playSessionEnd(
        correctCountRef.current >= Math.ceil(totalDecisions * 0.75),
        soundEnabled,
        hapticsEnabled
      );
      return;
    }
    setStepIdx((i) => i + 1);
    stepStartRef.current = performance.now();
  }, [hapticsEnabled, sequence.length, soundEnabled, stepIdx, totalDecisions]);

  const handleWarmupNext = () => {
    if (paused || !isWarmup || done) return;
    playTap(soundEnabled, hapticsEnabled);
    advanceStep();
  };

  const handleChoice = (choice: 'match' | 'different') => {
    if (submittedRef.current || paused || isWarmup || feedback !== null || done) return;
    submittedRef.current = true;
    const res = checkNBackResponse(currentStep, choice);
    const targetStep = currentStep.targetIndex !== null ? sequence.steps[currentStep.targetIndex] : null;
    const responseMs = Math.max(200, Math.round(performance.now() - stepStartRef.current));
    const nextCombo = res.correct ? combo + 1 : 0;
    const levelEq = nLevel === 1 ? 10 : nLevel === 2 ? 22 : 34;
    const gained = calculateQuestionScore({
      correct: res.correct,
      combo: nextCombo,
      responseMs,
      level: levelEq,
    });

    attemptsRef.current.push({
      question: {
        id: `${sequence.id}-${currentStep.index}`,
        mode: 'nback',
        level: levelEq,
        prompt: `${currentStep.expression} (= ${currentStep.value}) so với bước #${(currentStep.targetIndex ?? 0) + 1}`,
        inputType: 'choice',
        options: ['GIỐNG', 'KHÁC'],
        answer: res.expected === 'match' ? 'GIỐNG' : 'KHÁC',
        explain: targetStep
          ? `${currentStep.expression} = ${currentStep.value}; cách ${nLevel} bước: ${targetStep.expression} = ${targetStep.value}.`
          : '',
      },
      userAnswer: choice === 'match' ? 'GIỐNG' : 'KHÁC',
      correct: res.correct,
      responseMs,
      score: gained,
    });

    setAnsweredCount((c) => c + 1);
    if (res.correct) {
      correctCountRef.current += 1;
      setCorrectCount(correctCountRef.current);
    }
    setCombo(nextCombo);
    setScore((s) => s + gained);
    setFeedback({
      correct: res.correct,
      text: targetStep
        ? `${currentStep.value} ${currentStep.isMatch ? '=' : '≠'} ${targetStep.value} (${targetStep.expression})`
        : '',
    });

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (res.correct) {
      playCorrect(nextCombo, soundEnabled, hapticsEnabled);
      emitBackdropReaction({
        kind: nextCombo >= 3 ? 'combo' : 'correct',
        combo: nextCombo,
        accent: accent.hex,
      });
      timerRef.current = window.setTimeout(advanceStep, 600);
    } else {
      playWrong(soundEnabled, hapticsEnabled);
      emitBackdropReaction({ kind: 'wrong', accent: '#FB7185' });
      timerRef.current = window.setTimeout(advanceStep, 1250);
    }
  };

  const handleFinish = () => {
    const summary = summarizeSession({
      mode: 'nback',
      ratingBefore,
      eloBefore,
      durationSec: null,
      attempts: attemptsRef.current,
    });
    onFinish(summary, attemptsRef.current);
  };

  const handleIntroClose = (dontShowAgain?: boolean) => {
    if (dontShowAgain) onDismissGuide('nback');
    setIntroOpen(false);
    stepStartRef.current = performance.now();
  };

  const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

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
          {NBACK_LEVELS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => startNewRun(n)}
              className={`min-h-[30px] rounded-lg px-2.5 text-xs font-bold transition ${
                nLevel === n ? 'mr-bevel-highlight bg-[#C084FC] text-[#060B14]' : 'text-[#94A3B8]'
              }`}
            >
              {n}-Back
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
          <p className="text-[10px] font-medium text-[#94A3B8]">Nhịp</p>
          <p className="text-lg font-extrabold text-[#F8FAFC]">
            {Math.min(stepIdx + 1, sequence.length)}/{sequence.length}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-medium text-[#94A3B8]">Combo</p>
          <p className="text-lg font-extrabold text-[#FBBF24]">×{combo}</p>
        </div>
        <div>
          <p className="text-[10px] font-medium text-[#94A3B8]">Điểm</p>
          <p className="text-lg font-extrabold" style={{ color: accent.hex }}>
            {score}
          </p>
        </div>
      </section>

      <main className="mt-4 flex flex-1 flex-col items-center justify-center">
        {!done ? (
          <div className="w-full max-w-sm">
            <div className="mb-3 flex justify-center">
              <div className="mr-surface-badge inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold" style={{ color: accent.hex }}>
                <ModeIcon mode="nback" className="h-3.5 w-3.5" />
                <span>
                  {isWarmup
                    ? `Khởi động ${stepIdx + 1}/${nLevel} — nhớ kết quả`
                    : `So với kết quả cách đây ${nLevel} bước`}
                </span>
              </div>
            </div>

            <div
              className={`mr-surface-raised relative flex min-h-[200px] flex-col items-center justify-center overflow-hidden rounded-[26px] p-6 text-center transition ${
                feedback && !feedback.correct ? 'animate-mr-shake' : ''
              }`}
              style={{
                borderColor: feedback
                  ? feedback.correct
                    ? 'rgba(52, 211, 153, 0.72)'
                    : 'rgba(251, 113, 133, 0.72)'
                  : accent.border,
              }}
            >
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3px]"
                style={{ backgroundColor: accent.hex }}
              />
              <span className="mr-surface-badge rounded-full px-3 py-0.5 text-[10px] font-bold tracking-wider text-[#CBD5E1] uppercase">
                Bước #{stepIdx + 1}
              </span>
              <div className="mr-surface-well mt-4 w-full rounded-2xl px-4 py-5">
                <p className="text-5xl font-extrabold tracking-tight text-[#F8FAFC] tabular-nums">
                  {currentStep.expression}
                </p>
              </div>
              {feedback && (
                <p
                  className={`mr-surface-recessed mt-3 rounded-xl px-3 py-1.5 text-xs font-bold ${
                    feedback.correct ? 'text-[#34D399]' : 'text-[#FB7185]'
                  }`}
                  style={{
                    borderColor: feedback.correct
                      ? 'rgba(52, 211, 153, 0.35)'
                      : 'rgba(251, 113, 133, 0.35)',
                  }}
                >
                  {feedback.correct ? 'Đúng! ' : 'Sai! '}
                  {feedback.text}
                </p>
              )}
            </div>

            <div className="mt-5">
              {isWarmup ? (
                <button
                  type="button"
                  disabled={paused}
                  onClick={handleWarmupNext}
                  style={{
                    backgroundColor: accent.hex,
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45), 0 4px 0 rgba(4,8,16,0.9)',
                  }}
                  className="min-h-[60px] w-full rounded-2xl text-lg font-extrabold text-[#060B14] transition-transform active:translate-y-[2px]"
                >
                  Đã nhớ → Tiếp theo
                </button>
              ) : (
                <div className="mr-surface-recessed grid grid-cols-2 gap-2.5 rounded-[22px] p-2">
                  <button
                    type="button"
                    disabled={paused || feedback !== null}
                    onClick={() => handleChoice('match')}
                    style={{
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.4), 0 4px 0 #064E3B',
                    }}
                    className="min-h-[70px] rounded-[14px] bg-[#34D399] text-xl font-extrabold text-[#052E1E] transition-transform active:translate-y-[2px] disabled:opacity-50"
                  >
                    GIỐNG
                  </button>
                  <button
                    type="button"
                    disabled={paused || feedback !== null}
                    onClick={() => handleChoice('different')}
                    style={{
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35), 0 4px 0 #881337',
                    }}
                    className="min-h-[70px] rounded-[14px] bg-[#FB7185] text-xl font-extrabold text-[#2A0611] transition-transform active:translate-y-[2px] disabled:opacity-50"
                  >
                    KHÁC
                  </button>
                </div>
              )}
            </div>

            {/* Tiny progress bar */}
            <div className="mr-surface-recessed mt-5 h-2 w-full overflow-hidden rounded-full">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${Math.round(((stepIdx + 1) / sequence.length) * 100)}%`,
                  backgroundColor: accent.hex,
                }}
              />
            </div>
          </div>
        ) : (
          <div className="mr-surface-raised animate-mr-pop w-full max-w-sm rounded-[26px] p-5 text-center" style={{ borderColor: accent.border }}>
            <p className="text-xs font-bold text-[#94A3B8]">Hoàn thành {nLevel}-Back Toán</p>
            <p className="mt-2 text-4xl font-extrabold tabular-nums" style={{ color: accent.hex }}>
              {score} điểm
            </p>
            <p className="mt-1 text-sm font-semibold text-[#E2E8F0] tabular-nums">
              Đúng {correctCount}/{totalDecisions} nhịp ({accuracy}%)
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => startNewRun(nLevel)}
                className="mr-surface-key min-h-[48px] rounded-2xl text-sm font-bold text-[#E2E8F0]"
              >
                Chơi lại
              </button>
              <button
                type="button"
                onClick={handleFinish}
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
