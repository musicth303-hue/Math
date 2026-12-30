import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  CRAFT_COST_AXIOM,
  type CardRarity,
  type CodexCard,
  type CodexDomainId,
  type FoilTier,
} from './economyTypes';

export const TILT_MAX_GRID_DEG = 7;
export const TILT_MAX_HERO_DEG = 11;
export const WILL_CHANGE_RELEASE_MS = 280;

export const RARITY_GLYPHS: Readonly<Record<CardRarity, string>> = {
  common: '●',
  rare: '◆',
  epic: '◈',
  mythic: '✦',
} as const;

export const RARITY_LABELS: Readonly<Record<CardRarity, string>> = {
  common: 'Thường',
  rare: 'Hiếm',
  epic: 'Sử thi',
  mythic: 'Thần thoại',
} as const;

const DOMAIN_FORMULAS: Readonly<Record<CodexDomainId, string>> = {
  arithmetic: 'a · (b + c) = a·b + a·c',
  algebra: 'x₁ + x₂ = −b/a · x₁x₂ = c/a',
  geometry: 'a² + b² = c² · ∠A + ∠B + ∠C = 180°',
  number_theory: 'a^φ(n) ≡ 1 (mod n)',
  combinatorics: 'C(n, k) = n! / [k!(n−k)!]',
  analysis: 'd/dx (xⁿ) = n·xⁿ⁻¹',
  history: 'e^(iπ) + 1 = 0',
};

const DOMAIN_ICON_STROKE: Readonly<Record<CodexDomainId, string>> = {
  arithmetic: '#9CC2DC',
  algebra: '#D8BF8E',
  geometry: '#9CC2DC',
  number_theory: '#A8B0BC',
  combinatorics: '#E8BC7A',
  analysis: '#8FC4A8',
  history: '#E8BC7A',
};

export type CodexCardVariant = 'grid' | 'hero';

/**
 * Kẹp góc nghiêng GPU theo ngưỡng VRAM-safe: ±7° (lưới) / ±11° (Hero).
 */
export function clampTiltAngle(deg: number, variant: CodexCardVariant): number {
  if (!Number.isFinite(deg)) return 0;
  const maxDeg = variant === 'hero' ? TILT_MAX_HERO_DEG : TILT_MAX_GRID_DEG;
  return Math.max(-maxDeg, Math.min(maxDeg, deg));
}

function DomainEmblem({
  domain,
  rarity,
  unowned,
}: {
  domain: CodexDomainId;
  rarity: CardRarity;
  unowned: boolean;
}) {
  const uid = useId();
  const clipId = `mr-codex-clip-${uid.replace(/:/g, '')}`;
  const stroke = unowned ? '#8E96A6' : DOMAIN_ICON_STROKE[domain];
  const opacity = unowned ? 0.45 : rarity === 'mythic' ? 0.95 : 0.78;

  return (
    <svg
      viewBox="0 0 120 84"
      width="100%"
      height="100%"
      aria-hidden="true"
      style={{ maxHeight: 112, overflow: 'visible' }}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="6" y="4" width="108" height="76" rx="8" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`} fill="none" stroke={stroke} strokeWidth="1.2" opacity={opacity}>
        {domain === 'arithmetic' && (
          <>
            <circle cx="60" cy="42" r="24" strokeDasharray="3 3" />
            <circle cx="60" cy="42" r="14" />
            <line x1="24" y1="42" x2="96" y2="42" />
            <line x1="60" y1="12" x2="60" y2="72" />
          </>
        )}
        {domain === 'algebra' && (
          <>
            <polygon points="60,12 88,28 88,56 60,72 32,56 32,28" />
            <line x1="60" y1="12" x2="60" y2="72" />
            <line x1="32" y1="28" x2="88" y2="56" />
            <line x1="88" y1="28" x2="32" y2="56" />
          </>
        )}
        {domain === 'geometry' && (
          <>
            <circle cx="60" cy="42" r="28" />
            <path d="M 32 42 Q 60 18 88 42" />
            <path d="M 32 42 Q 60 66 88 42" />
            <polygon points="60,16 82,58 38,58" />
          </>
        )}
        {domain === 'number_theory' && (
          <>
            <circle cx="52" cy="42" r="20" />
            <circle cx="72" cy="42" r="13" />
            <circle cx="85" cy="42" r="7" />
            <circle cx="92" cy="42" r="1.8" fill={stroke} />
          </>
        )}
        {domain === 'combinatorics' && (
          <>
            <path d="M 24 42 C 24 14 60 14 60 42 C 60 70 96 70 96 42" />
            <path d="M 24 42 C 24 70 60 70 60 42 C 60 14 96 14 96 42" strokeDasharray="3 2" />
          </>
        )}
        {domain === 'analysis' && (
          <>
            <path d="M 18 62 Q 44 12 60 42 T 102 22" />
            <line x1="18" y1="68" x2="102" y2="68" strokeDasharray="2 3" />
            <circle cx="60" cy="42" r="3" fill={stroke} />
          </>
        )}
        {domain === 'history' && (
          <>
            <circle cx="48" cy="42" r="18" />
            <circle cx="72" cy="42" r="18" />
            <circle cx="48" cy="42" r="9" strokeDasharray="2 2" />
            <circle cx="72" cy="42" r="9" strokeDasharray="2 2" />
          </>
        )}
      </g>
    </svg>
  );
}

export interface CodexCardViewProps {
  card: CodexCard;
  owned: boolean;
  foilTier?: FoilTier;
  axiomProgress?: number;
  formula?: string;
  variant?: CodexCardVariant;
  flipped?: boolean;
  onToggleFlip?: () => void;
  onInspect?: (card: CodexCard) => void;
}

export function CodexCardView({
  card,
  owned,
  foilTier = 0,
  axiomProgress = 0,
  formula,
  variant = 'grid',
  flipped: controlledFlipped,
  onToggleFlip,
  onInspect,
}: CodexCardViewProps) {
  const [localFlipped, setLocalFlipped] = useState(false);
  const flipped = controlledFlipped ?? localFlipped;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const tiltRef = useRef<HTMLDivElement | null>(null);
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    scrollLocked: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    scrollLocked: false,
  });

  const isHero = variant === 'hero';
  const isFoil = owned && foilTier === 1;
  const craftCost = CRAFT_COST_AXIOM[card.rarity];
  const progressRatio = Math.max(0, Math.min(1, axiomProgress / craftCost));
  const codeLabel = `No. ${String(card.number).padStart(3, '0')}`;
  const glyph = RARITY_GLYPHS[card.rarity];
  const formulaLine = formula ?? DOMAIN_FORMULAS[card.domain];

  const resetTilt = useCallback(() => {
    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = null;
    dragStateRef.current.scrollLocked = false;

    const tiltEl = tiltRef.current;
    if (!tiltEl) return;
    tiltEl.dataset.dragging = 'false';
    tiltEl.style.setProperty('--tilt-rx', '0deg');
    tiltEl.style.setProperty('--tilt-ry', '0deg');
    tiltEl.style.setProperty('--glint-x', '0%');
    tiltEl.style.setProperty('--glint-y', '0%');
    tiltEl.style.setProperty('--glint-opacity', '0');

    if (releaseTimerRef.current !== null) {
      clearTimeout(releaseTimerRef.current);
    }
    releaseTimerRef.current = setTimeout(() => {
      if (tiltRef.current) {
        tiltRef.current.style.willChange = 'auto';
      }
      releaseTimerRef.current = null;
    }, WILL_CHANGE_RELEASE_MS);
  }, []);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const onPointerDown = (ev: PointerEvent) => {
      if (reducedMotion || ev.button > 0) return;
      if (releaseTimerRef.current !== null) {
        clearTimeout(releaseTimerRef.current);
        releaseTimerRef.current = null;
      }
      dragStateRef.current = {
        active: true,
        pointerId: ev.pointerId,
        startX: ev.clientX,
        startY: ev.clientY,
        scrollLocked: false,
      };
      if (tiltRef.current) {
        tiltRef.current.style.willChange = 'transform';
        tiltRef.current.dataset.dragging = 'true';
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds.active || ds.pointerId !== ev.pointerId || ds.scrollLocked) return;

      const dx = ev.clientX - ds.startX;
      const dy = ev.clientY - ds.startY;
      // scrollGuard: ưu tiên cuộn dọc mượt trên Android
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        ds.scrollLocked = true;
        resetTilt();
        return;
      }

      const rect = stageEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || !tiltRef.current) return;

      const nx = Math.max(-1, Math.min(1, ((ev.clientX - rect.left) / rect.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((ev.clientY - rect.top) / rect.height) * 2 - 1));
      const maxDeg = isHero ? TILT_MAX_HERO_DEG : TILT_MAX_GRID_DEG;

      const ry = clampTiltAngle(nx * maxDeg, variant);
      const rx = clampTiltAngle(-ny * maxDeg, variant);

      tiltRef.current.style.setProperty('--tilt-rx', `${rx.toFixed(2)}deg`);
      tiltRef.current.style.setProperty('--tilt-ry', `${ry.toFixed(2)}deg`);
      tiltRef.current.style.setProperty('--glint-x', `${(nx * 18).toFixed(2)}%`);
      tiltRef.current.style.setProperty('--glint-y', `${(ny * 14).toFixed(2)}%`);
      tiltRef.current.style.setProperty('--glint-opacity', owned ? '1' : '0.25');
    };

    const onPointerUp = () => resetTilt();
    const onPointerCancel = () => resetTilt();
    const onPointerLeave = () => resetTilt();
    const onBlur = () => resetTilt();
    const onVisibility = () => {
      if (document.hidden) resetTilt();
    };

    stageEl.addEventListener('pointerdown', onPointerDown, { passive: true });
    stageEl.addEventListener('pointermove', onPointerMove, { passive: true });
    stageEl.addEventListener('pointerup', onPointerUp, { passive: true });
    stageEl.addEventListener('pointercancel', onPointerCancel, { passive: true });
    stageEl.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stageEl.removeEventListener('pointerdown', onPointerDown);
      stageEl.removeEventListener('pointermove', onPointerMove);
      stageEl.removeEventListener('pointerup', onPointerUp);
      stageEl.removeEventListener('pointercancel', onPointerCancel);
      stageEl.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      if (releaseTimerRef.current !== null) {
        clearTimeout(releaseTimerRef.current);
        releaseTimerRef.current = null;
      }
    };
  }, [isHero, owned, resetTilt, variant]);

  const handleFlip = () => {
    if (onToggleFlip) {
      onToggleFlip();
    } else {
      setLocalFlipped((prev) => !prev);
    }
  };

  const frontClass = [
    'mr-codex-card-face',
    !owned ? 'mr-codex-card-face--unowned' : '',
    isFoil ? 'mr-codex-card-face--foil' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const backClass = [
    'mr-codex-card-face',
    'mr-codex-card-face--back',
    isFoil ? 'mr-codex-card-face--foil' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const stageClass = isHero
    ? 'mr-codex-card-stage mr-codex-card-stage--hero'
    : 'mr-codex-card-stage';

  const cardInner = (
    <div
      ref={stageRef}
      className={stageClass}
      style={{ touchAction: 'pan-y' }}
    >
      <div
        ref={tiltRef}
        className="mr-codex-card-tilt"
        style={{ willChange: 'auto' }}
      >
        <div
          className="mr-codex-card-flip"
          data-flipped={flipped ? 'true' : 'false'}
        >
          {/* Front Face */}
          <div className={frontClass} data-rarity={card.rarity}>
            <div className="mr-codex-card-head">
              <span className="mr-codex-card-code">{codeLabel}</span>
              <span className="mr-codex-badges">
                {isFoil && <span className="mr-codex-foil-badge">F1</span>}
                <span
                  className="mr-codex-rarity-glyph"
                  data-rarity={card.rarity}
                  aria-label={RARITY_LABELS[card.rarity]}
                >
                  {glyph}
                </span>
              </span>
            </div>

            <div
              className={`mr-codex-card-frame${!owned ? ' mr-codex-card-frame--unowned' : ''}`}
            >
              <DomainEmblem domain={card.domain} rarity={card.rarity} unowned={!owned} />
              {!owned && (
                <>
                  <div className="mr-codex-shard-track" aria-hidden="true">
                    <div
                      className="mr-codex-shard-fill"
                      style={{ width: `${Math.round(progressRatio * 100)}%` }}
                    />
                  </div>
                  <span className="mr-codex-shard-label">
                    {Math.min(axiomProgress, craftCost)} / {craftCost} Axiom
                  </span>
                </>
              )}
            </div>

            <div className="mr-codex-card-foot">
              <h3 className="mr-codex-card-title">{card.title}</h3>
              <p className="mr-codex-card-hook">
                {owned ? card.frontHook : 'Chưa mở khóa'}
              </p>
            </div>
          </div>

          {/* Back Face */}
          <div className={backClass} data-rarity={card.rarity}>
            <div className="mr-codex-card-head">
              <span className="mr-codex-card-code">{codeLabel}</span>
              <span className="mr-codex-badges">
                <span
                  className="mr-codex-rarity-glyph"
                  data-rarity={card.rarity}
                  aria-label={RARITY_LABELS[card.rarity]}
                >
                  {glyph}
                </span>
              </span>
            </div>

            <div className="mr-codex-back-body">
              <h3 className="mr-codex-card-title" style={{ whiteSpace: 'normal' }}>
                {card.title}
              </h3>
              <div className="mr-codex-back-formula">{formulaLine}</div>
              <p className="mr-codex-back-detail">{card.backDetail}</p>
              <p className="mr-codex-back-source">{card.source}</p>
            </div>

            <div className="mr-codex-card-foot" style={{ alignItems: 'center' }}>
              {(isHero || !onInspect) && (
                <button
                  type="button"
                  className="mr-codex-flip-btn"
                  style={{ minWidth: '48px', minHeight: '48px' }}
                  aria-label={`Lật về mặt trước thẻ ${card.title}`}
                  aria-pressed={flipped}
                  onClick={handleFlip}
                >
                  Mặt trước
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (!isHero && onInspect) {
    return (
      <button
        type="button"
        className="mr-codex-card-hit"
        aria-label={`Xem chi tiết ${card.title}`}
        onClick={() => onInspect(card)}
      >
        {cardInner}
      </button>
    );
  }

  return cardInner;
}
