import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  generateAnglePuzzle,
  type AnglePuzzle,
  type AngleVisualSpec,
} from '../engine/anglesEngine';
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

interface AnglesPlayScreenProps {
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

function AngleDiagramSvg({ spec }: { spec: AngleVisualSpec }) {
  if (spec.kind === 'supplementary') {
    const rad = (spec.given * Math.PI) / 180;
    const cx = 150;
    const cy = 128;
    const rayLen = 88;
    const rx = cx + rayLen * Math.cos(rad);
    const ry = cy - rayLen * Math.sin(rad);
    const arcR = 32;
    const ax = cx + arcR * Math.cos(rad);
    const ay = cy - arcR * Math.sin(rad);
    const midGiven = rad / 2;
    const midMiss = (rad + Math.PI) / 2;

    return (
      <svg viewBox="0 0 300 160" className="mx-auto h-[168px] w-full max-w-[320px]" role="img" aria-label="Hình hai góc kề bù">
        <line x1="26" y1={cy} x2="274" y2={cy} stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
        <line x1={cx} y1={cy} x2={rx} y2={ry} stroke="#0EA5E9" strokeWidth="3" strokeLinecap="round" />
        <path
          d={`M ${cx + arcR} ${cy} A ${arcR} ${arcR} 0 0 0 ${ax} ${ay}`}
          fill="#0EA5E9"
          fillOpacity="0.2"
          stroke="#0EA5E9"
          strokeWidth="2"
        />
        <path
          d={`M ${ax} ${ay} A ${arcR} ${arcR} 0 0 0 ${cx - arcR} ${cy}`}
          fill="#FBBF24"
          fillOpacity="0.2"
          stroke="#FBBF24"
          strokeWidth="2"
        />
        <circle cx={cx} cy={cy} r="4" fill="#F8FAFC" />
        <text
          x={cx + 54 * Math.cos(midGiven)}
          y={cy - 54 * Math.sin(midGiven) + 5}
          textAnchor="middle"
          fontSize="14"
          fontWeight="800"
          fill="#38BDF8"
        >
          {spec.given}°
        </text>
        <text
          x={cx + 54 * Math.cos(midMiss)}
          y={cy - 54 * Math.sin(midMiss) + 5}
          textAnchor="middle"
          fontSize="15"
          fontWeight="800"
          fill="#FBBF24"
        >
          ?°
        </text>
      </svg>
    );
  }

  if (spec.kind === 'triangle') {
    const labels =
      spec.missingVertex === 'A'
        ? { A: '?°', B: `${spec.angleA}°`, C: `${spec.angleB}°` }
        : spec.missingVertex === 'B'
          ? { A: `${spec.angleA}°`, B: '?°', C: `${spec.angleB}°` }
          : { A: `${spec.angleA}°`, B: `${spec.angleB}°`, C: '?°' };

    return (
      <svg viewBox="0 0 300 165" className="mx-auto h-[168px] w-full max-w-[320px]" role="img" aria-label="Hình tam giác tìm góc thiếu">
        <polygon
          points="150,24 44,142 256,142"
          fill="#0EA5E9"
          fillOpacity="0.1"
          stroke="#CBD5E1"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <text x="150" y="64" textAnchor="middle" fontSize="14" fontWeight="800" fill={labels.A === '?°' ? '#FBBF24' : '#38BDF8'}>
          {labels.A}
        </text>
        <text x="88" y="132" textAnchor="middle" fontSize="14" fontWeight="800" fill={labels.B === '?°' ? '#FBBF24' : '#38BDF8'}>
          {labels.B}
        </text>
        <text x="212" y="132" textAnchor="middle" fontSize="14" fontWeight="800" fill={labels.C === '?°' ? '#FBBF24' : '#38BDF8'}>
          {labels.C}
        </text>
      </svg>
    );
  }

  if (spec.kind === 'parallel') {
    // Transversal passes from (198, 12) through (162, 56) and (122, 114) to (88, 158)
    const slots: { x: number; y: number }[] = [
      { x: 132, y: 42 },  // 0: top TL (obtuse)
      { x: 192, y: 42 },  // 1: top TR (acute)
      { x: 184, y: 74 },  // 2: top BR (obtuse)
      { x: 124, y: 74 },  // 3: top BL (acute)
      { x: 96, y: 100 },  // 4: bottom TL (obtuse)
      { x: 156, y: 100 }, // 5: bottom TR (acute)
      { x: 150, y: 132 }, // 6: bottom BR (obtuse)
      { x: 88, y: 132 },  // 7: bottom BL (acute)
    ];
    const givenPos = slots[spec.givenCorner];
    const targetPos = slots[spec.targetCorner];

    return (
      <svg viewBox="0 0 300 168" className="mx-auto h-[168px] w-full max-w-[320px]" role="img" aria-label="Hai đường thẳng song song bị cắt bởi cát tuyến">
        {/* Parallel lines a & b */}
        <line x1="28" y1="56" x2="272" y2="56" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
        <line x1="28" y1="114" x2="272" y2="114" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
        {/* Parallel chevron markers */}
        <path d="M52 50 L60 56 L52 62" fill="none" stroke="#2DD4BF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M52 108 L60 114 L52 120" fill="none" stroke="#2DD4BF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <text x="278" y="60" fontSize="13" fontWeight="700" fill="#94A3B8">a</text>
        <text x="278" y="118" fontSize="13" fontWeight="700" fill="#94A3B8">b</text>
        {/* Transversal */}
        <line x1="196" y1="14" x2="90" y2="156" stroke="#0EA5E9" strokeWidth="3" strokeLinecap="round" />
        {/* Badges */}
        <rect x={givenPos.x - 24} y={givenPos.y - 12} width="48" height="22" rx="7" fill="#0EA5E9" fillOpacity="0.22" stroke="#0EA5E9" strokeWidth="1.5" />
        <text x={givenPos.x} y={givenPos.y + 4} textAnchor="middle" fontSize="12" fontWeight="800" fill="#38BDF8">
          {spec.given}°
        </text>
        <rect x={targetPos.x - 20} y={targetPos.y - 12} width="40" height="22" rx="7" fill="#FBBF24" fillOpacity="0.22" stroke="#FBBF24" strokeWidth="1.5" />
        <text x={targetPos.x} y={targetPos.y + 4} textAnchor="middle" fontSize="13" fontWeight="800" fill="#FBBF24">
          ?°
        </text>
      </svg>
    );
  }

  if (spec.kind === 'quadrilateral') {
    return (
      <svg viewBox="0 0 300 165" className="mx-auto h-[168px] w-full max-w-[320px]" role="img" aria-label="Tứ giác tìm góc thiếu">
        <polygon
          points="78,34 226,26 254,136 48,132"
          fill="#0EA5E9"
          fillOpacity="0.1"
          stroke="#CBD5E1"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <text x="102" y="60" textAnchor="middle" fontSize="13" fontWeight="800" fill="#38BDF8">
          {spec.a}°
        </text>
        <text x="202" y="54" textAnchor="middle" fontSize="13" fontWeight="800" fill="#38BDF8">
          {spec.b}°
        </text>
        <text x="218" y="122" textAnchor="middle" fontSize="13" fontWeight="800" fill="#38BDF8">
          {spec.c}°
        </text>
        <text x="84" y="120" textAnchor="middle" fontSize="15" fontWeight="800" fill="#FBBF24">
          ?°
        </text>
      </svg>
    );
  }

  if (spec.kind === 'regular_polygon') {
    const cx = 150;
    const cy = 84;
    const r = 60;
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < spec.sides; i++) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / spec.sides;
      pts.push({ x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang) });
    }
    const polyStr = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return (
      <svg viewBox="0 0 300 168" className="mx-auto h-[168px] w-full max-w-[320px]" role="img" aria-label={spec.name}>
        <polygon points={polyStr} fill="#0EA5E9" fillOpacity="0.12" stroke="#CBD5E1" strokeWidth="2.8" strokeLinejoin="round" />
        <circle cx={pts[0].x} cy={pts[0].y} r="10" fill="#FBBF24" fillOpacity="0.28" stroke="#FBBF24" strokeWidth="2" />
        <text x={pts[0].x} y={pts[0].y + 24} textAnchor="middle" fontSize="14" fontWeight="800" fill="#FBBF24">
          ?°
        </text>
        <text x={cx} y={cy + 6} textAnchor="middle" fontSize="12" fontWeight="700" fill="#94A3B8">
          {spec.sides} cạnh đều
        </text>
      </svg>
    );
  }

  // circle_inscribed
  const cx = 150;
  const cy = 84;
  const r = 64;
  const halfRad = (Math.min(140, spec.centralDeg) / 2) * (Math.PI / 180);
  const A = { x: cx - r * Math.sin(halfRad), y: cy + r * Math.cos(halfRad) };
  const B = { x: cx + r * Math.sin(halfRad), y: cy + r * Math.cos(halfRad) };
  const C = { x: cx, y: cy - r };

  return (
    <svg viewBox="0 0 300 168" className="mx-auto h-[168px] w-full max-w-[320px]" role="img" aria-label="Góc nội tiếp và góc ở tâm trong đường tròn">
      <circle cx={cx} cy={cy} r={r} fill="#0EA5E9" fillOpacity="0.06" stroke="#CBD5E1" strokeWidth="2.5" />
      {/* Central angle radii */}
      <line x1={cx} y1={cy} x2={A.x} y2={A.y} stroke="#0EA5E9" strokeWidth="2.4" strokeDasharray="4 3" />
      <line x1={cx} y1={cy} x2={B.x} y2={B.y} stroke="#0EA5E9" strokeWidth="2.4" strokeDasharray="4 3" />
      {/* Inscribed angle chords */}
      <line x1={C.x} y1={C.y} x2={A.x} y2={A.y} stroke="#34D399" strokeWidth="2.6" />
      <line x1={C.x} y1={C.y} x2={B.x} y2={B.y} stroke="#34D399" strokeWidth="2.6" />
      <circle cx={cx} cy={cy} r="3.5" fill="#F8FAFC" />
      <circle cx={A.x} cy={A.y} r="3" fill="#CBD5E1" />
      <circle cx={B.x} cy={B.y} r="3" fill="#CBD5E1" />
      <circle cx={C.x} cy={C.y} r="3.5" fill="#34D399" />
      <text x={cx} y={C.y + 26} textAnchor="middle" fontSize="13" fontWeight="800" fill={spec.ask === 'inscribed' ? '#FBBF24' : '#34D399'}>
        {spec.ask === 'inscribed' ? '?°' : `${spec.inscribedDeg}°`}
      </text>
      <text x={cx} y={cy + 26} textAnchor="middle" fontSize="13" fontWeight="800" fill={spec.ask === 'central' ? '#FBBF24' : '#38BDF8'}>
        {spec.ask === 'central' ? '?°' : `${spec.centralDeg}°`}
      </text>
      <text x={cx + 12} y={cy - 4} fontSize="10" fontWeight="700" fill="#94A3B8">O</text>
    </svg>
  );
}

export function AnglesPlayScreen({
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
}: AnglesPlayScreenProps) {
  const guide = useMemo(() => getSessionGuide('angles'), []);
  const accent = useMemo(() => getModeAccent('angles'), []);

  const [introOpen, setIntroOpen] = useState(showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  const [puzzle, setPuzzle] = useState<AnglePuzzle>(() =>
    generateAnglePuzzle(pickLevel(ratingBefore, rangeId))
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
      questionStartRef.current += performance.now() - pausedAtRef.current;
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
    setPuzzle(generateAnglePuzzle(pickLevel(ratingBefore, rangeId)));
    setInputValue('');
    setFeedback(null);
    questionStartRef.current = performance.now();
  }, [ratingBefore, rangeId]);

  const finishSession = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (nextTimerRef.current !== null) window.clearTimeout(nextTimerRef.current);
    const summary = summarizeSession({
      mode: 'angles',
      ratingBefore,
      eloBefore,
      durationSec,
      attempts: attemptsRef.current,
    });
    onFinish(summary, attemptsRef.current);
  }, [durationSec, eloBefore, onFinish, ratingBefore]);

  const currentQuestion: MathQuestion = useMemo(
    () => ({
      id: puzzle.id,
      mode: 'angles',
      level: puzzle.level,
      prompt: puzzle.prompt,
      inputType: 'number',
      answer: String(puzzle.answer),
      explain: puzzle.explain,
    }),
    [puzzle]
  );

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

      attemptsRef.current.push({
        question: currentQuestion,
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
        nextTimerRef.current = window.setTimeout(advancePuzzle, 1750);
      }
    },
    [advancePuzzle, combo, currentQuestion, feedback, hapticsEnabled, paused, puzzle, soundEnabled, accent.hex]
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
    if (dontShowAgain) onDismissGuide('angles');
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

      <section className="mr-surface-recessed mt-2.5 flex items-center justify-between rounded-xl px-3 py-1.5 text-xs tabular-nums">
        <div className="flex items-center gap-1.5 font-bold" style={{ color: accent.hex }}>
          <ModeIcon mode="angles" className="h-4 w-4" />
          <span>Săn góc SVG · Lv {puzzle.level}</span>
        </div>
        <div className="flex items-center gap-3">
          {combo >= 2 && <span className="font-extrabold text-[#FBBF24]">×{combo}</span>}
          <span className="font-extrabold text-[#F8FAFC]">{score} điểm</span>
        </div>
      </section>

      <section
        className={`mr-surface-raised relative mt-2.5 overflow-hidden rounded-[26px] p-3.5 ${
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
        <p className="pt-0.5 text-center text-sm font-bold text-[#F1F5F9]">{puzzle.prompt}</p>
        <div className="mr-surface-well mt-2 rounded-2xl p-2">
          <AngleDiagramSvg spec={puzzle.spec} />
        </div>

        <div className="mr-surface-well mt-3 flex items-center justify-between rounded-2xl px-4 py-2.5">
          <span className="text-base font-bold text-[#E2E8F0]">Góc ?° =</span>
          <span className="min-w-[76px] text-right text-3xl font-extrabold text-[#38BDF8] tabular-nums">
            {inputValue ? `${inputValue}°` : '?°'}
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
              {feedback.correct ? 'Chính xác!' : `Chưa đúng (đáp án: ${feedback.answer}°)`}
            </p>
            <p className="mt-0.5 text-[#E2E8F0]">{feedback.explain}</p>
          </div>
        )}
      </section>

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

      {introOpen && <GuideModal guide={guide} variant="intro" onClose={handleIntroClose} />}
      {helpOpen && <GuideModal guide={guide} variant="info" onClose={() => setHelpOpen(false)} />}
    </div>
  );
}
