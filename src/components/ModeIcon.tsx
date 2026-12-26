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
