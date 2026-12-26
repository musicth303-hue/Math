import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSessionGuide } from '../engine/modeGuides';
import {
  RAINDROPS_MAX_LIVES,
  advanceRaindrops,
  getRaindropSpawnIntervalMs,
  isRaindropPrefixMatch,
  matchRaindropAnswer,
  spawnRaindrop,
  type RaindropItem,
} from '../engine/raindropsEngine';
import {
  calculateQuestionScore,
  summarizeSession,
  type QuestionAttempt,
  type SessionSummary,
} from '../engine/sessionEngine';
import type { InputMode, LevelRange, ModeId } from '../engine/types';
import { ambientAudio } from '../utils/ambientAudio';
import { playCorrect, playSessionEnd, playTap, playWrong } from '../utils/feedback';
import { GuideModal } from './GuideModal';
import { ModeIcon, getModeAccent } from './ModeIcon';
import { NumericKeypad } from './NumericKeypad';

interface RaindropsPlayScreenProps {
  ratingBefore: number;
  eloBefore: number;
  rangeId: LevelRange['id'];
  inputMode: InputMode;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  showFirstTimeIntro: boolean;
  onDismissGuide: (mode: ModeId) => void;
  onFinish: (summary: SessionSummary, attempts: QuestionAttempt[]) => void;
  onExit: () => void;
}

function baseLevelForRange(rangeId: LevelRange['id'], rating: number): number {
  if (rangeId === '0-10') return 6;
  if (rangeId === '11-20') return 16;
  if (rangeId === '21-30') return 26;
  if (rangeId === '31-40') return 35;
  return rating;
}

export function RaindropsPlayScreen({
  ratingBefore,
  eloBefore,
  rangeId,
  inputMode,
  soundEnabled,
  hapticsEnabled,
  showFirstTimeIntro,
  onDismissGuide,
  onFinish,
  onExit,
}: RaindropsPlayScreenProps) {
  const guide = useMemo(() => getSessionGuide('raindrops'), []);
  const accent = useMemo(() => getModeAccent('raindrops'), []);
  const baseLevel = useMemo(() => baseLevelForRange(rangeId, ratingBefore), [rangeId, ratingBefore]);

  const [introOpen, setIntroOpen] = useState(showFirstTimeIntro);
  const [helpOpen, setHelpOpen] = useState(false);
  const [drops, setDrops] = useState<RaindropItem[]>([]);
  const [lives, setLives] = useState(RAINDROPS_MAX_LIVES);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [poppedCount, setPoppedCount] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [flashWrong, setFlashWrong] = useState(false);
  const [popBurst, setPopBurst] = useState<{ key: number; xPercent: number; y: number; text: string } | null>(null);
  const [gameOver, setGameOver] = useState(false);
  const [fieldHeight, setFieldHeight] = useState(260);

  const fieldRef = useRef<HTMLDivElement | null>(null);
  const dropsRef = useRef<RaindropItem[]>([]);
  const livesRef = useRef(RAINDROPS_MAX_LIVES);
  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const dropIdRef = useRef(1);
  const spawnElapsedRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const attemptsRef = useRef<QuestionAttempt[]>([]);
  const burstKeyRef = useRef(1);
  const startedRef = useRef(false);
  const flashTimerRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const paused = introOpen || helpOpen || gameOver;
  const isInstant = inputMode === 'instant';

  useEffect(() => {
    ambientAudio.updateContext({ paused, combo });
  }, [paused, combo]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const updateSize = () => {
      if (fieldRef.current) {
        const h = fieldRef.current.clientHeight;
        if (h > 80) setFieldHeight(h);
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const spawnOne = useCallback(() => {
    const next = spawnRaindrop({
      id: dropIdRef.current++,
      score: scoreRef.current,
      baseLevel,
      existingDrops: dropsRef.current,
    });
    dropsRef.current = [...dropsRef.current, next];
    setDrops(dropsRef.current);
  }, [baseLevel]);

  const finishGame = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    const summary = summarizeSession({
      mode: 'raindrops',
      ratingBefore,
      eloBefore,
      durationSec: null,
      attempts: attemptsRef.current,
    });
    onFinish(summary, attemptsRef.current);
  }, [eloBefore, onFinish, ratingBefore]);

  // Spawn initial drop once intro closes
  useEffect(() => {
    if (paused || startedRef.current) return;
    startedRef.current = true;
    spawnOne();
  }, [paused, spawnOne]);

  // Smooth 60fps animation loop driven by requestAnimationFrame + CSS transform
  useEffect(() => {
    if (paused) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;
    const tick = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dtSec = Math.min(0.08, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      // Advance existing drops
      const { active, missed } = advanceRaindrops(dropsRef.current, dtSec);
      dropsRef.current = active;

      if (missed.length > 0) {
        comboRef.current = 0;
        setCombo(0);
        livesRef.current = Math.max(0, livesRef.current - missed.length);
        setLives(livesRef.current);
        playWrong(soundEnabled, hapticsEnabled);

        for (const m of missed) {
          attemptsRef.current.push({
            question: {
              id: `rain-${m.id}`,
              mode: 'raindrops',
              level: m.level,
              prompt: m.prompt,
              inputType: 'number',
              answer: String(m.answer),
              explain: `${m.prompt} = ${m.answer} (chạm đáy).`,
            },
            userAnswer: '—',
            correct: false,
            responseMs: Math.round(100000 / m.speedPerSec),
            score: 0,
          });
        }

        if (livesRef.current <= 0) {
          setDrops(active);
          setGameOver(true);
          playSessionEnd(scoreRef.current >= 800, soundEnabled, hapticsEnabled);
          return;
        }
      }

      // Spawn new drops on dynamic interval
      spawnElapsedRef.current += dtSec * 1000;
      const interval = getRaindropSpawnIntervalMs(scoreRef.current, baseLevel);
      if (dropsRef.current.length === 0 || (spawnElapsedRef.current >= interval && dropsRef.current.length < 5)) {
        spawnElapsedRef.current = 0;
        const next = spawnRaindrop({
          id: dropIdRef.current++,
          score: scoreRef.current,
          baseLevel,
          existingDrops: dropsRef.current,
        });
        dropsRef.current = [...dropsRef.current, next];
      }

      setDrops(dropsRef.current);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [baseLevel, hapticsEnabled, paused, soundEnabled]);

  const triggerWrongFlash = useCallback(() => {
    setFlashWrong(true);
    playWrong(soundEnabled, hapticsEnabled);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setFlashWrong(false);
    }, 260);
  }, [hapticsEnabled, soundEnabled]);

  const popDrop = useCallback(
    (matched: RaindropItem, remaining: RaindropItem[]) => {
      dropsRef.current = remaining;
      setDrops(remaining);
      const nextCombo = comboRef.current + 1;
      comboRef.current = nextCombo;
      const estMs = Math.max(400, Math.round((matched.y / matched.speedPerSec) * 1000));
      const gained = calculateQuestionScore({
        correct: true,
        combo: nextCombo,
        responseMs: Math.min(7500, estMs),
        level: matched.level,
      });

      scoreRef.current += gained;
      setScore(scoreRef.current);
      setCombo(nextCombo);
      setPoppedCount((c) => c + 1);
      setInputValue('');

      attemptsRef.current.push({
        question: {
          id: `rain-${matched.id}`,
          mode: 'raindrops',
          level: matched.level,
          prompt: matched.prompt,
          inputType: 'number',
          answer: String(matched.answer),
          explain: `${matched.prompt} = ${matched.answer}.`,
        },
        userAnswer: String(matched.answer),
        correct: true,
        responseMs: estMs,
        score: gained,
      });

      setPopBurst({
        key: burstKeyRef.current++,
        xPercent: matched.xPercent,
        y: matched.y,
        text: `+${gained}`,
      });
      playCorrect(nextCombo, soundEnabled, hapticsEnabled);
    },
    [hapticsEnabled, soundEnabled]
  );

  const handleInputChange = (nextVal: string) => {
    if (paused) return;
    setInputValue(nextVal);
    if (!isInstant || nextVal.length === 0 || nextVal === '-') return;

    const { matched, remaining } = matchRaindropAnswer(dropsRef.current, nextVal);
    if (matched) {
      popDrop(matched, remaining);
      return;
    }

    if (!isRaindropPrefixMatch(dropsRef.current, nextVal)) {
      comboRef.current = 0;
      setCombo(0);
      setInputValue('');
      triggerWrongFlash();
    }
  };

  const handleSubmit = () => {
    if (paused || inputValue.length === 0 || inputValue === '-') return;
    const { matched, remaining } = matchRaindropAnswer(dropsRef.current, inputValue);
    if (matched) {
      popDrop(matched, remaining);
    } else {
      comboRef.current = 0;
      setCombo(0);
      setInputValue('');
      triggerWrongFlash();
    }
  };

  const handleRestart = () => {
    dropsRef.current = [];
    livesRef.current = RAINDROPS_MAX_LIVES;
    scoreRef.current = 0;
    comboRef.current = 0;
    spawnElapsedRef.current = 0;
    attemptsRef.current = [];
    startedRef.current = false;
    setDrops([]);
    setLives(RAINDROPS_MAX_LIVES);
    setScore(0);
    setCombo(0);
    setPoppedCount(0);
    setInputValue('');
    setPopBurst(null);
    setGameOver(false);
  };

  const handleIntroClose = (dontShowAgain?: boolean) => {
    if (dontShowAgain) onDismissGuide('raindrops');
    setIntroOpen(false);
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 pt-3 pb-24">
      <header className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={attemptsRef.current.length > 0 ? finishGame : onExit}
          aria-label="Kết thúc phiên"
          className="mr-glass-soft flex h-10 items-center justify-center rounded-xl px-3 text-xs font-semibold text-[#CBD5E1] active:scale-95"
        >
          {attemptsRef.current.length > 0 ? '← Xong' : '← Thoát'}
        </button>

        <div className="flex items-center gap-1" aria-label={`Còn ${lives} tim`}>
          {Array.from({ length: RAINDROPS_MAX_LIVES }, (_, i) => (
            <span
              key={i}
              className={`text-lg transition-opacity ${
                i < lives ? 'opacity-100 text-[#EF4444]' : 'opacity-20 text-[#64748B]'
              }`}
            >
              ♥
            </span>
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

      <section className="mt-2 flex items-center justify-between px-1 text-xs tabular-nums">
        <div className="flex items-center gap-1.5 font-bold" style={{ color: accent.hex }}>
          <ModeIcon mode="raindrops" className="h-4 w-4" />
          <span>Mưa số · {poppedCount} giọt</span>
        </div>
        <div className="flex items-center gap-3">
          {combo >= 2 && <span className="font-extrabold text-[#FBBF24]">×{combo}</span>}
          <span className="font-extrabold text-[#F8FAFC]">{score} điểm</span>
        </div>
      </section>

      {/* Falling Drops Field */}
      <section
        ref={fieldRef}
        className={`mr-glass relative mt-2 h-[265px] w-full overflow-hidden rounded-3xl ${
          flashWrong ? 'animate-mr-shake border-[#EF4444]' : ''
        }`}
        style={!flashWrong ? { borderColor: accent.border } : undefined}
      >
        {/* Danger line near bottom */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-[#EF4444]/30 via-[#EF4444]/85 to-[#EF4444]/30"
        />

        {drops.map((drop) => {
          const yPx = Math.round(((drop.y / 100) * (fieldHeight - 48)));
          const urgent = drop.y >= 72;
          return (
            <div
              key={drop.id}
              style={{
                left: `${drop.xPercent}%`,
                transform: `translate3d(-50%, ${yPx}px, 0)`,
              }}
              className={`will-change-transform absolute top-1 rounded-2xl border px-3 py-1.5 text-sm font-extrabold whitespace-nowrap tabular-nums ${
                urgent
                  ? 'border-[#EF4444] bg-[#EF4444]/25 text-[#FEE2E2]'
                  : 'border-[#38BDF8]/60 bg-[#14253D]/95 text-[#F8FAFC]'
              }`}
            >
              {drop.prompt}
            </div>
          );
        })}

        {popBurst && (
          <div
            key={popBurst.key}
            style={{
              left: `${popBurst.xPercent}%`,
              top: `${Math.min(82, Math.max(8, popBurst.y))}%`,
            }}
            className="animate-mr-pop pointer-events-none absolute -translate-x-1/2 text-sm font-extrabold text-[#34D399] tabular-nums"
          >
            {popBurst.text}
          </div>
        )}

        {gameOver && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#080E1A]/85 p-4 text-center backdrop-blur-sm">
            <p className="text-xs font-bold tracking-wider text-[#EF4444] uppercase">Hết tim</p>
            <p className="mt-1 text-3xl font-extrabold text-[#F8FAFC] tabular-nums">{score} điểm</p>
            <p className="mt-1 text-xs text-[#CBD5E1] tabular-nums">Đã phá {poppedCount} giọt</p>
            <div className="mt-4 grid w-full max-w-[260px] grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleRestart}
                className="mr-glass-soft min-h-[44px] rounded-xl text-xs font-bold text-[#CBD5E1] active:scale-[0.98]"
              >
                Chơi lại
              </button>
              <button
                type="button"
                onClick={finishGame}
                style={{ backgroundColor: accent.hex }}
                className="min-h-[44px] rounded-xl text-xs font-extrabold text-white active:scale-[0.98]"
              >
                Tổng kết
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Current typed readout */}
      <div className="mt-2.5 flex items-center justify-between rounded-2xl bg-[#080E1A]/85 px-4 py-2">
        <span className="text-xs font-bold text-[#94A3B8]">
          {isInstant ? 'Tự vỡ khi khớp' : 'Nhập đáp án'}
        </span>
        <span className="min-w-[64px] text-right text-2xl font-extrabold text-[#F8FAFC] tabular-nums">
          {inputValue || '—'}
        </span>
      </div>

      {/* Numeric Keypad */}
      <section className="mt-2.5">
        <NumericKeypad
          value={inputValue}
          disabled={paused}
          instantMode={isInstant}
          accentHex={accent.hex}
          onTap={() => playTap(soundEnabled, hapticsEnabled)}
          onChange={handleInputChange}
          onSubmit={handleSubmit}
        />
      </section>

      {introOpen && <GuideModal guide={guide} variant="intro" onClose={handleIntroClose} />}
      {helpOpen && <GuideModal guide={guide} variant="info" onClose={() => setHelpOpen(false)} />}
    </div>
  );
}
