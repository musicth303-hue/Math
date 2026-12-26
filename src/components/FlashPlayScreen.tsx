import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateFlashSequence, type FlashSequence } from '../engine/flashEngine';
import { getSessionGuide } from '../engine/modeGuides';
import { randInt } from '../engine/rng';
import {
  calculateQuestionScore,
  evaluateInstantInput,
  summarizeSession,
  type QuestionAttempt,
  type SessionSummary,
} from '../engine/sessionEngine';
import type {
  InputMode,
  LevelRange,
  MathQuestion,
  ModeId,
} from '../engine/types';
import { ambientAudio } from '../utils/ambientAudio';
import { playCorrect, playTap, playWrong } from '../utils/feedback';
import { emitBackdropReaction } from '../utils/mathBackdrop';
import { GuideModal } from './GuideModal';
import { ModeIcon, getModeAccent } from './ModeIcon';
import { NumericKeypad } from './NumericKeypad';
import { SessionTimer } from './Timer';

interface FlashPlayScreenProps {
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

type FlashPhase = 'ready' | 'flashing' | 'gap' | 'answer' | 'feedback';

function pickLevel(rating: number, rangeId: LevelRange['id']): number {
  const range = rangeId === '0-10'
    ? [0, 10]
    : rangeId === '11-20'
      ? [11, 20]
      : rangeId === '21-30'
        ? [21, 30]
        : rangeId === '31-40'
          ? [31, 40]
          : null;
  if (range) return randInt(range[0], range[1]);
  return Math.max(0, Math.min(40, rating + randInt(-2, 2)));
}

export function FlashPlayScreen({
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
}: FlashPlayScreenProps) {
  const guide = useMemo(() => getSessionGuide('flash'), []);
  const accent = useMemo(() => getModeAccent('flash'), []);

  const [introOpen, setIntroOpen] = useState(showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  const [sequence, setSequence] = useState<FlashSequence>(() =>
    generateFlashSequence(pickLevel(ratingBefore, rangeId))
  );
  const [phase, setPhase] = useState<FlashPhase>('ready');
  const [flashIndex, setFlashIndex] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [combo, setCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [lastFeedback, setLastFeedback] = useState<{
    correct: boolean;
    userAnswer: string;
  } | null>(null);

  const attemptsRef = useRef<QuestionAttempt[]>([]);
  const answerStartRef = useRef<number>(performance.now());
  const timerRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const finishedRef = useRef(false);
  const seqCountRef = useRef(0);

  const paused = introOpen || helpOpen;
  const isInstant = inputMode === 'instant';

  const handleTickRemaining = useCallback((remainingSec: number) => {
    ambientAudio.updateRemaining(remainingSec);
  }, []);

  useEffect(() => {
    ambientAudio.updateContext({ paused, combo });
  }, [paused, combo]);

  const currentQuestion: MathQuestion = useMemo(
    () => ({
      id: `flash-${seqCountRef.current}-${sequence.sum}`,
      mode: 'flash',
      level: sequence.level,
      prompt: `Tổng: ${sequence.numbers.join(' + ')}`,
      inputType: 'number',
      answer: String(sequence.sum),
      explain: `${sequence.numbers.join(' + ')} = ${sequence.sum}.`,
    }),
    [sequence]
  );

  const clearScheduled = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearScheduled();
  }, [clearScheduled]);

  const startRound = useCallback(
    (nextSeq?: FlashSequence) => {
      clearScheduled();
      submittedRef.current = false;
      const target = nextSeq ?? generateFlashSequence(pickLevel(ratingBefore, rangeId));
      seqCountRef.current += 1;
      setSequence(target);
      setInputValue('');
      setLastFeedback(null);
      setFlashIndex(0);
      setPhase('ready');
    },
    [clearScheduled, ratingBefore, rangeId]
  );

  // Flash sequence state machine
  useEffect(() => {
    if (paused || finishedRef.current) return;

    if (phase === 'ready') {
      timerRef.current = window.setTimeout(() => {
        setFlashIndex(0);
        setPhase('flashing');
      }, 450);
      return clearScheduled;
    }

    if (phase === 'flashing') {
      playTap(soundEnabled, false);
      timerRef.current = window.setTimeout(() => {
        if (flashIndex + 1 < sequence.numbers.length) {
          setPhase('gap');
        } else {
          setPhase('answer');
          answerStartRef.current = performance.now();
        }
      }, sequence.displayMs);
      return clearScheduled;
    }

    if (phase === 'gap') {
      timerRef.current = window.setTimeout(() => {
        setFlashIndex((i) => i + 1);
        setPhase('flashing');
      }, sequence.gapMs);
      return clearScheduled;
    }

    if (phase === 'feedback' && lastFeedback?.correct) {
      timerRef.current = window.setTimeout(() => {
        startRound();
      }, 1100);
      return clearScheduled;
    }
  }, [paused, phase, flashIndex, sequence, lastFeedback, soundEnabled, clearScheduled, startRound]);

  const finishSession = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearScheduled();
    const summary = summarizeSession({
      mode: 'flash',
      ratingBefore,
      eloBefore,
      durationSec,
      attempts: attemptsRef.current,
    });
    onFinish(summary, attemptsRef.current);
  }, [clearScheduled, ratingBefore, eloBefore, durationSec, onFinish]);

  const submitAnswer = useCallback(
    (raw: string) => {
      if (submittedRef.current || phase !== 'answer' || paused || finishedRef.current) return;
      submittedRef.current = true;
      clearScheduled();
      const responseMs = Math.max(150, Math.round(performance.now() - answerStartRef.current));
      const trimmed = raw.trim().replace(/−/g, '-');
      const correct = trimmed.length > 0 && Number(trimmed) === sequence.sum;
      const nextCombo = correct ? combo + 1 : 0;
      const gained = calculateQuestionScore({
        correct,
        combo: nextCombo,
        responseMs,
        level: sequence.level,
      });

      attemptsRef.current.push({
        question: currentQuestion,
        userAnswer: trimmed || '—',
        correct,
        responseMs,
        score: gained,
      });

      setCombo(nextCombo);
      setScore((s) => s + gained);
      setLastFeedback({ correct, userAnswer: trimmed || '—' });
      setPhase('feedback');

      if (correct) {
        playCorrect(nextCombo, soundEnabled, hapticsEnabled);
        emitBackdropReaction({
          kind: nextCombo >= 3 ? 'combo' : 'correct',
          combo: nextCombo,
          accent: accent.hex,
        });
      } else {
        playWrong(soundEnabled, hapticsEnabled);
        emitBackdropReaction({ kind: 'wrong', accent: '#FB7185' });
      }
    },
    [
      phase,
      paused,
      clearScheduled,
      sequence,
      combo,
      currentQuestion,
      soundEnabled,
      hapticsEnabled,
      accent.hex,
    ]
  );

  const handleInputChange = useCallback(
    (next: string) => {
      if (submittedRef.current || phase !== 'answer' || paused || finishedRef.current) return;
      setInputValue(next);
      if (isInstant) {
        const res = evaluateInstantInput(currentQuestion, next);
        if (res === 'correct' || res === 'wrong') {
          submitAnswer(next);
        }
      }
    },
    [phase, paused, isInstant, currentQuestion, submitAnswer]
  );

  const handleIntroClose = (dontShowAgain?: boolean) => {
    if (dontShowAgain) onDismissGuide('flash');
    setIntroOpen(false);
    setResetToken((t) => t + 1);
    startRound();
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

        <div className="mr-surface-recessed flex items-center gap-1.5 rounded-xl px-2 py-1">
          <span
            className="mr-bevel-highlight rounded-lg px-2 py-0.5 text-xs font-extrabold tabular-nums"
            style={{ backgroundColor: accent.softBg, color: accent.hex }}
          >
            Lv.{sequence.level}
          </span>
          {combo >= 2 && (
            <span className="mr-bevel-highlight animate-mr-combo rounded-lg border border-[#FBBF24]/50 bg-[#FBBF24]/20 px-2 py-0.5 text-xs font-extrabold text-[#FDE68A] tabular-nums">
              {combo}×
            </span>
          )}
          <span className="px-1 text-xs font-extrabold text-[#F8FAFC] tabular-nums">
            {score}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            aria-label="Xem cách rèn đúng"
            className="mr-surface-key flex h-10 w-10 items-center justify-center rounded-xl text-sm font-extrabold text-[#CBD5E1]"
          >
            ?
          </button>
          <button
            type="button"
            onClick={finishSession}
            className="mr-surface-badge flex h-10 items-center justify-center rounded-xl px-2.5 text-xs font-extrabold whitespace-nowrap active:translate-y-[1px]"
            style={{ borderColor: 'rgba(45, 212, 191, 0.45)', color: '#2DD4BF' }}
          >
            Xong
          </button>
        </div>
      </header>

      <div className="mr-surface-recessed mt-3 rounded-2xl px-3 py-2">
        <SessionTimer
          durationSec={durationSec}
          paused={paused}
          resetToken={resetToken}
          onExpire={finishSession}
          onTickRemaining={handleTickRemaining}
        />
      </div>

      {/* Flash Display Stage */}
      <main className="my-4 flex flex-1 flex-col justify-center">
        <div
          style={{
            borderColor:
              phase === 'feedback' && lastFeedback
                ? lastFeedback.correct
                  ? 'rgba(52, 211, 153, 0.72)'
                  : 'rgba(251, 113, 133, 0.72)'
                : accent.border,
          }}
          className={`mr-surface-raised relative flex min-h-[228px] flex-col items-center justify-center overflow-hidden rounded-[26px] p-6 text-center transition-colors ${
            phase === 'feedback' && lastFeedback && !lastFeedback.correct
              ? 'animate-mr-shake'
              : ''
          }`}
        >
          {phase === 'feedback' && lastFeedback && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 ${
                lastFeedback.correct ? 'bg-[#34D399]/10' : 'bg-[#FB7185]/10'
              }`}
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[3px]"
            style={{ backgroundColor: accent.hex }}
          />

          <div className="mr-surface-badge relative inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold" style={{ color: accent.hex }}>
            <ModeIcon mode="flash" className="h-3.5 w-3.5" />
            <span>
              {sequence.numbers.length} số · {(sequence.displayMs / 1000).toFixed(2)}s/số
            </span>
          </div>

          {phase === 'ready' && (
            <p className="relative mt-6 text-2xl font-extrabold text-[#CBD5E1]">
              Sẵn sàng…
            </p>
          )}

          {phase === 'flashing' && (
            <p
              key={`${seqCountRef.current}-${flashIndex}`}
              className="animate-mr-pop relative mt-4 text-7xl font-extrabold text-[#F8FAFC] tabular-nums sm:text-8xl"
            >
              {sequence.numbers[flashIndex]}
            </p>
          )}

          {phase === 'gap' && (
            <div className="relative mt-6 h-16" aria-hidden="true" />
          )}

          {phase === 'answer' && (
            <div className="relative w-full">
              <p className="mt-3 text-base font-bold text-[#E2E8F0]">
                Nhập tổng vừa nháy
              </p>
              <div
                className="mr-surface-well mt-3 flex min-h-[60px] w-full items-center justify-center rounded-2xl px-4"
                style={{ borderColor: inputValue.length > 0 ? accent.border : 'rgba(255,255,255,0.08)' }}
              >
                <span
                  className="text-4xl font-extrabold tabular-nums"
                  style={{ color: inputValue.length > 0 ? accent.hex : '#64748B' }}
                >
                  {inputValue.length > 0 ? inputValue.replace('-', '−') : '…'}
                </span>
              </div>
            </div>
          )}

          {phase === 'feedback' && lastFeedback && (
            <div className="relative mt-3 w-full space-y-2">
              <p
                className={`text-lg font-extrabold ${
                  lastFeedback.correct ? 'text-[#34D399]' : 'text-[#FB7185]'
                }`}
              >
                {lastFeedback.correct
                  ? 'Chính xác!'
                  : `Chưa đúng (bạn nhập: ${lastFeedback.userAnswer})`}
              </p>
              <div className="mr-surface-well rounded-2xl px-3 py-2.5 text-sm font-bold text-[#F8FAFC] tabular-nums">
                {sequence.numbers.join(' + ')} ={' '}
                <span style={{ color: accent.hex }}>{sequence.sum}</span>
              </div>
            </div>
          )}

          {/* Progress dots */}
          {(phase === 'flashing' || phase === 'gap') && (
            <div className="relative mt-6 flex items-center gap-1.5">
              {sequence.numbers.map((_, idx) => (
                <span
                  key={idx}
                  className="h-2 w-2 rounded-full transition-opacity"
                  style={{
                    backgroundColor:
                      idx < flashIndex
                        ? accent.hex
                        : idx === flashIndex && phase === 'flashing'
                          ? '#F8FAFC'
                          : 'rgba(148,163,184,0.28)',
                    opacity: idx === flashIndex && phase === 'flashing' ? 1 : 0.85,
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Bottom Area */}
      <footer className="mt-auto">
        {phase === 'feedback' && lastFeedback && !lastFeedback.correct ? (
          <button
            type="button"
            onClick={() => startRound()}
            style={{
              backgroundColor: accent.hex,
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45), 0 4px 0 rgba(4,8,16,0.9)',
            }}
            className="min-h-[58px] w-full rounded-2xl text-lg font-extrabold text-[#060B14] transition-transform active:translate-y-[2px]"
          >
            Chuỗi tiếp theo →
          </button>
        ) : phase === 'answer' ? (
          <NumericKeypad
            value={inputValue}
            disabled={paused}
            instantMode={isInstant}
            accentHex={accent.hex}
            onTap={() => playTap(soundEnabled, hapticsEnabled)}
            onChange={handleInputChange}
            onSubmit={() => submitAnswer(inputValue)}
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              clearScheduled();
              setPhase('flashing');
              setFlashIndex(0);
            }}
            disabled={phase === 'flashing' || phase === 'gap' || phase === 'feedback'}
            className="mr-surface-recessed min-h-[54px] w-full rounded-2xl text-sm font-bold text-[#94A3B8] disabled:opacity-65"
          >
            {phase === 'ready'
              ? 'Đang chuẩn bị chuỗi số…'
              : phase === 'feedback'
                ? 'Đang chuyển sang chuỗi mới…'
                : 'Tập trung nhìn dãy số đang nháy…'}
          </button>
        )}
      </footer>

      {introOpen && (
        <GuideModal guide={guide} variant="intro" onClose={handleIntroClose} />
      )}
      {helpOpen && (
        <GuideModal guide={guide} variant="info" onClose={() => setHelpOpen(false)} />
      )}
    </div>
  );
}
