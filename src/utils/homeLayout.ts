import type { HubCategoryId, ModeId, SessionModeId } from '../engine/types';

export type ArtworkFamily =
  | 'arithmetic'
  | 'eye'
  | 'wave'
  | 'operators'
  | 'gauge'
  | 'parabola'
  | 'fraction'
  | 'binary'
  | 'primeTree'
  | 'schulteGrid'
  | 'flashBolt'
  | 'blocks24'
  | 'sumpleteGrid'
  | 'mathlerTiles'
  | 'scale'
  | 'angleGeo'
  | 'memoryRings'
  | 'raindrops'
  | 'calcudokuGrid'
  | 'adaptiveStar';

export interface ModeArtworkMeta {
  family: ArtworkFamily;
  displayTitle: string;
  accentHex: string;
  tintRgba: string;
  edgeGlowRgba: string;
  tiltDeg: number;
  bannerSafeRightPx: number;
  tileSafeRightPx: number;
}

export type HybridRow =
  | { kind: 'banner'; mode: ModeId }
  | { kind: 'pair'; modes: readonly [ModeId, ModeId] };

export const FEATURED_BANNER_MODES: ReadonlySet<ModeId> = new Set<ModeId>([
  'game24',
  'calcudoku',
  'raindrops',
]);

const TAB_BANNER_PREFS: Readonly<Record<HubCategoryId, readonly ModeId[]>> = {
  all: ['game24', 'calcudoku', 'raindrops'],
  reflex: ['raindrops'],
  visual: [],
  logic: ['game24', 'calcudoku'],
  hsg: ['prime'],
  memory: ['schulte'],
};

// Preferred interleaving cadence for the "all" tab (3 banners + 8 balanced pairs = 19 modes)
const ALL_TAB_CADENCE: readonly HybridRow[] = [
  { kind: 'banner', mode: 'game24' },
  { kind: 'pair', modes: ['arithmetic', 'compare'] },
  { kind: 'pair', modes: ['sequence', 'operators'] },
  { kind: 'banner', mode: 'calcudoku' },
  { kind: 'pair', modes: ['estimation', 'algebra'] },
  { kind: 'pair', modes: ['fractions', 'numtheory'] },
  { kind: 'banner', mode: 'raindrops' },
  { kind: 'pair', modes: ['prime', 'flash'] },
  { kind: 'pair', modes: ['sumplete', 'mathler'] },
  { kind: 'pair', modes: ['balance', 'angles'] },
  { kind: 'pair', modes: ['schulte', 'nback'] },
];

export const MODE_ARTWORK_META_MAP: ReadonlyMap<SessionModeId, ModeArtworkMeta> = new Map<
  SessionModeId,
  ModeArtworkMeta
>([
  [
    'adaptive',
    {
      family: 'adaptiveStar',
      displayTitle: 'LUYỆN THÍCH ỨNG',
      accentHex: '#2DD4BF',
      tintRgba: 'rgba(45, 212, 191, 0.28)',
      edgeGlowRgba: 'rgba(34, 211, 238, 0.24)',
      tiltDeg: -10,
      bannerSafeRightPx: 112,
      tileSafeRightPx: 44,
    },
  ],
  [
    'arithmetic',
    {
      family: 'arithmetic',
      displayTitle: 'TÍNH NHẨM',
      accentHex: '#22D3EE',
      tintRgba: 'rgba(34, 211, 238, 0.22)',
      edgeGlowRgba: 'rgba(34, 211, 238, 0.16)',
      tiltDeg: -12,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'compare',
    {
      family: 'eye',
      displayTitle: 'SO SÁNH MẮT',
      accentHex: '#FBBF24',
      tintRgba: 'rgba(251, 191, 36, 0.22)',
      edgeGlowRgba: 'rgba(251, 191, 36, 0.16)',
      tiltDeg: -8,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'sequence',
    {
      family: 'wave',
      displayTitle: 'QUY LUẬT DÃY',
      accentHex: '#A78BFA',
      tintRgba: 'rgba(167, 139, 250, 0.24)',
      edgeGlowRgba: 'rgba(167, 139, 250, 0.18)',
      tiltDeg: -10,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'operators',
    {
      family: 'operators',
      displayTitle: 'ĐIỀN DẤU',
      accentHex: '#34D399',
      tintRgba: 'rgba(52, 211, 153, 0.22)',
      edgeGlowRgba: 'rgba(52, 211, 153, 0.16)',
      tiltDeg: 10,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'estimation',
    {
      family: 'gauge',
      displayTitle: 'ƯỚC LƯỢNG',
      accentHex: '#FB7185',
      tintRgba: 'rgba(251, 113, 133, 0.22)',
      edgeGlowRgba: 'rgba(251, 113, 133, 0.16)',
      tiltDeg: 8,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'algebra',
    {
      family: 'parabola',
      displayTitle: 'ĐẠI SỐ & VI-ÉT',
      accentHex: '#60A5FA',
      tintRgba: 'rgba(96, 165, 250, 0.24)',
      edgeGlowRgba: 'rgba(96, 165, 250, 0.18)',
      tiltDeg: -9,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'fractions',
    {
      family: 'fraction',
      displayTitle: 'PHÂN SỐ & %',
      accentHex: '#F472B6',
      tintRgba: 'rgba(244, 114, 182, 0.22)',
      edgeGlowRgba: 'rgba(244, 114, 182, 0.16)',
      tiltDeg: -12,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'numtheory',
    {
      family: 'binary',
      displayTitle: 'SỐ HỌC & CƠ SỐ',
      accentHex: '#818CF8',
      tintRgba: 'rgba(129, 140, 248, 0.24)',
      edgeGlowRgba: 'rgba(129, 140, 248, 0.18)',
      tiltDeg: 9,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'prime',
    {
      family: 'primeTree',
      displayTitle: 'CHẺ NGUYÊN TỐ',
      accentHex: '#FB923C',
      tintRgba: 'rgba(251, 146, 60, 0.24)',
      edgeGlowRgba: 'rgba(251, 146, 60, 0.18)',
      tiltDeg: -11,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'schulte',
    {
      family: 'schulteGrid',
      displayTitle: 'BẢNG SCHULTE',
      accentHex: '#4ADE80',
      tintRgba: 'rgba(74, 222, 128, 0.22)',
      edgeGlowRgba: 'rgba(74, 222, 128, 0.16)',
      tiltDeg: -12,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'flash',
    {
      family: 'flashBolt',
      displayTitle: 'FLASH ANZAN',
      accentHex: '#38BDF8',
      tintRgba: 'rgba(56, 189, 248, 0.24)',
      edgeGlowRgba: 'rgba(56, 189, 248, 0.18)',
      tiltDeg: 8,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'game24',
    {
      family: 'blocks24',
      displayTitle: 'GAME 24',
      accentHex: '#F472B6',
      tintRgba: 'rgba(244, 114, 182, 0.28)',
      edgeGlowRgba: 'rgba(244, 114, 182, 0.22)',
      tiltDeg: -13,
      bannerSafeRightPx: 112,
      tileSafeRightPx: 42,
    },
  ],
  [
    'sumplete',
    {
      family: 'sumpleteGrid',
      displayTitle: 'SUMPLETE',
      accentHex: '#14B8A6',
      tintRgba: 'rgba(20, 184, 166, 0.24)',
      edgeGlowRgba: 'rgba(20, 184, 166, 0.18)',
      tiltDeg: -11,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'mathler',
    {
      family: 'mathlerTiles',
      displayTitle: 'MATHLER',
      accentHex: '#F97316',
      tintRgba: 'rgba(249, 115, 22, 0.24)',
      edgeGlowRgba: 'rgba(249, 115, 22, 0.18)',
      tiltDeg: 10,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'balance',
    {
      family: 'scale',
      displayTitle: 'CÂN THĂNG BẰNG',
      accentHex: '#38BDF8',
      tintRgba: 'rgba(56, 189, 248, 0.22)',
      edgeGlowRgba: 'rgba(56, 189, 248, 0.16)',
      tiltDeg: -7,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'angles',
    {
      family: 'angleGeo',
      displayTitle: 'SĂN GÓC SVG',
      accentHex: '#0EA5E9',
      tintRgba: 'rgba(14, 165, 233, 0.24)',
      edgeGlowRgba: 'rgba(14, 165, 233, 0.18)',
      tiltDeg: 10,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'nback',
    {
      family: 'memoryRings',
      displayTitle: 'N-BACK TOÁN',
      accentHex: '#C084FC',
      tintRgba: 'rgba(192, 132, 252, 0.24)',
      edgeGlowRgba: 'rgba(192, 132, 252, 0.18)',
      tiltDeg: -10,
      bannerSafeRightPx: 108,
      tileSafeRightPx: 42,
    },
  ],
  [
    'raindrops',
    {
      family: 'raindrops',
      displayTitle: 'MƯA SỐ',
      accentHex: '#EF4444',
      tintRgba: 'rgba(239, 68, 68, 0.26)',
      edgeGlowRgba: 'rgba(239, 68, 68, 0.2)',
      tiltDeg: -11,
      bannerSafeRightPx: 112,
      tileSafeRightPx: 42,
    },
  ],
  [
    'calcudoku',
    {
      family: 'calcudokuGrid',
      displayTitle: 'CALCUDOKU',
      accentHex: '#10B981',
      tintRgba: 'rgba(16, 185, 129, 0.27)',
      edgeGlowRgba: 'rgba(16, 185, 129, 0.2)',
      tiltDeg: -13,
      bannerSafeRightPx: 112,
      tileSafeRightPx: 42,
    },
  ],
]);

export function getModeArtworkMeta(mode: SessionModeId): ModeArtworkMeta {
  return MODE_ARTWORK_META_MAP.get(mode)!;
}

export function getCardLayout(mode: ModeId, activeTab: HubCategoryId = 'all'): 'banner' | 'tile' {
  const preferred = TAB_BANNER_PREFS[activeTab];
  if (preferred.includes(mode)) return 'banner';
  return FEATURED_BANNER_MODES.has(mode) ? 'banner' : 'tile';
}

export function buildHybridRows(
  modes: readonly ModeId[],
  activeTab: HubCategoryId
): HybridRow[] {
  if (modes.length === 0) return [];

  // Exact curated rhythm for the default "all" hub view
  if (activeTab === 'all') {
    const modeSet = new Set<ModeId>(modes);
    const curated: HybridRow[] = [];
    const used = new Set<ModeId>();

    for (const row of ALL_TAB_CADENCE) {
      if (row.kind === 'banner') {
        if (modeSet.has(row.mode) && !used.has(row.mode)) {
          curated.push(row);
          used.add(row.mode);
        }
      } else {
        const a = row.modes[0];
        const b = row.modes[1];
        if (modeSet.has(a) && modeSet.has(b) && !used.has(a) && !used.has(b)) {
          curated.push(row);
          used.add(a);
          used.add(b);
        }
      }
    }

    const leftovers = modes.filter((m) => !used.has(m));
    if (leftovers.length === 0) return curated;
    return [...curated, ...packIntoBalancedRows(leftovers, TAB_BANNER_PREFS.all)];
  }

  return packIntoBalancedRows(modes, TAB_BANNER_PREFS[activeTab]);
}

function packIntoBalancedRows(
  modes: readonly ModeId[],
  preferredBanners: readonly ModeId[]
): HybridRow[] {
  const bannerSet = new Set<ModeId>(preferredBanners);
  const banners: ModeId[] = [];
  const tiles: ModeId[] = [];

  for (const m of modes) {
    if (bannerSet.has(m)) banners.push(m);
    else tiles.push(m);
  }

  // Promote first tile if needed so no 2-column row ever has an orphan half-row
  if (tiles.length % 2 === 1) {
    const promoted = tiles.shift();
    if (promoted) banners.push(promoted);
  }

  const rows: HybridRow[] = [];
  for (const b of banners) {
    rows.push({ kind: 'banner', mode: b });
  }
  for (let i = 0; i < tiles.length; i += 2) {
    rows.push({ kind: 'pair', modes: [tiles[i], tiles[i + 1]] });
  }
  return rows;
}
