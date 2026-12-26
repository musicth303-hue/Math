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
      timerRef.current = window.setTimeout(advanceStep, 600);
    } else {
      playWrong(soundEnabled, hapticsEnabled);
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
          className="mr-glass-soft flex h-10 items-center justify-center rounded-xl px-3 text-xs font-semibold text-[#CBD5E1] active:scale-95"
        >
          ← Thoát
        </button>

        <div className="flex rounded-xl bg-[#080E1A]/85 p-1">
          {NBACK_LEVELS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => startNewRun(n)}
              className={`min-h-[30px] rounded-lg px-2.5 text-xs font-bold transition ${
                nLevel === n ? 'bg-[#C084FC] text-[#080E1A]' : 'text-[#94A3B8]'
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
          className="mr-glass-soft flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold text-[#94A3B8] active:scale-95"
        >
          ?
        </button>
      </header>

      <section className="mr-glass-soft mt-3 grid grid-cols-3 gap-2 rounded-2xl p-2.5 text-center tabular-nums">
        <div>
          <p className="text-[10px] text-[#94A3B8]">Nhịp</p>
          <p className="text-lg font-extrabold text-[#F8FAFC]">
            {Math.min(stepIdx + 1, sequence.length)}/{sequence.length}
          </p>
        </div>
        <div>
          <p className="text-[10px] text-[#94A3B8]">Combo</p>
          <p className="text-lg font-extrabold text-[#FBBF24]">×{combo}</p>
        </div>
        <div>
          <p className="text-[10px] text-[#94A3B8]">Điểm</p>
          <p className="text-lg font-extrabold" style={{ color: accent.hex }}>
            {score}
          </p>
        </div>
      </section>

      <main className="mt-4 flex flex-1 flex-col items-center justify-center">
        {!done ? (
          <div className="w-full max-w-sm">
            <div className="mb-2.5 flex items-center justify-center gap-1.5 text-xs font-bold" style={{ color: accent.hex }}>
              <ModeIcon mode="nback" className="h-4 w-4" />
              <span>
                {isWarmup
                  ? `Khởi động ${stepIdx + 1}/${nLevel} — hãy nhớ kết quả`
                  : `So với kết quả cách đây ${nLevel} bước`}
              </span>
            </div>

            <div
              className={`mr-glass flex min-h-[190px] flex-col items-center justify-center rounded-3xl p-6 text-center transition ${
                feedback && !feedback.correct ? 'animate-mr-shake border-[#FB7185]' : ''
              }`}
              style={
                feedback?.correct
                  ? { borderColor: '#34D399' }
                  : !feedback
                    ? { borderColor: accent.border }
                    : undefined
              }
            >
              <span className="rounded-full bg-white/8 px-3 py-0.5 text-[10px] font-bold tracking-wider text-[#94A3B8] uppercase">
                Bước #{stepIdx + 1}
              </span>
              <p className="mt-4 text-5xl font-extrabold tracking-tight text-[#F8FAFC] tabular-nums">
                {currentStep.expression}
              </p>
              {feedback && (
                <p
                  className={`mt-4 rounded-xl px-3 py-1.5 text-xs font-bold ${
                    feedback.correct
                      ? 'bg-[#34D399]/15 text-[#34D399]'
                      : 'bg-[#FB7185]/15 text-[#FB7185]'
                  }`}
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
                  style={{ backgroundColor: accent.hex }}
                  className="min-h-[60px] w-full rounded-2xl border-b-4 border-black/30 text-lg font-extrabold text-[#080E1A] shadow-lg active:translate-y-0.5 active:border-b-2"
                >
                  Đã nhớ → Tiếp theo
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={paused || feedback !== null}
                    onClick={() => handleChoice('match')}
                    className="min-h-[72px] rounded-2xl border-b-4 border-[#047857] bg-[#34D399] text-xl font-extrabold text-[#062016] shadow-lg transition active:translate-y-0.5 active:border-b-2 disabled:opacity-50"
                  >
                    GIỐNG
                  </button>
                  <button
                    type="button"
                    disabled={paused || feedback !== null}
                    onClick={() => handleChoice('different')}
                    className="min-h-[72px] rounded-2xl border-b-4 border-[#9F1239] bg-[#FB7185] text-xl font-extrabold text-[#2A0611] shadow-lg transition active:translate-y-0.5 active:border-b-2 disabled:opacity-50"
                  >
                    KHÁC
                  </button>
                </div>
              )}
            </div>

            {/* Tiny progress bar */}
            <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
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
          <div className="mr-glass animate-mr-pop w-full max-w-sm rounded-3xl p-5 text-center" style={{ borderColor: accent.border }}>
            <p className="text-xs font-bold text-[#94A3B8]">Hoàn thành {nLevel}-Back Toán</p>
            <p className="mt-2 text-4xl font-extrabold tabular-nums" style={{ color: accent.hex }}>
              {score} điểm
            </p>
            <p className="mt-1 text-sm font-semibold text-[#CBD5E1] tabular-nums">
              Đúng {correctCount}/{totalDecisions} nhịp ({accuracy}%)
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => startNewRun(nLevel)}
                className="mr-glass-soft min-h-[48px] rounded-2xl text-sm font-bold text-[#CBD5E1] active:scale-[0.98]"
              >
                Chơi lại
              </button>
              <button
                type="button"
                onClick={handleFinish}
                style={{ backgroundColor: accent.hex }}
                className="min-h-[48px] rounded-2xl border-b-4 border-black/30 text-sm font-extrabold text-[#080E1A] active:translate-y-0.5 active:border-b-2"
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
