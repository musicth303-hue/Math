import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSessionGuide } from '../engine/modeGuides';
import {
  PRIME_FACTORS,
  generatePrimePuzzle,
  tryDivideByPrime,
  type PrimeFactor,
  type PrimePuzzle,
} from '../engine/primeEngine';
import { randInt } from '../engine/rng';
import {
  calculateQuestionScore,
  summarizeSession,
  type QuestionAttempt,
  type SessionSummary,
} from '../engine/sessionEngine';
import { LEVEL_RANGE_MAP, type LevelRange, type ModeId } from '../engine/types';
import { ambientAudio } from '../utils/ambientAudio';
import { playCorrect, playWrong } from '../utils/feedback';
import { emitBackdropReaction } from '../utils/mathBackdrop';
import { GuideModal } from './GuideModal';
import { ModeIcon, getModeAccent } from './ModeIcon';
import { SessionTimer } from './Timer';

interface PrimePlayScreenProps {
  ratingBefore: number;
  eloBefore: number;
  durationSec: number | null;
  rangeId: LevelRange['id'];
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  showFirstTimeIntro: boolean;
  onDismissGuide: (mode: ModeId) => void;
  onFinish: (summary: SessionSummary, attempts: QuestionAttempt[]) => void;
  onExit: () => void;
}

function pickLevel(rating: number, rangeId: LevelRange['id']): number {
  const range = LEVEL_RANGE_MAP.get(rangeId);
  if (range && range.min !== undefined && range.max !== undefined) {
    return randInt(range.min, range.max);
  }
  return Math.max(0, Math.min(40, rating + randInt(-2, 2)));
}

export function PrimePlayScreen({
  ratingBefore,
  eloBefore,
  durationSec,
  rangeId,
  soundEnabled,
  hapticsEnabled,
  showFirstTimeIntro,
  onDismissGuide,
  onFinish,
  onExit,
}: PrimePlayScreenProps) {
  const guide = useMemo(() => getSessionGuide('prime'), []);
  const accent = useMemo(() => getModeAccent('prime'), []);

  const [introOpen, setIntroOpen] = useState(showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  const [puzzle, setPuzzle] = useState<PrimePuzzle>(() =>
    generatePrimePuzzle(pickLevel(ratingBefore, rangeId))
  );
  const [currentValue, setCurrentValue] = useState(() => puzzle.value);
  const [peeled, setPeeled] = useState<PrimeFactor[]>([]);
  const [combo, setCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [clearedCount, setClearedCount] = useState(0);
  const [flashState, setFlashState] = useState<'none' | 'ok' | 'bad' | 'done'>('none');
  const [scorePop, setScorePop] = useState<{ id: number; gained: number } | null>(null);

  const attemptsRef = useRef<QuestionAttempt[]>([]);
  const stepStartRef = useRef<number>(performance.now());
  const pausedAtRef = useRef<number | null>(null);
  const nextTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const doneRef = useRef(false);
  const finishedRef = useRef(false);
  const seqRef = useRef(0);
  const popSeqRef = useRef(0);

  const paused = introOpen || helpOpen;

  const handleTickRemaining = useCallback((remainingSec: number) => {
    ambientAudio.updateRemaining(remainingSec);
  }, []);

  useEffect(() => {
    ambientAudio.updateContext({ paused, combo });
  }, [paused, combo]);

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
      if (nextTimerRef.current !== null) window.clearTimeout(nextTimerRef.current);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const finishSession = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (nextTimerRef.current !== null) window.clearTimeout(nextTimerRef.current);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);

    const summary = summarizeSession({
      mode: 'prime',
      ratingBefore,
      eloBefore,
      durationSec,
      attempts: attemptsRef.current,
    });
    onFinish(summary, attemptsRef.current);
  }, [ratingBefore, eloBefore, durationSec, onFinish]);

  const spawnNext = useCallback(() => {
    if (nextTimerRef.current !== null) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    doneRef.current = false;
    const next = generatePrimePuzzle(pickLevel(ratingBefore, rangeId));
    setPuzzle(next);
    setCurrentValue(next.value);
    setPeeled([]);
    setFlashState('none');
    stepStartRef.current = performance.now();
  }, [ratingBefore, rangeId]);

  const handlePrimeTap = (prime: PrimeFactor) => {
    if (paused || finishedRef.current || doneRef.current || flashState === 'done') return;

    const responseMs = Math.max(120, Math.round(performance.now() - stepStartRef.current));
    const res = tryDivideByPrime(currentValue, prime);
    seqRef.current += 1;

    if (res.ok) {
      const nextCombo = combo + 1;
      const gained = calculateQuestionScore({
        correct: true,
        combo: nextCombo,
        responseMs,
        level: puzzle.level,
      });

      attemptsRef.current.push({
        question: {
          id: `prime-${seqRef.current}`,
          mode: 'prime',
          level: puzzle.level,
          prompt: `Chẻ ${currentValue} ÷ ${prime}`,
          inputType: 'choice',
          answer: String(prime),
          explain: `${currentValue} ÷ ${prime} = ${res.next}.`,
        },
        userAnswer: String(prime),
        correct: true,
        responseMs,
        score: gained,
      });

      playCorrect(nextCombo, soundEnabled, hapticsEnabled);
      emitBackdropReaction({
        kind: nextCombo >= 3 ? 'combo' : 'correct',
        combo: nextCombo,
        accent: accent.hex,
      });
      setCombo(nextCombo);
      setScore((s) => s + gained);
      setPeeled((prev) => [...prev, prime]);
      setCurrentValue(res.next);
      popSeqRef.current += 1;
      setScorePop({ id: popSeqRef.current, gained });
      stepStartRef.current = performance.now();

      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (res.next === 1) {
        doneRef.current = true;
        setClearedCount((c) => c + 1);
        setFlashState('done');
        if (nextTimerRef.current !== null) window.clearTimeout(nextTimerRef.current);
        nextTimerRef.current = window.setTimeout(spawnNext, 340);
      } else {
        setFlashState('ok');
        flashTimerRef.current = window.setTimeout(() => setFlashState('none'), 190);
      }
    } else {
      attemptsRef.current.push({
        question: {
          id: `prime-${seqRef.current}`,
          mode: 'prime',
          level: puzzle.level,
          prompt: `Chẻ ${currentValue}`,
          inputType: 'choice',
          answer: String(puzzle.factors.find((f) => currentValue % f === 0) ?? 2),
          explain: `${currentValue} không chia hết cho ${prime}.`,
        },
        userAnswer: String(prime),
        correct: false,
        responseMs,
        score: 0,
      });

      playWrong(soundEnabled, hapticsEnabled);
      emitBackdropReaction({ kind: 'wrong', accent: '#FB7185' });
      setCombo(0);
      setFlashState('bad');
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setFlashState('none'), 260);
    }
  };

  const handleIntroClose = (dontShowAgain?: boolean) => {
    if (dontShowAgain) onDismissGuide('prime');
    setIntroOpen(false);
    setResetToken((t) => t + 1);
    stepStartRef.current = performance.now();
    pausedAtRef.current = null;
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 pt-3 pb-24">
      {/* Header */}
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
            Lv.{puzzle.level}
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

      {/* Center Stage */}
      <main className="relative flex flex-1 flex-col justify-center py-4">
        {scorePop && (
          <div
            key={scorePop.id}
            aria-hidden="true"
            className="mr-surface-badge animate-mr-float-up pointer-events-none absolute top-4 left-1/2 z-20 rounded-full px-3 py-0.5 text-sm font-extrabold tabular-nums"
            style={{ borderColor: 'rgba(52, 211, 153, 0.6)', color: '#34D399' }}
          >
            +{scorePop.gained}
          </div>
        )}

        <div
          style={{
            borderColor:
              flashState === 'ok' || flashState === 'done'
                ? 'rgba(52, 211, 153, 0.72)'
                : flashState === 'bad'
                  ? 'rgba(251, 113, 133, 0.72)'
                  : accent.border,
          }}
          className={`mr-surface-raised relative overflow-hidden rounded-[26px] p-6 text-center transition-colors ${
            flashState === 'bad' ? 'animate-mr-shake' : ''
          }`}
        >
          {flashState !== 'none' && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 ${
                flashState === 'bad' ? 'bg-[#FB7185]/12' : 'bg-[#34D399]/12'
              }`}
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[3px]"
            style={{ backgroundColor: accent.hex }}
          />

          <div className="relative flex items-center justify-center">
            <div className="mr-surface-badge inline-flex items-center gap-1.5 rounded-full px-3 py-1">
              <ModeIcon mode="prime" className="h-3.5 w-3.5" />
              <p className="text-[11px] font-bold" style={{ color: accent.hex }}>
                Chẻ Nguyên Tố · Đã xong {clearedCount} số
              </p>
            </div>
          </div>

          <div className="relative">
            <p className="mt-3 text-xs font-medium text-[#94A3B8]">
              Gốc: <span className="font-bold text-[#E2E8F0] tabular-nums">{puzzle.value}</span>
            </p>

            <div className="mr-surface-well mt-3 rounded-2xl px-4 py-5">
              <p className="text-6xl font-extrabold tracking-tight text-[#F8FAFC] tabular-nums sm:text-7xl">
                {currentValue}
              </p>
            </div>

            <div className="mt-4 flex min-h-[32px] flex-wrap items-center justify-center gap-1.5">
              {peeled.length === 0 ? (
                <span className="text-xs text-[#94A3B8]">
                  Chọn thừa số nguyên tố để chia hết số này
                </span>
              ) : (
                peeled.map((f, idx) => (
                  <span
                    key={`${idx}-${f}`}
                    className="inline-flex items-center gap-1 text-xs font-bold tabular-nums"
                  >
                    {idx > 0 && <span className="text-[#64748B]">×</span>}
                    <span
                      className="mr-bevel-highlight rounded-lg px-2 py-0.5"
                      style={{ backgroundColor: accent.softBg, color: accent.hex }}
                    >
                      {f}
                    </span>
                  </span>
                ))
              )}
              {peeled.length > 0 && currentValue > 1 && (
                <span className="text-xs font-bold text-[#64748B]">× ?</span>
              )}
              {currentValue === 1 && (
                <span className="rounded-lg bg-[#34D399]/20 px-2 py-0.5 text-xs font-extrabold text-[#34D399]">
                  ✓ Hoàn thành!
                </span>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Prime Factor Keypad */}
      <footer className="mt-auto">
        <p className="mb-2 text-center text-[11px] font-medium text-[#CBD5E1]">
          Chạm thừa số nguyên tố chia hết cho{' '}
          <span className="font-extrabold text-[#F8FAFC] tabular-nums">{currentValue}</span>
        </p>
        <div className="mr-surface-recessed grid grid-cols-3 gap-2.5 rounded-[22px] p-2">
          {PRIME_FACTORS.map((prime) => (
            <button
              key={prime}
              type="button"
              disabled={paused || flashState === 'done'}
              onClick={() => handlePrimeTap(prime)}
              className="mr-surface-key min-h-[68px] rounded-[14px] text-2xl font-extrabold text-[#F8FAFC] tabular-nums disabled:opacity-50"
            >
              ÷{prime}
            </button>
          ))}
        </div>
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
