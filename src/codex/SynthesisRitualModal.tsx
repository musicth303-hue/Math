import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { SynthesisSet } from './codexCatalog';
import { CodexCardView } from './CodexCardView';
import type { CodexMusicEngine } from './codexMusic';
import { codexSfx } from './codexSfx';

export const SYNTHESIS_TOTAL_MS = 2200;
export const SYNTHESIS_SILENCE_MS = 160;
export const SYNTHESIS_SEAL_TEXT = 'SYNTH · 04/04 · ĐÃ KẾT TINH';

export const SYNTHESIS_STEPS = [
  'locate',
  'converge',
  'silence',
  'engrave',
  'seal',
] as const;

export type SynthesisStep = (typeof SYNTHESIS_STEPS)[number];

/**
 * Bản đồ 5 bước nghi thức kết tinh 2,2 s:
 * - 0..420 ms: Định vị 4 mảnh tứ phân giác
 * - 420..980 ms: Hội tụ vào tâm ngắm
 * - 980..1140 ms: Lặng 160 ms hàn đường nối bạch kim (#E6E8ED)
 * - 1140..1760 ms: Khắc công thức Unicode
 * - 1760..2200 ms: Đóng ấn SYNTH · 04/04 · ĐÃ KẾT TINH
 */
export function getSynthesisStepAt(elapsedMs: number): SynthesisStep {
  if (elapsedMs < 420) return 'locate';
  if (elapsedMs < 980) return 'converge';
  if (elapsedMs < 980 + SYNTHESIS_SILENCE_MS) return 'silence';
  if (elapsedMs < 1760) return 'engrave';
  return 'seal';
}

const STEP_LABELS: Readonly<Record<SynthesisStep, string>> = {
  locate: 'Định vị 4 mảnh tứ phân giác',
  converge: 'Hội tụ về tâm ngắm',
  silence: 'Hàn đường nối bạch kim · 160 ms',
  engrave: 'Khắc công thức chuẩn Unicode',
  seal: SYNTHESIS_SEAL_TEXT,
};

function safeCancelVibrate(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {
    // Bỏ qua nếu môi trường không cho phép rung
  }
}

function safePulseVibrate(ms: number): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // noop
  }
}

function detectReducedMotion(): boolean {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export interface SynthesisRitualModalProps {
  set: SynthesisSet;
  codexMusic?: CodexMusicEngine | null;
  sfxEnabled?: boolean;
  ecoMode?: boolean;
  onComplete: (set: SynthesisSet) => void;
  onClose: () => void;
}

export function SynthesisRitualModal({
  set,
  codexMusic,
  sfxEnabled,
  ecoMode = false,
  onComplete,
  onClose,
}: SynthesisRitualModalProps) {
  const effectiveSfx = sfxEnabled ?? Boolean(codexMusic);
  const uid = useId();
  const clipId = `mr-synth-clip-${uid.replace(/:/g, '')}`;

  const reducedMotion = useMemo(() => detectReducedMotion(), []);
  const [step, setStep] = useState<SynthesisStep>(reducedMotion ? 'seal' : 'locate');
  const [showHero, setShowHero] = useState(false);
  const [heroFlipped, setHeroFlipped] = useState(false);

  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completedRef = useRef(false);
  const playedStepsRef = useRef<Set<SynthesisStep>>(new Set());

  const playStepSfx = useCallback(
    (s: SynthesisStep) => {
      if (!effectiveSfx || playedStepsRef.current.has(s)) return;
      playedStepsRef.current.add(s);
      codexSfx.setEnabled(true);
      codexSfx.setEcoMode(ecoMode);
      codexSfx.playSynthesisPhase(s);
    },
    [effectiveSfx, ecoMode]
  );

  const cancelScheduled = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const finishRitual = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    cancelScheduled();
    setStep('seal');
    setShowHero(true);
    playStepSfx('seal');
    codexMusic?.onRareCardFlip(set.resultCard.rarity);
    safePulseVibrate(35);
    onComplete(set);
  }, [cancelScheduled, codexMusic, onComplete, playStepSfx, set]);

  useEffect(() => {
    if (showHero) return;
    cancelScheduled();

    codexMusic?.onGachaOpen(SYNTHESIS_TOTAL_MS / 1000);

    if (reducedMotion) {
      timerRef.current = setTimeout(() => {
        finishRitual();
      }, 150);
      return cancelScheduled;
    }

    const startMs = performance.now();
    let prevStep: SynthesisStep = 'locate';
    setStep('locate');
    playStepSfx('locate');

    const tick = (nowMs: number) => {
      const elapsed = nowMs - startMs;
      const nextStep = getSynthesisStepAt(elapsed);
      if (nextStep !== prevStep) {
        prevStep = nextStep;
        setStep(nextStep);
        playStepSfx(nextStep);
        if (nextStep === 'seal') {
          safePulseVibrate(25);
        }
      }

      if (elapsed < SYNTHESIS_TOTAL_MS) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        timerRef.current = setTimeout(() => {
          finishRitual();
        }, 220);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return cancelScheduled;
  }, [showHero, reducedMotion, codexMusic, cancelScheduled, finishRitual, playStepSfx]);

  useEffect(() => {
    return () => {
      cancelScheduled();
      safeCancelVibrate();
    };
  }, [cancelScheduled]);

  const handleSkip = useCallback(() => {
    cancelScheduled();
    safeCancelVibrate();
    finishRitual();
  }, [cancelScheduled, finishRitual]);

  const isWelding = step === 'silence' || step === 'engrave' || step === 'seal';
  const showEngraving = step === 'engrave' || step === 'seal';

  return (
    <div
      className="mr-codex-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`Nghi thức Synthesis Codex: ${set.title}`}
    >
      {!showHero ? (
        <div className="mr-codex-synth-stage">
          <div className="mr-codex-gacha-topbar">
            <span className="mr-codex-tag-pill">Synthesis · 2,2 s</span>
            <button
              type="button"
              className="mr-codex-chip-btn"
              onClick={handleSkip}
            >
              Bỏ qua
            </button>
          </div>

          <h3 className="mr-codex-synth-heading">{set.title}</h3>

          <div
            className={`mr-codex-synth-frame is-${step}`}
            aria-label={STEP_LABELS[step]}
          >
            {/* Central precision crosshair reticle + platinum weld seams */}
            <svg
              className="mr-codex-synth-reticle"
              viewBox="0 0 240 240"
              width="240"
              height="240"
              aria-hidden="true"
            >
              <defs>
                <clipPath id={clipId}>
                  <rect x="8" y="8" width="224" height="224" rx="18" />
                </clipPath>
              </defs>
              <g clipPath={`url(#${clipId})`} fill="none">
                <circle
                  cx="120"
                  cy="120"
                  r="86"
                  stroke={isWelding ? '#E6E8ED' : '#8E96A6'}
                  strokeWidth={isWelding ? '1.2' : '0.8'}
                  strokeDasharray={isWelding ? undefined : '4 4'}
                  opacity={isWelding ? 0.85 : 0.45}
                />
                <circle
                  cx="120"
                  cy="120"
                  r="26"
                  stroke="#E8BC7A"
                  strokeWidth="1"
                  opacity={step === 'silence' || showEngraving ? 0.9 : 0.4}
                />
                <line
                  x1="120"
                  y1="14"
                  x2="120"
                  y2="226"
                  stroke={isWelding ? '#E6E8ED' : '#8E96A6'}
                  strokeWidth={isWelding ? '1.8' : '0.8'}
                  opacity={isWelding ? 0.95 : 0.4}
                />
                <line
                  x1="14"
                  y1="120"
                  x2="226"
                  y2="120"
                  stroke={isWelding ? '#E6E8ED' : '#8E96A6'}
                  strokeWidth={isWelding ? '1.8' : '0.8'}
                  opacity={isWelding ? 0.95 : 0.4}
                />
              </g>
            </svg>

            {/* 4 quadrant shards */}
            <div className="mr-codex-synth-grid">
              {set.shards.map((shard) => (
                <div
                  key={shard.id}
                  className={`mr-codex-synth-shard quad-${shard.quadrant}`}
                  style={{ borderColor: isWelding ? '#E6E8ED' : shard.accent }}
                >
                  <span className="mr-codex-synth-shard-label">{shard.label}</span>
                  <span className="mr-codex-synth-shard-formula">{shard.formula}</span>
                </div>
              ))}
            </div>

            {showEngraving && (
              <div className="mr-codex-synth-core">
                <span className="mr-codex-synth-core-formula">{set.resultCard.formula}</span>
              </div>
            )}
          </div>

          <p
            className="mr-codex-synth-status"
            style={{ color: step === 'seal' ? '#E8BC7A' : 'var(--ink-secondary)' }}
          >
            {STEP_LABELS[step]}
          </p>
        </div>
      ) : (
        <>
          <span className="mr-codex-synth-seal-banner">{SYNTHESIS_SEAL_TEXT}</span>
          <CodexCardView
            card={set.resultCard}
            owned={true}
            foilTier={1}
            formula={set.resultCard.formula}
            variant="hero"
            flipped={heroFlipped}
            onToggleFlip={() => {
              setHeroFlipped((v) => !v);
              if (effectiveSfx) {
                codexSfx.setEnabled(true);
                codexSfx.setEcoMode(ecoMode);
                codexSfx.playUiTick('select');
              }
            }}
          />
          <div className="mr-codex-modal-actions">
            <button
              type="button"
              className="mr-codex-flip-btn"
              aria-pressed={heroFlipped}
              onClick={() => {
                setHeroFlipped((v) => !v);
                if (effectiveSfx) {
                  codexSfx.setEnabled(true);
                  codexSfx.setEcoMode(ecoMode);
                  codexSfx.playUiTick('select');
                }
              }}
            >
              {heroFlipped ? 'Mặt trước' : 'Mặt sau'}
            </button>
            <button
              type="button"
              className="mr-codex-primary-btn"
              onClick={() => {
                if (effectiveSfx) {
                  codexSfx.setEnabled(true);
                  codexSfx.setEcoMode(ecoMode);
                  codexSfx.playUiTick('tab');
                }
                onClose();
              }}
            >
              Lưu vào Codex
            </button>
          </div>
        </>
      )}
    </div>
  );
}
