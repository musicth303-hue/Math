import type { SessionModeId } from '../engine/types';

export interface ModeAccent {
  hex: string;
  softBg: string;
  border: string;
  shortTitle: string;
}

export const MODE_ACCENT_MAP: ReadonlyMap<SessionModeId, ModeAccent> = new Map<
  SessionModeId,
  ModeAccent
>([
  [
    'arithmetic',
    {
      hex: '#22D3EE',
      softBg: 'rgba(34, 211, 238, 0.14)',
      border: 'rgba(34, 211, 238, 0.35)',
      shortTitle: 'Tính nhẩm',
    },
  ],
  [
    'compare',
    {
      hex: '#FBBF24',
      softBg: 'rgba(251, 191, 36, 0.14)',
      border: 'rgba(251, 191, 36, 0.35)',
      shortTitle: 'So sánh mắt',
    },
  ],
  [
    'sequence',
    {
      hex: '#A78BFA',
      softBg: 'rgba(167, 139, 250, 0.15)',
      border: 'rgba(167, 139, 250, 0.36)',
      shortTitle: 'Quy luật dãy',
    },
  ],
  [
    'operators',
    {
      hex: '#34D399',
      softBg: 'rgba(52, 211, 153, 0.14)',
      border: 'rgba(52, 211, 153, 0.35)',
      shortTitle: 'Điền dấu',
    },
  ],
  [
    'estimation',
    {
      hex: '#FB7185',
      softBg: 'rgba(251, 113, 133, 0.14)',
      border: 'rgba(251, 113, 133, 0.35)',
      shortTitle: 'Ước lượng SVG',
    },
  ],
  [
    'algebra',
    {
      hex: '#60A5FA',
      softBg: 'rgba(96, 165, 250, 0.15)',
      border: 'rgba(96, 165, 250, 0.36)',
      shortTitle: 'Đại số & Vi-ét',
    },
  ],
  [
    'fractions',
    {
      hex: '#F472B6',
      softBg: 'rgba(244, 114, 182, 0.14)',
      border: 'rgba(244, 114, 182, 0.36)',
      shortTitle: 'Phân số & %',
    },
  ],
  [
    'numtheory',
    {
      hex: '#818CF8',
      softBg: 'rgba(129, 140, 248, 0.15)',
      border: 'rgba(129, 140, 248, 0.36)',
      shortTitle: 'Số học & Cơ số',
    },
  ],
  [
    'prime',
    {
      hex: '#FB923C',
      softBg: 'rgba(251, 146, 60, 0.15)',
      border: 'rgba(251, 146, 60, 0.36)',
      shortTitle: 'Chẻ Nguyên Tố',
    },
  ],
  [
    'schulte',
    {
      hex: '#4ADE80',
      softBg: 'rgba(74, 222, 128, 0.14)',
      border: 'rgba(74, 222, 128, 0.36)',
      shortTitle: 'Bảng Schulte',
    },
  ],
  [
    'flash',
    {
      hex: '#38BDF8',
      softBg: 'rgba(56, 189, 248, 0.15)',
      border: 'rgba(56, 189, 248, 0.36)',
      shortTitle: 'Flash Anzan',
    },
  ],
  [
    'game24',
    {
      hex: '#F472B6',
      softBg: 'rgba(244, 114, 182, 0.15)',
      border: 'rgba(244, 114, 182, 0.36)',
      shortTitle: 'Game 24',
    },
  ],
  [
    'sumplete',
    {
      hex: '#14B8A6',
      softBg: 'rgba(20, 184, 166, 0.15)',
      border: 'rgba(20, 184, 166, 0.36)',
      shortTitle: 'Sumplete',
    },
  ],
  [
    'mathler',
    {
      hex: '#F97316',
      softBg: 'rgba(249, 115, 22, 0.15)',
      border: 'rgba(249, 115, 22, 0.36)',
      shortTitle: 'Mathler',
    },
  ],
  [
    'balance',
    {
      hex: '#38BDF8',
      softBg: 'rgba(56, 189, 248, 0.15)',
      border: 'rgba(56, 189, 248, 0.36)',
      shortTitle: 'Cân thăng bằng',
    },
  ],
  [
    'angles',
    {
      hex: '#0EA5E9',
      softBg: 'rgba(14, 165, 233, 0.15)',
      border: 'rgba(14, 165, 233, 0.36)',
      shortTitle: 'Săn góc SVG',
    },
  ],
  [
    'nback',
    {
      hex: '#C084FC',
      softBg: 'rgba(192, 132, 252, 0.15)',
      border: 'rgba(192, 132, 252, 0.36)',
      shortTitle: 'N-Back Toán',
    },
  ],
  [
    'raindrops',
    {
      hex: '#EF4444',
      softBg: 'rgba(239, 68, 68, 0.15)',
      border: 'rgba(239, 68, 68, 0.36)',
      shortTitle: 'Mưa số',
    },
  ],
  [
    'calcudoku',
    {
      hex: '#10B981',
      softBg: 'rgba(16, 185, 129, 0.15)',
      border: 'rgba(16, 185, 129, 0.36)',
      shortTitle: 'Calcudoku',
    },
  ],
  [
    'adaptive',
    {
      hex: '#2DD4BF',
      softBg: 'rgba(45, 212, 191, 0.15)',
      border: 'rgba(45, 212, 191, 0.38)',
      shortTitle: 'Thích ứng',
    },
  ],
]);

export function getModeAccent(mode: SessionModeId): ModeAccent {
  return MODE_ACCENT_MAP.get(mode)!;
}

interface ModeIconProps {
  mode: SessionModeId;
  className?: string;
  variant?: 'flat' | '2.5d';
}

function renderModeGlyph(mode: SessionModeId, strokeColor: string, isShadow = false) {
  const sw = isShadow ? 2.1 : 2;
  const fillAccent = isShadow ? strokeColor : strokeColor;

  switch (mode) {
    case 'arithmetic':
      return (
        <path
          d="M13 2L4.5 13.5H11L10 22L19.5 10.5H13L13 2Z"
          fill={isShadow ? strokeColor : strokeColor}
          fillOpacity={isShadow ? 0.35 : 0.22}
          stroke={strokeColor}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'compare':
      return (
        <>
          <path
            d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z"
            fill={fillAccent}
            fillOpacity={isShadow ? 0.2 : 0.14}
            stroke={strokeColor}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.8" fill={fillAccent} fillOpacity={isShadow ? 0.35 : 0.35} stroke={strokeColor} strokeWidth={sw} />
        </>
      );
    case 'sequence':
      return (
        <>
          <path
            d="M4 17L9 12L13 15L20 7"
            stroke={strokeColor}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="4" cy="17" r="1.6" fill={fillAccent} />
          <circle cx="9" cy="12" r="1.6" fill={fillAccent} />
          <circle cx="13" cy="15" r="1.6" fill={fillAccent} />
          <circle cx="20" cy="7" r="2" fill={fillAccent} />
        </>
      );
    case 'operators':
      return (
        <>
          <path d="M5 7H11M8 4V10" stroke={strokeColor} strokeWidth={sw} strokeLinecap="round" />
          <path d="M14 7H20" stroke={strokeColor} strokeWidth={sw} strokeLinecap="round" />
          <path d="M5.5 14.5L10.5 19.5M10.5 14.5L5.5 19.5" stroke={strokeColor} strokeWidth={sw} strokeLinecap="round" />
          <path d="M14 17H20" stroke={strokeColor} strokeWidth={sw} strokeLinecap="round" />
          <circle cx="17" cy="14" r="1.1" fill={fillAccent} />
          <circle cx="17" cy="20" r="1.1" fill={fillAccent} />
        </>
      );
    case 'estimation':
      return (
        <>
          <circle
            cx="12"
            cy="12"
            r="8.5"
            fill={fillAccent}
            fillOpacity={isShadow ? 0.16 : 0.12}
            stroke={strokeColor}
            strokeWidth={sw}
          />
          <path
            d="M12 3.5V12L18.8 16.8"
            stroke={strokeColor}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );
    case 'algebra':
      return (
        <>
          <path
            d="M4 17L8.5 7L12 14L15.5 7L20 17"
            stroke={strokeColor}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M4 20H20" stroke={strokeColor} strokeWidth="1.5" strokeOpacity={isShadow ? 0.45 : 0.65} strokeLinecap="round" />
        </>
      );
    case 'fractions':
      return (
        <>
          <path d="M6 18L18 6" stroke={strokeColor} strokeWidth={2.2} strokeLinecap="round" />
          <circle cx="7.5" cy="7.5" r="2.7" fill={fillAccent} fillOpacity={isShadow ? 0.25 : 0.18} stroke={strokeColor} strokeWidth="1.9" />
          <circle cx="16.5" cy="16.5" r="2.7" fill={fillAccent} fillOpacity={isShadow ? 0.25 : 0.18} stroke={strokeColor} strokeWidth="1.9" />
        </>
      );
    case 'numtheory':
      return (
        <path
          d="M5 9H19M5 15H19M9.5 4.5L7.5 19.5M16.5 4.5L14.5 19.5"
          stroke={strokeColor}
          strokeWidth={sw}
          strokeLinecap="round"
        />
      );
    case 'prime':
      return (
        <>
          <circle cx="12" cy="5.5" r="2.6" fill={fillAccent} fillOpacity={isShadow ? 0.25 : 0.2} stroke={strokeColor} strokeWidth="1.9" />
          <circle cx="6.5" cy="17.5" r="2.6" fill={fillAccent} fillOpacity={isShadow ? 0.25 : 0.2} stroke={strokeColor} strokeWidth="1.9" />
          <circle cx="17.5" cy="17.5" r="2.6" fill={fillAccent} fillOpacity={isShadow ? 0.25 : 0.2} stroke={strokeColor} strokeWidth="1.9" />
          <path d="M10.7 7.8L7.8 15.2M13.3 7.8L16.2 15.2" stroke={strokeColor} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case 'schulte':
      return (
        <>
          <rect x="3.5" y="3.5" width="17" height="17" rx="3" fill={fillAccent} fillOpacity={isShadow ? 0.14 : 0.1} stroke={strokeColor} strokeWidth="1.9" />
          <path d="M9.2 3.5V20.5M14.8 3.5V20.5M3.5 9.2H20.5M3.5 14.8H20.5" stroke={strokeColor} strokeWidth="1.5" />
          <circle cx="12" cy="12" r="1.5" fill={fillAccent} />
        </>
      );
    case 'flash':
      return (
        <>
          <rect x="4" y="6" width="16" height="12" rx="3" fill={fillAccent} fillOpacity={isShadow ? 0.16 : 0.12} stroke={strokeColor} strokeWidth="1.9" />
          <path d="M13 8.5L9.5 12.5H12L11 15.5L14.5 11.5H12L13 8.5Z" fill={fillAccent} />
        </>
      );
    case 'game24':
      return (
        <>
          <rect x="3.5" y="3.5" width="7.2" height="7.2" rx="2" fill={fillAccent} fillOpacity={isShadow ? 0.2 : 0.14} stroke={strokeColor} strokeWidth="1.9" />
          <rect x="13.3" y="3.5" width="7.2" height="7.2" rx="2" fill={fillAccent} fillOpacity={isShadow ? 0.2 : 0.14} stroke={strokeColor} strokeWidth="1.9" />
          <rect x="3.5" y="13.3" width="7.2" height="7.2" rx="2" fill={fillAccent} fillOpacity={isShadow ? 0.2 : 0.14} stroke={strokeColor} strokeWidth="1.9" />
          <rect x="13.3" y="13.3" width="7.2" height="7.2" rx="2" fill={fillAccent} fillOpacity={isShadow ? 0.45 : 0.35} stroke={strokeColor} strokeWidth="1.9" />
        </>
      );
    case 'sumplete':
      return (
        <>
          <rect x="3.5" y="3.5" width="17" height="17" rx="3" fill={fillAccent} fillOpacity={isShadow ? 0.14 : 0.1} stroke={strokeColor} strokeWidth="1.9" />
          <path d="M9.2 3.5V20.5M14.8 3.5V20.5M3.5 9.2H20.5M3.5 14.8H20.5" stroke={strokeColor} strokeWidth="1.35" strokeOpacity="0.65" />
          <path d="M5.2 5.2L7.7 7.7M7.7 5.2L5.2 7.7" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="17.6" cy="17.6" r="1.8" fill={fillAccent} />
        </>
      );
    case 'mathler':
      return (
        <>
          <rect x="2.5" y="4.5" width="5.5" height="6.2" rx="1.3" fill={fillAccent} />
          <rect x="9.25" y="4.5" width="5.5" height="6.2" rx="1.3" stroke={strokeColor} strokeWidth="1.7" />
          <rect x="16" y="4.5" width="5.5" height="6.2" rx="1.3" stroke={strokeColor} strokeWidth="1.7" strokeOpacity="0.55" />
          <rect x="2.5" y="13.3" width="5.5" height="6.2" rx="1.3" stroke={strokeColor} strokeWidth="1.7" strokeOpacity="0.55" />
          <rect x="9.25" y="13.3" width="5.5" height="6.2" rx="1.3" fill={fillAccent} fillOpacity="0.45" stroke={strokeColor} strokeWidth="1.7" />
          <rect x="16" y="13.3" width="5.5" height="6.2" rx="1.3" fill={fillAccent} />
        </>
      );
    case 'balance':
      return (
        <>
          <path d="M12 4.5V19.5M8.5 19.5H15.5M5 8H19" stroke={strokeColor} strokeWidth="1.9" strokeLinecap="round" />
          <path d="M5 8L3 13.5H7L5 8Z" fill={fillAccent} fillOpacity={isShadow ? 0.25 : 0.16} stroke={strokeColor} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M19 8L17 13.5H21L19 8Z" fill={fillAccent} fillOpacity={isShadow ? 0.25 : 0.16} stroke={strokeColor} strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="12" cy="4.5" r="1.5" fill={fillAccent} />
        </>
      );
    case 'angles':
      return (
        <>
          <path d="M4 18.5H20M4 18.5L16.5 6" stroke={strokeColor} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10.8 18.5A6.8 6.8 0 0 0 8.8 13.7" stroke={strokeColor} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="4" cy="18.5" r="1.6" fill={fillAccent} />
        </>
      );
    case 'nback':
      return (
        <>
          <rect x="3.5" y="6.5" width="8.5" height="11" rx="2" stroke={strokeColor} strokeWidth="1.8" strokeOpacity="0.6" />
          <rect x="12" y="4.5" width="8.5" height="11" rx="2" fill={fillAccent} fillOpacity={isShadow ? 0.3 : 0.22} stroke={strokeColor} strokeWidth="1.9" />
          <path d="M9.5 18.5C11.5 20 14.5 20 16.5 18.5" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
        </>
      );
    case 'raindrops':
      return (
        <>
          <path
            d="M12 3.5C12 3.5 6.5 10.2 6.5 14.5A5.5 5.5 0 0 0 17.5 14.5C17.5 10.2 12 3.5 12 3.5Z"
            fill={fillAccent}
            fillOpacity={isShadow ? 0.32 : 0.24}
            stroke={strokeColor}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M10 15.5A2.3 2.3 0 0 0 12.2 17.5" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
        </>
      );
    case 'calcudoku':
      return (
        <>
          <rect x="3.5" y="3.5" width="17" height="17" rx="2.8" fill={fillAccent} fillOpacity={isShadow ? 0.16 : 0.12} stroke={strokeColor} strokeWidth="2" />
          <path d="M12 3.5V12H20.5" stroke={strokeColor} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M3.5 12H12V20.5" stroke={strokeColor} strokeWidth="1.35" strokeOpacity="0.6" />
          <circle cx="7.7" cy="7.7" r="1.5" fill={fillAccent} />
        </>
      );
    case 'adaptive':
    default:
      return (
        <path
          d="M12 3L14.6 8.6L20.5 9.3L16.1 13.4L17.2 19.2L12 16.3L6.8 19.2L7.9 13.4L3.5 9.3L9.4 8.6L12 3Z"
          fill={fillAccent}
          fillOpacity={isShadow ? 0.3 : 0.22}
          stroke={strokeColor}
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
      );
  }
}

export function ModeIcon({ mode, className = 'h-5 w-5', variant = '2.5d' }: ModeIconProps) {
  const accent = getModeAccent(mode).hex;

  if (variant === 'flat') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        {renderModeGlyph(mode, accent)}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Crisp vector extrusion shadow gives tactile 2.5D thickness without expensive SVG blur */}
      <g transform="translate(0.95 1.35)" opacity="0.52">
        {renderModeGlyph(mode, '#020617', true)}
      </g>
      <g>{renderModeGlyph(mode, accent)}</g>
    </svg>
  );
}

interface ModeIconBadgeProps {
  mode: SessionModeId;
  size?: 'sm' | 'md' | 'lg';
  tilt?: boolean;
  className?: string;
}

export function ModeIconBadge({
  mode,
  size = 'md',
  tilt = true,
  className = '',
}: ModeIconBadgeProps) {
  const accent = getModeAccent(mode);
  const boxClass =
    size === 'lg'
      ? 'h-12 w-12 rounded-[15px]'
      : size === 'sm'
        ? 'h-7 w-7 rounded-lg'
        : 'h-10 w-10 rounded-[12px]';
  const iconClass =
    size === 'lg' ? 'h-6 w-6' : size === 'sm' ? 'h-4 w-4' : 'h-[21px] w-[21px]';

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border transition-transform ${boxClass} ${
        tilt ? '-rotate-[4deg]' : ''
      } ${className}`}
      style={{
        background: `radial-gradient(circle at 28% 22%, rgba(255, 255, 255, 0.22) 0%, ${accent.softBg} 44%, rgba(9, 14, 26, 0.96) 100%)`,
        borderColor: accent.border,
        borderTopColor: 'rgba(255, 255, 255, 0.4)',
        boxShadow:
          'inset 0 1px 0 rgba(255,255,255,0.34), inset 0 -2px 0 rgba(0,0,0,0.52), 0 3px 0 rgba(3,7,14,0.92), 0 8px 16px rgba(0,0,0,0.44)',
      }}
    >
      {/* Crisp diagonal top sheen */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 -left-2 h-6 w-9 rotate-[-18deg] bg-white/16"
      />
      <ModeIcon mode={mode} className={`relative z-10 ${iconClass}`} variant="2.5d" />
    </span>
  );
}
