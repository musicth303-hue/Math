import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  generateBalancePuzzle,
  type BalancePan,
  type BalancePuzzle,
  type BalanceScaleSpec,
} from '../engine/balanceEngine';
import { getSessionGuide } from '../engine/modeGuides';
import { randInt } from '../engine/rng';
import {
  calculateQuestionScore,
  evaluateInstantInput,
  summarizeSession,
  type QuestionAttempt,
  type SessionSummary,
} from '../engine/sessionEngine';
import type { InputMode, LevelRange, MathQuestion, ModeId } from '../engine/types';
import { ambientAudio } from '../utils/ambientAudio';
import { playCorrect, playTap, playWrong } from '../utils/feedback';
import { emitBackdropReaction } from '../utils/mathBackdrop';
import { GuideModal } from './GuideModal';
import { ModeIcon, getModeAccent } from './ModeIcon';
import { NumericKeypad } from './NumericKeypad';
import { SessionTimer } from './Timer';

interface BalancePlayScreenProps {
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

function pickLevel(rating: number, rangeId: LevelRange['id']): number {
  if (rangeId === '0-10') return randInt(0, 10);
  if (rangeId === '11-20') return randInt(11, 20);
  if (rangeId === '21-30') return randInt(21, 30);
  if (rangeId === '31-40') return randInt(31, 40);
  return Math.max(0, Math.min(40, rating + randInt(-2, 2)));
}

function renderPanItems(pan: BalancePan, sideX: number, baseY: number) {
  const items: { kind: 'circle' | 'triangle' | 'weight'; label?: string }[] = [];
  for (let i = 0; i < pan.circles; i++) items.push({ kind: 'circle' });
  for (let i = 0; i < pan.triangles; i++) items.push({ kind: 'triangle' });
  if (pan.weight > 0) items.push({ kind: 'weight', label: String(pan.weight) });
  if (items.length === 0) items.push({ kind: 'weight', label: '0' });

  const spacing = items.length >= 5 ? 24 : items.length === 4 ? 27 : 31;
  const startX = sideX - ((items.length - 1) * spacing) / 2;

  return items.map((item, idx) => {
    const cx = startX + idx * spacing;
    if (item.kind === 'circle') {
      return (
        <circle
          key={`c-${idx}`}
          cx={cx}
          cy={baseY - 13}
          r="11"
          fill="#38BDF8"
          stroke="#E0F2FE"
          strokeWidth="1.6"
        />
      );
    }
    if (item.kind === 'triangle') {
      return (
        <polygon
          key={`t-${idx}`}
          points={`${cx},${baseY - 25} ${cx - 12},${baseY - 2} ${cx + 12},${baseY - 2}`}
          fill="#FBBF24"
          stroke="#FEF3C7"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      );
    }
    return (
      <g key={`w-${idx}`}>
        <rect
          x={cx - 15}
          y={baseY - 24}
          width="30"
          height="22"
          rx="5"
          fill="#1E293B"
          stroke="#94A3B8"
          strokeWidth="1.5"
        />
        <text
          x={cx}
          y={baseY - 9}
          textAnchor="middle"
          fontSize="12"
          fontWeight="800"
          fill="#F8FAFC"
        >
          {item.label}
        </text>
      </g>
    );
  });
}

function BalanceScaleSvg({ spec, label }: { spec: BalanceScaleSpec; label: string }) {
  return (
    <svg
      viewBox="0 0 360 112"
      className="h-auto w-full"
      role="img"
      aria-label={`Cân ${label}`}
    >
      {/* Stand & Fulcrum */}
      <line x1="180" y1="30" x2="180" y2="96" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
      <rect x="148" y="94" width="64" height="8" rx="4" fill="#334155" />
      <polygon points="180,26 171,42 189,42" fill="#2DD4BF" />

      {/* Horizontal beam */}
      <line x1="56" y1="28" x2="304" y2="28" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
      <circle cx="180" cy="28" r="5" fill="#F8FAFC" />

      {/* Left pan strings & plate */}
      <line x1="88" y1="28" x2="34" y2="66" stroke="#64748B" strokeWidth="1.8" />
      <line x1="88" y1="28" x2="142" y2="66" stroke="#64748B" strokeWidth="1.8" />
      <path d="M24 66 H152 C148 76 28 76 24 66 Z" fill="#334155" stroke="#94A3B8" strokeWidth="1.4" />

      {/* Right pan strings & plate */}
      <line x1="272" y1="28" x2="218" y2="66" stroke="#64748B" strokeWidth="1.8" />
      <line x1="272" y1="28" x2="326" y2="66" stroke="#64748B" strokeWidth="1.8" />
      <path d="M208 66 H336 C332 76 212 76 208 66 Z" fill="#334155" stroke="#94A3B8" strokeWidth="1.4" />

      {/* Items */}
      {renderPanItems(spec.left, 88, 66)}
      {renderPanItems(spec.right, 272, 66)}

      {/* Scale label */}
      <text x="16" y="18" fontSize="11" fontWeight="700" fill="#64748B">
        {label}
      </text>
    </svg>
  );
}

export function BalancePlayScreen({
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
}: BalancePlayScreenProps) {
  const guide = useMemo(() => getSessionGuide('balance'), []);
  const accent = useMemo(() => getModeAccent('balance'), []);

  const [introOpen, setIntroOpen] = useState(showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  const [puzzle, setPuzzle] = useState<BalancePuzzle>(() =>
    generateBalancePuzzle(pickLevel(ratingBefore, rangeId))
  );
  const [inputValue, setInputValue] = useState('');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [feedback, setFeedback] = useState<{
    correct: boolean;
    explain: string;
    answer: number;
  } | null>(null);

  const attemptsRef = useRef<QuestionAttempt[]>([]);
  const questionStartRef = useRef<number>(performance.now());
  const pausedAtRef = useRef<number | null>(null);
  const nextTimerRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const finishedRef = useRef(false);

  const paused = introOpen || helpOpen;
  const isInstant = inputMode === 'instant';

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
      const delta = performance.now() - pausedAtRef.current;
      questionStartRef.current += delta;
      pausedAtRef.current = null;
    }
  }, [paused]);

  useEffect(() => {
    return () => {
      if (nextTimerRef.current !== null) window.clearTimeout(nextTimerRef.current);
    };
  }, []);

  const advancePuzzle = useCallback(() => {
    if (nextTimerRef.current !== null) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    submittedRef.current = false;
    setPuzzle(generateBalancePuzzle(pickLevel(ratingBefore, rangeId)));
    setInputValue('');
    setFeedback(null);
    questionStartRef.current = performance.now();
  }, [ratingBefore, rangeId]);

  const finishSession = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (nextTimerRef.current !== null) window.clearTimeout(nextTimerRef.current);
    const summary = summarizeSession({
      mode: 'balance',
      ratingBefore,
      eloBefore,
      durationSec,
      attempts: attemptsRef.current,
    });
    onFinish(summary, attemptsRef.current);
  }, [durationSec, eloBefore, onFinish, ratingBefore]);

  const submitAnswer = useCallback(
    (rawVal: string) => {
      if (
        submittedRef.current ||
        finishedRef.current ||
        paused ||
        feedback ||
        rawVal.length === 0 ||
        rawVal === '-'
      ) {
        return;
      }
      submittedRef.current = true;
      const numeric = Number(rawVal);
      const correct = Number.isInteger(numeric) && numeric === puzzle.answer;
      const responseMs = Math.max(250, Math.round(performance.now() - questionStartRef.current));
      const nextCombo = correct ? combo + 1 : 0;
      const gained = calculateQuestionScore({
        correct,
        combo: nextCombo,
        responseMs,
        level: puzzle.level,
      });

      const q: MathQuestion = {
        id: puzzle.id,
        mode: 'balance',
        level: puzzle.level,
        prompt: `${puzzle.equationText} → ${puzzle.askShape === 'circle' ? '●' : '▲'} = ?`,
        inputType: 'number',
        answer: String(puzzle.answer),
        explain: puzzle.explain,
      };

      attemptsRef.current.push({
        question: q,
        userAnswer: rawVal,
        correct,
        responseMs,
        score: gained,
      });

      setCombo(nextCombo);
      setScore((s) => s + gained);
      setFeedback({ correct, explain: puzzle.explain, answer: puzzle.answer });

      if (nextTimerRef.current !== null) {
        window.clearTimeout(nextTimerRef.current);
        nextTimerRef.current = null;
      }
      if (correct) {
        playCorrect(nextCombo, soundEnabled, hapticsEnabled);
        emitBackdropReaction({
          kind: nextCombo >= 3 ? 'combo' : 'correct',
          combo: nextCombo,
          accent: accent.hex,
        });
        nextTimerRef.current = window.setTimeout(advancePuzzle, 720);
      } else {
        playWrong(soundEnabled, hapticsEnabled);
        emitBackdropReaction({ kind: 'wrong', accent: '#FB7185' });
        nextTimerRef.current = window.setTimeout(advancePuzzle, 1650);
      }
    },
    [advancePuzzle, combo, feedback, hapticsEnabled, paused, puzzle, soundEnabled, accent.hex]
  );

  const currentQuestion: MathQuestion = useMemo(
    () => ({
      id: puzzle.id,
      mode: 'balance',
      level: puzzle.level,
      prompt: `${puzzle.equationText} → ${puzzle.askShape === 'circle' ? '●' : '▲'} = ?`,
      inputType: 'number',
      answer: String(puzzle.answer),
      explain: puzzle.explain,
    }),
    [puzzle]
  );

  const handleInputChange = (nextVal: string) => {
    if (submittedRef.current || finishedRef.current || feedback || paused) return;
    setInputValue(nextVal);
    if (!isInstant) return;
    const verdict = evaluateInstantInput(currentQuestion, nextVal);
    if (verdict === 'correct' || verdict === 'wrong') {
      submitAnswer(nextVal);
    }
  };

  const handleIntroClose = (dontShowAgain?: boolean) => {
    if (dontShowAgain) onDismissGuide('balance');
    setIntroOpen(false);
    setResetToken((t) => t + 1);
    questionStartRef.current = performance.now();
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 pt-3 pb-24">
      <header className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={finishSession}
          aria-label="Kết thúc phiên"
          className="mr-surface-key flex h-10 shrink-0 items-center justify-center rounded-xl px-3 text-xs font-bold text-[#E2E8F0]"
        >
          {durationSec === null ? '← Xong' : '← Thoát'}
        </button>

        <div className="mr-surface-recessed min-w-0 flex-1 rounded-2xl px-2.5 py-1.5">
          <SessionTimer
            durationSec={durationSec}
            paused={paused}
            resetToken={resetToken}
            onExpire={finishSession}
            onTickRemaining={handleTickRemaining}
          />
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

      {/* Score Strip */}
      <section className="mr-surface-recessed mt-2.5 flex items-center justify-between rounded-xl px-3 py-1.5 text-xs tabular-nums">
        <div className="flex items-center gap-1.5 font-bold" style={{ color: accent.hex }}>
          <ModeIcon mode="balance" className="h-4 w-4" />
          <span>{puzzle.scales.length === 1 ? 'Cân 1 ẩn' : 'Hệ 2 cân'}</span>
        </div>
        <div className="flex items-center gap-3">
          {combo >= 2 && (
            <span className="font-extrabold text-[#FBBF24]">×{combo}</span>
          )}
          <span className="font-extrabold text-[#F8FAFC]">{score} điểm</span>
        </div>
      </section>

      {/* SVG Scales Card */}
      <section
        className={`mr-surface-raised relative mt-2.5 overflow-hidden rounded-[26px] p-3 ${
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
        <div className="space-y-2 pt-1">
          {puzzle.scales.map((sc, idx) => (
            <div
              key={`${puzzle.id}-${idx}`}
              className="mr-surface-well rounded-2xl px-2 py-1"
            >
              <BalanceScaleSvg spec={sc} label={`Cân ${idx + 1}`} />
            </div>
          ))}
        </div>

        {/* Question Prompt + Input readout */}
        <div className="mr-surface-well mt-3 flex items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
          <div className="flex items-center gap-2 text-lg font-extrabold text-[#F8FAFC]">
            <span>Tìm</span>
            {puzzle.askShape === 'circle' ? (
              <span className="inline-block h-5 w-5 rounded-full border-2 border-[#E0F2FE] bg-[#38BDF8]" aria-label="hình tròn" />
            ) : (
              <span className="inline-block text-xl leading-none text-[#FBBF24]" aria-label="tam giác">▲</span>
            )}
            <span>=</span>
          </div>
          <span className="min-w-[64px] text-right text-3xl font-extrabold text-[#38BDF8] tabular-nums">
            {inputValue || '?'}
          </span>
        </div>

        {feedback && (
          <div
            className={`mr-surface-recessed mt-2.5 rounded-xl px-3 py-2 text-xs leading-relaxed font-semibold ${
              feedback.correct ? 'text-[#34D399]' : 'text-[#FB7185]'
            }`}
            style={{
              borderColor: feedback.correct
                ? 'rgba(52, 211, 153, 0.35)'
                : 'rgba(251, 113, 133, 0.35)',
            }}
          >
            <p className="font-extrabold">
              {feedback.correct
                ? 'Chính xác!'
                : `Chưa đúng (đáp án: ${feedback.answer})`}
            </p>
            <p className="mt-0.5 text-[#E2E8F0]">{feedback.explain}</p>
          </div>
        )}
      </section>

      {/* Numeric Keypad */}
      <section className="mt-3">
        <NumericKeypad
          value={inputValue}
          disabled={paused || feedback !== null}
          instantMode={isInstant}
          accentHex={accent.hex}
          onTap={() => playTap(soundEnabled, hapticsEnabled)}
          onChange={handleInputChange}
          onSubmit={() => submitAnswer(inputValue)}
        />
      </section>

      <div className="mt-2.5 flex justify-end">
        <button
          type="button"
          onClick={onExit}
          className="text-[11px] font-medium text-[#64748B] active:text-[#CBD5E1]"
        >
          Về trang chủ không lưu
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
