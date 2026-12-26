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
}

export function ModeIcon({ mode, className = 'h-5 w-5' }: ModeIconProps) {
  const accent = getModeAccent(mode).hex;

  switch (mode) {
    case 'arithmetic':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M13 2L4.5 13.5H11L10 22L19.5 10.5H13L13 2Z"
            stroke={accent}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'compare':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z"
            stroke={accent}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.8" stroke={accent} strokeWidth="2" />
        </svg>
      );
    case 'sequence':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 17L9 12L13 15L20 7"
            stroke={accent}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="4" cy="17" r="1.5" fill={accent} />
          <circle cx="9" cy="12" r="1.5" fill={accent} />
          <circle cx="13" cy="15" r="1.5" fill={accent} />
          <circle cx="20" cy="7" r="1.8" fill={accent} />
        </svg>
      );
    case 'operators':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M5 7H11M8 4V10" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          <path d="M14 7H20" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          <path d="M5.5 14.5L10.5 19.5M10.5 14.5L5.5 19.5" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          <path d="M14 17H20" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          <circle cx="17" cy="14" r="1" fill={accent} />
          <circle cx="17" cy="20" r="1" fill={accent} />
        </svg>
      );
    case 'estimation':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke={accent} strokeWidth="2" />
          <path
            d="M12 3.5V12L18.8 16.8"
            stroke={accent}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'algebra':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 17L8.5 7L12 14L15.5 7L20 17"
            stroke={accent}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M4 20H20" stroke={accent} strokeWidth="1.5" strokeOpacity="0.6" strokeLinecap="round" />
        </svg>
      );
    case 'fractions':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M6 18L18 6" stroke={accent} strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="7.5" cy="7.5" r="2.6" stroke={accent} strokeWidth="1.9" />
          <circle cx="16.5" cy="16.5" r="2.6" stroke={accent} strokeWidth="1.9" />
        </svg>
      );
    case 'numtheory':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M5 9H19M5 15H19M9.5 4.5L7.5 19.5M16.5 4.5L14.5 19.5" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'prime':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="5.5" r="2.5" stroke={accent} strokeWidth="1.9" />
          <circle cx="6.5" cy="17.5" r="2.5" stroke={accent} strokeWidth="1.9" />
          <circle cx="17.5" cy="17.5" r="2.5" stroke={accent} strokeWidth="1.9" />
          <path d="M10.7 7.8L7.8 15.2M13.3 7.8L16.2 15.2" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'schulte':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3.5" y="3.5" width="17" height="17" rx="3" stroke={accent} strokeWidth="1.9" />
          <path d="M9.2 3.5V20.5M14.8 3.5V20.5M3.5 9.2H20.5M3.5 14.8H20.5" stroke={accent} strokeWidth="1.5" />
          <circle cx="12" cy="12" r="1.4" fill={accent} />
        </svg>
      );
    case 'flash':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="6" width="16" height="12" rx="3" stroke={accent} strokeWidth="1.9" />
          <path d="M13 8.5L9.5 12.5H12L11 15.5L14.5 11.5H12L13 8.5Z" fill={accent} />
        </svg>
      );
    case 'game24':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3.5" y="3.5" width="7.2" height="7.2" rx="2" stroke={accent} strokeWidth="1.9" />
          <rect x="13.3" y="3.5" width="7.2" height="7.2" rx="2" stroke={accent} strokeWidth="1.9" />
          <rect x="3.5" y="13.3" width="7.2" height="7.2" rx="2" stroke={accent} strokeWidth="1.9" />
          <rect x="13.3" y="13.3" width="7.2" height="7.2" rx="2" fill={accent} fillOpacity="0.25" stroke={accent} strokeWidth="1.9" />
        </svg>
      );
    case 'sumplete':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3.5" y="3.5" width="17" height="17" rx="3" stroke={accent} strokeWidth="1.9" />
          <path d="M9.2 3.5V20.5M14.8 3.5V20.5M3.5 9.2H20.5M3.5 14.8H20.5" stroke={accent} strokeWidth="1.35" strokeOpacity="0.65" />
          <path d="M5.2 5.2L7.7 7.7M7.7 5.2L5.2 7.7" stroke={accent} strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="17.6" cy="17.6" r="1.7" fill={accent} />
        </svg>
      );
    case 'mathler':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="2.5" y="4.5" width="5.5" height="6.2" rx="1.3" fill={accent} />
          <rect x="9.25" y="4.5" width="5.5" height="6.2" rx="1.3" stroke={accent} strokeWidth="1.7" />
          <rect x="16" y="4.5" width="5.5" height="6.2" rx="1.3" stroke={accent} strokeWidth="1.7" strokeOpacity="0.55" />
          <rect x="2.5" y="13.3" width="5.5" height="6.2" rx="1.3" stroke={accent} strokeWidth="1.7" strokeOpacity="0.55" />
          <rect x="9.25" y="13.3" width="5.5" height="6.2" rx="1.3" fill={accent} fillOpacity="0.45" stroke={accent} strokeWidth="1.7" />
          <rect x="16" y="13.3" width="5.5" height="6.2" rx="1.3" fill={accent} />
        </svg>
      );
    case 'balance':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 4.5V19.5M8.5 19.5H15.5M5 8H19" stroke={accent} strokeWidth="1.9" strokeLinecap="round" />
          <path d="M5 8L3 13.5H7L5 8Z" stroke={accent} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M19 8L17 13.5H21L19 8Z" stroke={accent} strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="12" cy="4.5" r="1.4" fill={accent} />
        </svg>
      );
    case 'angles':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 18.5H20M4 18.5L16.5 6" stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10.8 18.5A6.8 6.8 0 0 0 8.8 13.7" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="4" cy="18.5" r="1.5" fill={accent} />
        </svg>
      );
    case 'nback':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3.5" y="6.5" width="8.5" height="11" rx="2" stroke={accent} strokeWidth="1.8" strokeOpacity="0.55" />
          <rect x="12" y="4.5" width="8.5" height="11" rx="2" fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="1.9" />
          <path d="M9.5 18.5C11.5 20 14.5 20 16.5 18.5" stroke={accent} strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'raindrops':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3.5C12 3.5 6.5 10.2 6.5 14.5A5.5 5.5 0 0 0 17.5 14.5C17.5 10.2 12 3.5 12 3.5Z"
            fill={accent}
            fillOpacity="0.18"
            stroke={accent}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M10 15.5A2.3 2.3 0 0 0 12.2 17.5" stroke={accent} strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'calcudoku':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3.5" y="3.5" width="17" height="17" rx="2.8" stroke={accent} strokeWidth="2" />
          <path d="M12 3.5V12H20.5" stroke={accent} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M3.5 12H12V20.5" stroke={accent} strokeWidth="1.3" strokeOpacity="0.55" />
          <circle cx="7.7" cy="7.7" r="1.4" fill={accent} />
        </svg>
      );
    case 'adaptive':
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3L14.6 8.6L20.5 9.3L16.1 13.4L17.2 19.2L12 16.3L6.8 19.2L7.9 13.4L3.5 9.3L9.4 8.6L12 3Z"
            stroke={accent}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
