export type PlayerId = 'p1' | 'p2' | 'p3' | 'p4';
export type TeamId = 't1' | 't2';
export type ArenaLayoutId = '2p-a' | '3p-b' | '4p-b' | '4p-c' | 'pass-and-play';
export type PlayerCountMode = 2 | 3 | 4 | 'pass-and-play';
export type ArenaScoringProfile = 'mcq' | 'compare3' | 'mod' | 'custom';

export const PLAYER_IDS: readonly PlayerId[] = ['p1', 'p2', 'p3', 'p4'];

export interface PlayerToken {
  readonly id: PlayerId;
  readonly label: string;
  readonly defaultName: string;
  readonly bgHex: string;
  readonly textHex: string;
  readonly shape: 'circle' | 'square' | 'triangle' | 'diamond';
  readonly symbol: '●' | '■' | '▲' | '◆';
}

/**
 * Dual-encoded Okabe–Ito palette (distinct hue + geometric shape + >= 4.5:1 WCAG contrast).
 */
export const OKABE_ITO_PLAYERS: Readonly<Record<PlayerId, PlayerToken>> = {
  p1: {
    id: 'p1',
    label: 'P1',
    defaultName: 'Phe Vàng',
    bgHex: '#E69F00',
    textHex: '#000000',
    shape: 'circle',
    symbol: '●',
  },
  p2: {
    id: 'p2',
    label: 'P2',
    defaultName: 'Phe Xanh',
    bgHex: '#0072B2',
    textHex: '#FFFFFF',
    shape: 'square',
    symbol: '■',
  },
  p3: {
    id: 'p3',
    label: 'P3',
    defaultName: 'Phe Ngọc',
    bgHex: '#009E73',
    textHex: '#000000',
    shape: 'triangle',
    symbol: '▲',
  },
  p4: {
    id: 'p4',
    label: 'P4',
    defaultName: 'Phe Cam',
    bgHex: '#D55E00',
    textHex: '#000000',
    shape: 'diamond',
    symbol: '◆',
  },
};

export interface ArenaScoringRule {
  readonly correct: number;
  readonly wrong: number;
  readonly timeout: number;
}

export const ARENA_SCORING_RULES: Readonly<Record<Exclude<ArenaScoringProfile, 'custom'>, ArenaScoringRule>> = {
  mcq: { correct: 10, wrong: -5, timeout: -5 },
  compare3: { correct: 10, wrong: -6, timeout: -6 },
  mod: { correct: 10, wrong: -5, timeout: -5 },
};

export type ArenaHandicapId =
  | 'headStart600ms'
  | 'extraAnswerTime1500ms'
  | 'halveWrongPenalty'
  | 'bonusCorrect2'
  | 'forgiveEarlyTap';

export type ArenaHandicaps = Readonly<Record<ArenaHandicapId, boolean>>;

export const DEFAULT_ARENA_HANDICAPS: ArenaHandicaps = {
  headStart600ms: false,
  extraAnswerTime1500ms: false,
  halveWrongPenalty: false,
  bonusCorrect2: false,
  forgiveEarlyTap: false,
};

export interface HandicapDefinition {
  readonly id: ArenaHandicapId;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
}

/**
 * 5 explicit, transparent handicap switches (zero hidden dynamic rubber-banding).
 */
export const HANDICAP_DEFINITIONS: readonly HandicapDefinition[] = [
  {
    id: 'headStart600ms',
    label: 'Xuất phát sớm +0.6s',
    shortLabel: '+0.6s mở',
    description: 'Người nhận chấp bấm ngay khi mở đề; người khác chờ 600 ms.',
  },
  {
    id: 'extraAnswerTime1500ms',
    label: 'Thêm +1.5s trả lời',
    shortLabel: '+1.5s TL',
    description: 'Kéo dài thời gian trả lời sau khi giành quyền bấm.',
  },
  {
    id: 'halveWrongPenalty',
    label: 'Giảm 50% điểm phạt',
    shortLabel: '½ phạt',
    description: 'Sai/hết giờ chỉ trừ nửa điểm (VD: -5 → -2, -6 → -3).',
  },
  {
    id: 'bonusCorrect2',
    label: 'Thưởng +2 điểm/câu đúng',
    shortLabel: '+2 điểm',
    description: 'Cộng minh bạch +2 điểm khi trả lời đúng.',
  },
  {
    id: 'forgiveEarlyTap',
    label: 'Bỏ qua khóa chạm sớm',
    shortLabel: 'Miễn khóa',
    description: 'Chạm sớm trước khi mở đề không bị phạt Resetting Lockout.',
  },
];

export const DEAD_ZONE_MM_2PA = 14;
export const DEAD_ZONE_DP_2PA = 88;
export const GAP_MM_STANDARD = 10;
export const PROMPT_CENTER_MM_3PB = 36;
export const PROMPT_PAD_MM = 6;
export const ARENA_DEVICE_TIP = 'Đặt phẳng máy · tắt chụp màn hình 3 ngón';

export interface ArenaLayoutSpec {
  readonly id: ArenaLayoutId;
  readonly label: string;
  readonly shortLabel: string;
  readonly playerCount: 2 | 3 | 4;
  readonly players: readonly PlayerId[];
  readonly description: string;
  readonly deadZoneMm: number;
  readonly padMm: number;
  readonly centerPromptMm?: number;
  readonly duplicatedPrompt: boolean;
  readonly underline69: boolean;
  readonly forbidSharedCompareSymbols: boolean;
}

export const ARENA_LAYOUT_SPECS: Readonly<Record<ArenaLayoutId, ArenaLayoutSpec>> = {
  '2p-a': {
    id: '2p-a',
    label: '2P-A · Đối đầu 180°',
    shortLabel: '2P-A',
    playerCount: 2,
    players: ['p1', 'p2'],
    description: 'Xoay 180° nhân bản đề, vùng chết 14 mm (~88 dp), gạch chân 6̲/9̲.',
    deadZoneMm: DEAD_ZONE_MM_2PA,
    padMm: PROMPT_PAD_MM,
    duplicatedPrompt: true,
    underline69: true,
    forbidSharedCompareSymbols: true,
  },
  '3p-b': {
    id: '3p-b',
    label: '3P-B · Chữ T cân bằng',
    shortLabel: '3P-B',
    playerCount: 3,
    players: ['p1', 'p2', 'p3'],
    description: '2 trên xoay 180° cách khe 10 mm, 1 dưới 0°, đề tâm 36 mm + đệm 6 mm.',
    deadZoneMm: GAP_MM_STANDARD,
    padMm: PROMPT_PAD_MM,
    centerPromptMm: PROMPT_CENTER_MM_3PB,
    duplicatedPrompt: false,
    underline69: true,
    forbidSharedCompareSymbols: true,
  },
  '4p-b': {
    id: '4p-b',
    label: '4P-B · 4 góc Buzzer',
    shortLabel: '4P-B',
    playerCount: 4,
    players: ['p1', 'p2', 'p3', 'p4'],
    description: '4 cung 1/4 tròn ở góc (khe 10 mm), tối ưu game 1 nút buzzer.',
    deadZoneMm: GAP_MM_STANDARD,
    padMm: PROMPT_PAD_MM,
    duplicatedPrompt: false,
    underline69: true,
    forbidSharedCompareSymbols: true,
  },
  '4p-c': {
    id: '4p-c',
    label: '4P-C · Trực giao 2×2',
    shortLabel: '4P-C',
    playerCount: 4,
    players: ['p1', 'p2', 'p3', 'p4'],
    description: '2 trên – 2 dưới (khe dọc 10 mm + đệm ngang 6 mm), cho game 2–4 lựa chọn.',
    deadZoneMm: GAP_MM_STANDARD,
    padMm: PROMPT_PAD_MM,
    duplicatedPrompt: true,
    underline69: true,
    forbidSharedCompareSymbols: true,
  },
  'pass-and-play': {
    id: 'pass-and-play',
    label: '2 Đội · Truyền máy 0°',
    shortLabel: '2 Đội',
    playerCount: 2,
    players: ['p1', 'p2'],
    description: 'Toàn màn dọc 0°, màn che tap-to-reveal mỗi khi giao máy.',
    deadZoneMm: 0,
    padMm: PROMPT_PAD_MM,
    duplicatedPrompt: false,
    underline69: false,
    forbidSharedCompareSymbols: false,
  },
};

export function getDefaultLayoutForCount(mode: PlayerCountMode): ArenaLayoutId {
  if (mode === 2) return '2p-a';
  if (mode === 3) return '3p-b';
  if (mode === 4) return '4p-b';
  return 'pass-and-play';
}

export function getLayoutsForCount(mode: PlayerCountMode): readonly ArenaLayoutId[] {
  if (mode === 2) return ['2p-a'];
  if (mode === 3) return ['3p-b'];
  if (mode === 4) return ['4p-b', '4p-c'];
  return ['pass-and-play'];
}

export function getActivePlayersForLayout(layoutId: ArenaLayoutId): readonly PlayerId[] {
  return ARENA_LAYOUT_SPECS[layoutId].players;
}

export function getActiveHandicapLabels(handicaps: ArenaHandicaps): readonly string[] {
  const labels: string[] = [];
  for (const def of HANDICAP_DEFINITIONS) {
    if (handicaps[def.id]) labels.push(def.shortLabel);
  }
  return labels;
}

export interface DisambiguatedSegment {
  readonly text: string;
  readonly underline: boolean;
}

/**
 * Splits text so digits '6' and '9' can be rendered with crisp CSS underline (6̲ / 9̲)
 * on rotated 180° zones without relying on inconsistent combining diacritics on Android.
 */
export function splitDisambiguatedDigits(text: string): DisambiguatedSegment[] {
  const segments: DisambiguatedSegment[] = [];
  let buffer = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '6' || ch === '9') {
      if (buffer.length > 0) {
        segments.push({ text: buffer, underline: false });
        buffer = '';
      }
      segments.push({ text: ch, underline: true });
    } else {
      buffer += ch;
    }
  }
  if (buffer.length > 0) {
    segments.push({ text: buffer, underline: false });
  }
  return segments;
}

function parseHexToRgb(hex: string): [number, number, number] {
  const normalized = hex.replace('#', '').trim();
  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map((c) => c + c)
          .join('')
      : normalized;
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function channelLuminance(channel: number): number {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexToRgb(hex);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

/**
 * Computes WCAG 2.1 contrast ratio between two hex colors (range 1..21).
 */
export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}
