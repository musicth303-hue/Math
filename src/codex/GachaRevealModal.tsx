import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CODEX_CARD_FORMULA_MAP } from './codexCatalog';
import { RARITY_GLYPHS, RARITY_LABELS } from './CodexCardView';
import type { CodexMusicEngine } from './codexMusic';
import { codexSfx } from './codexSfx';
import type { CardRarity, PulledCardResult } from './economyTypes';

export const GACHA_BEATS = [
  'anticipation',
  'tension',
  'pre_drop',
  'reveal',
  'afterglow',
] as const;

export type GachaBeat = (typeof GACHA_BEATS)[number];

export interface GachaTimingSpec {
  anticipationMs: number;
  tensionMs: number;
  preDropMs: number;
  revealMs: number;
  afterglowMs: number;
  totalMs: number;
}

/**
 * Biên đạo quay Gacha 5 nhịp chuẩn DR10:
 * C 970 ms / R 1350 ms / E 1960 ms / M 2860 ms
 * Khoảng lặng vàng pre-drop: 30 / 30 / 80 / 160 ms
 */
export const GACHA_TIMINGS: Readonly<Record<CardRarity, GachaTimingSpec>> = {
  common: {
    anticipationMs: 180,
    tensionMs: 260,
    preDropMs: 30,
    revealMs: 280,
    afterglowMs: 220,
    totalMs: 970,
  },
  rare: {
    anticipationMs: 240,
    tensionMs: 380,
    preDropMs: 30,
    revealMs: 380,
    afterglowMs: 320,
    totalMs: 1350,
  },
  epic: {
    anticipationMs: 340,
    tensionMs: 580,
    preDropMs: 80,
    revealMs: 520,
    afterglowMs: 440,
    totalMs: 1960,
  },
  mythic: {
    anticipationMs: 480,
    tensionMs: 920,
    preDropMs: 160,
    revealMs: 680,
    afterglowMs: 620,
    totalMs: 2860,
  },
} as const;

export const GACHA_QUICK_OPEN_MS = 180;
export const GACHA_REDUCED_MOTION_MS = 150;

const RARITY_COLORS: Readonly<Record<CardRarity, string>> = {
  common: '#A8B0BC',
  rare: '#9CC2DC',
  epic: '#D8BF8E',
  mythic: '#E8BC7A',
};

export function getGachaBeatAt(rarity: CardRarity, elapsedMs: number): GachaBeat {
  const t = GACHA_TIMINGS[rarity];
  if (elapsedMs < t.anticipationMs) return 'anticipation';
  if (elapsedMs < t.anticipationMs + t.tensionMs) return 'tension';
  if (elapsedMs < t.anticipationMs + t.tensionMs + t.preDropMs) return 'pre_drop';
  if (elapsedMs < t.anticipationMs + t.tensionMs + t.preDropMs + t.revealMs) return 'reveal';
  return 'afterglow';
}

export function shouldAutoPauseQuickOpen(pulled: PulledCardResult): boolean {
  return (
    !pulled.isDuplicate &&
    (pulled.card.rarity === 'epic' || pulled.card.rarity === 'mythic')
  );
}

function safeCancelVibrate(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {
    // Một số trình duyệt chặn vibrate
  }
}

function safePulseVibrate(ms: number): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Bỏ qua lỗi rung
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

export interface GachaRevealModalProps {
  cards: readonly PulledCardResult[];
  packLabel: string;
  totalAxiomRefunded: number;
  codexMusic?: CodexMusicEngine | null;
  sfxEnabled?: boolean;
  ecoMode?: boolean;
  onClose: () => void;
}

export function GachaRevealModal({
  cards,
  packLabel,
  totalAxiomRefunded,
  codexMusic,
  sfxEnabled,
  ecoMode = false,
  onClose,
}: GachaRevealModalProps) {
  const effectiveSfx = sfxEnabled ?? Boolean(codexMusic);
  const [index, setIndex] = useState(0);
  const [beat, setBeat] = useState<GachaBeat>('anticipation');
  const [quickOpen, setQuickOpen] = useState(false);
  const [pausedByRare, setPausedByRare] = useState(false);
  const [showSummary, setShowSummary] = useState(cards.length === 0);

  const reducedMotion = useMemo(() => detectReducedMotion(), []);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flippedForIndexRef = useRef<number>(-1);
  const openedAudioRef = useRef(false);

  const current = cards[index] ?? null;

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

  // Báo nhạc nền khi mở gói thẻ
  useEffect(() => {
    if (cards.length === 0 || openedAudioRef.current) return;
    openedAudioRef.current = true;
    const peakRarity = cards.reduce<CardRarity>((best, item) => {
      const rank: Record<CardRarity, number> = { common: 0, rare: 1, epic: 2, mythic: 3 };
      return rank[item.card.rarity] > rank[best] ? item.card.rarity : best;
    }, 'common');
    const anticipateSec = GACHA_TIMINGS[peakRarity].totalMs / 1000;
    codexMusic?.onGachaOpen(anticipateSec);
  }, [cards, codexMusic]);

  // Chạy biên đạo 5 nhịp cho từng thẻ
  useEffect(() => {
    if (showSummary || !current) return;
    cancelScheduled();

    const rarity = current.card.rarity;
    const timing = GACHA_TIMINGS[rarity];
    const autoPause = quickOpen && shouldAutoPauseQuickOpen(current);
    const triggerFlipAudio = () => {
      codexMusic?.onRareCardFlip(rarity);
      if (effectiveSfx) {
        codexSfx.setEnabled(true);
        codexSfx.setEcoMode(ecoMode);
        codexSfx.playCardFlip(rarity, current.isDuplicate);
      }
    };

    if (reducedMotion) {
      setBeat('reveal');
      if (flippedForIndexRef.current !== index) {
        flippedForIndexRef.current = index;
        triggerFlipAudio();
      }
      timerRef.current = setTimeout(() => {
        setBeat('afterglow');
        if (autoPause) setPausedByRare(true);
      }, GACHA_REDUCED_MOTION_MS);
      return cancelScheduled;
    }

    if (quickOpen && !autoPause) {
      setBeat('reveal');
      if (flippedForIndexRef.current !== index) {
        flippedForIndexRef.current = index;
        triggerFlipAudio();
      }
      timerRef.current = setTimeout(() => {
        if (index + 1 < cards.length) {
          setIndex((i) => i + 1);
        } else {
          setShowSummary(true);
        }
      }, GACHA_QUICK_OPEN_MS);
      return cancelScheduled;
    }

    const startMs = performance.now();
    let prevBeat: GachaBeat = 'anticipation';
    setBeat('anticipation');
    setPausedByRare(false);

    const tick = (nowMs: number) => {
      const elapsed = nowMs - startMs;
      const nextBeat = getGachaBeatAt(rarity, elapsed);
      if (nextBeat !== prevBeat) {
        prevBeat = nextBeat;
        setBeat(nextBeat);
        if (nextBeat === 'pre_drop' && effectiveSfx) {
          codexSfx.setEnabled(true);
          codexSfx.setEcoMode(ecoMode);
          codexSfx.playCardPreDrop(rarity);
        } else if (nextBeat === 'reveal' && flippedForIndexRef.current !== index) {
          flippedForIndexRef.current = index;
          triggerFlipAudio();
          if (rarity === 'mythic') safePulseVibrate(35);
          else if (rarity === 'epic') safePulseVibrate(20);
        }
      }

      if (elapsed < timing.totalMs) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        if (autoPause) {
          setPausedByRare(true);
        }
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return cancelScheduled;
  }, [
    index,
    showSummary,
    current,
    quickOpen,
    reducedMotion,
    cards.length,
    codexMusic,
    effectiveSfx,
    ecoMode,
    cancelScheduled,
  ]);

  useEffect(() => {
    return () => {
      cancelScheduled();
      safeCancelVibrate();
    };
  }, [cancelScheduled]);

  const handleSkip = useCallback(() => {
    cancelScheduled();
    safeCancelVibrate();
    if (effectiveSfx) {
      codexSfx.setEnabled(true);
      codexSfx.setEcoMode(ecoMode);
      codexSfx.playUiTick('tab');
    }
    setShowSummary(true);
  }, [cancelScheduled, effectiveSfx, ecoMode]);

  const handleNext = useCallback(() => {
    cancelScheduled();
    setPausedByRare(false);
    if (effectiveSfx) {
      codexSfx.setEnabled(true);
      codexSfx.setEcoMode(ecoMode);
      codexSfx.playUiTick('select');
    }
    if (index + 1 < cards.length) {
      setIndex((i) => i + 1);
    } else {
      setShowSummary(true);
    }
  }, [cancelScheduled, index, cards.length, effectiveSfx, ecoMode]);

  const accentColor = current ? RARITY_COLORS[current.card.rarity] : '#E8BC7A';
  const revealed = beat === 'reveal' || beat === 'afterglow';
  const beatIndex = GACHA_BEATS.indexOf(beat);
  const showPackSub = packLabel.trim().toLowerCase() !== 'sealed specimen folio';

  return (
    <div
      className="mr-codex-modal mr-codex-gacha-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`Mở ${packLabel}`}
    >
      {/* Top control bar: visible immediately at t = 0 ms */}
      <div className="mr-codex-gacha-topbar">
        <button
          type="button"
          className="mr-codex-chip-btn"
          aria-pressed={quickOpen}
          onClick={() => {
            setQuickOpen((v) => !v);
            if (effectiveSfx) {
              codexSfx.setEnabled(true);
              codexSfx.setEcoMode(ecoMode);
              codexSfx.playUiTick('select');
            }
          }}
        >
          {quickOpen ? 'Mở nhanh: Bật' : 'Mở nhanh'}
        </button>

        <span className="mr-codex-gacha-progress">
          {showSummary ? `${cards.length}/${cards.length}` : `${index + 1}/${cards.length}`}
        </span>

        <button
          type="button"
          className="mr-codex-chip-btn"
          onClick={handleSkip}
        >
          Bỏ qua
        </button>
      </div>

      {!showSummary && current ? (
        <div className="mr-codex-gacha-stage">
          <div className="mr-codex-gacha-center">
            <div className="mr-codex-gacha-meta">
              <span className="mr-codex-gacha-folio-tag">Sealed Specimen Folio</span>
              {showPackSub && (
                <span className="mr-codex-gacha-pack-sub">{packLabel}</span>
              )}
            </div>

            <div
              className={`mr-codex-gacha-card is-${beat} rarity-${current.card.rarity}`}
              data-reduced-motion={reducedMotion ? 'true' : 'false'}
              style={
                {
                  '--rarity-accent': accentColor,
                  borderColor: revealed ? accentColor : 'var(--border-hairline)',
                  transition: reducedMotion ? 'opacity 150ms ease' : undefined,
                } as React.CSSProperties
              }
            >
              <div className="mr-codex-gacha-aura" aria-hidden="true" />
              <div className="mr-codex-gacha-inner-frame" aria-hidden="true" />

              {!revealed ? (
                <div className="mr-codex-gacha-sealed">
                  <div
                    className="mr-codex-gacha-reticle"
                    style={{ borderColor: accentColor }}
                    aria-hidden="true"
                  >
                    <span
                      className="mr-codex-gacha-reticle-glyph"
                      style={{ color: accentColor }}
                    >
                      {RARITY_GLYPHS[current.card.rarity]}
                    </span>
                  </div>
                  <p className="mr-codex-gacha-hint">
                    {beat === 'pre_drop'
                      ? 'Đang khai ấn…'
                      : `${RARITY_LABELS[current.card.rarity]} · ${RARITY_GLYPHS[current.card.rarity]}`}
                  </p>
                </div>
              ) : (
                <div className="mr-codex-gacha-revealed">
                  <div className="mr-codex-gacha-badge-row">
                    <span
                      className="mr-codex-gacha-rarity-pill"
                      style={{ color: accentColor }}
                    >
                      {RARITY_GLYPHS[current.card.rarity]} {RARITY_LABELS[current.card.rarity]}
                    </span>
                    <span
                      className="mr-codex-tag-pill"
                      style={{
                        color: current.isDuplicate ? '#E07A54' : '#8FC4A8',
                        borderColor: current.isDuplicate ? '#E07A54' : '#8FC4A8',
                      }}
                    >
                      {current.isDuplicate ? `+${current.axiomRefunded} Axiom` : 'MỚI'}
                    </span>
                  </div>

                  <h3 className="mr-codex-gacha-title">{current.card.title}</h3>
                  <div className="mr-codex-gacha-formula">
                    {CODEX_CARD_FORMULA_MAP.get(current.card.id) ?? current.card.frontHook}
                  </div>
                  <p className="mr-codex-back-detail">{current.card.backDetail}</p>
                  <p className="mr-codex-back-source">{current.card.source}</p>

                  {pausedByRare && (
                    <p className="mr-codex-pity-note">
                      Tự dừng vì xuất hiện thẻ {RARITY_LABELS[current.card.rarity]} mới
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="mr-codex-gacha-beats" aria-hidden="true">
              {GACHA_BEATS.map((step, i) => (
                <span
                  key={step}
                  className={`mr-codex-gacha-beat-dot${i <= beatIndex ? ' is-active' : ''}`}
                  style={{
                    backgroundColor: i <= beatIndex ? accentColor : undefined,
                  }}
                />
              ))}
            </div>
          </div>

          <div className="mr-codex-modal-actions mr-codex-gacha-footer">
            <button
              type="button"
              className="mr-codex-primary-btn"
              onClick={handleNext}
            >
              {index + 1 < cards.length ? 'Thẻ tiếp theo' : 'Xem tổng kết'}
            </button>
          </div>
        </div>
      ) : (
        <div className="mr-codex-gacha-summary">
          <div className="mr-codex-gacha-summary-head">
            <div className="mr-codex-gacha-summary-titles">
              <span className="mr-codex-gacha-folio-tag">Sealed Specimen Folio</span>
              {showPackSub && <h3>{packLabel}</h3>}
            </div>
            {totalAxiomRefunded > 0 && (
              <span className="mr-codex-axiom-pill">+{totalAxiomRefunded} Axiom</span>
            )}
          </div>

          <div className="mr-codex-gacha-summary-list" role="list">
            {cards.map((item, idx) => (
              <div
                key={`${item.card.id}-${idx}`}
                className="mr-codex-summary-row"
                role="listitem"
              >
                <span
                  className="mr-codex-summary-glyph"
                  style={{ color: RARITY_COLORS[item.card.rarity] }}
                  aria-hidden="true"
                >
                  {RARITY_GLYPHS[item.card.rarity]}
                </span>
                <div className="mr-codex-summary-info">
                  <span className="mr-codex-card-title">{item.card.title}</span>
                  <span className="mr-codex-card-hook">{item.card.frontHook}</span>
                </div>
                <span
                  className="mr-codex-summary-status"
                  style={{ color: item.isDuplicate ? '#E07A54' : '#8FC4A8' }}
                >
                  {item.isDuplicate ? `+${item.axiomRefunded} Ax` : 'MỚI'}
                </span>
              </div>
            ))}
          </div>

          <div className="mr-codex-modal-actions mr-codex-gacha-footer">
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
              Hoàn tất
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
