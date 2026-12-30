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

export type CodexMotifKey =
  | 'lattice_steps'
  | 'gnomon_squares'
  | 'binary_arcs'
  | 'envelope_parabola'
  | 'gauss_stairs'
  | 'modular_chord'
  | 'isometric_cube'
  | 'golden_spiral'
  | 'hex_lattice'
  | 'vesica_piscis'
  | 'lissajous_knot'
  | 'pythagoras_frame'
  | 'wave_tangent'
  | 'star_polygon'
  | 'prime_rings'
  | 'pendulum_balance';

const DOMAIN_MOTIF_SEQUENCE: Readonly<Record<CodexDomainId, readonly CodexMotifKey[]>> = {
  arithmetic: [
    'lattice_steps',
    'gnomon_squares',
    'binary_arcs',
    'envelope_parabola',
    'gauss_stairs',
    'modular_chord',
    'isometric_cube',
    'golden_spiral',
  ],
  algebra: [
    'gnomon_squares',
    'hex_lattice',
    'envelope_parabola',
    'isometric_cube',
    'lissajous_knot',
    'modular_chord',
    'wave_tangent',
    'star_polygon',
  ],
  geometry: [
    'pythagoras_frame',
    'star_polygon',
    'vesica_piscis',
    'hex_lattice',
    'golden_spiral',
    'isometric_cube',
    'gnomon_squares',
    'modular_chord',
  ],
  number_theory: [
    'prime_rings',
    'modular_chord',
    'binary_arcs',
    'gauss_stairs',
    'golden_spiral',
    'lattice_steps',
    'vesica_piscis',
    'star_polygon',
  ],
  combinatorics: [
    'binary_arcs',
    'lattice_steps',
    'gauss_stairs',
    'hex_lattice',
    'star_polygon',
    'envelope_parabola',
    'lissajous_knot',
    'pendulum_balance',
  ],
  analysis: [
    'wave_tangent',
    'lissajous_knot',
    'envelope_parabola',
    'golden_spiral',
    'pendulum_balance',
    'binary_arcs',
    'vesica_piscis',
    'gnomon_squares',
  ],
  history: [
    'vesica_piscis',
    'golden_spiral',
    'pythagoras_frame',
    'prime_rings',
    'pendulum_balance',
    'isometric_cube',
    'star_polygon',
    'hex_lattice',
  ],
};

/**
 * Chọn motif hình học toán học SVG đa dạng theo lĩnh vực và số thứ tự/mã thẻ.
 * Đảm bảo 8 thẻ trong cùng một tab lĩnh vực luôn có 8 motif khác nhau rõ rệt.
 */
export function selectCardMotifKey(
  domain: CodexDomainId,
  cardNumber: number,
  cardId = ''
): CodexMotifKey {
  const seq = DOMAIN_MOTIF_SEQUENCE[domain];
  if (Number.isFinite(cardNumber) && cardNumber > 0) {
    return seq[(Math.floor(cardNumber) - 1) % seq.length];
  }
  let hash = 0;
  for (let i = 0; i < cardId.length; i++) {
    hash = (hash * 31 + cardId.charCodeAt(i)) >>> 0;
  }
  return seq[hash % seq.length];
}

function MotifArtwork({
  motif,
  stroke,
}: {
  motif: CodexMotifKey;
  stroke: string;
}) {
  switch (motif) {
    case 'lattice_steps':
      return (
        <>
          <rect x="26" y="18" width="68" height="48" rx="4" strokeOpacity="0.32" strokeDasharray="2 3" />
          <line x1="26" y1="34" x2="94" y2="34" strokeOpacity="0.38" />
          <line x1="26" y1="50" x2="94" y2="50" strokeOpacity="0.38" />
          <line x1="48" y1="18" x2="48" y2="66" strokeOpacity="0.38" />
          <line x1="72" y1="18" x2="72" y2="66" strokeOpacity="0.38" />
          <path d="M 30 62 L 60 22 L 90 62" strokeWidth="1.3" />
          <path d="M 30 22 L 60 62 L 90 22" strokeDasharray="3 2.5" strokeOpacity="0.7" />
          <circle cx="60" cy="22" r="2.2" fill={stroke} stroke="none" />
          <circle cx="30" cy="62" r="1.9" fill={stroke} stroke="none" />
          <circle cx="90" cy="62" r="1.9" fill={stroke} stroke="none" />
          <circle cx="60" cy="42" r="2.6" fill="none" strokeWidth="1.1" />
        </>
      );

    case 'gnomon_squares':
      return (
        <>
          <rect x="30" y="12" width="60" height="60" rx="2" strokeWidth="1.25" />
          <rect x="30" y="28" width="44" height="44" strokeOpacity="0.75" />
          <rect x="30" y="44" width="28" height="28" strokeOpacity="0.58" />
          <rect x="30" y="58" width="14" height="14" fill={stroke} fillOpacity="0.16" />
          <line x1="74" y1="12" x2="74" y2="28" strokeDasharray="2 2" strokeOpacity="0.75" />
          <line x1="74" y1="28" x2="90" y2="28" strokeDasharray="2 2" strokeOpacity="0.75" />
          <line x1="30" y1="72" x2="90" y2="12" strokeOpacity="0.35" strokeDasharray="2 3" />
          <circle cx="74" cy="28" r="2" fill={stroke} stroke="none" />
          <circle cx="58" cy="44" r="1.8" fill={stroke} stroke="none" />
          <circle cx="44" cy="58" r="1.6" fill={stroke} stroke="none" />
        </>
      );

    case 'binary_arcs':
      return (
        <>
          <path d="M 60 16 C 46 28, 38 30, 38 42" strokeWidth="1.15" />
          <path d="M 60 16 C 74 28, 82 30, 82 42" strokeWidth="1.15" />
          <path d="M 38 42 C 28 52, 24 56, 24 66" strokeOpacity="0.72" />
          <path d="M 38 42 C 48 52, 50 56, 50 66" strokeOpacity="0.72" />
          <path d="M 82 42 C 72 52, 70 56, 70 66" strokeOpacity="0.72" />
          <path d="M 82 42 C 92 52, 96 56, 96 66" strokeOpacity="0.72" />
          <line x1="20" y1="42" x2="100" y2="42" strokeDasharray="2 4" strokeOpacity="0.28" />
          <circle cx="60" cy="16" r="3" fill={stroke} fillOpacity="0.22" />
          <circle cx="38" cy="42" r="2.6" fill={stroke} stroke="none" />
          <circle cx="82" cy="42" r="2.6" fill="none" strokeWidth="1.2" />
          <circle cx="24" cy="66" r="2" fill={stroke} stroke="none" />
          <circle cx="50" cy="66" r="2" fill="none" />
          <circle cx="70" cy="66" r="2" fill="none" />
          <circle cx="96" cy="66" r="2" fill={stroke} stroke="none" />
        </>
      );

    case 'envelope_parabola':
      return (
        <>
          <line x1="22" y1="68" x2="22" y2="14" strokeOpacity="0.45" />
          <line x1="22" y1="68" x2="98" y2="68" strokeOpacity="0.45" />
          <line x1="22" y1="18" x2="36" y2="68" strokeOpacity="0.62" />
          <line x1="22" y1="28" x2="50" y2="68" strokeOpacity="0.7" />
          <line x1="22" y1="38" x2="64" y2="68" strokeOpacity="0.78" />
          <line x1="22" y1="48" x2="78" y2="68" strokeOpacity="0.82" />
          <line x1="22" y1="58" x2="94" y2="68" strokeOpacity="0.88" />
          <path d="M 22 18 Q 34 62 94 68" strokeWidth="1.35" strokeDasharray="3 2" />
          <circle cx="22" cy="18" r="1.8" fill={stroke} stroke="none" />
          <circle cx="94" cy="68" r="1.8" fill={stroke} stroke="none" />
        </>
      );

    case 'gauss_stairs':
      return (
        <>
          <line x1="24" y1="68" x2="96" y2="16" strokeDasharray="3 2.5" strokeOpacity="0.55" />
          <rect x="24" y="16" width="72" height="52" strokeOpacity="0.22" />
          <rect x="24" y="57" width="12" height="11" fill={stroke} fillOpacity="0.16" />
          <rect x="36" y="47" width="12" height="21" fill={stroke} fillOpacity="0.12" />
          <rect x="48" y="37" width="12" height="31" fill={stroke} fillOpacity="0.1" />
          <rect x="60" y="27" width="12" height="41" fill={stroke} fillOpacity="0.08" />
          <rect x="72" y="16" width="24" height="52" fill="none" strokeOpacity="0.55" />
          <circle cx="30" cy="62.5" r="1.6" fill={stroke} stroke="none" />
          <circle cx="42" cy="52" r="1.6" fill={stroke} stroke="none" />
          <circle cx="54" cy="42" r="1.6" fill={stroke} stroke="none" />
          <circle cx="66" cy="32" r="1.6" fill={stroke} stroke="none" />
          <circle cx="84" cy="22" r="1.6" fill={stroke} stroke="none" />
        </>
      );

    case 'modular_chord':
      return (
        <>
          <circle cx="60" cy="42" r="28" strokeOpacity="0.6" />
          <line x1="60" y1="14" x2="84" y2="56" strokeOpacity="0.78" />
          <line x1="84" y1="28" x2="36" y2="56" strokeOpacity="0.78" />
          <line x1="84" y1="56" x2="36" y2="28" strokeOpacity="0.78" />
          <line x1="60" y1="70" x2="36" y2="28" strokeOpacity="0.78" />
          <line x1="60" y1="14" x2="60" y2="70" strokeDasharray="2 3" strokeOpacity="0.45" />
          <circle cx="60" cy="14" r="1.8" fill={stroke} stroke="none" />
          <circle cx="84" cy="28" r="1.8" fill={stroke} stroke="none" />
          <circle cx="84" cy="56" r="1.8" fill={stroke} stroke="none" />
          <circle cx="60" cy="70" r="1.8" fill={stroke} stroke="none" />
          <circle cx="36" cy="56" r="1.8" fill={stroke} stroke="none" />
          <circle cx="36" cy="28" r="1.8" fill={stroke} stroke="none" />
        </>
      );

    case 'isometric_cube':
      return (
        <>
          <polygon points="60,12 88,27 88,57 60,72 32,57 32,27" strokeWidth="1.25" />
          <polyline points="32,27 60,42 88,27" />
          <line x1="60" y1="42" x2="60" y2="72" />
          <polyline points="46,19.5 74,34.5 74,64.5" strokeDasharray="2.5 2.5" strokeOpacity="0.58" />
          <polyline points="74,19.5 46,34.5 46,64.5" strokeDasharray="2.5 2.5" strokeOpacity="0.58" />
          <polygon points="60,26 74,34 60,42 46,34" fill={stroke} fillOpacity="0.14" stroke="none" />
          <circle cx="60" cy="42" r="2.2" fill={stroke} stroke="none" />
        </>
      );

    case 'golden_spiral':
      return (
        <>
          <rect x="24" y="18" width="72" height="45" strokeOpacity="0.45" />
          <line x1="69" y1="18" x2="69" y2="63" strokeOpacity="0.4" />
          <line x1="69" y1="45" x2="96" y2="45" strokeOpacity="0.4" />
          <line x1="79" y1="45" x2="79" y2="63" strokeOpacity="0.4" />
          <path d="M 24 63 A 45 45 0 0 1 69 18 A 27 27 0 0 1 96 45 A 18 18 0 0 1 78 63 A 10 10 0 0 1 69 53" strokeWidth="1.35" />
          <circle cx="69" cy="53" r="2" fill={stroke} stroke="none" />
          <circle cx="69" cy="18" r="1.5" fill={stroke} stroke="none" />
        </>
      );

    case 'hex_lattice':
      return (
        <>
          <polygon points="60,12 86,27 86,57 60,72 34,57 34,27" strokeWidth="1.2" />
          <polygon points="60,24 75,33 75,51 60,60 45,51 45,33" strokeDasharray="2.5 2.5" strokeOpacity="0.7" />
          <line x1="60" y1="12" x2="60" y2="72" strokeOpacity="0.42" />
          <line x1="34" y1="27" x2="86" y2="57" strokeOpacity="0.42" />
          <line x1="86" y1="27" x2="34" y2="57" strokeOpacity="0.42" />
          <circle cx="60" cy="42" r="2.2" fill={stroke} stroke="none" />
        </>
      );

    case 'vesica_piscis':
      return (
        <>
          <circle cx="48" cy="42" r="22" strokeWidth="1.2" />
          <circle cx="72" cy="42" r="22" strokeWidth="1.2" />
          <line x1="60" y1="12" x2="60" y2="72" strokeDasharray="2.5 2.5" strokeOpacity="0.58" />
          <line x1="26" y1="42" x2="94" y2="42" strokeOpacity="0.3" />
          <circle cx="60" cy="23.4" r="1.8" fill={stroke} stroke="none" />
          <circle cx="60" cy="60.6" r="1.8" fill={stroke} stroke="none" />
        </>
      );

    case 'lissajous_knot':
      return (
        <>
          <rect x="26" y="14" width="68" height="56" rx="6" strokeOpacity="0.24" strokeDasharray="2 3" />
          <path d="M 60 16 C 92 16, 92 68, 60 42 C 28 16, 28 68, 60 68 C 92 68, 92 16, 60 42 C 28 68, 28 16, 60 16" strokeWidth="1.25" />
          <circle cx="60" cy="42" r="2.4" fill={stroke} stroke="none" />
        </>
      );

    case 'pythagoras_frame':
      return (
        <>
          <polygon points="34,62 86,62 34,20" strokeWidth="1.3" fill={stroke} fillOpacity="0.08" />
          <rect x="34" y="54" width="8" height="8" strokeOpacity="0.85" />
          <line x1="34" y1="62" x2="56.4" y2="38.2" strokeDasharray="2.5 2.5" strokeOpacity="0.7" />
          <circle cx="34" cy="20" r="1.8" fill={stroke} stroke="none" />
          <circle cx="86" cy="62" r="1.8" fill={stroke} stroke="none" />
          <circle cx="56.4" cy="38.2" r="1.6" fill={stroke} stroke="none" />
        </>
      );

    case 'wave_tangent':
      return (
        <>
          <line x1="16" y1="50" x2="104" y2="50" strokeDasharray="2 3" strokeOpacity="0.35" />
          <path d="M 16 58 Q 36 14 58 42 T 104 22" strokeWidth="1.3" />
          <line x1="34" y1="22" x2="86" y2="62" strokeOpacity="0.72" strokeDasharray="3 2" />
          <circle cx="58" cy="42" r="2.6" fill={stroke} stroke="none" />
          <circle cx="58" cy="42" r="6" strokeOpacity="0.35" />
        </>
      );

    case 'star_polygon':
      return (
        <>
          <circle cx="60" cy="42" r="28" strokeOpacity="0.35" strokeDasharray="2 3" />
          <polygon points="60,14 76.5,64.6 33.4,33.4 86.6,33.4 43.5,64.6" strokeWidth="1.2" />
          <circle cx="60" cy="42" r="8" strokeOpacity="0.55" />
          <circle cx="60" cy="14" r="1.8" fill={stroke} stroke="none" />
        </>
      );

    case 'prime_rings':
      return (
        <>
          <circle cx="60" cy="42" r="28" strokeOpacity="0.28" />
          <circle cx="60" cy="42" r="20" strokeOpacity="0.48" strokeDasharray="4 3" />
          <circle cx="60" cy="42" r="11" strokeOpacity="0.75" />
          <circle cx="60" cy="42" r="2.2" fill={stroke} stroke="none" />
          <circle cx="60" cy="14" r="2" fill={stroke} stroke="none" />
          <circle cx="80" cy="42" r="1.8" fill={stroke} stroke="none" />
          <circle cx="44" cy="29" r="1.8" fill={stroke} stroke="none" />
          <circle cx="48" cy="67" r="1.8" fill={stroke} stroke="none" />
          <circle cx="79" cy="24" r="1.6" fill="none" />
          <circle cx="75" cy="56" r="1.6" fill="none" />
        </>
      );

    case 'pendulum_balance':
      return (
        <>
          <polygon points="60,44 50,64 70,64" strokeWidth="1.2" />
          <line x1="26" y1="34" x2="94" y2="46" strokeWidth="1.3" />
          <line x1="30" y1="35" x2="30" y2="54" strokeDasharray="2 2" strokeOpacity="0.6" />
          <line x1="90" y1="45" x2="90" y2="58" strokeDasharray="2 2" strokeOpacity="0.6" />
          <circle cx="30" cy="54" r="6" fill={stroke} fillOpacity="0.16" />
          <rect x="84" y="54" width="12" height="10" rx="2" fill={stroke} fillOpacity="0.12" />
          <circle cx="60" cy="40" r="2.2" fill={stroke} stroke="none" />
        </>
      );
  }
}

function DomainEmblem({
  domain,
  cardNumber,
  cardId,
  rarity,
  unowned,
}: {
  domain: CodexDomainId;
  cardNumber: number;
  cardId: string;
  rarity: CardRarity;
  unowned: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const clipId = `mr-codex-clip-${uid}`;
  const glowId = `mr-codex-glow-${uid}`;
  const stroke = unowned ? '#8E96A6' : DOMAIN_ICON_STROKE[domain];
  const opacity = unowned ? 0.52 : rarity === 'mythic' ? 0.96 : 0.84;
  const motif = selectCardMotifKey(domain, cardNumber, cardId);

  return (
    <svg
      viewBox="0 0 120 84"
      width="100%"
      height="100%"
      aria-hidden="true"
      data-motif={motif}
      style={{ maxHeight: 118, overflow: 'visible' }}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="4" y="3" width="112" height="78" rx="8" />
        </clipPath>
        <radialGradient id={glowId} cx="50%" cy="50%" r="52%">
          <stop offset="0%" stopColor={stroke} stopOpacity={unowned ? 0.04 : 0.14} />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </radialGradient>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect x="4" y="3" width="112" height="78" rx="8" fill={`url(#${glowId})`} />
        <g fill="none" stroke={stroke} strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" opacity={opacity}>
          <MotifArtwork motif={motif} stroke={stroke} />
        </g>
        {rarity !== 'common' && !unowned && (
          <g fill="none" stroke={stroke} strokeOpacity="0.45" strokeWidth="1">
            <path d="M 8 11 L 8 7 L 12 7" />
            <path d="M 112 11 L 112 7 L 108 7" />
            <path d="M 8 73 L 8 77 L 12 77" />
            <path d="M 112 73 L 112 77 L 108 77" />
          </g>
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
              <DomainEmblem
                domain={card.domain}
                cardNumber={card.number}
                cardId={card.id}
                rarity={card.rarity}
                unowned={!owned}
              />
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
