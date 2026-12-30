import type { CardRarity, CodexDomainId } from './economyTypes';

/**
 * Adaptive Generative Music Engine (kiểu Endel) cho hệ sinh thái v10a.
 * - 0 MB tài nguyên MP3/WAV, 0 thư viện ngoài.
 * - Dùng chung singleton AudioContext truyền vào qua EngineDeps.
 * - Không tạo context âm thanh mới bên trong module này.
 */

export const MASTER_MUSIC_GAIN = 0.16; // -15.9 dBFS trước khâu tanh(1.5x) -> THD < 1%
export const SATURATOR_DRIVE = 1.5;
export const ROOT_FREQ_D2 = 73.42;
export const LFO_DRIFT_HZ = 0.28;
export const GACHA_OPEN_LPF_HZ = 5200;
export const GACHA_BASE_Q = 0.7;
export const GACHA_OPEN_Q = 1.8;
export const GACHA_DUCK_GAIN = Math.pow(10, -3.5 / 20); // -3.5 dB
export const EXP_RAMP_FLOOR = 0.0001;

/**
 * Hài pha sin cho Virtual Bass PeriodicWave (crest factor ~2.05, disableNormalization: true).
 */
export const VIRTUAL_BASS_IMAG: readonly number[] = [0, 0.60, 0.50, 0.35, 0.18] as const;

/**
 * Hài pha sin mềm cho Warm Analog Pad PeriodicWave (suy giảm hài mượt như string/organ ấm).
 */
export const WARM_PAD_IMAG: readonly number[] = [0, 0.62, 0.21, 0.10, 0.045, 0.018, 0.007] as const;

/** Hợp âm neo trung tính Dsus2 (D3, E3, A3) khi đổi tab/lĩnh vực. */
export const DSUS2_FREQS: readonly number[] = [146.83, 164.81, 220.0] as const;

/**
 * Chuỗi mastering dành riêng cho loa mono điện thoại & tai nghe:
 * - HPF 138 Hz cắt sub-bass gây rè/tốn headroom
 * - Warmth +2.6 dB @360 Hz bù độ dày mượt cho pad/Rhodes/bass
 * - Presence +1.4 dB @1250 Hz giúp giai điệu rõ ràng mà không gắt mũi
 * - Anti-buzz -4.2 dB @2950 Hz khử chói kim loại vùng 2.5–4 kHz trên loa nhỏ & tai nghe
 * - Makeup gain + DynamicsCompressor limiter giữ dynamic tự nhiên, không clip/vỡ tiếng
 */
export const PHONE_MASTERING_CONFIG = {
  highpassHz: 138,
  highpassQ: 0.65,
  warmthHz: 360,
  warmthGainDb: 2.6,
  warmthQ: 0.85,
  presenceHz: 1250,
  presenceGainDb: 1.4,
  presenceQ: 0.9,
  antiBuzzHz: 2950,
  antiBuzzGainDb: -4.2,
  antiBuzzQ: 1.25,
  makeupGain: 2.35,
  compressorThresholdDb: -10,
  compressorKneeDb: 16,
  compressorRatio: 4.5,
  compressorAttackSec: 0.012,
  compressorReleaseSec: 0.18,
  delayFeedback: 0.28,
  delayLowpassHz: 1450,
  delayWetGain: 0.20,
} as const;

/**
 * Tham số tổng hợp chất liệu âm sắc v10.2a (ấm, hữu cơ, giàu chiều sâu kiểu Endel / Monument Valley).
 */
export const TIMBRE_CONFIG = {
  padDetuneCents: 7.5,
  padEcoDetuneCents: 3.5,
  padAttackRatio: 0.28,
  padMaxAttackSec: 0.45,
  padOverlapSec: 0.36,
  padFilterStartMul: 0.62,
  padFilterPeakMul: 1.32,
  padFilterEndMul: 0.58,
  padPanSpread: 0.34,
  rhodesModIndex: 0.26,
  rhodesMod2Index: 0.06,
  rhodesModAttackSec: 0.028,
  rhodesStrumSec: 0.018,
  rhodesBodyCutoffHz: 2150,
  rhodesEndCutoffHz: 860,
  pluckAttackSec: 0.016,
  pluckModRatio: 2,
  pluckModIndex: 0.32,
  pluckCutoffStartHz: 2550,
  pluckCutoffEndHz: 1050,
  pluckPanSpread: 0.32,
  bassAttackSec: 0.030,
  bassCutoffHz: 460,
  bassOctaveHarmonic: 0.36,
  bassThirdHarmonic: 0.11,
  reverbDurationSec: 2.6,
  reverbWetGain: 0.42,
  reverbLowpassHz: 2350,
  reverbHighpassHz: 220,
  delayToReverbSend: 0.24,
  highShelfHz: 5600,
  highShelfGainDb: -2.8,
  driftDepthHz: 185,
} as const;

export interface BarChordSpec {
  bassHz: number;
  chordHz: readonly number[];
  padHz: readonly number[];
}

export const MACRO_PHASES = [
  'intro',
  'groove',
  'bloom',
  'bridge',
  'drift',
  'return',
] as const;

export type MacroPhase = (typeof MACRO_PHASES)[number];

export interface MacroPhaseState {
  phase: MacroPhase;
  phaseIndex: number;
  /** Tiến trình trong pha hiện tại [0, 1] */
  progress: number;
  /** Hệ số mật độ nốt/nhịp [0, 1] */
  density: number;
  /** Hệ số mở bộ lọc LPF [0.55, 1.15] */
  brightness: number;
}

export const MUSIC_MODES = [
  'dorian',
  'lydian',
  'mixolydian',
  'aeolian',
  'minPent',
  'majPent',
] as const;

export type MusicScaleMode = (typeof MUSIC_MODES)[number];

/** 6 bậc nửa cung tính từ tâm giọng D cho từng mode. */
export const MODE_INTERVALS: Readonly<Record<MusicScaleMode, readonly number[]>> = {
  dorian: [0, 2, 3, 5, 7, 9],
  lydian: [0, 2, 4, 6, 7, 9],
  mixolydian: [0, 2, 4, 5, 7, 10],
  aeolian: [0, 2, 3, 5, 7, 8],
  minPent: [0, 3, 5, 7, 10, 12],
  majPent: [0, 2, 4, 7, 9, 12],
};

/**
 * Ma trận Markov 6×6 (mỗi hàng tổng đúng bằng 1.0) tạo giai điệu mượt quanh tâm D.
 */
export const MARKOV_MATRICES: Readonly<
  Record<MusicScaleMode, readonly (readonly number[])[]>
> = {
  dorian: [
    [0.10, 0.25, 0.20, 0.20, 0.15, 0.10],
    [0.25, 0.10, 0.25, 0.15, 0.15, 0.10],
    [0.15, 0.25, 0.10, 0.25, 0.15, 0.10],
    [0.15, 0.15, 0.20, 0.10, 0.25, 0.15],
    [0.20, 0.10, 0.15, 0.25, 0.10, 0.20],
    [0.30, 0.15, 0.10, 0.15, 0.20, 0.10],
  ],
  lydian: [
    [0.10, 0.20, 0.25, 0.15, 0.20, 0.10],
    [0.25, 0.05, 0.25, 0.20, 0.15, 0.10],
    [0.20, 0.15, 0.10, 0.25, 0.20, 0.10],
    [0.10, 0.15, 0.20, 0.05, 0.35, 0.15],
    [0.25, 0.10, 0.15, 0.20, 0.10, 0.20],
    [0.20, 0.15, 0.15, 0.10, 0.30, 0.10],
  ],
  mixolydian: [
    [0.12, 0.20, 0.23, 0.15, 0.20, 0.10],
    [0.28, 0.08, 0.24, 0.18, 0.12, 0.10],
    [0.18, 0.20, 0.10, 0.22, 0.20, 0.10],
    [0.15, 0.15, 0.25, 0.08, 0.22, 0.15],
    [0.22, 0.10, 0.15, 0.20, 0.10, 0.23],
    [0.30, 0.10, 0.10, 0.15, 0.25, 0.10],
  ],
  aeolian: [
    [0.15, 0.20, 0.25, 0.15, 0.15, 0.10],
    [0.25, 0.08, 0.27, 0.15, 0.15, 0.10],
    [0.20, 0.20, 0.10, 0.25, 0.15, 0.10],
    [0.15, 0.15, 0.20, 0.10, 0.25, 0.15],
    [0.20, 0.10, 0.15, 0.20, 0.10, 0.25],
    [0.25, 0.10, 0.10, 0.15, 0.30, 0.10],
  ],
  minPent: [
    [0.12, 0.28, 0.20, 0.22, 0.10, 0.08],
    [0.25, 0.10, 0.25, 0.20, 0.12, 0.08],
    [0.18, 0.22, 0.10, 0.25, 0.15, 0.10],
    [0.20, 0.12, 0.20, 0.10, 0.25, 0.13],
    [0.15, 0.15, 0.15, 0.25, 0.10, 0.20],
    [0.25, 0.10, 0.15, 0.20, 0.22, 0.08],
  ],
  majPent: [
    [0.12, 0.24, 0.24, 0.20, 0.10, 0.10],
    [0.28, 0.08, 0.24, 0.20, 0.12, 0.08],
    [0.20, 0.20, 0.10, 0.25, 0.15, 0.10],
    [0.22, 0.12, 0.18, 0.10, 0.24, 0.14],
    [0.15, 0.15, 0.15, 0.25, 0.10, 0.20],
    [0.25, 0.12, 0.13, 0.20, 0.20, 0.10],
  ],
};

export type MusicSceneId = CodexDomainId | 'axiom_shop' | 'gacha';

export const MUSIC_SCENES: readonly MusicSceneId[] = [
  'arithmetic',
  'algebra',
  'geometry',
  'number_theory',
  'combinatorics',
  'analysis',
  'history',
  'axiom_shop',
  'gacha',
] as const;

export interface MusicVariant {
  id: string;
  scene: MusicSceneId;
  variantIndex: 0 | 1 | 2;
  bpm: number;
  bars: 16 | 24 | 32;
  cycleSec: number;
  mode: MusicScaleMode;
  /** MPC swing trong [0.54, 0.62] */
  swing: number;
  kickPulses: number;
  rimPulses: number;
  hatPulses: number;
  pluckPulses: number;
  baseCutoffHz: number;
  melodyDensity: number;
}

const SCENE_BASE_SPECS: Readonly<
  Record<
    MusicSceneId,
    {
      mode: MusicScaleMode;
      bpms: readonly [number, number, number];
      cycleSecs: readonly [number, number, number];
      swing: number;
      baseCutoffHz: number;
      kickPulses: readonly [number, number, number];
      rimPulses: readonly [number, number, number];
      hatPulses: readonly [number, number, number];
      pluckPulses: readonly [number, number, number];
      melodyDensity: number;
    }
  >
> = {
  arithmetic: {
    mode: 'mixolydian',
    bpms: [88, 94, 100],
    cycleSecs: [48, 60, 72],
    swing: 0.56,
    baseCutoffHz: 1800,
    kickPulses: [4, 5, 5],
    rimPulses: [2, 3, 4],
    hatPulses: [6, 7, 8],
    pluckPulses: [3, 5, 6],
    melodyDensity: 0.62,
  },
  algebra: {
    mode: 'dorian',
    bpms: [80, 86, 92],
    cycleSecs: [54, 66, 78],
    swing: 0.57,
    baseCutoffHz: 1600,
    kickPulses: [3, 4, 5],
    rimPulses: [2, 2, 3],
    hatPulses: [5, 6, 7],
    pluckPulses: [3, 4, 5],
    melodyDensity: 0.55,
  },
  geometry: {
    mode: 'lydian',
    bpms: [76, 82, 90],
    cycleSecs: [60, 72, 84],
    swing: 0.55,
    baseCutoffHz: 2100,
    kickPulses: [3, 4, 4],
    rimPulses: [2, 3, 3],
    hatPulses: [5, 6, 6],
    pluckPulses: [4, 5, 7],
    melodyDensity: 0.58,
  },
  number_theory: {
    mode: 'aeolian',
    bpms: [78, 84, 96],
    cycleSecs: [56, 68, 82],
    swing: 0.59,
    baseCutoffHz: 1450,
    kickPulses: [3, 5, 6],
    rimPulses: [2, 3, 4],
    hatPulses: [5, 7, 8],
    pluckPulses: [3, 5, 7],
    melodyDensity: 0.50,
  },
  combinatorics: {
    mode: 'minPent',
    bpms: [86, 94, 104],
    cycleSecs: [45, 58, 70],
    swing: 0.60,
    baseCutoffHz: 1950,
    kickPulses: [4, 5, 6],
    rimPulses: [3, 4, 5],
    hatPulses: [6, 8, 9],
    pluckPulses: [5, 6, 7],
    melodyDensity: 0.65,
  },
  analysis: {
    mode: 'dorian',
    bpms: [72, 78, 84],
    cycleSecs: [66, 78, 90],
    swing: 0.54,
    baseCutoffHz: 1500,
    kickPulses: [2, 3, 4],
    rimPulses: [2, 2, 3],
    hatPulses: [4, 5, 6],
    pluckPulses: [3, 4, 5],
    melodyDensity: 0.45,
  },
  history: {
    mode: 'majPent',
    bpms: [74, 80, 88],
    cycleSecs: [62, 74, 88],
    swing: 0.58,
    baseCutoffHz: 1700,
    kickPulses: [3, 3, 4],
    rimPulses: [2, 2, 3],
    hatPulses: [4, 6, 6],
    pluckPulses: [4, 4, 6],
    melodyDensity: 0.52,
  },
  axiom_shop: {
    mode: 'majPent',
    bpms: [86, 94, 100],
    cycleSecs: [50, 62, 74],
    swing: 0.58,
    baseCutoffHz: 2350,
    kickPulses: [4, 5, 5],
    rimPulses: [2, 3, 4],
    hatPulses: [6, 8, 8],
    pluckPulses: [5, 6, 7],
    melodyDensity: 0.72,
  },
  gacha: {
    mode: 'lydian',
    bpms: [96, 102, 108],
    cycleSecs: [45, 54, 66],
    swing: 0.62,
    baseCutoffHz: 2650,
    kickPulses: [4, 5, 6],
    rimPulses: [3, 4, 4],
    hatPulses: [8, 8, 10],
    pluckPulses: [6, 7, 8],
    melodyDensity: 0.80,
  },
};

/**
 * Chuỗi hợp âm 4 ô nhịp giàu màu sắc cho cả 9 phân khu, neo quanh tâm giọng D.
 * Đặc biệt axiom_shop (lounge ấm sang trọng) và gacha (lydian lấp lánh cuốn hút).
 */
export const SCENE_CHORD_PROGRESSIONS: Readonly<
  Record<MusicSceneId, readonly [BarChordSpec, BarChordSpec, BarChordSpec, BarChordSpec]>
> = {
  arithmetic: [
    { bassHz: 73.42, chordHz: [146.83, 185.0, 220.0, 293.66], padHz: [220.0, 293.66, 369.99] }, // Dadd9
    { bassHz: 98.0, chordHz: [196.0, 246.94, 293.66, 329.63], padHz: [246.94, 293.66, 392.0] }, // G6
    { bassHz: 110.0, chordHz: [164.81, 220.0, 277.18, 329.63], padHz: [220.0, 277.18, 329.63] }, // A
    { bassHz: 65.41, chordHz: [196.0, 246.94, 261.63, 329.63], padHz: [196.0, 261.63, 329.63] }, // Cmaj7
  ],
  algebra: [
    { bassHz: 73.42, chordHz: [174.61, 220.0, 261.63, 329.63], padHz: [220.0, 261.63, 349.23] }, // Dm9
    { bassHz: 98.0, chordHz: [196.0, 246.94, 293.66, 349.23], padHz: [196.0, 246.94, 349.23] }, // G7
    { bassHz: 87.31, chordHz: [174.61, 220.0, 261.63, 329.63], padHz: [220.0, 261.63, 329.63] }, // Fmaj7
    { bassHz: 110.0, chordHz: [164.81, 220.0, 261.63, 329.63], padHz: [164.81, 220.0, 329.63] }, // Am7
  ],
  geometry: [
    { bassHz: 73.42, chordHz: [185.0, 220.0, 277.18, 369.99], padHz: [220.0, 277.18, 369.99] }, // Dmaj7
    { bassHz: 82.41, chordHz: [164.81, 207.65, 246.94, 329.63], padHz: [207.65, 246.94, 329.63] }, // E/D
    { bassHz: 98.0, chordHz: [185.0, 246.94, 293.66, 369.99], padHz: [246.94, 293.66, 369.99] }, // Gmaj7
    { bassHz: 110.0, chordHz: [164.81, 220.0, 246.94, 329.63], padHz: [164.81, 246.94, 329.63] }, // Asus2
  ],
  number_theory: [
    { bassHz: 73.42, chordHz: [146.83, 174.61, 220.0, 261.63], padHz: [174.61, 220.0, 293.66] }, // Dm7
    { bassHz: 116.54, chordHz: [174.61, 220.0, 233.08, 293.66], padHz: [220.0, 233.08, 349.23] }, // Bbmaj7
    { bassHz: 98.0, chordHz: [174.61, 196.0, 233.08, 293.66], padHz: [196.0, 233.08, 293.66] }, // Gm7
    { bassHz: 110.0, chordHz: [164.81, 220.0, 261.63, 293.66], padHz: [164.81, 220.0, 293.66] }, // Am11
  ],
  combinatorics: [
    { bassHz: 73.42, chordHz: [174.61, 220.0, 261.63, 329.63], padHz: [220.0, 261.63, 349.23] }, // Dm9
    { bassHz: 65.41, chordHz: [196.0, 261.63, 293.66, 329.63], padHz: [196.0, 261.63, 329.63] }, // Cadd9
    { bassHz: 87.31, chordHz: [174.61, 220.0, 261.63, 329.63], padHz: [220.0, 261.63, 329.63] }, // Fmaj7
    { bassHz: 98.0, chordHz: [196.0, 220.0, 261.63, 293.66], padHz: [196.0, 261.63, 293.66] }, // Gsus4
  ],
  analysis: [
    { bassHz: 73.42, chordHz: [146.83, 164.81, 220.0, 261.63], padHz: [174.61, 220.0, 329.63] }, // Dm9
    { bassHz: 110.0, chordHz: [164.81, 196.0, 246.94, 293.66], padHz: [196.0, 246.94, 329.63] }, // Am9
    { bassHz: 98.0, chordHz: [174.61, 196.0, 246.94, 293.66], padHz: [196.0, 246.94, 349.23] }, // G7
    { bassHz: 87.31, chordHz: [174.61, 220.0, 246.94, 329.63], padHz: [220.0, 246.94, 329.63] }, // Fmaj7#11
  ],
  history: [
    { bassHz: 73.42, chordHz: [146.83, 185.0, 220.0, 329.63], padHz: [220.0, 293.66, 369.99] }, // Dadd9
    { bassHz: 123.47, chordHz: [146.83, 185.0, 220.0, 293.66], padHz: [185.0, 220.0, 293.66] }, // Bm7
    { bassHz: 98.0, chordHz: [185.0, 196.0, 246.94, 293.66], padHz: [196.0, 246.94, 369.99] }, // Gmaj7
    { bassHz: 110.0, chordHz: [164.81, 220.0, 246.94, 277.18], padHz: [220.0, 246.94, 329.63] }, // Aadd9
  ],
  axiom_shop: [
    { bassHz: 73.42, chordHz: [185.0, 220.0, 277.18, 329.63], padHz: [220.0, 277.18, 369.99] }, // Dmaj9
    { bassHz: 98.0, chordHz: [185.0, 196.0, 246.94, 293.66], padHz: [196.0, 246.94, 369.99] }, // Gmaj7
    { bassHz: 123.47, chordHz: [146.83, 185.0, 220.0, 293.66], padHz: [220.0, 246.94, 369.99] }, // Bm7
    { bassHz: 110.0, chordHz: [164.81, 185.0, 246.94, 277.18], padHz: [185.0, 246.94, 329.63] }, // A6add9
  ],
  gacha: [
    { bassHz: 73.42, chordHz: [185.0, 220.0, 277.18, 369.99], padHz: [220.0, 277.18, 369.99] }, // Dmaj7
    { bassHz: 82.41, chordHz: [164.81, 207.65, 246.94, 369.99], padHz: [207.65, 246.94, 369.99] }, // Eadd9/D
    { bassHz: 92.5, chordHz: [185.0, 220.0, 246.94, 329.63], padHz: [220.0, 277.18, 329.63] }, // F#m9
    { bassHz: 98.0, chordHz: [185.0, 246.94, 277.18, 369.99], padHz: [246.94, 277.18, 369.99] }, // Gmaj7#11
  ],
};

/** Lấy hợp âm 4 ô nhịp theo phân khu hiện tại. */
export function getSceneBarChord(scene: MusicSceneId, barIndex: number): BarChordSpec {
  const prog = SCENE_CHORD_PROGRESSIONS[scene];
  const idx = ((Math.floor(barIndex) % prog.length) + prog.length) % prog.length;
  return prog[idx];
}

const BAR_CHOICES: readonly (16 | 24 | 32)[] = [16, 24, 32];

export const MUSIC_VARIANTS: readonly MusicVariant[] = MUSIC_SCENES.flatMap((scene) => {
  const spec = SCENE_BASE_SPECS[scene];
  return ([0, 1, 2] as const).map((variantIndex) => ({
    id: `${scene}_v${variantIndex + 1}`,
    scene,
    variantIndex,
    bpm: spec.bpms[variantIndex],
    bars: BAR_CHOICES[variantIndex],
    cycleSec: spec.cycleSecs[variantIndex],
    mode: spec.mode,
    swing: spec.swing,
    kickPulses: spec.kickPulses[variantIndex],
    rimPulses: spec.rimPulses[variantIndex],
    hatPulses: spec.hatPulses[variantIndex],
    pluckPulses: spec.pluckPulses[variantIndex],
    baseCutoffHz: spec.baseCutoffHz,
    melodyDensity: spec.melodyDensity,
  }));
});

/**
 * Sinh mẫu nhịp Euclid khóa phách 1: `((sRot * k) % n) < k`.
 */
export function generateEuclideanPattern(
  steps: number,
  pulses: number,
  rotation = 0
): boolean[] {
  const n = Math.floor(steps);
  if (n <= 0) return [];
  const k = Math.max(0, Math.min(n, Math.floor(pulses)));
  if (k === 0) return Array.from({ length: n }, () => false);
  if (k === n) return Array.from({ length: n }, () => true);

  const pattern: boolean[] = new Array(n);
  for (let step = 0; step < n; step++) {
    const sRot = (((step - rotation) % n) + n) % n;
    pattern[step] = (sRot * k) % n < k;
  }
  return pattern;
}

/**
 * Chuyển trạng thái Markov tiếp theo theo phân bố hàng của mode.
 */
export function nextMarkovState(
  mode: MusicScaleMode,
  currentState: number,
  rng: () => number
): number {
  const safeState = ((Math.floor(currentState) % 6) + 6) % 6;
  const row = MARKOV_MATRICES[mode][safeState];
  const r = Math.max(0, Math.min(0.999999999, rng()));
  let acc = 0;
  for (let i = 0; i < row.length; i++) {
    acc += row[i];
    if (r < acc) return i;
  }
  return row.length - 1;
}

/**
 * Tính tần số (Hz) từ bậc Markov trên tâm giọng D.
 */
export function modeDegreeToFreq(
  mode: MusicScaleMode,
  state: number,
  octaveOffset = 2
): number {
  const safeState = ((Math.floor(state) % 6) + 6) % 6;
  const semitones = MODE_INTERVALS[mode][safeState] + octaveOffset * 12;
  return ROOT_FREQ_D2 * Math.pow(2, semitones / 12);
}

/**
 * Độ lệch thời gian MPC swing (54–62%) cho các bước 16th lẻ.
 */
export function computeSwingOffsetSec(
  stepDuration16th: number,
  stepIndex: number,
  swingRatio: number
): number {
  if (stepIndex % 2 === 0) return 0;
  const clamped = Math.max(0.54, Math.min(0.62, swingRatio));
  return (clamped - 0.5) * 2 * stepDuration16th;
}

const PHASE_DENSITY: readonly number[] = [0.66, 0.86, 1.0, 0.76, 0.56, 0.72];
const PHASE_BRIGHTNESS: readonly number[] = [0.85, 1.0, 1.15, 0.92, 0.75, 0.90];

export function computeMacroPhase(elapsedSec: number, cycleSec: number): MacroPhaseState {
  const safeCycle = Math.max(45, Math.min(90, cycleSec));
  const wrapped = ((elapsedSec % safeCycle) + safeCycle) % safeCycle;
  const phaseLen = safeCycle / MACRO_PHASES.length;
  const rawIdx = Math.floor(wrapped / phaseLen);
  const phaseIndex = Math.max(0, Math.min(MACRO_PHASES.length - 1, rawIdx));
  const progress = Math.max(0, Math.min(1, (wrapped - phaseIndex * phaseLen) / phaseLen));
  return {
    phase: MACRO_PHASES[phaseIndex],
    phaseIndex,
    progress,
    density: PHASE_DENSITY[phaseIndex],
    brightness: PHASE_BRIGHTNESS[phaseIndex],
  };
}

/**
 * Giữ giá trị AudioParam an toàn trên cả Firefox Android (fallback khi thiếu cancelAndHoldAtTime).
 */
export function holdParamSafe(param: AudioParam, now: number): void {
  const maybeHold = (param as AudioParam & { cancelAndHoldAtTime?: (t: number) => void })
    .cancelAndHoldAtTime;
  if (typeof maybeHold === 'function') {
    maybeHold.call(param, now);
    return;
  }
  param.cancelScheduledValues(now);
  param.setValueAtTime(Math.max(EXP_RAMP_FLOOR, param.value), now);
}

function safeExpTarget(value: number): number {
  return Math.max(EXP_RAMP_FLOOR, value);
}

function buildSaturatorCurve(drive: number, samples = 1024): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(drive * x);
  }
  return curve;
}

function localNoiseRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PreSynthBuffers {
  kick: AudioBuffer;
  rim: AudioBuffer;
  hat: AudioBuffer;
  vinyl: AudioBuffer | null;
}

/**
 * Sinh xung vang stereo ấm hữu cơ (Warm Hall / Sanctuary IR) thuần toán học:
 * - 0 byte MP3/WAV, L/R khử tương quan cân bằng năng lượng -> rộng trên tai nghe, an toàn mono.
 * - Phản xạ sớm (14–78 ms) + đuôi khuếch tán suy giảm hàm mũ kép, bộ lọc damping tối dần theo thời gian.
 * - Fade-in cosine mượt (22 ms) + DC blocker tránh ù dải trầm và tránh gắt đầu nốt.
 */
export function buildWarmHallImpulse(
  ctx: AudioContext,
  durationSec: number = TIMBRE_CONFIG.reverbDurationSec
): AudioBuffer {
  const sr = ctx.sampleRate;
  const safeDur = Math.max(0.8, Math.min(4.0, durationSec));
  const length = Math.max(2, Math.floor(sr * safeDur));
  const buffer = ctx.createBuffer(2, length, sr);

  const earlyTaps: ReadonlyArray<{ ms: number; ampL: number; ampR: number }> = [
    { ms: 14, ampL: 0.48, ampR: 0.30 },
    { ms: 23, ampL: 0.28, ampR: 0.45 },
    { ms: 34, ampL: 0.36, ampR: 0.26 },
    { ms: 47, ampL: 0.22, ampR: 0.34 },
    { ms: 59, ampL: 0.25, ampR: 0.19 },
    { ms: 71, ampL: 0.16, ampR: 0.23 },
    { ms: 84, ampL: 0.14, ampR: 0.14 },
  ];

  const fadeInSamples = Math.max(1, Math.floor(sr * 0.022));
  const fadeOutSamples = Math.max(1, Math.floor(sr * 0.085));
  let maxAbs = 0;

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    const rng = localNoiseRng(ch === 0 ? 9101 : 9107);

    // Pink/velvet filtered diffuse noise + progressive air absorption damping
    let p0 = 0;
    let p1 = 0;
    let damp = 0;
    let prevIn = 0;
    let prevDc = 0;

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const frac = i / length;
      const white = rng() * 2 - 1;

      // 2-pole warm pinking filter removes metallic fizz
      p0 = p0 * 0.78 + white * 0.22;
      p1 = p1 * 0.62 + p0 * 0.38;

      // Progressive air damping: warm early reflections -> darker velvet tail
      const dampAlpha = 0.26 - 0.16 * frac;
      damp += (p1 - damp) * dampAlpha;

      const env = 0.68 * Math.exp(-t * 2.55) + 0.32 * Math.exp(-t * 1.15);
      let sample = damp * env;

      // Gentle DC blocker / low-mud trim
      const dcOut = sample - prevIn + 0.992 * prevDc;
      prevIn = sample;
      prevDc = dcOut;
      sample = dcOut;

      // Smooth cosine onset & tail end
      if (i < fadeInSamples) {
        sample *= 0.5 * (1 - Math.cos((Math.PI * i) / fadeInSamples));
      } else if (i > length - fadeOutSamples) {
        const tailIdx = length - i;
        sample *= 0.5 * (1 - Math.cos((Math.PI * tailIdx) / fadeOutSamples));
      }

      out[i] = sample;
    }

    // Mix softened early chamber reflections
    for (const tap of earlyTaps) {
      const idx = Math.floor((tap.ms / 1000) * sr);
      if (idx + 3 < length) {
        const amp = (ch === 0 ? tap.ampL : tap.ampR) * 0.32;
        out[idx] += amp * 0.25;
        out[idx + 1] += amp * 0.65;
        out[idx + 2] += amp * 0.35;
        out[idx + 3] += amp * 0.12;
      }
    }

    for (let i = 0; i < length; i++) {
      const a = Math.abs(out[i]);
      if (a > maxAbs) maxAbs = a;
    }
  }

  // Normalize both channels by the same factor to preserve exact L/R balance
  const scale = maxAbs > 1e-6 ? 0.62 / maxAbs : 1;
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      out[i] *= scale;
    }
  }

  return buffer;
}

function buildPreSynthBuffers(
  ctx: AudioContext,
  ecoMode: boolean
): PreSynthBuffers {
  const sr = ctx.sampleRate;
  const rng = localNoiseRng(7342);

  // Velvet Kick mono: thân ấm (138->52 Hz), cosine fade-in khử click, punch 165 Hz rõ trên loa điện thoại
  const kickLen = Math.floor(sr * 0.26);
  const kick = ctx.createBuffer(1, kickLen, sr);
  const kickData = kick.getChannelData(0);
  const kickAttack = Math.max(1, Math.floor(sr * 0.0045));
  let kickPhase = 0;
  for (let i = 0; i < kickLen; i++) {
    const t = i / sr;
    const freq = 138 * Math.exp(-t * 22) + 52;
    kickPhase += (2 * Math.PI * freq) / sr;
    const body = Math.sin(kickPhase) * Math.exp(-t * 11.5);
    const punch = Math.sin(2 * Math.PI * 165 * t) * Math.exp(-t * 34) * 0.30;
    const onset = i < kickAttack ? 0.5 * (1 - Math.cos((Math.PI * i) / kickAttack)) : 1;
    kickData[i] = Math.tanh((body + punch) * 0.96) * onset * 0.88;
  }

  // Rim / felt woodblock ấm mono (2 hài gỗ dịu, gõ mềm không gắt)
  const rimLen = Math.floor(sr * 0.095);
  const rim = ctx.createBuffer(1, rimLen, sr);
  const rimData = rim.getChannelData(0);
  const rimAttack = Math.max(1, Math.floor(sr * 0.0025));
  let rimLp = 0;
  for (let i = 0; i < rimLen; i++) {
    const t = i / sr;
    const tone1 = Math.sin(2 * Math.PI * 460 * t) * Math.exp(-t * 42);
    const tone2 = Math.sin(2 * Math.PI * 920 * t) * Math.exp(-t * 68) * 0.28;
    const brushRaw = (rng() * 2 - 1) * Math.exp(-t * 88) * 0.22;
    rimLp = rimLp * 0.68 + brushRaw * 0.32;
    const onset = i < rimAttack ? 0.5 * (1 - Math.cos((Math.PI * i) / rimAttack)) : 1;
    rimData[i] = (tone1 + tone2 + rimLp) * onset * 0.58;
  }

  // Silky brushed shaker / soft hat (2-stage lowpass mượt, không chói xì)
  const hatLen = Math.floor(sr * 0.068);
  const hat = ctx.createBuffer(1, hatLen, sr);
  const hatData = hat.getChannelData(0);
  const hatAttack = Math.max(1, Math.floor(sr * 0.007));
  let prev = 0;
  let lp1 = 0;
  let lp2 = 0;
  for (let i = 0; i < hatLen; i++) {
    const t = i / sr;
    const white = rng() * 2 - 1;
    const hp = white - prev * 0.58;
    prev = white;
    lp1 = lp1 * 0.52 + hp * 0.48;
    lp2 = lp2 * 0.58 + lp1 * 0.42;
    const onset = i < hatAttack ? 0.5 * (1 - Math.cos((Math.PI * i) / hatAttack)) : 1;
    hatData[i] = lp2 * Math.exp(-t * 48) * onset * 0.32;
  }

  // Không khí phòng ấm / băng từ dịu (bỏ hẳn ở ECO, thay cho white-click gắt)
  let vinyl: AudioBuffer | null = null;
  if (!ecoMode) {
    const vinylLen = Math.floor(sr * 3.0);
    vinyl = ctx.createBuffer(1, vinylLen, sr);
    const vData = vinyl.getChannelData(0);
    let brown = 0;
    let warmLp = 0;
    for (let i = 0; i < vinylLen; i++) {
      const white = rng() * 2 - 1;
      brown = brown * 0.94 + white * 0.06;
      warmLp = warmLp * 0.85 + brown * 0.15;
      const breath = 0.72 + 0.28 * Math.sin((2 * Math.PI * i) / vinylLen);
      vData[i] = warmLp * breath * 0.032;
    }
    // Điểm rất thưa hạt bụi băng ấm (mềm 3 mẫu, không xé tai trên tai nghe)
    for (let i = 2; i < vinylLen - 2; i++) {
      if (rng() > 0.99982) {
        const felt = (rng() * 2 - 1) * 0.024;
        vData[i - 1] += felt * 0.45;
        vData[i] += felt;
        vData[i + 1] += felt * 0.45;
      }
    }
  }

  return { kick, rim, hat, vinyl };
}

export interface EngineDeps {
  /** Singleton AudioContext dùng chung từ ứng dụng (bắt buộc truyền vào). */
  audioContext: AudioContext;
  destination?: AudioNode;
  ecoMode?: boolean;
  setTimeoutFn?: (cb: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeoutFn?: (id: ReturnType<typeof setTimeout>) => void;
  nowMsFn?: () => number;
}

const LOOKAHEAD_MS = 28;
const SCHEDULE_AHEAD_SEC = 0.12;
const WATCHDOG_LATE_MS = 120;
const WATCHDOG_STRIKE_LIMIT = 4;

type AudioSessionLike = { type?: string };

function trySetAudioSessionAmbient(): void {
  try {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { audioSession?: AudioSessionLike }) : null;
    if (nav?.audioSession && typeof nav.audioSession === 'object') {
      nav.audioSession.type = 'ambient';
    }
  } catch {
    // Một số trình duyệt mobile chưa hỗ trợ navigator.audioSession
  }
}

export class CodexMusicEngine {
  private readonly ctx: AudioContext;
  private readonly destination: AudioNode;
  private readonly setTimeoutFn: (cb: () => void, ms: number) => ReturnType<typeof setTimeout>;
  private readonly clearTimeoutFn: (id: ReturnType<typeof setTimeout>) => void;
  private readonly nowMsFn: () => number;

  private readonly musicBus: GainNode;
  private readonly filter: BiquadFilterNode;
  private readonly saturator: WaveShaperNode;
  private readonly highpass: BiquadFilterNode;
  private readonly warmthEq: BiquadFilterNode;
  private readonly presenceEq: BiquadFilterNode;
  private readonly antiBuzzEq: BiquadFilterNode;
  private readonly highShelf: BiquadFilterNode;
  private readonly makeupGain: GainNode;
  private readonly limiter: DynamicsCompressorNode;
  private readonly delaySend: GainNode | null;
  private readonly delayNode: DelayNode | null;
  private readonly delayFilter: BiquadFilterNode | null;
  private readonly delayFeedback: GainNode | null;
  private readonly delayWet: GainNode | null;
  private readonly delayReverbSend: GainNode | null;
  private readonly reverbSend: GainNode | null;
  private readonly reverbNode: ConvolverNode | null;
  private readonly reverbFilter: BiquadFilterNode | null;
  private readonly reverbReturnHp: BiquadFilterNode | null;
  private readonly reverbWet: GainNode | null;
  private readonly bassWave: PeriodicWave;
  private readonly padWave: PeriodicWave;
  private readonly driftLfo: OscillatorNode;
  private readonly driftGain: GainNode;

  private buffers: PreSynthBuffers;
  private vinylSource: AudioBufferSourceNode | null = null;
  private vinylGain: GainNode | null = null;

  private currentVariant: MusicVariant;
  private running = false;
  private readingIdle = false;
  private ecoMode: boolean;
  private disposed = false;

  private timerId: ReturnType<typeof setTimeout> | null = null;
  private nextStepTime = 0;
  private lastTickExpectedMs = 0;
  private lateStrikes = 0;
  private stepIndex = 0;
  private startElapsedSec = 0;
  private markovState = 0;
  private pluckSide: 1 | -1 = 1;
  private readonly rng = localNoiseRng(2026);

  private kickPattern: boolean[] = [];
  private rimPattern: boolean[] = [];
  private hatPattern: boolean[] = [];
  private pluckPattern: boolean[] = [];

  private readonly onUnlockBound: () => void;
  private readonly onVisibilityBound: () => void;
  private readonly onStateChangeBound: () => void;

  constructor(deps: EngineDeps) {
    this.ctx = deps.audioContext;
    this.destination = deps.destination ?? deps.audioContext.destination;
    this.ecoMode = Boolean(deps.ecoMode);
    this.setTimeoutFn = deps.setTimeoutFn ?? ((cb, ms) => setTimeout(cb, ms));
    this.clearTimeoutFn = deps.clearTimeoutFn ?? ((id) => clearTimeout(id));
    this.nowMsFn = deps.nowMsFn ?? (() => Date.now());

    trySetAudioSessionAmbient();

    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = MASTER_MUSIC_GAIN;

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 1800;
    this.filter.Q.value = GACHA_BASE_Q;

    this.saturator = this.ctx.createWaveShaper();
    this.saturator.curve = buildSaturatorCurve(SATURATOR_DRIVE);
    this.saturator.oversample = 'none';

    // Chuỗi mastering an toàn loa mono điện thoại & tai nghe sau khâu tanh
    this.highpass = this.ctx.createBiquadFilter();
    this.highpass.type = 'highpass';
    this.highpass.frequency.value = PHONE_MASTERING_CONFIG.highpassHz;
    this.highpass.Q.value = PHONE_MASTERING_CONFIG.highpassQ;

    this.warmthEq = this.ctx.createBiquadFilter();
    this.warmthEq.type = 'peaking';
    this.warmthEq.frequency.value = PHONE_MASTERING_CONFIG.warmthHz;
    this.warmthEq.gain.value = PHONE_MASTERING_CONFIG.warmthGainDb;
    this.warmthEq.Q.value = PHONE_MASTERING_CONFIG.warmthQ;

    this.presenceEq = this.ctx.createBiquadFilter();
    this.presenceEq.type = 'peaking';
    this.presenceEq.frequency.value = PHONE_MASTERING_CONFIG.presenceHz;
    this.presenceEq.gain.value = PHONE_MASTERING_CONFIG.presenceGainDb;
    this.presenceEq.Q.value = PHONE_MASTERING_CONFIG.presenceQ;

    this.antiBuzzEq = this.ctx.createBiquadFilter();
    this.antiBuzzEq.type = 'peaking';
    this.antiBuzzEq.frequency.value = PHONE_MASTERING_CONFIG.antiBuzzHz;
    this.antiBuzzEq.gain.value = PHONE_MASTERING_CONFIG.antiBuzzGainDb;
    this.antiBuzzEq.Q.value = PHONE_MASTERING_CONFIG.antiBuzzQ;

    this.highShelf = this.ctx.createBiquadFilter();
    this.highShelf.type = 'highshelf';
    this.highShelf.frequency.value = TIMBRE_CONFIG.highShelfHz;
    this.highShelf.gain.value = TIMBRE_CONFIG.highShelfGainDb;

    this.makeupGain = this.ctx.createGain();
    this.makeupGain.gain.value = PHONE_MASTERING_CONFIG.makeupGain;

    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = PHONE_MASTERING_CONFIG.compressorThresholdDb;
    this.limiter.knee.value = PHONE_MASTERING_CONFIG.compressorKneeDb;
    this.limiter.ratio.value = PHONE_MASTERING_CONFIG.compressorRatio;
    this.limiter.attack.value = PHONE_MASTERING_CONFIG.compressorAttackSec;
    this.limiter.release.value = PHONE_MASTERING_CONFIG.compressorReleaseSec;

    this.musicBus.connect(this.filter);
    this.filter.connect(this.saturator);
    this.saturator.connect(this.highpass);
    this.highpass.connect(this.warmthEq);
    this.warmthEq.connect(this.presenceEq);
    this.presenceEq.connect(this.antiBuzzEq);
    this.antiBuzzEq.connect(this.highShelf);
    this.highShelf.connect(this.makeupGain);
    this.makeupGain.connect(this.limiter);
    this.limiter.connect(this.destination);

    // Warm Hall Algorithmic Reverb send (tắt hẳn ở ECO, trả thẳng vào highpass để không qua tanh)
    if (!this.ecoMode && typeof this.ctx.createConvolver === 'function') {
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = MASTER_MUSIC_GAIN;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.normalize = true;
      this.reverbNode.buffer = buildWarmHallImpulse(this.ctx, TIMBRE_CONFIG.reverbDurationSec);

      this.reverbFilter = this.ctx.createBiquadFilter();
      this.reverbFilter.type = 'lowpass';
      this.reverbFilter.frequency.value = TIMBRE_CONFIG.reverbLowpassHz;
      this.reverbFilter.Q.value = 0.6;

      this.reverbReturnHp = this.ctx.createBiquadFilter();
      this.reverbReturnHp.type = 'highpass';
      this.reverbReturnHp.frequency.value = TIMBRE_CONFIG.reverbHighpassHz;
      this.reverbReturnHp.Q.value = 0.6;

      this.reverbWet = this.ctx.createGain();
      this.reverbWet.gain.value = TIMBRE_CONFIG.reverbWetGain;

      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(this.reverbFilter);
      this.reverbFilter.connect(this.reverbReturnHp);
      this.reverbReturnHp.connect(this.reverbWet);
      this.reverbWet.connect(this.highpass);
    } else {
      this.reverbSend = null;
      this.reverbNode = null;
      this.reverbFilter = null;
      this.reverbReturnHp = null;
      this.reverbWet = null;
    }

    // Filtered dotted-8th delay send tạo chiều sâu sạch (tắt hẳn ở ECO, trả vào highpass + gửi nhẹ vào reverb)
    if (!this.ecoMode && typeof this.ctx.createDelay === 'function') {
      this.delaySend = this.ctx.createGain();
      this.delaySend.gain.value = MASTER_MUSIC_GAIN;

      this.delayNode = this.ctx.createDelay(0.8);
      this.delayNode.delayTime.value = 0.42;

      this.delayFilter = this.ctx.createBiquadFilter();
      this.delayFilter.type = 'lowpass';
      this.delayFilter.frequency.value = PHONE_MASTERING_CONFIG.delayLowpassHz;
      this.delayFilter.Q.value = 0.65;

      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = PHONE_MASTERING_CONFIG.delayFeedback;

      this.delayWet = this.ctx.createGain();
      this.delayWet.gain.value = PHONE_MASTERING_CONFIG.delayWetGain;

      this.delaySend.connect(this.delayNode);
      this.delayNode.connect(this.delayFilter);
      this.delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      this.delayFilter.connect(this.delayWet);
      this.delayWet.connect(this.highpass);

      if (this.reverbSend) {
        this.delayReverbSend = this.ctx.createGain();
        this.delayReverbSend.gain.value = TIMBRE_CONFIG.delayToReverbSend;
        this.delayFilter.connect(this.delayReverbSend);
        this.delayReverbSend.connect(this.reverbSend);
      } else {
        this.delayReverbSend = null;
      }
    } else {
      this.delaySend = null;
      this.delayNode = null;
      this.delayFilter = null;
      this.delayFeedback = null;
      this.delayWet = null;
      this.delayReverbSend = null;
    }

    // Virtual Bass PeriodicWave pha sin chuẩn hóa
    const bassReal = new Float32Array(VIRTUAL_BASS_IMAG.length);
    const bassImag = new Float32Array(VIRTUAL_BASS_IMAG);
    this.bassWave = this.ctx.createPeriodicWave(bassReal, bassImag, {
      disableNormalization: true,
    });

    // Warm Analog Pad PeriodicWave (hài bậc thấp dịu mượt, dùng chung cho cả thường và ECO)
    const padReal = new Float32Array(WARM_PAD_IMAG.length);
    const padImag = new Float32Array(WARM_PAD_IMAG);
    this.padWave = this.ctx.createPeriodicWave(padReal, padImag, {
      disableNormalization: true,
    });

    // 1 LFO drift thở chậm 0.28 Hz biên độ đủ rộng để filter mở/đóng hữu cơ
    this.driftLfo = this.ctx.createOscillator();
    this.driftLfo.type = 'sine';
    this.driftLfo.frequency.value = LFO_DRIFT_HZ;
    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.value = TIMBRE_CONFIG.driftDepthHz;
    this.driftLfo.connect(this.driftGain);
    this.driftGain.connect(this.filter.frequency);
    this.driftLfo.start();

    this.buffers = buildPreSynthBuffers(this.ctx, this.ecoMode);
    this.currentVariant = MUSIC_VARIANTS[0];
    this.rebuildPatterns();

    this.onUnlockBound = () => {
      if (this.disposed) return;
      this.resumeContextSafe();
    };
    this.onVisibilityBound = () => {
      if (typeof document === 'undefined') return;
      if (document.visibilityState === 'hidden') {
        this.pauseScheduler();
      } else if (this.running && !this.disposed) {
        this.resumeContextSafe();
        if ((this.ctx.state as string) === 'running') {
          this.nextStepTime = Math.max(this.nextStepTime, this.ctx.currentTime + 0.04);
          this.scheduleNextTick();
        }
      }
    };
    this.onStateChangeBound = () => {
      const state = this.ctx.state as string;
      if (state === 'interrupted' || state === 'suspended') {
        this.pauseScheduler();
      } else if (state === 'running' && this.running && !this.disposed) {
        this.nextStepTime = Math.max(this.nextStepTime, this.ctx.currentTime + 0.04);
        if (!this.vinylSource) {
          this.startVinylLoop();
        }
        this.scheduleNextTick();
      }
    };

    if (typeof window !== 'undefined') {
      // Listener vĩnh viễn (không dùng once: true) để khôi phục autoplay trên iOS/Android
      window.addEventListener('touchend', this.onUnlockBound, { passive: true });
      window.addEventListener('pointerdown', this.onUnlockBound, { passive: true });
      window.addEventListener('click', this.onUnlockBound, { passive: true });
      window.addEventListener('keydown', this.onUnlockBound, { passive: true });
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityBound);
    }
    this.ctx.addEventListener?.('statechange', this.onStateChangeBound);
  }

  public isEcoMode(): boolean {
    return this.ecoMode;
  }

  public getCurrentVariant(): MusicVariant {
    return this.currentVariant;
  }

  public setScene(scene: MusicSceneId, variantIndex?: 0 | 1 | 2): void {
    if (this.disposed) return;
    const pool = MUSIC_VARIANTS.filter((v) => v.scene === scene);
    const chosen =
      variantIndex !== undefined
        ? pool[variantIndex] ?? pool[0]
        : pool[this.currentVariant.variantIndex] ?? pool[0];
    if (!chosen) return;

    this.currentVariant = chosen;
    this.rebuildPatterns();

    const now = this.ctx.currentTime;
    holdParamSafe(this.filter.frequency, now);
    const targetHz = this.readingIdle
      ? Math.max(1050, chosen.baseCutoffHz * 0.65)
      : chosen.baseCutoffHz;
    this.filter.frequency.setValueAtTime(safeExpTarget(this.filter.frequency.value), now);
    this.filter.frequency.exponentialRampToValueAtTime(safeExpTarget(targetHz), now + 0.32);

    if (this.delayNode) {
      const dottedEighthSec = Math.max(0.18, Math.min(0.65, (60 / chosen.bpm) * 0.75));
      this.delayNode.delayTime.setValueAtTime(dottedEighthSec, now);
    }

    this.playNeutralDsus2Anchor();
  }

  /** Chuyển vùng âm nhạc mượt theo tab/lĩnh vực (alias chuẩn của setScene). */
  public switchZone(zone: MusicSceneId, variantIndex?: 0 | 1 | 2): void {
    this.setScene(zone, variantIndex);
  }

  public start(): void {
    if (this.disposed || this.running) return;
    this.running = true;
    this.startElapsedSec = this.ctx.currentTime;
    this.nextStepTime = this.ctx.currentTime + 0.05;
    this.lastTickExpectedMs = this.nowMsFn() + LOOKAHEAD_MS;
    this.resumeContextSafe();
    this.startVinylLoop();
    this.scheduleNextTick();
  }

  public stop(): void {
    this.running = false;
    this.pauseScheduler();
    this.stopVinylLoop();
  }

  public setReadingIdle(isIdle: boolean): void {
    if (this.disposed) return;
    this.readingIdle = isIdle;
    const now = this.ctx.currentTime;
    holdParamSafe(this.filter.frequency, now);
    const targetHz = isIdle
      ? Math.max(1050, this.currentVariant.baseCutoffHz * 0.65)
      : this.currentVariant.baseCutoffHz;
    this.filter.frequency.exponentialRampToValueAtTime(safeExpTarget(targetHz), now + 0.45);
  }

  /**
   * Duck -3.5 dB, mở LPF lên 5200 Hz, đẩy Q 0.7 -> 1.8 trong giai đoạn chờ mở gói thẻ.
   */
  public onGachaOpen(anticipateSec = 1.2): void {
    if (this.disposed) return;
    const dur = Math.max(0.25, Math.min(3.0, anticipateSec));
    const now = this.ctx.currentTime;

    holdParamSafe(this.musicBus.gain, now);
    holdParamSafe(this.filter.frequency, now);
    holdParamSafe(this.filter.Q, now);

    const duckTarget = MASTER_MUSIC_GAIN * GACHA_DUCK_GAIN;
    this.musicBus.gain.setValueAtTime(safeExpTarget(this.musicBus.gain.value), now);
    this.musicBus.gain.exponentialRampToValueAtTime(safeExpTarget(duckTarget), now + 0.14);
    this.musicBus.gain.exponentialRampToValueAtTime(
      safeExpTarget(MASTER_MUSIC_GAIN),
      now + dur + 0.45
    );

    this.filter.frequency.setValueAtTime(safeExpTarget(this.filter.frequency.value), now);
    this.filter.frequency.exponentialRampToValueAtTime(GACHA_OPEN_LPF_HZ, now + dur);
    this.filter.frequency.exponentialRampToValueAtTime(
      safeExpTarget(this.currentVariant.baseCutoffHz),
      now + dur + 0.6
    );

    this.filter.Q.setValueAtTime(GACHA_BASE_Q, now);
    this.filter.Q.linearRampToValueAtTime(GACHA_OPEN_Q, now + dur);
    this.filter.Q.linearRampToValueAtTime(GACHA_BASE_Q, now + dur + 0.55);
  }

  /**
   * Phản hồi âm sắc khi lật thẻ theo bậc hiếm chuẩn ('common' | 'rare' | 'epic' | 'mythic').
   */
  public onRareCardFlip(rarity: CardRarity): void {
    if (this.disposed) return;
    const now = this.ctx.currentTime;
    const notes: readonly number[] =
      rarity === 'mythic'
        ? [293.66, 369.99, 440.0, 587.33]
        : rarity === 'epic'
          ? [293.66, 349.23, 440.0]
          : rarity === 'rare'
            ? [293.66, 440.0]
            : [293.66];
    const peakGain = rarity === 'mythic' ? 0.30 : rarity === 'epic' ? 0.24 : 0.18;

    notes.forEach((freq, idx) => {
      this.playGlassPluck(freq, now + idx * 0.055, peakGain, rarity === 'mythic' ? 0.95 : 0.6);
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();

    if (typeof window !== 'undefined') {
      window.removeEventListener('touchend', this.onUnlockBound);
      window.removeEventListener('pointerdown', this.onUnlockBound);
      window.removeEventListener('click', this.onUnlockBound);
      window.removeEventListener('keydown', this.onUnlockBound);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityBound);
    }
    this.ctx.removeEventListener?.('statechange', this.onStateChangeBound);

    try {
      this.driftLfo.stop();
      this.driftLfo.disconnect();
      this.driftGain.disconnect();
    } catch {
      // Oscillator có thể đã dừng trước đó
    }
    try {
      this.musicBus.disconnect();
    } catch {
      // Bỏ qua lỗi disconnect trên node đã gỡ
    }
    if (this.reverbNode) {
      try {
        this.reverbNode.buffer = null;
      } catch {
        // Bỏ qua nếu context đã đóng
      }
    }
    const nodes: Array<AudioNode | null> = [
      this.delaySend,
      this.delayNode,
      this.delayFilter,
      this.delayFeedback,
      this.delayWet,
      this.delayReverbSend,
      this.reverbSend,
      this.reverbNode,
      this.reverbFilter,
      this.reverbReturnHp,
      this.reverbWet,
      this.filter,
      this.saturator,
      this.highpass,
      this.warmthEq,
      this.presenceEq,
      this.antiBuzzEq,
      this.highShelf,
      this.makeupGain,
      this.limiter,
    ];
    for (const node of nodes) {
      if (!node) continue;
      try {
        node.disconnect();
      } catch {
        // Bỏ qua lỗi disconnect trên node đã gỡ
      }
    }
  }

  private rebuildPatterns(): void {
    this.kickPattern = generateEuclideanPattern(16, this.currentVariant.kickPulses);
    this.rimPattern = generateEuclideanPattern(16, this.currentVariant.rimPulses, 4);
    this.hatPattern = generateEuclideanPattern(16, this.currentVariant.hatPulses, 2);
    this.pluckPattern = generateEuclideanPattern(16, this.currentVariant.pluckPulses, 1);
  }

  private resumeContextSafe(): void {
    try {
      if ((this.ctx.state as string) !== 'running') {
        const res = this.ctx.resume?.();
        if (res && typeof (res as Promise<void>).then === 'function') {
          void (res as Promise<void>)
            .then(() => {
              if (!this.running || this.disposed) return;
              if ((this.ctx.state as string) === 'running') {
                this.nextStepTime = Math.max(this.nextStepTime, this.ctx.currentTime + 0.04);
                if (!this.vinylSource) {
                  this.startVinylLoop();
                }
                if (this.timerId === null) {
                  this.scheduleNextTick();
                }
              }
            })
            .catch(() => {});
        }
      }
    } catch {
      // An toàn trên môi trường không hỗ trợ resume
    }
  }

  private pauseScheduler(): void {
    if (this.timerId !== null) {
      this.clearTimeoutFn(this.timerId);
      this.timerId = null;
    }
  }

  private startVinylLoop(): void {
    this.stopVinylLoop();
    if (this.ecoMode || !this.buffers.vinyl) return;
    if ((this.ctx.state as string) !== 'running') return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.vinyl;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0.18;
      src.connect(g);
      g.connect(this.musicBus);
      src.start();
      this.vinylSource = src;
      this.vinylGain = g;
    } catch {
      // AudioContext có thể chưa chuyển sang running trên thiết bị di động
    }
  }

  private stopVinylLoop(): void {
    if (this.vinylSource) {
      try {
        this.vinylSource.stop();
        this.vinylSource.disconnect();
      } catch {
        // noop
      }
      this.vinylSource = null;
    }
    if (this.vinylGain) {
      try {
        this.vinylGain.disconnect();
      } catch {
        // noop
      }
      this.vinylGain = null;
    }
  }

  private scheduleNextTick(): void {
    if (!this.running || this.disposed) return;
    this.pauseScheduler();
    this.lastTickExpectedMs = this.nowMsFn() + LOOKAHEAD_MS;
    this.timerId = this.setTimeoutFn(() => {
      this.onLookaheadTick();
    }, LOOKAHEAD_MS);
  }

  private onLookaheadTick(): void {
    this.timerId = null;
    if (!this.running || this.disposed) return;
    if ((this.ctx.state as string) !== 'running') {
      return;
    }

    const nowMs = this.nowMsFn();
    const lateness = nowMs - this.lastTickExpectedMs;
    if (lateness > WATCHDOG_LATE_MS) {
      this.lateStrikes += 1;
      if (this.lateStrikes >= WATCHDOG_STRIKE_LIMIT && !this.ecoMode) {
        this.ecoMode = true;
        this.stopVinylLoop();
        this.buffers = buildPreSynthBuffers(this.ctx, true);
      }
    } else {
      this.lateStrikes = Math.max(0, this.lateStrikes - 1);
    }

    const stepDur16th = 60 / this.currentVariant.bpm / 4;
    while (this.nextStepTime < this.ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      const swingOffset = computeSwingOffsetSec(
        stepDur16th,
        this.stepIndex,
        this.currentVariant.swing
      );
      const barIndex = Math.floor(this.stepIndex / 16);
      this.scheduleStep(this.stepIndex % 16, barIndex, this.nextStepTime + swingOffset);
      this.nextStepTime += stepDur16th;
      this.stepIndex += 1;
    }

    this.scheduleNextTick();
  }

  private scheduleStep(step: number, barIndex: number, when: number): void {
    const macro = computeMacroPhase(
      Math.max(0, when - this.startElapsedSec),
      this.currentVariant.cycleSec
    );
    const idleScale = this.readingIdle ? 0.72 : 1.0;
    const barDurSec = (60 / this.currentVariant.bpm) * 4;
    const chord = getSceneBarChord(this.currentVariant.scene, barIndex);
    const isRichGroove =
      this.currentVariant.scene === 'axiom_shop' ||
      this.currentVariant.scene === 'gacha' ||
      this.currentVariant.scene === 'arithmetic' ||
      this.currentVariant.scene === 'combinatorics';

    const velJitter = () => 0.92 + this.rng() * 0.16;
    const timeJitter = () => this.rng() * 0.008;

    if (this.kickPattern[step] && macro.density > 0.35) {
      this.playBuffer(this.buffers.kick, when, 0.74 * idleScale * velJitter(), 0);
    }
    if (this.rimPattern[step] && macro.density > 0.48) {
      this.playBuffer(this.buffers.rim, when + timeJitter(), 0.44 * idleScale * velJitter(), 0.20);
    }
    if (this.hatPattern[step] && (!this.readingIdle || step % 4 === 2)) {
      const accent = step % 4 === 2 ? 1.0 : 0.62;
      this.playBuffer(
        this.buffers.hat,
        when + timeJitter(),
        0.30 * macro.density * accent * idleScale * velJitter(),
        0.12
      );
    }

    if (step === 0) {
      this.playVirtualBass(chord.bassHz, when, 0.66 * idleScale, barDurSec * 0.56);
      this.playWarmPadChord(
        chord.padHz,
        when,
        0.28 * macro.brightness * idleScale,
        barDurSec + TIMBRE_CONFIG.padOverlapSec
      );
      this.playFmRhodesChord(
        chord.chordHz,
        when,
        0.32 * macro.brightness * idleScale,
        barDurSec * 0.72
      );
    } else if (isRichGroove && step === 6 && macro.phase !== 'drift') {
      this.playFmRhodesChord(
        chord.chordHz.slice(1),
        when + timeJitter(),
        0.20 * macro.brightness * idleScale,
        barDurSec * 0.34
      );
    } else if (step === 8 && macro.phase !== 'drift') {
      const midBass =
        this.currentVariant.scene === 'axiom_shop' || this.currentVariant.scene === 'gacha'
          ? chord.bassHz * 1.5
          : modeDegreeToFreq(this.currentVariant.mode, this.markovState, 0);
      this.playVirtualBass(midBass, when, 0.48 * idleScale, barDurSec * 0.38);
    } else if (isRichGroove && step === 10) {
      this.playFmRhodesChord(
        chord.chordHz,
        when + timeJitter(),
        0.22 * macro.brightness * idleScale,
        barDurSec * 0.42
      );
    } else if (step === 14 && (this.currentVariant.scene === 'gacha' || this.currentVariant.scene === 'axiom_shop')) {
      this.playVirtualBass(chord.bassHz * 2, when, 0.30 * idleScale, barDurSec * 0.18);
    }

    if (this.pluckPattern[step] && this.rng() < this.currentVariant.melodyDensity * macro.density) {
      this.markovState = nextMarkovState(this.currentVariant.mode, this.markovState, this.rng);
      const octave = step % 4 === 0 && macro.phase === 'bloom' ? 3 : 2;
      const freq = modeDegreeToFreq(this.currentVariant.mode, this.markovState, octave);
      const pan = this.pluckSide * TIMBRE_CONFIG.pluckPanSpread;
      this.pluckSide = this.pluckSide === 1 ? -1 : 1;
      this.playGlassPluck(
        freq,
        when + timeJitter(),
        0.30 * idleScale * velJitter(),
        0.64,
        pan
      );
    }
  }

  private connectOutput(
    source: AudioNode,
    pan: number,
    reverbSendLevel: number,
    delaySendLevel: number
  ): void {
    let target: AudioNode = source;
    if (!this.ecoMode && Math.abs(pan) > 0.001 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.45, Math.min(0.45, pan));
      source.connect(panner);
      target = panner;
    }

    target.connect(this.musicBus);

    if (this.reverbSend && reverbSendLevel > 0) {
      const rSend = this.ctx.createGain();
      rSend.gain.value = reverbSendLevel;
      target.connect(rSend);
      rSend.connect(this.reverbSend);
    }
    if (this.delaySend && delaySendLevel > 0) {
      const dSend = this.ctx.createGain();
      dSend.gain.value = delaySendLevel;
      target.connect(dSend);
      dSend.connect(this.delaySend);
    }
  }

  private playBuffer(
    buffer: AudioBuffer,
    when: number,
    gainValue: number,
    reverbSendLevel = 0
  ): void {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = gainValue;
    src.connect(g);
    this.connectOutput(g, 0, reverbSendLevel, 0);
    src.start(when);
  }

  /** Virtual Bass tròn ấm qua LPF mềm + hài sin quãng 8/bậc 3 giúp rõ tiếng trên loa điện thoại (>140 Hz). */
  private playVirtualBass(freq: number, when: number, gainValue: number, dur: number): void {
    const osc = this.ctx.createOscillator();
    osc.setPeriodicWave(this.bassWave);
    osc.frequency.setValueAtTime(freq, when);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(EXP_RAMP_FLOOR, when);
    g.gain.exponentialRampToValueAtTime(safeExpTarget(gainValue), when + TIMBRE_CONFIG.bassAttackSec);
    g.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur);

    if (!this.ecoMode) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.max(TIMBRE_CONFIG.bassCutoffHz, freq * 3.8), when);
      lp.Q.value = 0.65;
      osc.connect(lp);
      lp.connect(g);
    } else {
      osc.connect(g);
    }
    this.connectOutput(g, 0, 0.08, 0);
    osc.start(when);
    osc.stop(when + dur + 0.06);

    // Tầng hài sin quãng 8 trên (thay triangle thô) cho độ rõ trên loa điện thoại mà không rè mũi
    if (freq < 140) {
      const upper = this.ctx.createOscillator();
      upper.type = 'sine';
      upper.frequency.setValueAtTime(freq * 2, when);
      const ug = this.ctx.createGain();
      ug.gain.setValueAtTime(EXP_RAMP_FLOOR, when);
      ug.gain.exponentialRampToValueAtTime(
        safeExpTarget(gainValue * TIMBRE_CONFIG.bassOctaveHarmonic),
        when + TIMBRE_CONFIG.bassAttackSec + 0.008
      );
      ug.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur * 0.88);
      upper.connect(ug);
      this.connectOutput(ug, 0, 0.12, 0);
      upper.start(when);
      upper.stop(when + dur + 0.06);

      if (!this.ecoMode && freq < 110) {
        const third = this.ctx.createOscillator();
        third.type = 'sine';
        third.frequency.setValueAtTime(freq * 3, when);
        const tg = this.ctx.createGain();
        tg.gain.setValueAtTime(EXP_RAMP_FLOOR, when);
        tg.gain.exponentialRampToValueAtTime(
          safeExpTarget(gainValue * TIMBRE_CONFIG.bassThirdHarmonic),
          when + TIMBRE_CONFIG.bassAttackSec + 0.012
        );
        tg.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur * 0.72);
        third.connect(tg);
        tg.connect(this.musicBus);
        third.start(when);
        third.stop(when + dur + 0.06);
      }
    }
  }

  /**
   * Lush Analog Pad: cặp oscillator detune tinh tế + bộ lọc LPF thở chậm theo ô nhịp + reverb rộng.
   * Ở chế độ ECO giảm còn 1 voice mỗi nốt nhưng vẫn giữ padWave + detune nhẹ và envelope mượt.
   */
  private playWarmPadChord(
    freqs: readonly number[],
    when: number,
    gainValue: number,
    dur: number
  ): void {
    const activeFreqs = this.ecoMode ? freqs.slice(0, 2) : freqs;
    const perNote = gainValue / Math.max(1, activeFreqs.length);
    const attack = Math.min(TIMBRE_CONFIG.padMaxAttackSec, dur * TIMBRE_CONFIG.padAttackRatio);
    const baseCut = this.currentVariant.baseCutoffHz;

    for (let i = 0; i < activeFreqs.length; i++) {
      const freq = activeFreqs[i];
      const normPos = activeFreqs.length > 1 ? (i / (activeFreqs.length - 1)) * 2 - 1 : 0;
      const pan = normPos * TIMBRE_CONFIG.padPanSpread;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(EXP_RAMP_FLOOR, when);
      env.gain.exponentialRampToValueAtTime(safeExpTarget(perNote), when + attack);
      env.gain.exponentialRampToValueAtTime(safeExpTarget(perNote * 0.76), when + dur * 0.68);
      env.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur);

      if (!this.ecoMode) {
        const pairFilter = this.ctx.createBiquadFilter();
        pairFilter.type = 'lowpass';
        pairFilter.Q.value = 0.65;
        const startHz = Math.max(420, baseCut * TIMBRE_CONFIG.padFilterStartMul);
        const peakHz = Math.min(3400, Math.max(760, baseCut * TIMBRE_CONFIG.padFilterPeakMul));
        const endHz = Math.max(380, baseCut * TIMBRE_CONFIG.padFilterEndMul);
        pairFilter.frequency.setValueAtTime(startHz, when);
        pairFilter.frequency.exponentialRampToValueAtTime(peakHz, when + dur * 0.45);
        pairFilter.frequency.exponentialRampToValueAtTime(endHz, when + dur);

        const detuneOffsets: readonly [number, number] = [
          -TIMBRE_CONFIG.padDetuneCents + i * 0.7,
          TIMBRE_CONFIG.padDetuneCents + i * 0.9,
        ];
        for (const cents of detuneOffsets) {
          const osc = this.ctx.createOscillator();
          osc.setPeriodicWave(this.padWave);
          osc.frequency.setValueAtTime(freq, when);
          osc.detune.setValueAtTime(cents, when);
          const subGain = this.ctx.createGain();
          subGain.gain.value = 0.56;
          osc.connect(subGain);
          subGain.connect(pairFilter);
          osc.start(when);
          osc.stop(when + dur + 0.08);
        }

        pairFilter.connect(env);
        this.connectOutput(env, pan, 0.72, 0.14);
      } else {
        const osc = this.ctx.createOscillator();
        osc.setPeriodicWave(this.padWave);
        osc.frequency.setValueAtTime(freq, when);
        osc.detune.setValueAtTime(
          i % 2 === 0 ? -TIMBRE_CONFIG.padEcoDetuneCents : TIMBRE_CONFIG.padEcoDetuneCents,
          when
        );
        osc.connect(env);
        this.connectOutput(env, 0, 0, 0);
        osc.start(when);
        osc.stop(when + dur + 0.06);
      }
    }
  }

  /**
   * Felt Warm Rhodes: micro-strum tự nhiên, attack FM mềm (không chói đầu nốt), LPF ấm và send reverb/delay.
   * Ở chế độ ECO giảm còn 2 toán tử FM dịu, vẫn micro-strum.
   */
  private playFmRhodesChord(
    freqs: readonly number[],
    when: number,
    gainValue: number,
    dur: number
  ): void {
    const perNote = gainValue / Math.max(1, freqs.length);
    for (let i = 0; i < freqs.length; i++) {
      const freq = freqs[i];
      const startAt = when + i * TIMBRE_CONFIG.rhodesStrumSec;
      const normPos = freqs.length > 1 ? (i / (freqs.length - 1)) * 2 - 1 : 0;
      const pan = normPos * 0.22;
      const noteAccent = i === 0 ? 1.05 : i === freqs.length - 1 ? 0.96 : 0.88;

      const carrier = this.ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(freq, startAt);

      const mod1 = this.ctx.createOscillator();
      mod1.type = 'sine';
      mod1.frequency.setValueAtTime(freq * 2, startAt);
      const mod1Gain = this.ctx.createGain();
      const mod1Peak = safeExpTarget(freq * TIMBRE_CONFIG.rhodesModIndex);
      mod1Gain.gain.setValueAtTime(EXP_RAMP_FLOOR, startAt);
      mod1Gain.gain.exponentialRampToValueAtTime(
        mod1Peak,
        startAt + TIMBRE_CONFIG.rhodesModAttackSec
      );
      mod1Gain.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, startAt + dur * 0.54);
      mod1.connect(mod1Gain);
      mod1Gain.connect(carrier.frequency);

      let mod2: OscillatorNode | null = null;
      if (!this.ecoMode) {
        mod2 = this.ctx.createOscillator();
        mod2.type = 'sine';
        mod2.frequency.setValueAtTime(freq * 3, startAt);
        const mod2Gain = this.ctx.createGain();
        const mod2Peak = safeExpTarget(freq * TIMBRE_CONFIG.rhodesMod2Index);
        mod2Gain.gain.setValueAtTime(EXP_RAMP_FLOOR, startAt);
        mod2Gain.gain.exponentialRampToValueAtTime(mod2Peak, startAt + 0.018);
        mod2Gain.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, startAt + dur * 0.20);
        mod2.connect(mod2Gain);
        mod2Gain.connect(mod1.frequency);
      }

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(EXP_RAMP_FLOOR, startAt);
      env.gain.exponentialRampToValueAtTime(safeExpTarget(perNote * noteAccent), startAt + 0.028);
      env.gain.exponentialRampToValueAtTime(
        safeExpTarget(perNote * noteAccent * 0.52),
        startAt + dur * 0.42
      );
      env.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, startAt + dur);

      if (!this.ecoMode) {
        const feltLp = this.ctx.createBiquadFilter();
        feltLp.type = 'lowpass';
        feltLp.Q.value = 0.6;
        feltLp.frequency.setValueAtTime(
          Math.max(900, Math.min(TIMBRE_CONFIG.rhodesBodyCutoffHz, freq * 6.5)),
          startAt
        );
        feltLp.frequency.exponentialRampToValueAtTime(
          TIMBRE_CONFIG.rhodesEndCutoffHz,
          startAt + dur * 0.85
        );
        carrier.connect(feltLp);
        feltLp.connect(env);
        this.connectOutput(env, pan, 0.58, 0.26);
      } else {
        carrier.connect(env);
        this.connectOutput(env, 0, 0, 0);
      }

      carrier.start(startAt);
      mod1.start(startAt);
      mod2?.start(startAt);

      const stopAt = startAt + dur + 0.06;
      carrier.stop(stopAt);
      mod1.stop(stopAt);
      mod2?.stop(stopAt);
    }
  }

  /**
   * Soft Resonant Kalimba/Celesta Pluck: hài 2.0x mượt (bỏ 2.5x chói), attack 16 ms không click,
   * pitch settle tự nhiên, LPF dịu + stereo reverb & delay wash.
   */
  private playGlassPluck(
    freq: number,
    when: number,
    gainValue: number,
    dur: number,
    pan = 0
  ): void {
    const carrier = this.ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq * 1.005, when);
    carrier.frequency.exponentialRampToValueAtTime(safeExpTarget(freq), when + 0.014);

    const mod = this.ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * TIMBRE_CONFIG.pluckModRatio, when);
    const modGain = this.ctx.createGain();
    modGain.gain.setValueAtTime(EXP_RAMP_FLOOR, when);
    modGain.gain.exponentialRampToValueAtTime(
      safeExpTarget(freq * TIMBRE_CONFIG.pluckModIndex),
      when + TIMBRE_CONFIG.pluckAttackSec
    );
    modGain.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur * 0.36);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(EXP_RAMP_FLOOR, when);
    env.gain.exponentialRampToValueAtTime(
      safeExpTarget(gainValue),
      when + TIMBRE_CONFIG.pluckAttackSec
    );
    env.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur);

    if (!this.ecoMode) {
      const voiceLp = this.ctx.createBiquadFilter();
      voiceLp.type = 'lowpass';
      voiceLp.Q.value = 0.6;
      voiceLp.frequency.setValueAtTime(TIMBRE_CONFIG.pluckCutoffStartHz, when);
      voiceLp.frequency.exponentialRampToValueAtTime(TIMBRE_CONFIG.pluckCutoffEndHz, when + dur * 0.78);
      carrier.connect(voiceLp);
      voiceLp.connect(env);

      // Hài quãng 8 rất khẽ cho độ ngân chuông mượt mà không chói vùng 2.5–4 kHz
      const halo = this.ctx.createOscillator();
      halo.type = 'sine';
      halo.frequency.setValueAtTime(freq * 2, when);
      const haloGain = this.ctx.createGain();
      haloGain.gain.setValueAtTime(EXP_RAMP_FLOOR, when);
      haloGain.gain.exponentialRampToValueAtTime(
        safeExpTarget(gainValue * 0.14),
        when + TIMBRE_CONFIG.pluckAttackSec + 0.01
      );
      haloGain.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur * 0.58);
      halo.connect(haloGain);
      haloGain.connect(voiceLp);
      halo.start(when);
      halo.stop(when + dur + 0.05);

      this.connectOutput(env, pan, 0.76, 0.44);
    } else {
      carrier.connect(env);
      this.connectOutput(env, 0, 0, 0);
    }

    carrier.start(when);
    mod.start(when);
    carrier.stop(when + dur + 0.05);
    mod.stop(when + dur + 0.05);
  }

  /** Neo hợp âm trung tính Dsus2 khi chuyển tab/lĩnh vực. */
  private playNeutralDsus2Anchor(): void {
    if (this.disposed || (this.ctx.state as string) !== 'running') return;
    const now = this.ctx.currentTime;
    try {
      this.playFmRhodesChord(DSUS2_FREQS, now + 0.01, 0.24, 1.15);
    } catch {
      // Bỏ qua nếu context vừa bị khóa
    }
  }
}
