import { midiToFreq, type PercussionKind } from './audioBuffers';
import {
  DR12_EXP_FLOOR,
  DR12_MIX_CONFIG,
  Dr12InstrumentRack,
  dbToLinear,
} from './codexInstruments';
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

/**
 * Tham số sáng tác câu nhạc, nhịp thở và humanization (v10.2b).
 * Giữ nguyên toàn bộ bộ âm sắc và mastering v10.2a.
 */
export const PHRASING_CONFIG = {
  /** Mỗi câu hỏi–đáp hoàn chỉnh dài 8 ô nhịp (128 bước 16th). */
  phraseBars: 8,
  /** Cung hòa âm tiến hóa dài 16 ô nhịp (A – A' – B – A''). */
  arcBars: 16,
  /** Độ lệch micro-timing tối đa (giây), giữ cảm giác tự nhiên không lệch nhịp. */
  maxMicroTimingSec: 0.015,
  /** Thời gian trượt cutoff khi chuyển cảnh mượt (giây). */
  sceneGlideSec: 0.56,
  /** Thời gian trượt delay khi đổi BPM (giây), tránh click. */
  delayGlideSec: 0.35,
  /** Ngưỡng độ sáng bộ lọc tối thiểu/tối đa cho biểu cảm từng nốt. */
  minBrightnessMul: 0.62,
  maxBrightnessMul: 1.38,
} as const;

export type SceneCharacterFamily = 'reading' | 'shop' | 'gacha' | 'synthesis';
export type CompStyle = 'sustained' | 'lounge' | 'anticipation' | 'ceremonial';
export type BassMotionStyle = 'pedal' | 'lyrical' | 'walking' | 'rising';

export interface SceneCharacterProfile {
  family: SceneCharacterFamily;
  compStyle: CompStyle;
  bassMotion: BassMotionStyle;
  /** Tỉ lệ nghỉ thở có chủ đích trong câu nhạc [0..1]. */
  breathRestRatio: number;
  /** Khoảng dao động độ mở bộ lọc theo đường cong câu nhạc [thấp, đỉnh]. */
  filterArchMul: readonly [number, number];
  /** Dải lực nhấn (velocity) tương đối theo câu nhạc [nhẹ, nhấn]. */
  velocityRange: readonly [number, number];
  /** Biên độ rubato micro-timing (giây) đặc trưng cho từng phân khu. */
  microTimingSec: number;
  /** Độ thưa mật độ motif trung bình mỗi 2 ô nhịp. */
  motifNotesPerPair: readonly [number, number];
  /** Giai điệu ưu tiên đi lên (tò mò/chờ đợi) hay hạ trầm (lắng/trang nghiêm). */
  contourBias: -1 | 0 | 1;
}

export const SCENE_CHARACTERS: Readonly<Record<MusicSceneId, SceneCharacterProfile>> = {
  // The Codex (sảnh đọc): sâu lắng, tập trung, dễ chịu khi nghe lâu
  arithmetic: {
    family: 'reading',
    compStyle: 'sustained',
    bassMotion: 'lyrical',
    breathRestRatio: 0.40,
    filterArchMul: [0.80, 1.12],
    velocityRange: [0.56, 0.88],
    microTimingSec: 0.009,
    motifNotesPerPair: [3, 4],
    contourBias: 0,
  },
  algebra: {
    family: 'reading',
    compStyle: 'sustained',
    bassMotion: 'lyrical',
    breathRestRatio: 0.44,
    filterArchMul: [0.76, 1.08],
    velocityRange: [0.52, 0.84],
    microTimingSec: 0.010,
    motifNotesPerPair: [3, 4],
    contourBias: 0,
  },
  geometry: {
    family: 'reading',
    compStyle: 'sustained',
    bassMotion: 'lyrical',
    breathRestRatio: 0.42,
    filterArchMul: [0.82, 1.16],
    velocityRange: [0.54, 0.86],
    microTimingSec: 0.011,
    motifNotesPerPair: [3, 5],
    contourBias: 1,
  },
  number_theory: {
    family: 'reading',
    compStyle: 'sustained',
    bassMotion: 'pedal',
    breathRestRatio: 0.48,
    filterArchMul: [0.72, 1.04],
    velocityRange: [0.50, 0.82],
    microTimingSec: 0.011,
    motifNotesPerPair: [2, 4],
    contourBias: -1,
  },
  combinatorics: {
    family: 'reading',
    compStyle: 'sustained',
    bassMotion: 'walking',
    breathRestRatio: 0.36,
    filterArchMul: [0.80, 1.14],
    velocityRange: [0.56, 0.88],
    microTimingSec: 0.008,
    motifNotesPerPair: [3, 5],
    contourBias: 1,
  },
  analysis: {
    family: 'reading',
    compStyle: 'sustained',
    bassMotion: 'pedal',
    breathRestRatio: 0.54,
    filterArchMul: [0.70, 1.02],
    velocityRange: [0.46, 0.78],
    microTimingSec: 0.013,
    motifNotesPerPair: [2, 3],
    contourBias: 0,
  },
  // Ghép bộ (Synthesis Codex): trang nghiêm, huyền bí, nhiều khoảng lặng vang vọng
  history: {
    family: 'synthesis',
    compStyle: 'ceremonial',
    bassMotion: 'pedal',
    breathRestRatio: 0.62,
    filterArchMul: [0.64, 0.96],
    velocityRange: [0.46, 0.80],
    microTimingSec: 0.014,
    motifNotesPerPair: [2, 3],
    contourBias: -1,
  },
  // Axiom Shop: tinh tế, hơi tò mò, mời gọi nhưng không ồn ào
  axiom_shop: {
    family: 'shop',
    compStyle: 'lounge',
    bassMotion: 'walking',
    breathRestRatio: 0.38,
    filterArchMul: [0.82, 1.18],
    velocityRange: [0.54, 0.86],
    microTimingSec: 0.011,
    motifNotesPerPair: [3, 5],
    contourBias: 1,
  },
  // Gacha: chờ đợi, nâng nhịp rồi bung sáng dịu khi lộ thẻ hiếm
  gacha: {
    family: 'gacha',
    compStyle: 'anticipation',
    bassMotion: 'rising',
    breathRestRatio: 0.26,
    filterArchMul: [0.86, 1.32],
    velocityRange: [0.60, 0.98],
    microTimingSec: 0.008,
    motifNotesPerPair: [4, 6],
    contourBias: 1,
  },
};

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
    bpms: [96, 96, 96],
    cycleSecs: [50, 62, 74],
    swing: 0.55,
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

/**
 * Biến thể hòa âm cho cung 16 ô nhịp (A: 0–3, A': 4–7, B: 8–11, A'': 12–15)
 * giúp xóa cảm giác vòng lặp 4 ô nhịp máy móc nhưng vẫn neo êm quanh tâm giọng D.
 */
const SCENE_VARIATION_CHORDS: Readonly<
  Record<
    MusicSceneId,
    {
      aPrime: readonly [BarChordSpec, BarChordSpec, BarChordSpec, BarChordSpec];
      bSection: readonly [BarChordSpec, BarChordSpec, BarChordSpec, BarChordSpec];
      aReturn: readonly [BarChordSpec, BarChordSpec, BarChordSpec, BarChordSpec];
    }
  >
> = {
  arithmetic: {
    aPrime: [
      { bassHz: 73.42, chordHz: [146.83, 185.0, 220.0, 329.63], padHz: [220.0, 329.63, 369.99] }, // Dadd9 open
      { bassHz: 123.47, chordHz: [196.0, 246.94, 293.66, 369.99], padHz: [246.94, 293.66, 369.99] }, // Bm7/G color
      { bassHz: 98.0, chordHz: [196.0, 220.0, 293.66, 329.63], padHz: [220.0, 293.66, 392.0] }, // Gsus2
      { bassHz: 110.0, chordHz: [164.81, 220.0, 246.94, 329.63], padHz: [196.0, 220.0, 329.63] }, // A7sus4
    ],
    bSection: [
      { bassHz: 123.47, chordHz: [146.83, 185.0, 220.0, 293.66], padHz: [185.0, 220.0, 293.66] }, // Bm7
      { bassHz: 87.31, chordHz: [174.61, 220.0, 261.63, 329.63], padHz: [220.0, 261.63, 329.63] }, // Fmaj7
      { bassHz: 65.41, chordHz: [196.0, 246.94, 293.66, 329.63], padHz: [196.0, 293.66, 329.63] }, // Cmaj9
      { bassHz: 110.0, chordHz: [164.81, 196.0, 220.0, 293.66], padHz: [196.0, 220.0, 329.63] }, // A9sus4
    ],
    aReturn: [
      { bassHz: 73.42, chordHz: [146.83, 185.0, 220.0, 293.66], padHz: [220.0, 293.66, 369.99] }, // Dadd9
      { bassHz: 98.0, chordHz: [196.0, 246.94, 293.66, 329.63], padHz: [246.94, 293.66, 392.0] }, // G6
      { bassHz: 82.41, chordHz: [164.81, 196.0, 246.94, 293.66], padHz: [196.0, 246.94, 329.63] }, // Em7
      { bassHz: 110.0, chordHz: [164.81, 220.0, 293.66, 329.63], padHz: [164.81, 220.0, 329.63] }, // Asus4
    ],
  },
  algebra: {
    aPrime: [
      { bassHz: 73.42, chordHz: [174.61, 220.0, 261.63, 329.63], padHz: [220.0, 261.63, 349.23] }, // Dm9
      { bassHz: 82.41, chordHz: [164.81, 196.0, 246.94, 293.66], padHz: [196.0, 246.94, 329.63] }, // Em7
      { bassHz: 98.0, chordHz: [196.0, 220.0, 293.66, 349.23], padHz: [220.0, 293.66, 349.23] }, // Gm9/G7sus
      { bassHz: 110.0, chordHz: [164.81, 196.0, 261.63, 329.63], padHz: [196.0, 261.63, 329.63] }, // Am7
    ],
    bSection: [
      { bassHz: 116.54, chordHz: [174.61, 220.0, 261.63, 293.66], padHz: [220.0, 261.63, 349.23] }, // Bbmaj9
      { bassHz: 65.41, chordHz: [196.0, 246.94, 293.66, 329.63], padHz: [196.0, 261.63, 329.63] }, // Cadd9
      { bassHz: 87.31, chordHz: [174.61, 220.0, 246.94, 329.63], padHz: [220.0, 246.94, 329.63] }, // Fmaj7#11
      { bassHz: 82.41, chordHz: [164.81, 220.0, 246.94, 329.63], padHz: [164.81, 220.0, 329.63] }, // Esus4
    ],
    aReturn: [
      { bassHz: 73.42, chordHz: [146.83, 174.61, 220.0, 329.63], padHz: [174.61, 220.0, 329.63] }, // Dm9
      { bassHz: 98.0, chordHz: [196.0, 246.94, 293.66, 349.23], padHz: [196.0, 246.94, 349.23] }, // G7
      { bassHz: 110.0, chordHz: [164.81, 220.0, 261.63, 293.66], padHz: [164.81, 220.0, 293.66] }, // Am11
      { bassHz: 73.42, chordHz: [146.83, 164.81, 220.0, 293.66], padHz: [146.83, 220.0, 329.63] }, // Dsus2
    ],
  },
  geometry: {
    aPrime: [
      { bassHz: 73.42, chordHz: [185.0, 220.0, 277.18, 329.63], padHz: [220.0, 277.18, 369.99] }, // Dmaj9
      { bassHz: 92.5, chordHz: [185.0, 220.0, 246.94, 329.63], padHz: [220.0, 277.18, 329.63] }, // F#m11
      { bassHz: 98.0, chordHz: [185.0, 246.94, 293.66, 369.99], padHz: [246.94, 293.66, 369.99] }, // Gmaj7
      { bassHz: 82.41, chordHz: [164.81, 207.65, 277.18, 329.63], padHz: [207.65, 277.18, 329.63] }, // E6
    ],
    bSection: [
      { bassHz: 123.47, chordHz: [146.83, 185.0, 220.0, 277.18], padHz: [185.0, 220.0, 369.99] }, // Bm9
      { bassHz: 98.0, chordHz: [185.0, 220.0, 246.94, 369.99], padHz: [220.0, 246.94, 369.99] }, // Gmaj9#11
      { bassHz: 92.5, chordHz: [185.0, 220.0, 277.18, 329.63], padHz: [220.0, 277.18, 329.63] }, // F#m7
      { bassHz: 110.0, chordHz: [164.81, 220.0, 246.94, 369.99], padHz: [164.81, 246.94, 329.63] }, // A13sus
    ],
    aReturn: [
      { bassHz: 73.42, chordHz: [185.0, 220.0, 277.18, 369.99], padHz: [220.0, 277.18, 369.99] }, // Dmaj7
      { bassHz: 82.41, chordHz: [164.81, 207.65, 246.94, 329.63], padHz: [207.65, 246.94, 329.63] }, // E/D
      { bassHz: 110.0, chordHz: [164.81, 220.0, 246.94, 293.66], padHz: [220.0, 246.94, 329.63] }, // Asus4
      { bassHz: 73.42, chordHz: [146.83, 185.0, 220.0, 329.63], padHz: [185.0, 220.0, 369.99] }, // Dadd9
    ],
  },
  number_theory: {
    aPrime: [
      { bassHz: 73.42, chordHz: [146.83, 174.61, 220.0, 261.63], padHz: [174.61, 220.0, 293.66] }, // Dm7
      { bassHz: 65.41, chordHz: [196.0, 233.08, 261.63, 293.66], padHz: [196.0, 233.08, 349.23] }, // Gm/C
      { bassHz: 116.54, chordHz: [174.61, 220.0, 233.08, 293.66], padHz: [220.0, 233.08, 349.23] }, // Bbmaj7
      { bassHz: 110.0, chordHz: [164.81, 220.0, 261.63, 293.66], padHz: [164.81, 220.0, 293.66] }, // Am11
    ],
    bSection: [
      { bassHz: 98.0, chordHz: [146.83, 174.61, 233.08, 293.66], padHz: [196.0, 233.08, 293.66] }, // Gm7
      { bassHz: 87.31, chordHz: [174.61, 220.0, 261.63, 293.66], padHz: [174.61, 220.0, 329.63] }, // Fadd9
      { bassHz: 116.54, chordHz: [174.61, 220.0, 261.63, 349.23], padHz: [220.0, 261.63, 349.23] }, // Bbmaj9
      { bassHz: 110.0, chordHz: [164.81, 196.0, 220.0, 293.66], padHz: [164.81, 220.0, 329.63] }, // A7sus4
    ],
    aReturn: [
      { bassHz: 73.42, chordHz: [146.83, 174.61, 220.0, 261.63], padHz: [174.61, 220.0, 293.66] }, // Dm7
      { bassHz: 98.0, chordHz: [174.61, 196.0, 233.08, 293.66], padHz: [196.0, 233.08, 293.66] }, // Gm7
      { bassHz: 110.0, chordHz: [164.81, 220.0, 261.63, 329.63], padHz: [164.81, 220.0, 329.63] }, // Am7
      { bassHz: 73.42, chordHz: [146.83, 220.0, 261.63, 293.66], padHz: [146.83, 220.0, 293.66] }, // Dm7 open
    ],
  },
  combinatorics: {
    aPrime: [
      { bassHz: 73.42, chordHz: [174.61, 220.0, 261.63, 329.63], padHz: [220.0, 261.63, 349.23] }, // Dm9
      { bassHz: 87.31, chordHz: [174.61, 220.0, 261.63, 329.63], padHz: [220.0, 261.63, 329.63] }, // Fmaj7
      { bassHz: 65.41, chordHz: [196.0, 261.63, 293.66, 329.63], padHz: [196.0, 261.63, 329.63] }, // Cadd9
      { bassHz: 110.0, chordHz: [164.81, 220.0, 261.63, 293.66], padHz: [164.81, 220.0, 293.66] }, // Am11
    ],
    bSection: [
      { bassHz: 116.54, chordHz: [174.61, 220.0, 261.63, 293.66], padHz: [220.0, 261.63, 349.23] }, // Bbmaj9
      { bassHz: 98.0, chordHz: [196.0, 220.0, 261.63, 293.66], padHz: [196.0, 261.63, 293.66] }, // Gsus4
      { bassHz: 82.41, chordHz: [164.81, 196.0, 246.94, 293.66], padHz: [196.0, 246.94, 329.63] }, // Em7
      { bassHz: 110.0, chordHz: [164.81, 196.0, 261.63, 329.63], padHz: [196.0, 261.63, 329.63] }, // Am7/C
    ],
    aReturn: [
      { bassHz: 73.42, chordHz: [146.83, 174.61, 220.0, 329.63], padHz: [220.0, 261.63, 349.23] }, // Dm9
      { bassHz: 65.41, chordHz: [196.0, 261.63, 293.66, 329.63], padHz: [196.0, 261.63, 329.63] }, // Cadd9
      { bassHz: 98.0, chordHz: [196.0, 220.0, 293.66, 329.63], padHz: [196.0, 293.66, 329.63] }, // G6sus
      { bassHz: 73.42, chordHz: [146.83, 164.81, 220.0, 293.66], padHz: [146.83, 220.0, 329.63] }, // Dsus2
    ],
  },
  analysis: {
    aPrime: [
      { bassHz: 73.42, chordHz: [146.83, 164.81, 220.0, 261.63], padHz: [174.61, 220.0, 329.63] }, // Dm9
      { bassHz: 87.31, chordHz: [174.61, 220.0, 246.94, 329.63], padHz: [220.0, 246.94, 329.63] }, // Fmaj7#11
      { bassHz: 82.41, chordHz: [164.81, 196.0, 246.94, 293.66], padHz: [196.0, 246.94, 329.63] }, // Em7
      { bassHz: 110.0, chordHz: [164.81, 196.0, 220.0, 293.66], padHz: [196.0, 220.0, 329.63] }, // Am11
    ],
    bSection: [
      { bassHz: 65.41, chordHz: [196.0, 246.94, 293.66, 329.63], padHz: [196.0, 246.94, 329.63] }, // Cmaj9
      { bassHz: 98.0, chordHz: [196.0, 246.94, 293.66, 329.63], padHz: [246.94, 293.66, 349.23] }, // G6
      { bassHz: 110.0, chordHz: [164.81, 220.0, 261.63, 329.63], padHz: [164.81, 220.0, 329.63] }, // Am7
      { bassHz: 87.31, chordHz: [174.61, 220.0, 261.63, 329.63], padHz: [174.61, 220.0, 329.63] }, // Fmaj7
    ],
    aReturn: [
      { bassHz: 73.42, chordHz: [146.83, 174.61, 220.0, 293.66], padHz: [174.61, 220.0, 293.66] }, // Dm7
      { bassHz: 110.0, chordHz: [164.81, 196.0, 246.94, 293.66], padHz: [196.0, 246.94, 329.63] }, // Am9
      { bassHz: 98.0, chordHz: [196.0, 220.0, 293.66, 329.63], padHz: [196.0, 293.66, 349.23] }, // Gsus2
      { bassHz: 73.42, chordHz: [146.83, 164.81, 220.0, 293.66], padHz: [146.83, 220.0, 293.66] }, // Dsus2
    ],
  },
  // Synthesis Codex (Ghép bộ): cung trang nghiêm, quãng 5 mở & sắc thái cổ điển huyền bí
  history: {
    aPrime: [
      { bassHz: 73.42, chordHz: [146.83, 220.0, 293.66, 329.63], padHz: [146.83, 220.0, 329.63] }, // D5(add9)
      { bassHz: 110.0, chordHz: [164.81, 220.0, 293.66, 329.63], padHz: [164.81, 220.0, 293.66] }, // A5sus4
      { bassHz: 123.47, chordHz: [146.83, 185.0, 220.0, 293.66], padHz: [185.0, 220.0, 293.66] }, // Bm7
      { bassHz: 98.0, chordHz: [146.83, 196.0, 220.0, 293.66], padHz: [196.0, 220.0, 293.66] }, // Gsus2
    ],
    bSection: [
      { bassHz: 73.42, chordHz: [146.83, 174.61, 220.0, 293.66], padHz: [174.61, 220.0, 293.66] }, // Dm solemn pivot
      { bassHz: 116.54, chordHz: [146.83, 174.61, 220.0, 293.66], padHz: [174.61, 220.0, 349.23] }, // Bbmaj7
      { bassHz: 82.41, chordHz: [164.81, 220.0, 246.94, 329.63], padHz: [164.81, 220.0, 329.63] }, // Esus4
      { bassHz: 110.0, chordHz: [164.81, 220.0, 246.94, 293.66], padHz: [164.81, 220.0, 293.66] }, // A open fifth sus
    ],
    aReturn: [
      { bassHz: 73.42, chordHz: [146.83, 220.0, 293.66, 369.99], padHz: [146.83, 220.0, 369.99] }, // D5(add3) quiet reveal
      { bassHz: 123.47, chordHz: [146.83, 185.0, 220.0, 329.63], padHz: [185.0, 220.0, 329.63] }, // Bm9
      { bassHz: 98.0, chordHz: [146.83, 196.0, 246.94, 293.66], padHz: [196.0, 246.94, 293.66] }, // Gmaj
      { bassHz: 73.42, chordHz: [146.83, 164.81, 220.0, 293.66], padHz: [146.83, 220.0, 329.63] }, // Dsus2 cadence
    ],
  },
  // Axiom Shop: lounge tinh tế, tò mò, có điểm dừng mời gọi
  axiom_shop: {
    aPrime: [
      { bassHz: 73.42, chordHz: [185.0, 220.0, 277.18, 329.63], padHz: [220.0, 277.18, 369.99] }, // Dmaj9
      { bassHz: 82.41, chordHz: [164.81, 196.0, 246.94, 293.66], padHz: [196.0, 246.94, 329.63] }, // Em7
      { bassHz: 92.5, chordHz: [185.0, 220.0, 246.94, 329.63], padHz: [220.0, 277.18, 329.63] }, // F#m11
      { bassHz: 98.0, chordHz: [185.0, 220.0, 246.94, 329.63], padHz: [196.0, 246.94, 329.63] }, // Gmaj9/A color
    ],
    bSection: [
      { bassHz: 98.0, chordHz: [185.0, 246.94, 293.66, 369.99], padHz: [246.94, 293.66, 369.99] }, // Gmaj7 lift
      { bassHz: 92.5, chordHz: [185.0, 220.0, 277.18, 329.63], padHz: [220.0, 277.18, 329.63] }, // F#m7
      { bassHz: 82.41, chordHz: [164.81, 196.0, 246.94, 369.99], padHz: [196.0, 246.94, 369.99] }, // Em9 curious
      { bassHz: 110.0, chordHz: [164.81, 220.0, 246.94, 329.63], padHz: [185.0, 246.94, 329.63] }, // A9sus4 inviting
    ],
    aReturn: [
      { bassHz: 73.42, chordHz: [146.83, 185.0, 220.0, 329.63], padHz: [220.0, 277.18, 369.99] }, // Dadd9
      { bassHz: 123.47, chordHz: [146.83, 185.0, 220.0, 293.66], padHz: [185.0, 220.0, 293.66] }, // Bm7
      { bassHz: 98.0, chordHz: [185.0, 196.0, 246.94, 329.63], padHz: [196.0, 246.94, 369.99] }, // Gmaj13
      { bassHz: 110.0, chordHz: [164.81, 185.0, 246.94, 277.18], padHz: [185.0, 246.94, 329.63] }, // A6add9
    ],
  },
  // Gacha: nâng bậc lydian tạo cảm giác chờ đợi trước khi bung sáng
  gacha: {
    aPrime: [
      { bassHz: 73.42, chordHz: [185.0, 220.0, 277.18, 369.99], padHz: [220.0, 277.18, 369.99] }, // Dmaj7
      { bassHz: 92.5, chordHz: [185.0, 220.0, 277.18, 329.63], padHz: [220.0, 277.18, 329.63] }, // F#m7
      { bassHz: 98.0, chordHz: [185.0, 246.94, 277.18, 369.99], padHz: [246.94, 277.18, 369.99] }, // Gmaj7#11
      { bassHz: 110.0, chordHz: [164.81, 220.0, 277.18, 369.99], padHz: [220.0, 277.18, 369.99] }, // A13
    ],
    bSection: [
      { bassHz: 82.41, chordHz: [164.81, 207.65, 246.94, 369.99], padHz: [207.65, 246.94, 369.99] }, // Eadd9/D
      { bassHz: 92.5, chordHz: [185.0, 220.0, 246.94, 369.99], padHz: [220.0, 246.94, 369.99] }, // F#m11
      { bassHz: 98.0, chordHz: [185.0, 246.94, 293.66, 369.99], padHz: [246.94, 293.66, 369.99] }, // Gmaj7
      { bassHz: 123.47, chordHz: [146.83, 185.0, 220.0, 329.63], padHz: [220.0, 277.18, 369.99] }, // Bm9 rising
    ],
    aReturn: [
      { bassHz: 73.42, chordHz: [185.0, 220.0, 277.18, 329.63], padHz: [220.0, 277.18, 369.99] }, // Dmaj9
      { bassHz: 82.41, chordHz: [164.81, 207.65, 246.94, 329.63], padHz: [207.65, 246.94, 329.63] }, // Eadd9
      { bassHz: 98.0, chordHz: [185.0, 246.94, 277.18, 369.99], padHz: [246.94, 277.18, 369.99] }, // Gmaj7#11
      { bassHz: 110.0, chordHz: [164.81, 220.0, 246.94, 369.99], padHz: [220.0, 246.94, 369.99] }, // A6sus poised
    ],
  },
};

/**
 * Lấy hợp âm theo cung tiến hóa 16 ô nhịp (A: 0–3, A': 4–7, B: 8–11, A'': 12–15).
 */
export function getEvolvingBarChord(scene: MusicSceneId, barIndex: number): BarChordSpec {
  const arcBar = ((Math.floor(barIndex) % PHRASING_CONFIG.arcBars) + PHRASING_CONFIG.arcBars) % PHRASING_CONFIG.arcBars;
  const sub = arcBar % 4;
  if (arcBar < 4) return SCENE_CHORD_PROGRESSIONS[scene][sub];
  const vars = SCENE_VARIATION_CHORDS[scene];
  if (arcBar < 8) return vars.aPrime[sub];
  if (arcBar < 12) return vars.bSection[sub];
  return vars.aReturn[sub];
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

function cosineEase(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * clamped);
}

function interpolatePhaseCurve(values: readonly number[], phaseIndex: number, progress: number): number {
  const n = values.length;
  const curr = values[phaseIndex];
  if (progress <= 0.5) {
    const prev = values[(phaseIndex - 1 + n) % n];
    const startVal = (prev + curr) * 0.5;
    return startVal + (curr - startVal) * cosineEase(progress * 2);
  }
  const next = values[(phaseIndex + 1) % n];
  const endVal = (curr + next) * 0.5;
  return curr + (endVal - curr) * cosineEase((progress - 0.5) * 2);
}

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
    density: Math.max(0, Math.min(1, interpolatePhaseCurve(PHASE_DENSITY, phaseIndex, progress))),
    brightness: Math.max(
      0.55,
      Math.min(1.15, interpolatePhaseCurve(PHASE_BRIGHTNESS, phaseIndex, progress))
    ),
  };
}

export type MotifRole = 'question' | 'answer' | 'question_echo' | 'answer_cadence';

export interface MotifNoteEvent {
  /** Ô nhịp tương đối trong câu 8 ô nhịp [0..7]. */
  bar: number;
  /** Bước 16th trong ô nhịp [0..15]. */
  step: number;
  /** Bậc trong mode [0..5]. */
  degree: number;
  /** Dịch quãng tám cộng thêm trên nền mặc định (2). */
  octaveShift: 0 | 1 | -1;
  /** Độ dài tương đối (số bước 16th ngân). */
  durSteps: number;
  /** Độ mạnh biểu cảm tương đối [0.55..1.15]. */
  accent: number;
  /** Hướng giai điệu so với nốt trước (-1 giảm, 0 giữ, +1 tăng). */
  contourDir: -1 | 0 | 1;
  role: MotifRole;
}

export interface MotifPhrase {
  scene: MusicSceneId;
  mode: MusicScaleMode;
  cycleIndex: number;
  bars: 8;
  events: MotifNoteEvent[];
}

/**
 * Đường cong động lực tự nhiên của 1 câu nhạc (lên cao trào nhỏ rồi lắng xuống).
 */
export function computePhraseArch(phrasePos: number): number {
  const p = Math.max(0, Math.min(1, phrasePos));
  // Đỉnh hơi lệch về 0.46 như cách lấy hơi & nhả câu của nghệ sĩ piano
  const skew = Math.pow(p, 0.88);
  return 0.58 + 0.42 * Math.sin(Math.PI * skew);
}

const QUESTION_RHYTHM_SLOTS: Readonly<Record<SceneCharacterFamily, readonly (readonly [number, number])[]>> = {
  reading: [
    [0, 0], [0, 6], [0, 12], [1, 2], [1, 8],
  ],
  shop: [
    [0, 2], [0, 6], [0, 11], [1, 2], [1, 6], [1, 10],
  ],
  gacha: [
    [0, 0], [0, 4], [0, 8], [0, 12], [1, 2], [1, 6], [1, 10],
  ],
  synthesis: [
    [0, 0], [0, 8], [1, 4], [1, 10],
  ],
};

function clampDegree(deg: number): number {
  return Math.max(0, Math.min(5, Math.round(deg)));
}

/**
 * Sáng tác 1 câu nhạc 8 ô nhịp có cấu trúc hỏi–đáp, khoảng nghỉ tự nhiên và biến tấu theo chu kỳ.
 */
export function buildMotifPhrase(
  scene: MusicSceneId,
  mode: MusicScaleMode,
  cycleIndex: number,
  baseSeed = 2026
): MotifPhrase {
  const char = SCENE_CHARACTERS[scene];
  const safeCycle = Math.max(0, Math.floor(cycleIndex));
  const seed = (baseSeed + safeCycle * 7919 + MUSIC_SCENES.indexOf(scene) * 353) >>> 0;
  const rng = localNoiseRng(seed);

  const [minNotes, maxNotes] = char.motifNotesPerPair;
  const targetCount =
    minNotes + (maxNotes > minNotes ? Math.floor(rng() * (maxNotes - minNotes + 1)) : 0);

  const slotsPool = QUESTION_RHYTHM_SLOTS[char.family];
  const chosenSlots: Array<[number, number]> = [];
  const rotatedStart = safeCycle % Math.max(1, slotsPool.length);
  for (let i = 0; i < slotsPool.length && chosenSlots.length < targetCount; i++) {
    const slot = slotsPool[(i + rotatedStart) % slotsPool.length];
    chosenSlots.push([slot[0], slot[1]]);
  }
  chosenSlots.sort((a, b) => a[0] * 16 + a[1] - (b[0] * 16 + b[1]));
  if (chosenSlots.length === 0) {
    chosenSlots.push([0, 0], [1, 4]);
  }

  // Tạo motif "Câu hỏi" (Antecedent): mở bằng bước êm và kết ở bậc lửng (khác 0)
  const startDeg = clampDegree(
    char.contourBias > 0 ? 1 + Math.floor(rng() * 2) : char.contourBias < 0 ? 3 + Math.floor(rng() * 2) : 2
  );
  let deg = startDeg;
  const qBase: Array<{ bar: number; step: number; degree: number; octaveShift: 0 | 1 | -1 }> = [];
  for (let i = 0; i < chosenSlots.length; i++) {
    if (i > 0) {
      deg = nextMarkovState(mode, deg, rng);
      if (char.contourBias !== 0 && i === chosenSlots.length - 1) {
        deg = clampDegree(deg + char.contourBias);
      }
    }
    const isLast = i === chosenSlots.length - 1;
    // Giữ câu hỏi mở lơ lửng trên bậc 1, 2, 3 hoặc 4 (không đóng vội về bậc 0)
    const finalDeg = isLast && deg === 0 ? 2 : deg;
    const octaveShift: 0 | 1 | -1 =
      char.family === 'gacha' && finalDeg >= 4 && rng() > 0.45
        ? 1
        : char.family === 'synthesis' && rng() > 0.6
          ? -1
          : 0;
    qBase.push({
      bar: chosenSlots[i][0],
      step: chosenSlots[i][1],
      degree: finalDeg,
      octaveShift,
    });
  }

  const events: MotifNoteEvent[] = [];
  const pushWithContour = (
    bar: number,
    step: number,
    degree: number,
    octaveShift: 0 | 1 | -1,
    durSteps: number,
    accent: number,
    role: MotifRole
  ) => {
    const prev = events[events.length - 1];
    const prevPitch = prev ? prev.degree + prev.octaveShift * 6 : degree + octaveShift * 6;
    const currPitch = degree + octaveShift * 6;
    const contourDir: -1 | 0 | 1 =
      currPitch > prevPitch ? 1 : currPitch < prevPitch ? -1 : 0;
    events.push({
      bar,
      step,
      degree: clampDegree(degree),
      octaveShift,
      durSteps,
      accent: Math.max(0.55, Math.min(1.15, accent)),
      contourDir,
      role,
    });
  };

  // 1) Bars 0–1: Question (câu hỏi)
  qBase.forEach((n, idx) => {
    const isPeak = idx === qBase.length - 1;
    pushWithContour(
      n.bar,
      n.step,
      n.degree,
      n.octaveShift,
      isPeak ? 9 : char.family === 'synthesis' ? 11 : 6,
      isPeak ? 0.96 : 0.78 + (idx / Math.max(1, qBase.length)) * 0.14,
      'question'
    );
  });

  // 2) Bars 2–3: Answer (câu trả lời — đảo nhẹ hướng, trượt 2 bước có duyên & hạ về 0 hoặc 4)
  const answerShift = char.family === 'shop' ? 1 : 0;
  const cycleMutation = safeCycle % 3 === 1 ? -1 : safeCycle % 3 === 2 ? 1 : 0;
  qBase.forEach((n, idx) => {
    // Nghỉ thở: ở nhịp trả lời có thể bỏ bớt 1 nốt giữa để thoáng hơn
    if (qBase.length >= 4 && idx === 1 && rng() < char.breathRestRatio * 0.65) {
      return;
    }
    const isLast = idx === qBase.length - 1;
    const rawStep = Math.min(isLast ? 8 : 14, n.step + answerShift * 2);
    const bar = n.bar + 2;
    const mirroredDeg = isLast
      ? safeCycle % 2 === 0
        ? 0
        : 4
      : clampDegree(5 - n.degree + cycleMutation);
    const safeDeg = mirroredDeg === n.degree ? clampDegree(n.degree - 1) : mirroredDeg;
    const oct: 0 | 1 | -1 = char.family === 'synthesis' && isLast ? -1 : n.octaveShift === 1 && isLast ? 0 : n.octaveShift;
    pushWithContour(
      bar,
      rawStep,
      safeDeg,
      oct,
      isLast ? 12 : char.family === 'synthesis' ? 11 : 6,
      isLast ? 0.74 : 0.80 + (idx % 2 === 0 ? 0.08 : -0.06),
      'answer'
    );
  });

  // 3) Bars 4–5: Question Echo (lặp biến tấu — hơi mở cao hoặc dãn ra làm cao trào nhỏ)
  const echoLift = char.family === 'gacha' || char.family === 'shop' ? 1 : safeCycle % 2;
  qBase.forEach((n, idx) => {
    if (char.family === 'synthesis' && idx === 1) return;
    const isLast = idx === qBase.length - 1;
    const shiftedDeg = clampDegree(n.degree + (isLast ? echoLift : cycleMutation));
    const liftOct: 0 | 1 | -1 =
      isLast && (char.family === 'gacha' || (scene === 'geometry' && safeCycle % 2 === 1))
        ? 1
        : n.octaveShift;
    const step = isLast ? Math.min(12, n.step + 2) : n.step;
    pushWithContour(
      n.bar + 4,
      step,
      shiftedDeg,
      liftOct,
      isLast ? 10 : 7,
      isLast ? 1.06 : 0.86 + (idx === 0 ? 0.06 : 0),
      'question_echo'
    );
  });

  // 4) Bars 6–7: Answer Cadence (lắng xuống, chừa khoảng thở rõ ràng từ bước >= 10 của ô 7)
  const cadenceCount = Math.max(2, Math.min(qBase.length, char.family === 'synthesis' ? 2 : 3));
  for (let i = 0; i < cadenceCount; i++) {
    const src = qBase[i];
    const isLast = i === cadenceCount - 1;
    const bar = isLast ? 7 : 6;
    const step = isLast ? (char.family === 'synthesis' ? 0 : 2) : Math.min(10, src.step + (i * 2));
    const resolveDeg = isLast ? 0 : clampDegree(Math.max(1, src.degree - 1));
    pushWithContour(
      bar,
      step,
      resolveDeg,
      char.family === 'synthesis' && isLast ? -1 : 0,
      isLast ? 14 : 8,
      isLast ? 0.64 : 0.72,
      'answer_cadence'
    );
  }

  return {
    scene,
    mode,
    cycleIndex: safeCycle,
    bars: 8,
    events,
  };
}

export type HumanizeRole = 'kick' | 'rim' | 'hat' | 'bass' | 'pad' | 'rhodes' | 'pluck';

export interface HumanizeInput {
  scene: MusicSceneId;
  role: HumanizeRole;
  step: number;
  phrasePos: number;
  contourDir?: -1 | 0 | 1;
  randomSigned: number; // [-1, 1]
}

export interface HumanizeResult {
  timeOffsetSec: number;
  velocity: number;
  brightnessMul: number;
}

/**
 * Biến thiên micro-timing, lực nhấn và độ mở bộ lọc mang hơi thở "con người".
 */
export function computeHumanizedNote(input: HumanizeInput): HumanizeResult {
  const char = SCENE_CHARACTERS[input.scene];
  const arch = computePhraseArch(input.phrasePos);
  const contour = input.contourDir ?? 0;
  const jitter = Math.max(-1, Math.min(1, input.randomSigned));

  // Micro-timing: nốt đi lên hơi tiến nhẹ, nốt lắng rơi nhẹ sau phách; nhạc cụ gõ lơi nhẹ
  const roleBaseLag =
    input.role === 'rim'
      ? 0.004
      : input.role === 'hat'
        ? 0.003
        : input.role === 'rhodes'
          ? 0.002
          : input.role === 'kick' || input.role === 'bass'
            ? -0.001
            : 0;
  const contourShift = input.role === 'pluck' ? -contour * 0.0045 : 0;
  const rawOffset =
    roleBaseLag + contourShift + jitter * char.microTimingSec * (input.role === 'kick' ? 0.25 : 0.65);
  const timeOffsetSec = Math.max(
    -PHRASING_CONFIG.maxMicroTimingSec,
    Math.min(PHRASING_CONFIG.maxMicroTimingSec, rawOffset)
  );

  // Trọng âm theo phách trong ô nhịp + đường cong câu nhạc
  const metricWeight =
    input.step === 0 ? 1.0 : input.step === 8 ? 0.92 : input.step % 4 === 0 ? 0.86 : 0.72;
  const [vMin, vMax] = char.velocityRange;
  const normEnergy = Math.max(0, Math.min(1, arch * 0.72 + metricWeight * 0.28 + contour * 0.06));
  const velocity = Math.max(
    0.36,
    Math.min(1.08, vMin + (vMax - vMin) * normEnergy + jitter * 0.05)
  );

  // Độ mở bộ lọc theo từng nốt/từng đoạn tạo cao trào nhỏ rồi lắng xuống
  const [bMin, bMax] = char.filterArchMul;
  const brightnessMul = Math.max(
    PHRASING_CONFIG.minBrightnessMul,
    Math.min(
      PHRASING_CONFIG.maxBrightnessMul,
      bMin + (bMax - bMin) * (arch * 0.82 + (contour > 0 ? 0.14 : contour < 0 ? -0.06 : 0.04)) +
        jitter * 0.04
    )
  );

  return { timeOffsetSec, velocity, brightnessMul };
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

/**
 * Cấu hình Two Clocks & hiệu ứng chuyển vùng DR12 (v10.3b-1).
 */
export const DR12_SCHEDULER_CONFIG = {
  lookaheadMs: 25,
  scheduleAheadSec: 0.12,
  axiomShopBpm: 96,
  axiomShopSwing: 0.55,
  rhodesStrumSec: 0.018,
  zoneCrossfadeSec: 0.7,
  gachaDuckSec: 0.25,
  musicBoxDoubleStartBar: 8, // 0-indexed: B9 trở đi
  musicBoxDoubleMinMidi: 79, // G5
} as const;

export const GACHA_DUCK_6DB_GAIN = dbToLinear(-6);
export const AXIOM_SHOP_BARS = 16;
export const AXIOM_SHOP_FULL_BARS = 40;

export type AxiomShopSection = 'A' | 'A_prime' | 'B' | 'bridge' | 'return';

const NOTE_BASE_SEMITONES: Readonly<Record<string, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

/** Chuyển tên nốt chuẩn (vd 'F2', 'C#4', 'Db5', 'Gb2') sang số MIDI chính xác. */
export function noteToMidi(note: string): number {
  const match = /^([A-G])([#b]?)(-?\d)$/.exec(note.trim());
  if (!match) {
    throw new Error(`Invalid note name: ${note}`);
  }
  const base = NOTE_BASE_SEMITONES[match[1]];
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
  const octave = Number(match[3]);
  return (octave + 1) * 12 + base + accidental;
}

export type Dr12ChordName =
  | 'Fmaj9'
  | 'G6/F'
  | 'Em7(11)'
  | 'Am9'
  | 'Dm9_open'
  | 'Bbmaj9_clean'
  | 'C9sus4_open'
  | 'A7alt_soft'
  | 'Bbm9'
  | 'Gm9'
  | 'Gb9'
  | 'G13sus4(9)'
  | 'Bbmaj9(#11)'
  | 'Fmaj9(#11)'
  | 'Fmaj13(#11)';

/** 12 voicing mở lõi tông F + 3 voicing mở rộng cho The Codex & Gacha. */
export const DR12_VOICINGS: Readonly<Record<Dr12ChordName, readonly string[]>> = {
  Fmaj9: ['F2', 'E3', 'G3', 'A3', 'C4'],
  'G6/F': ['F2', 'E3', 'G3', 'B3', 'D4'],
  'Em7(11)': ['E2', 'D3', 'G3', 'A3', 'B3'],
  Am9: ['A2', 'G3', 'B3', 'C4', 'E4'],
  Dm9_open: ['D2', 'C3', 'F3', 'A3', 'E4'],
  Bbmaj9_clean: ['Bb2', 'A3', 'D4', 'F4'],
  C9sus4_open: ['C2', 'Bb2', 'F3', 'A3', 'D4'],
  A7alt_soft: ['A2', 'G3', 'C#4', 'F4'],
  Bbm9: ['Bb2', 'Ab3', 'Db4', 'F4', 'C5'],
  Gm9: ['G2', 'F3', 'Bb3', 'D4', 'A4'],
  Gb9: ['Gb2', 'E3', 'Bb3', 'Db4', 'Ab4'],
  'G13sus4(9)': ['G2', 'F3', 'A3', 'C4', 'E4'],
  'Bbmaj9(#11)': ['Bb2', 'A3', 'C4', 'D4', 'E4'],
  'Fmaj9(#11)': ['F2', 'E3', 'G3', 'A3', 'B3'],
  'Fmaj13(#11)': ['F2', 'E3', 'A3', 'B3', 'D4'],
};

export interface ScoreNoteEvent {
  readonly step: number;
  readonly note: string;
  readonly durSteps: number;
  readonly velocity: number;
}

export interface ScoreChordEvent {
  readonly step: number;
  readonly durSteps: number;
  readonly velocity: number;
}

export interface ScoreGrooveHit {
  readonly step: number;
  readonly velocity: number;
}

export interface GrooveEvent {
  readonly kind: PercussionKind;
  readonly step: number;
  readonly velocity: number;
}

export interface AxiomShopBar {
  readonly chord: Dr12ChordName;
  readonly splitChord?: { readonly atStep: number; readonly chord: Dr12ChordName };
  readonly lead: readonly ScoreNoteEvent[];
  readonly harp: readonly ScoreNoteEvent[];
  readonly rhodes: readonly ScoreChordEvent[];
  readonly bass: readonly ScoreNoteEvent[];
  readonly musicBox?: readonly ScoreNoteEvent[];
  readonly musicBoxGliss?: readonly ScoreNoteEvent[];
  readonly muteShakerRimSteps?: readonly [number, number];
  readonly brushSteps?: readonly ScoreGrooveHit[];
  readonly rimOverride?: readonly ScoreGrooveHit[];
  readonly grooveEnabled?: boolean;
  readonly grooveScale?: number;
  readonly padLpfHz?: readonly [number, number];
  readonly padHoldBars?: number;
  readonly padVelocity?: number;
  readonly reverbReturnDb?: number;
  readonly rhodesStrumSec?: number;
}

export const AXIOM_SHOP_GROOVE = {
  shaker: [
    { step: 0, velocity: 0.40 },
    { step: 2, velocity: 0.24 },
    { step: 4, velocity: 0.30 },
    { step: 6, velocity: 0.46 },
    { step: 8, velocity: 0.34 },
    { step: 10, velocity: 0.24 },
    { step: 12, velocity: 0.48 },
    { step: 14, velocity: 0.28 },
  ] as readonly ScoreGrooveHit[],
  rim: [
    { step: 6, velocity: 0.44 },
    { step: 12, velocity: 0.42 },
  ] as readonly ScoreGrooveHit[],
  thump: [
    { step: 0, velocity: 0.52 },
    { step: 8, velocity: 0.40 },
  ] as readonly ScoreGrooveHit[],
} as const;

const n = (step: number, note: string, durSteps: number, velocity: number): ScoreNoteEvent => ({
  step,
  note,
  durSteps,
  velocity,
});

const ch = (step: number, durSteps: number, velocity: number): ScoreChordEvent => ({
  step,
  durSteps,
  velocity,
});

/** Nhạc phổ 16 ô nhịp Bossa Nova của Axiom Shop (Section A: B1–B8, Section A': B9–B16). */
export const AXIOM_SHOP_SCORE: readonly AxiomShopBar[] = [
  // B1 [Fmaj9]
  {
    chord: 'Fmaj9',
    lead: [n(0, 'C5', 3, 0.80), n(3, 'E5', 3, 0.68), n(6, 'G5', 4, 0.86), n(10, 'F5', 2, 0.58), n(12, 'E5', 2, 0.60)],
    harp: [],
    rhodes: [ch(0, 10, 0.62), ch(12, 3, 0.36)],
    bass: [n(0, 'F2', 6, 0.85), n(6, 'C3', 2, 0.48), n(8, 'F2', 4, 0.70), n(14, 'C3', 2, 0.44)],
  },
  // B2 [G6/F]
  {
    chord: 'G6/F',
    lead: [n(0, 'D5', 3, 0.76), n(3, 'E5', 3, 0.70), n(6, 'B4', 6, 0.74)],
    harp: [n(12, 'G4', 4, 0.42), n(14, 'D5', 4, 0.48)],
    rhodes: [ch(0, 6, 0.58), ch(6, 6, 0.48)],
    bass: [n(0, 'F2', 6, 0.80), n(6, 'C3', 2, 0.45), n(10, 'F2', 4, 0.65), n(14, 'E2', 2, 0.52)],
  },
  // B3 [Em7(11)]
  {
    chord: 'Em7(11)',
    lead: [n(0, 'A4', 3, 0.72), n(3, 'B4', 3, 0.66), n(6, 'E5', 4, 0.84), n(10, 'D5', 2, 0.58), n(12, 'B4', 4, 0.62)],
    harp: [],
    rhodes: [ch(0, 6, 0.56), ch(6, 6, 0.46)],
    bass: [n(0, 'E2', 6, 0.82), n(6, 'B2', 2, 0.48), n(8, 'E2', 4, 0.66), n(14, 'G2', 2, 0.48)],
  },
  // B4 [Am9]
  {
    chord: 'Am9',
    lead: [n(0, 'C5', 2, 0.70), n(2, 'B4', 4, 0.74), n(6, 'G4', 6, 0.64)],
    harp: [n(12, 'E4', 4, 0.38), n(13, 'A4', 4, 0.42), n(14, 'B4', 4, 0.44), n(15, 'C5', 4, 0.48)],
    rhodes: [ch(0, 10, 0.58)],
    bass: [n(0, 'A2', 6, 0.82), n(6, 'E2', 2, 0.46), n(10, 'G2', 2, 0.52), n(12, 'F2', 2, 0.48), n(14, 'E2', 2, 0.50)],
  },
  // B5 [Dm9_open]
  {
    chord: 'Dm9_open',
    lead: [n(0, 'F5', 3, 0.82), n(3, 'E5', 3, 0.70), n(6, 'C5', 4, 0.74), n(10, 'A4', 2, 0.58), n(12, 'D5', 3, 0.66)],
    harp: [],
    rhodes: [ch(0, 10, 0.60), ch(10, 4, 0.38)],
    bass: [n(0, 'D2', 6, 0.84), n(6, 'A2', 2, 0.50), n(8, 'D2', 4, 0.68), n(14, 'A2', 2, 0.48)],
  },
  // B6 [Bbmaj9_clean]
  {
    chord: 'Bbmaj9_clean',
    lead: [n(0, 'D5', 4, 0.78), n(6, 'F5', 4, 0.80), n(10, 'E5', 2, 0.62), n(12, 'D5', 4, 0.64)],
    harp: [],
    rhodes: [ch(0, 10, 0.56)],
    bass: [n(0, 'Bb2', 6, 0.80), n(6, 'F2', 2, 0.46), n(10, 'Bb2', 4, 0.66), n(14, 'G2', 2, 0.44)],
  },
  // B7 [C9sus4_open]
  {
    chord: 'C9sus4_open',
    lead: [n(0, 'D5', 3, 0.74), n(3, 'F5', 3, 0.76), n(6, 'A5', 4, 0.88), n(10, 'G5', 2, 0.68), n(12, 'F5', 2, 0.60), n(14, 'E5', 2, 0.54)],
    harp: [n(6, 'C5', 6, 0.64)],
    rhodes: [ch(0, 6, 0.58), ch(6, 6, 0.48)],
    bass: [n(0, 'C2', 6, 0.84), n(6, 'G2', 2, 0.50), n(10, 'Bb2', 2, 0.54), n(12, 'G2', 2, 0.48), n(14, 'E2', 2, 0.46)],
  },
  // B8 [Fmaj9] — ngắt Shaker/Rim 10–13, Brush 14–15
  {
    chord: 'Fmaj9',
    lead: [n(0, 'F5', 4, 0.80), n(6, 'E5', 4, 0.66), n(14, 'C5', 2, 0.56)],
    harp: [n(10, 'C4', 5, 0.34), n(11, 'G4', 5, 0.38), n(12, 'A4', 5, 0.44), n(13, 'E5', 5, 0.50)],
    rhodes: [ch(0, 10, 0.62)],
    bass: [n(0, 'F2', 6, 0.84), n(6, 'C3', 2, 0.48), n(10, 'F2', 2, 0.56), n(14, 'C2', 2, 0.46)],
    muteShakerRimSteps: [10, 13],
    brushSteps: [{ step: 14, velocity: 0.34 }, { step: 15, velocity: 0.40 }],
  },
  // B9 [Fmaj9] — bắt đầu Section A' (chồng Music Box cho nốt >= G5)
  {
    chord: 'Fmaj9',
    lead: [n(0, 'C5', 3, 0.80), n(3, 'E5', 3, 0.68), n(6, 'G5', 4, 0.86), n(10, 'A5', 2, 0.74), n(12, 'G5', 3, 0.66)],
    harp: [n(2, 'F3', 6, 0.34), n(6, 'A3', 6, 0.36), n(10, 'C4', 6, 0.38), n(14, 'E4', 6, 0.40)],
    rhodes: [ch(0, 6, 0.60), ch(10, 4, 0.42)],
    bass: [n(0, 'F2', 6, 0.85), n(6, 'C3', 2, 0.48), n(8, 'F2', 4, 0.70), n(14, 'C3', 2, 0.44)],
  },
  // B10 [G6/F]
  {
    chord: 'G6/F',
    lead: [n(0, 'E5', 3, 0.78), n(3, 'D5', 3, 0.70), n(6, 'B4', 6, 0.74)],
    harp: [n(12, 'G4', 4, 0.40), n(14, 'B4', 4, 0.44), n(15, 'D5', 4, 0.48)],
    rhodes: [ch(0, 6, 0.58), ch(6, 6, 0.48)],
    bass: [n(0, 'F2', 6, 0.80), n(6, 'C3', 2, 0.45), n(10, 'F2', 4, 0.65), n(14, 'E2', 2, 0.52)],
  },
  // B11 [Em7(11)]
  {
    chord: 'Em7(11)',
    lead: [n(0, 'A4', 3, 0.72), n(3, 'B4', 3, 0.66), n(6, 'G5', 4, 0.82), n(10, 'E5', 2, 0.62), n(12, 'D5', 3, 0.64)],
    harp: [n(2, 'G3', 6, 0.34), n(14, 'B4', 4, 0.40)],
    rhodes: [ch(0, 6, 0.56), ch(6, 6, 0.46)],
    bass: [n(0, 'E2', 6, 0.82), n(6, 'B2', 2, 0.48), n(8, 'E2', 4, 0.66), n(14, 'G2', 2, 0.48)],
  },
  // B12 [A7alt_soft]
  {
    chord: 'A7alt_soft',
    lead: [n(0, 'C#5', 4, 0.76), n(4, 'E5', 2, 0.64), n(6, 'F5', 4, 0.78), n(12, 'D5', 4, 0.68)],
    harp: [],
    rhodes: [ch(0, 8, 0.60), ch(12, 3, 0.42)],
    bass: [n(0, 'A2', 6, 0.82), n(6, 'E2', 2, 0.46), n(10, 'G2', 2, 0.52), n(12, 'F2', 2, 0.48), n(14, 'E2', 2, 0.50)],
  },
  // B13 [Dm9_open]
  {
    chord: 'Dm9_open',
    lead: [n(0, 'F5', 3, 0.82), n(3, 'G5', 3, 0.74), n(6, 'A5', 4, 0.84), n(10, 'E5', 4, 0.70)],
    harp: [n(2, 'A3', 6, 0.36), n(14, 'C5', 4, 0.42)],
    rhodes: [ch(0, 10, 0.60)],
    bass: [n(0, 'D2', 6, 0.84), n(6, 'A2', 2, 0.50), n(8, 'D2', 4, 0.68), n(14, 'C3', 2, 0.46)],
  },
  // B14 [Bbm9]
  {
    chord: 'Bbm9',
    lead: [n(0, 'F5', 4, 0.80), n(4, 'Db5', 2, 0.68), n(6, 'C5', 4, 0.72), n(10, 'Ab4', 4, 0.62)],
    harp: [n(14, 'F4', 4, 0.42)],
    rhodes: [ch(0, 10, 0.58)],
    bass: [n(0, 'Bb2', 6, 0.80), n(6, 'F2', 2, 0.46), n(10, 'Bb2', 4, 0.66), n(14, 'Ab2', 2, 0.48)],
  },
  // B15 [Gm9 0-7 -> Gb9 8-15] — Rim chỉ bước 4, 12
  {
    chord: 'Gm9',
    splitChord: { atStep: 8, chord: 'Gb9' },
    lead: [n(0, 'A4', 3, 0.72), n(3, 'Bb4', 3, 0.74), n(8, 'Db5', 4, 0.76), n(12, 'Bb4', 2, 0.60), n(14, 'Ab4', 2, 0.56)],
    harp: [n(8, 'Bb4', 4, 0.32)],
    rhodes: [ch(0, 6, 0.56), ch(8, 6, 0.58)],
    bass: [n(0, 'G2', 6, 0.78), n(8, 'Gb2', 8, 0.78)],
    rimOverride: [{ step: 4, velocity: 0.44 }, { step: 12, velocity: 0.42 }],
  },
  // B16 [Fmaj9] + Music Box gliss
  {
    chord: 'Fmaj9',
    lead: [n(0, 'A4', 8, 0.80), n(15, 'G4', 1, 0.50)],
    harp: [],
    musicBoxGliss: [n(8, 'E5', 6, 0.38), n(9, 'G5', 6, 0.42), n(10, 'A5', 6, 0.46), n(11, 'C6', 6, 0.52)],
    rhodes: [ch(0, 12, 0.64)],
    bass: [n(0, 'F2', 8, 0.84), n(8, 'C3', 4, 0.50), n(12, 'C2', 4, 0.54)],
  },
];

/** Section B (B17–B24): thanh sáng, thoáng hơn A+A', mở Pad LPF ~1350 Hz trên Bbmaj9 & G6/F, đối đáp Celesta/Music Box. */
const AXIOM_SHOP_SECTION_B: readonly AxiomShopBar[] = [
  // B17 [Bbmaj9_clean] — Pad LPF mở 700–1350 Hz + swell 2 ô nhịp
  {
    chord: 'Bbmaj9_clean',
    lead: [n(0, 'D5', 3, 0.70), n(3, 'F5', 3, 0.68), n(6, 'A5', 4, 0.76)],
    musicBox: [n(10, 'C6', 4, 0.44), n(14, 'A5', 4, 0.38)],
    harp: [n(2, 'D4', 5, 0.30), n(8, 'F4', 5, 0.32)],
    rhodes: [ch(0, 10, 0.48), ch(12, 3, 0.34)],
    bass: [n(0, 'Bb2', 6, 0.74), n(6, 'F2', 2, 0.42), n(10, 'Bb2', 4, 0.58), n(14, 'A2', 2, 0.40)],
    grooveScale: 0.78,
    padLpfHz: [700, 1350],
    padHoldBars: 2,
    padVelocity: 0.34,
  },
  // B18 [G6/F] — giữ Pad LPF mở ~1350 Hz
  {
    chord: 'G6/F',
    lead: [n(0, 'B4', 3, 0.68), n(4, 'D5', 4, 0.70), n(8, 'E5', 4, 0.72)],
    musicBox: [n(12, 'D6', 4, 0.42), n(15, 'B5', 3, 0.36)],
    harp: [n(6, 'G4', 5, 0.32), n(14, 'B4', 4, 0.34)],
    rhodes: [ch(0, 8, 0.48), ch(10, 5, 0.36)],
    bass: [n(0, 'F2', 6, 0.72), n(6, 'C3', 2, 0.40), n(10, 'F2', 4, 0.58), n(14, 'G2', 2, 0.42)],
    grooveScale: 0.78,
    padLpfHz: [700, 1350],
  },
  // B19 [Am9]
  {
    chord: 'Am9',
    lead: [n(0, 'E5', 4, 0.70), n(6, 'C5', 4, 0.64), n(10, 'B4', 2, 0.56)],
    musicBox: [n(12, 'G5', 4, 0.40), n(14, 'E5', 4, 0.34)],
    harp: [n(4, 'A4', 5, 0.30), n(15, 'C5', 4, 0.32)],
    rhodes: [ch(0, 10, 0.48)],
    bass: [n(0, 'A2', 6, 0.74), n(6, 'E2', 2, 0.42), n(10, 'G2', 4, 0.54), n(14, 'E2', 2, 0.42)],
    grooveScale: 0.76,
    padLpfHz: [600, 1220],
    padHoldBars: 2,
    padVelocity: 0.32,
  },
  // B20 [Dm9_open]
  {
    chord: 'Dm9_open',
    lead: [n(0, 'F5', 4, 0.72), n(6, 'E5', 4, 0.66), n(12, 'A4', 4, 0.58)],
    musicBox: [n(3, 'C6', 4, 0.36), n(10, 'A5', 4, 0.38)],
    harp: [n(12, 'D4', 4, 0.30), n(13, 'F4', 4, 0.32), n(14, 'A4', 4, 0.34), n(15, 'C5', 4, 0.38)],
    rhodes: [ch(0, 10, 0.50), ch(12, 3, 0.32)],
    bass: [n(0, 'D2', 6, 0.76), n(6, 'A2', 2, 0.44), n(8, 'D2', 4, 0.60), n(14, 'C3', 2, 0.40)],
    grooveScale: 0.76,
  },
  // B21 [Bbmaj9(#11)] — đỉnh sáng Lydian #11, mở Pad LPF ~1350 Hz
  {
    chord: 'Bbmaj9(#11)',
    lead: [n(0, 'E5', 3, 0.72), n(3, 'F5', 3, 0.70), n(6, 'A5', 4, 0.78)],
    musicBox: [n(9, 'E6', 4, 0.42), n(12, 'C6', 4, 0.44), n(15, 'A5', 3, 0.36)],
    harp: [n(2, 'D4', 5, 0.30), n(10, 'E4', 5, 0.32)],
    rhodes: [ch(0, 10, 0.48), ch(12, 3, 0.34)],
    bass: [n(0, 'Bb2', 6, 0.74), n(6, 'F2', 2, 0.42), n(10, 'Bb2', 4, 0.58), n(14, 'A2', 2, 0.40)],
    grooveScale: 0.80,
    padLpfHz: [720, 1350],
    padHoldBars: 2,
    padVelocity: 0.36,
  },
  // B22 [G6/F]
  {
    chord: 'G6/F',
    lead: [n(0, 'G5', 4, 0.76), n(6, 'E5', 4, 0.68), n(10, 'D5', 4, 0.64)],
    musicBox: [n(3, 'B5', 4, 0.38), n(12, 'D6', 4, 0.42), n(14, 'G5', 4, 0.36)],
    harp: [n(4, 'G4', 5, 0.30), n(14, 'D5', 4, 0.34)],
    rhodes: [ch(0, 6, 0.48), ch(8, 6, 0.40)],
    bass: [n(0, 'F2', 6, 0.72), n(6, 'C3', 2, 0.40), n(10, 'F2', 4, 0.58), n(14, 'E2', 2, 0.42)],
    grooveScale: 0.78,
    padLpfHz: [720, 1350],
  },
  // B23 [C9sus4_open]
  {
    chord: 'C9sus4_open',
    lead: [n(0, 'D5', 4, 0.68), n(6, 'F5', 4, 0.70), n(12, 'G5', 4, 0.66)],
    musicBox: [n(4, 'A5', 4, 0.38), n(10, 'C6', 4, 0.42)],
    harp: [n(2, 'Bb3', 5, 0.28), n(8, 'F4', 5, 0.32), n(14, 'A4', 4, 0.34)],
    rhodes: [ch(0, 8, 0.48), ch(10, 4, 0.36)],
    bass: [n(0, 'C2', 6, 0.74), n(6, 'G2', 2, 0.42), n(10, 'Bb2', 4, 0.56), n(14, 'G2', 2, 0.40)],
    grooveScale: 0.74,
    padLpfHz: [600, 1200],
    padHoldBars: 2,
    padVelocity: 0.32,
  },
  // B24 [Fmaj9(#11)] — hạ nhịp mềm bằng brush 14–15 để trôi vào Bridge
  {
    chord: 'Fmaj9(#11)',
    lead: [n(0, 'A5', 6, 0.70), n(8, 'E5', 6, 0.58)],
    musicBox: [n(4, 'B5', 4, 0.34), n(12, 'C6', 6, 0.38)],
    harp: [n(10, 'C4', 6, 0.28), n(12, 'E4', 6, 0.30), n(14, 'G4', 6, 0.32)],
    rhodes: [ch(0, 12, 0.46)],
    bass: [n(0, 'F2', 8, 0.70), n(10, 'C3', 6, 0.42)],
    grooveScale: 0.70,
    muteShakerRimSteps: [10, 13],
    brushSteps: [{ step: 14, velocity: 0.26 }, { step: 15, velocity: 0.30 }],
    padLpfHz: [500, 1140],
    reverbReturnDb: -14.5,
  },
];

/** Bridge / Breath (B25–B32): tắt toàn bộ groove, chỉ giữ Rhodes rải mềm + Pad thở chậm + Harp arpeggio thưa. */
const AXIOM_SHOP_BRIDGE: readonly AxiomShopBar[] = [
  // B25 [Dm9_open]
  {
    chord: 'Dm9_open',
    lead: [],
    harp: [n(2, 'D4', 8, 0.28), n(8, 'A4', 8, 0.30), n(12, 'E5', 8, 0.26)],
    rhodes: [ch(0, 14, 0.40)],
    bass: [],
    grooveEnabled: false,
    padLpfHz: [420, 920],
    padHoldBars: 2,
    padVelocity: 0.36,
    reverbReturnDb: -13.5,
    rhodesStrumSec: 0.034,
  },
  // B26 [Dm9_open]
  {
    chord: 'Dm9_open',
    lead: [],
    harp: [n(0, 'F4', 8, 0.26), n(10, 'C5', 8, 0.28)],
    rhodes: [ch(4, 10, 0.32)],
    bass: [],
    grooveEnabled: false,
    rhodesStrumSec: 0.036,
  },
  // B27 [Bbmaj9_clean]
  {
    chord: 'Bbmaj9_clean',
    lead: [],
    harp: [n(2, 'Bb3', 8, 0.28), n(8, 'F4', 8, 0.30), n(12, 'A4', 8, 0.26)],
    rhodes: [ch(0, 14, 0.42)],
    bass: [],
    grooveEnabled: false,
    padHoldBars: 2,
    padVelocity: 0.36,
    rhodesStrumSec: 0.034,
  },
  // B28 [Bbmaj9(#11)]
  {
    chord: 'Bbmaj9(#11)',
    lead: [],
    harp: [n(0, 'D4', 8, 0.26), n(8, 'E4', 8, 0.28), n(14, 'A4', 8, 0.24)],
    rhodes: [ch(4, 10, 0.34)],
    bass: [],
    grooveEnabled: false,
    rhodesStrumSec: 0.036,
  },
  // B29 [Gm9]
  {
    chord: 'Gm9',
    lead: [],
    harp: [n(2, 'G3', 8, 0.26), n(8, 'D4', 8, 0.28), n(12, 'A4', 8, 0.26)],
    rhodes: [ch(0, 14, 0.40)],
    bass: [],
    grooveEnabled: false,
    padHoldBars: 2,
    padVelocity: 0.35,
    rhodesStrumSec: 0.034,
  },
  // B30 [Bbm9]
  {
    chord: 'Bbm9',
    lead: [],
    harp: [n(2, 'F4', 8, 0.26), n(10, 'C5', 8, 0.28)],
    rhodes: [ch(4, 10, 0.34)],
    bass: [],
    grooveEnabled: false,
    rhodesStrumSec: 0.036,
  },
  // B31 [C9sus4_open] — mở nhẹ Pad trước Re-intro
  {
    chord: 'C9sus4_open',
    lead: [],
    harp: [n(2, 'C4', 8, 0.28), n(8, 'G4', 8, 0.30), n(14, 'D5', 8, 0.26)],
    rhodes: [ch(0, 14, 0.42)],
    bass: [],
    grooveEnabled: false,
    padLpfHz: [480, 1020],
    padHoldBars: 2,
    padVelocity: 0.36,
    rhodesStrumSec: 0.034,
  },
  // B32 [C9sus4_open]
  {
    chord: 'C9sus4_open',
    lead: [],
    harp: [n(4, 'A4', 8, 0.26), n(10, 'Bb4', 6, 0.24)],
    rhodes: [ch(0, 10, 0.32)],
    bass: [],
    grooveEnabled: false,
    rhodesStrumSec: 0.036,
  },
];

/** Re-intro / A-Return (B33–B40): nối mượt về B1 kèm ear-candy chime C6–E6–G6, pickup note & brush vuốt nhẹ. */
const AXIOM_SHOP_RETURN: readonly AxiomShopBar[] = [
  // B33 [Fmaj9] — brush nhẹ mở lại nhịp
  {
    chord: 'Fmaj9',
    lead: [n(0, 'C5', 4, 0.62), n(6, 'E5', 4, 0.60), n(12, 'G5', 4, 0.64)],
    harp: [n(2, 'F3', 6, 0.30), n(8, 'C4', 6, 0.32), n(14, 'E4', 6, 0.34)],
    rhodes: [ch(0, 12, 0.50)],
    bass: [n(0, 'F2', 8, 0.68), n(10, 'C3', 6, 0.42)],
    grooveScale: 0.68,
    muteShakerRimSteps: [0, 15],
    brushSteps: [{ step: 0, velocity: 0.24 }, { step: 8, velocity: 0.26 }],
    padLpfHz: [500, 1140],
    reverbReturnDb: -15.0,
  },
  // B34 [G6/F]
  {
    chord: 'G6/F',
    lead: [n(0, 'D5', 4, 0.66), n(6, 'B4', 6, 0.64), n(14, 'D5', 2, 0.56)],
    harp: [n(10, 'G4', 4, 0.32), n(14, 'B4', 4, 0.36)],
    rhodes: [ch(0, 6, 0.50), ch(8, 6, 0.42)],
    bass: [n(0, 'F2', 6, 0.72), n(8, 'C3', 4, 0.44), n(14, 'E2', 2, 0.46)],
    grooveScale: 0.72,
    rimOverride: [],
    brushSteps: [{ step: 14, velocity: 0.26 }],
  },
  // B35 [Em7(11)]
  {
    chord: 'Em7(11)',
    lead: [n(0, 'A4', 3, 0.68), n(3, 'B4', 3, 0.64), n(6, 'E5', 4, 0.74), n(12, 'D5', 4, 0.60)],
    harp: [n(10, 'G4', 4, 0.32)],
    rhodes: [ch(0, 6, 0.52), ch(6, 6, 0.44)],
    bass: [n(0, 'E2', 6, 0.76), n(6, 'B2', 2, 0.46), n(8, 'E2', 4, 0.62), n(14, 'G2', 2, 0.46)],
    grooveScale: 0.85,
  },
  // B36 [Am9]
  {
    chord: 'Am9',
    lead: [n(0, 'C5', 3, 0.70), n(4, 'B4', 4, 0.68), n(10, 'G4', 6, 0.60)],
    harp: [n(12, 'E4', 4, 0.36), n(13, 'A4', 4, 0.40), n(14, 'B4', 4, 0.42), n(15, 'C5', 4, 0.46)],
    rhodes: [ch(0, 10, 0.54)],
    bass: [n(0, 'A2', 6, 0.78), n(6, 'E2', 2, 0.46), n(10, 'G2', 2, 0.50), n(12, 'F2', 2, 0.48), n(14, 'E2', 2, 0.48)],
    grooveScale: 0.90,
  },
  // B37 [Dm9_open]
  {
    chord: 'Dm9_open',
    lead: [n(0, 'F5', 3, 0.78), n(3, 'E5', 3, 0.68), n(6, 'C5', 4, 0.72), n(12, 'D5', 4, 0.62)],
    harp: [n(2, 'A3', 5, 0.32), n(14, 'C5', 4, 0.38)],
    rhodes: [ch(0, 10, 0.56), ch(12, 3, 0.36)],
    bass: [n(0, 'D2', 6, 0.80), n(6, 'A2', 2, 0.48), n(8, 'D2', 4, 0.66), n(14, 'A2', 2, 0.46)],
    reverbReturnDb: -16.0,
  },
  // B38 [Bbmaj9_clean]
  {
    chord: 'Bbmaj9_clean',
    lead: [n(0, 'D5', 4, 0.76), n(6, 'F5', 4, 0.78), n(10, 'G5', 3, 0.68), n(14, 'F5', 2, 0.58)],
    harp: [n(4, 'D4', 5, 0.32), n(12, 'F4', 4, 0.36)],
    rhodes: [ch(0, 10, 0.56)],
    bass: [n(0, 'Bb2', 6, 0.78), n(6, 'F2', 2, 0.46), n(10, 'Bb2', 4, 0.64), n(14, 'G2', 2, 0.44)],
  },
  // B39 [C9sus4_open]
  {
    chord: 'C9sus4_open',
    lead: [n(0, 'D5', 3, 0.74), n(3, 'F5', 3, 0.76), n(6, 'A5', 4, 0.82), n(12, 'G5', 4, 0.66)],
    harp: [n(6, 'C5', 6, 0.56), n(14, 'E5', 4, 0.40)],
    rhodes: [ch(0, 6, 0.56), ch(8, 6, 0.46)],
    bass: [n(0, 'C2', 6, 0.82), n(6, 'G2', 2, 0.48), n(10, 'Bb2', 2, 0.52), n(12, 'G2', 2, 0.46), n(14, 'E2', 2, 0.46)],
  },
  // B40 [Fmaj9] — ear-candy chime C6–E6–G6, pickup note Bb4 & brush vuốt nhẹ về ô 1
  {
    chord: 'Fmaj9',
    lead: [n(0, 'A4', 6, 0.76), n(15, 'Bb4', 1, 0.52)],
    harp: [n(2, 'F3', 6, 0.30), n(10, 'C4', 6, 0.34)],
    musicBoxGliss: [n(4, 'C6', 6, 0.40), n(6, 'E6', 6, 0.44), n(8, 'G6', 8, 0.48)],
    rhodes: [ch(0, 12, 0.58)],
    bass: [n(0, 'F2', 8, 0.82), n(8, 'C3', 4, 0.48), n(12, 'C2', 4, 0.50)],
    muteShakerRimSteps: [10, 13],
    brushSteps: [
      { step: 12, velocity: 0.24 },
      { step: 14, velocity: 0.32 },
      { step: 15, velocity: 0.38 },
    ],
  },
];

/** Chu kỳ đầy đủ 40 ô nhịp Axiom Shop (~100s @ 96 BPM): A (0–7) -> A' (8–15) -> B (16–23) -> Bridge (24–31) -> Return (32–39). */
export const AXIOM_SHOP_FULL_SCORE: readonly AxiomShopBar[] = [
  ...AXIOM_SHOP_SCORE,
  ...AXIOM_SHOP_SECTION_B,
  ...AXIOM_SHOP_BRIDGE,
  ...AXIOM_SHOP_RETURN,
];

function wrapFullAxiomBar(barIndex: number): number {
  return ((Math.floor(barIndex) % AXIOM_SHOP_FULL_BARS) + AXIOM_SHOP_FULL_BARS) % AXIOM_SHOP_FULL_BARS;
}

/** Xác định phân đoạn hiện tại trong chu kỳ 40 ô nhịp Axiom Shop. */
export function getAxiomShopSection(barIndex: number): AxiomShopSection {
  const b = wrapFullAxiomBar(barIndex);
  if (b < 8) return 'A';
  if (b < 16) return 'A_prime';
  if (b < 24) return 'B';
  if (b < 32) return 'bridge';
  return 'return';
}

function axiomShopVarHash(loopIndex: number, barInCycle: number, channel: number, slot: number): number {
  let h = Math.imul(loopIndex + 1, 0x9e3779b1);
  h ^= Math.imul(barInCycle + 17, 0x85ebca6b);
  h ^= Math.imul(channel + 31, 0xc2b2ae35);
  h ^= Math.imul(slot + 7, 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

function shiftNoteOctavePreservingSpelling(note: string, minMidi: number, maxMidi: number): string {
  const match = /^([A-G][#b]?)(-?\d)$/.exec(note.trim());
  if (!match) return note;
  const midi = noteToMidi(note);
  const octave = Number(match[2]);
  if (midi <= 79 && midi + 12 <= maxMidi) {
    return `${match[1]}${octave + 1}`;
  }
  if (midi - 12 >= minMidi) {
    return `${match[1]}${octave - 1}`;
  }
  return note;
}

const AXIOM_NOTE_SHIFT_PROB = 0.175;
const AXIOM_RIM_DROP_PROB = 0.18;

/**
 * Biến tấu tinh tế 15–20% (tất định theo loopIndex >= 1): đổi octave Celesta/Music Box trong dải an toàn,
 * giữ nguyên vòng 1 (loopIndex = 0), chime C6–E6–G6 & pickup note Bb4 ô 40.
 */
export function resolveAxiomShopBarVariation(
  barIndex: number,
  loopIndex?: number
): { lead: ScoreNoteEvent[]; musicBox: ScoreNoteEvent[]; musicBoxGliss: ScoreNoteEvent[] } {
  const barInCycle = wrapFullAxiomBar(barIndex);
  const loop = loopIndex !== undefined
    ? Math.max(0, Math.floor(loopIndex))
    : Math.floor(Math.max(0, Math.floor(barIndex)) / AXIOM_SHOP_FULL_BARS);
  const bar = AXIOM_SHOP_FULL_SCORE[barInCycle];
  const baseMb = bar.musicBox ?? [];
  const baseGliss = bar.musicBoxGliss ?? [];

  if (loop < 1) {
    return {
      lead: bar.lead.map((ev) => ({ ...ev })),
      musicBox: baseMb.map((ev) => ({ ...ev })),
      musicBoxGliss: baseGliss.map((ev) => ({ ...ev })),
    };
  }

  const lead = bar.lead.map((ev, idx) => {
    // Giữ nguyên pickup note ô 40 (step 15) để nối mượt về ô 1 ở mọi vòng lặp
    if (barInCycle === 39 && ev.step === 15) return { ...ev };
    if (axiomShopVarHash(loop, barInCycle, 1, idx) < AXIOM_NOTE_SHIFT_PROB) {
      return { ...ev, note: shiftNoteOctavePreservingSpelling(ev.note, 55, 93) };
    }
    return { ...ev };
  });

  const musicBox = baseMb.map((ev, idx) => {
    if (axiomShopVarHash(loop, barInCycle, 2, idx) < AXIOM_NOTE_SHIFT_PROB) {
      return { ...ev, note: shiftNoteOctavePreservingSpelling(ev.note, 65, 91) };
    }
    return { ...ev };
  });

  return {
    lead,
    musicBox,
    musicBoxGliss: baseGliss.map((ev) => ({ ...ev })),
  };
}

/** Sinh danh sách cú gõ cho 1 ô nhịp Axiom Shop (hỗ trợ cả 40 ô, tắt groove Bridge & lược rim tinh tế từ vòng 2). */
export function buildAxiomShopBarGroove(barIndex: number, loopIndex = 0): GrooveEvent[] {
  const barInCycle = wrapFullAxiomBar(barIndex);
  const bar = AXIOM_SHOP_FULL_SCORE[barInCycle];
  if (bar.grooveEnabled === false) return [];

  const scale = bar.grooveScale ?? 1;
  const loop = Math.max(0, Math.floor(loopIndex));
  const mute = bar.muteShakerRimSteps;
  const isMuted = (step: number) => Boolean(mute && step >= mute[0] && step <= mute[1]);

  const events: GrooveEvent[] = [];
  for (const hit of AXIOM_SHOP_GROOVE.shaker) {
    if (!isMuted(hit.step)) {
      events.push({ kind: 'shaker', step: hit.step, velocity: hit.velocity * scale });
    }
  }
  const rimSource = bar.rimOverride ?? AXIOM_SHOP_GROOVE.rim;
  for (const hit of rimSource) {
    if (isMuted(hit.step)) continue;
    if (loop >= 1 && axiomShopVarHash(loop, barInCycle, 3, hit.step) < AXIOM_RIM_DROP_PROB) {
      continue;
    }
    events.push({ kind: 'rim', step: hit.step, velocity: hit.velocity * scale });
  }
  for (const hit of AXIOM_SHOP_GROOVE.thump) {
    events.push({ kind: 'thump', step: hit.step, velocity: hit.velocity * scale });
  }
  if (bar.brushSteps) {
    for (const hit of bar.brushSteps) {
      events.push({ kind: 'brush', step: hit.step, velocity: hit.velocity });
    }
  }
  return events;
}

/** Từ ô 9 (trừ Bridge) chồng thêm Music Box cho nốt Lead >= G5 (MIDI >= 79). */
export function shouldDoubleWithMusicBox(barIndex: number, note: string): boolean {
  const wrapped = wrapFullAxiomBar(barIndex);
  if (wrapped >= 24 && wrapped < 32) return false;
  return wrapped >= DR12_SCHEDULER_CONFIG.musicBoxDoubleStartBar && noteToMidi(note) >= DR12_SCHEDULER_CONFIG.musicBoxDoubleMinMidi;
}

export interface Dr12ZoneProfile {
  readonly bpm: number;
  readonly swing: number;
  readonly grooveEnabled: boolean;
  readonly padLpfHz: readonly [number, number];
  readonly reverbReturnDb: number;
  readonly chords: readonly Dr12ChordName[];
  readonly revealChord?: Dr12ChordName;
  readonly pedalNote?: string;
}

/** 4 vùng nhạc đồng bộ tông F (Axiom Shop + 3 vùng phụ). */
export const DR12_ZONE_PROFILES: Readonly<Record<SceneCharacterFamily, Dr12ZoneProfile>> = {
  shop: {
    bpm: 96,
    swing: 0.55,
    grooveEnabled: true,
    padLpfHz: [DR12_MIX_CONFIG.pad.lpfMinHz, DR12_MIX_CONFIG.pad.lpfMaxHz],
    reverbReturnDb: -16,
    chords: ['Fmaj9'],
  },
  reading: {
    bpm: 48,
    swing: 0.5,
    grooveEnabled: false,
    padLpfHz: [400, 880],
    reverbReturnDb: -13, // +3 dB so với Axiom Shop
    chords: ['Dm9_open', 'G13sus4(9)', 'Dm9_open', 'Bbmaj9(#11)'],
  },
  gacha: {
    bpm: 96,
    swing: 0.55,
    grooveEnabled: false,
    padLpfHz: [500, 1140],
    reverbReturnDb: -14,
    chords: ['C9sus4_open', 'G6/F', 'Fmaj9(#11)'],
    revealChord: 'Fmaj13(#11)',
  },
  synthesis: {
    bpm: 48,
    swing: 0.5,
    grooveEnabled: false,
    padLpfHz: [350, 780],
    reverbReturnDb: -13,
    chords: ['Dm9_open', 'Dm9_open', 'Bbmaj9_clean', 'Dm9_open'],
    pedalNote: 'D2',
  },
};

export interface EngineDeps {
  /** Singleton AudioContext dùng chung từ ứng dụng (bắt buộc truyền vào). */
  audioContext: AudioContext;
  destination?: AudioNode;
  ecoMode?: boolean;
  setTimeoutFn?: (cb: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeoutFn?: (id: ReturnType<typeof setTimeout>) => void;
  nowMsFn?: () => number;
}

const LOOKAHEAD_MS = DR12_SCHEDULER_CONFIG.lookaheadMs;
const SCHEDULE_AHEAD_SEC = DR12_SCHEDULER_CONFIG.scheduleAheadSec;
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
  private rack: Dr12InstrumentRack | null = null;

  // Lightweight ECO-only graph (chỉ khởi tạo khi ecoMode === true để tránh tốn RAM/CPU)
  private ecoReady = false;
  private filter: BiquadFilterNode | null = null;
  private saturator: WaveShaperNode | null = null;
  private highpass: BiquadFilterNode | null = null;
  private warmthEq: BiquadFilterNode | null = null;
  private presenceEq: BiquadFilterNode | null = null;
  private antiBuzzEq: BiquadFilterNode | null = null;
  private highShelf: BiquadFilterNode | null = null;
  private makeupGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private bassWave: PeriodicWave | null = null;
  private padWave: PeriodicWave | null = null;
  private driftLfo: OscillatorNode | null = null;
  private driftGain: GainNode | null = null;
  private buffers: PreSynthBuffers | null = null;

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
  private zoneStepIndex = 0;
  private startElapsedSec = 0;
  private markovState = 0;
  private pluckSide: 1 | -1 = 1;
  private readonly rng = localNoiseRng(2026);
  private phraseBarOffset = 0;
  private activeMotif: MotifPhrase | null = null;
  private readonly motifLookup = new Map<string, MotifNoteEvent>();
  private transitionBarsLeft = 0;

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
    this.currentVariant = MUSIC_VARIANTS[0];

    if (this.ecoMode) {
      this.ensureEcoGraph();
    } else {
      // DR12 path: Dr12InstrumentRack tự sở hữu mastering chain (GlueComp, Sub HPF 28 Hz, Air Shelf, Safety Limiter) & Velvet Stereo Reverb.
      // musicBus ở đây giữ gain = 1.0 (chỉ để duck -6 dB khi mở Gacha & ngắt kết nối gọn khi dispose).
      this.musicBus.gain.value = 1.0;
      this.musicBus.connect(this.destination);
      this.rack = new Dr12InstrumentRack(this.ctx, this.musicBus);
      this.applyDr12ZoneMix(this.currentVariant.scene, this.ctx.currentTime, 0);
    }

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

  private ensureEcoGraph(): void {
    if (this.ecoReady || this.disposed) return;
    this.ecoReady = true;

    this.musicBus.gain.value = MASTER_MUSIC_GAIN;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;
    filter.Q.value = GACHA_BASE_Q;

    const saturator = this.ctx.createWaveShaper();
    saturator.curve = buildSaturatorCurve(SATURATOR_DRIVE);
    saturator.oversample = 'none';

    const highpass = this.ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = PHONE_MASTERING_CONFIG.highpassHz;
    highpass.Q.value = PHONE_MASTERING_CONFIG.highpassQ;

    const warmthEq = this.ctx.createBiquadFilter();
    warmthEq.type = 'peaking';
    warmthEq.frequency.value = PHONE_MASTERING_CONFIG.warmthHz;
    warmthEq.gain.value = PHONE_MASTERING_CONFIG.warmthGainDb;
    warmthEq.Q.value = PHONE_MASTERING_CONFIG.warmthQ;

    const presenceEq = this.ctx.createBiquadFilter();
    presenceEq.type = 'peaking';
    presenceEq.frequency.value = PHONE_MASTERING_CONFIG.presenceHz;
    presenceEq.gain.value = PHONE_MASTERING_CONFIG.presenceGainDb;
    presenceEq.Q.value = PHONE_MASTERING_CONFIG.presenceQ;

    const antiBuzzEq = this.ctx.createBiquadFilter();
    antiBuzzEq.type = 'peaking';
    antiBuzzEq.frequency.value = PHONE_MASTERING_CONFIG.antiBuzzHz;
    antiBuzzEq.gain.value = PHONE_MASTERING_CONFIG.antiBuzzGainDb;
    antiBuzzEq.Q.value = PHONE_MASTERING_CONFIG.antiBuzzQ;

    const highShelf = this.ctx.createBiquadFilter();
    highShelf.type = 'highshelf';
    highShelf.frequency.value = TIMBRE_CONFIG.highShelfHz;
    highShelf.gain.value = TIMBRE_CONFIG.highShelfGainDb;

    const makeupGain = this.ctx.createGain();
    makeupGain.gain.value = PHONE_MASTERING_CONFIG.makeupGain;

    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = PHONE_MASTERING_CONFIG.compressorThresholdDb;
    limiter.knee.value = PHONE_MASTERING_CONFIG.compressorKneeDb;
    limiter.ratio.value = PHONE_MASTERING_CONFIG.compressorRatio;
    limiter.attack.value = PHONE_MASTERING_CONFIG.compressorAttackSec;
    limiter.release.value = PHONE_MASTERING_CONFIG.compressorReleaseSec;

    this.musicBus.connect(filter);
    filter.connect(saturator);
    saturator.connect(highpass);
    highpass.connect(warmthEq);
    warmthEq.connect(presenceEq);
    presenceEq.connect(antiBuzzEq);
    antiBuzzEq.connect(highShelf);
    highShelf.connect(makeupGain);
    makeupGain.connect(limiter);
    limiter.connect(this.destination);

    const bassReal = new Float32Array(VIRTUAL_BASS_IMAG.length);
    const bassImag = new Float32Array(VIRTUAL_BASS_IMAG);
    this.bassWave = this.ctx.createPeriodicWave(bassReal, bassImag, {
      disableNormalization: true,
    });

    const padReal = new Float32Array(WARM_PAD_IMAG.length);
    const padImag = new Float32Array(WARM_PAD_IMAG);
    this.padWave = this.ctx.createPeriodicWave(padReal, padImag, {
      disableNormalization: true,
    });

    const driftLfo = this.ctx.createOscillator();
    driftLfo.type = 'sine';
    driftLfo.frequency.value = LFO_DRIFT_HZ;
    const driftGain = this.ctx.createGain();
    driftGain.gain.value = TIMBRE_CONFIG.driftDepthHz;
    driftLfo.connect(driftGain);
    driftGain.connect(filter.frequency);
    driftLfo.start();

    this.filter = filter;
    this.saturator = saturator;
    this.highpass = highpass;
    this.warmthEq = warmthEq;
    this.presenceEq = presenceEq;
    this.antiBuzzEq = antiBuzzEq;
    this.highShelf = highShelf;
    this.makeupGain = makeupGain;
    this.limiter = limiter;
    this.driftLfo = driftLfo;
    this.driftGain = driftGain;
    this.buffers = buildPreSynthBuffers(this.ctx, true);
  }

  private applyDr12ZoneMix(scene: MusicSceneId, when: number, glideSec: number): void {
    if (!this.rack) return;
    const profile = DR12_ZONE_PROFILES[SCENE_CHARACTERS[scene].family];
    const [minHz, maxHz] = this.readingIdle && SCENE_CHARACTERS[scene].family === 'reading'
      ? [360, 720]
      : profile.padLpfHz;
    this.rack.setPadFilterRange(minHz, maxHz, when, glideSec);
    this.rack.setReverbReturnGainDb(profile.reverbReturnDb, when, glideSec);
    this.rack.setGrooveBusGain(
      profile.grooveEnabled ? DR12_MIX_CONFIG.gains.groove : DR12_EXP_FLOOR,
      when,
      glideSec
    );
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

    const prevFamily = SCENE_CHARACTERS[this.currentVariant.scene].family;
    const nextFamily = SCENE_CHARACTERS[chosen.scene].family;
    const changedScene = chosen.scene !== this.currentVariant.scene;
    const changedFamily = prevFamily !== nextFamily;

    this.currentVariant = chosen;
    this.rebuildPatterns();

    const now = this.ctx.currentTime;
    if (this.rack) {
      if (changedFamily) {
        this.zoneStepIndex = 0;
        this.rack.releaseActivePads(now);
      }
      this.applyDr12ZoneMix(chosen.scene, now, DR12_SCHEDULER_CONFIG.zoneCrossfadeSec);
      return;
    }

    if (changedScene) {
      this.phraseBarOffset = Math.floor(this.stepIndex / 16);
      this.transitionBarsLeft = 2;
      this.refreshMotif(0, true);
    } else {
      const localBar = Math.max(0, Math.floor(this.stepIndex / 16) - this.phraseBarOffset);
      this.refreshMotif(Math.floor(localBar / PHRASING_CONFIG.phraseBars), true);
    }

    if (this.filter) {
      holdParamSafe(this.filter.frequency, now);
      const char = SCENE_CHARACTERS[scene];
      const targetHz = this.readingIdle
        ? Math.max(980, chosen.baseCutoffHz * 0.65)
        : chosen.baseCutoffHz * (char.family === 'synthesis' ? 0.88 : 1.0);
      const glideSec =
        char.family === 'synthesis' || char.family === 'reading'
          ? PHRASING_CONFIG.sceneGlideSec + 0.14
          : PHRASING_CONFIG.sceneGlideSec * 0.82;
      this.filter.frequency.setValueAtTime(safeExpTarget(this.filter.frequency.value), now);
      this.filter.frequency.exponentialRampToValueAtTime(safeExpTarget(targetHz), now + glideSec);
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
    this.scheduleNextTick();
  }

  public stop(): void {
    this.running = false;
    this.pauseScheduler();
    this.rack?.releaseActivePads(this.ctx.currentTime);
  }

  public setReadingIdle(isIdle: boolean): void {
    if (this.disposed) return;
    this.readingIdle = isIdle;
    const now = this.ctx.currentTime;
    if (this.rack) {
      this.applyDr12ZoneMix(this.currentVariant.scene, now, 0.45);
      return;
    }
    if (this.filter) {
      holdParamSafe(this.filter.frequency, now);
      const targetHz = isIdle
        ? Math.max(1050, this.currentVariant.baseCutoffHz * 0.65)
        : this.currentVariant.baseCutoffHz;
      this.filter.frequency.exponentialRampToValueAtTime(safeExpTarget(targetHz), now + 0.45);
    }
  }

  /**
   * DR12: Duck BGM -6 dB trong 250 ms rồi giữ chờ treo C9sus4 -> G6/F -> Fmaj9(#11).
   * ECO: Duck -3.5 dB, mở LPF lên 5200 Hz, đẩy Q 0.7 -> 1.8 kèm chuỗi nhịp dâng chờ đợi.
   */
  public onGachaOpen(anticipateSec = 1.2): void {
    if (this.disposed) return;
    const dur = Math.max(0.25, Math.min(3.0, anticipateSec));
    const now = this.ctx.currentTime;

    if (this.rack) {
      holdParamSafe(this.musicBus.gain, now);
      this.musicBus.gain.setValueAtTime(safeExpTarget(this.musicBus.gain.value), now);
      this.musicBus.gain.exponentialRampToValueAtTime(
        safeExpTarget(GACHA_DUCK_6DB_GAIN),
        now + DR12_SCHEDULER_CONFIG.gachaDuckSec
      );
      this.musicBus.gain.setValueAtTime(
        safeExpTarget(GACHA_DUCK_6DB_GAIN),
        now + Math.max(DR12_SCHEDULER_CONFIG.gachaDuckSec, dur)
      );
      this.musicBus.gain.exponentialRampToValueAtTime(1.0, now + dur + 0.45);

      const profile = DR12_ZONE_PROFILES[SCENE_CHARACTERS[this.currentVariant.scene].family];
      this.rack.setPadFilterRange(600, 1380, now, dur);
      this.rack.setPadFilterRange(profile.padLpfHz[0], profile.padLpfHz[1], now + dur, 0.6);

      if ((this.ctx.state as string) !== 'running') return;
      const waitingNotes = ['C5', 'D5', 'E5', 'F5', 'G5', 'A5'];
      for (let i = 0; i < waitingNotes.length; i++) {
        const frac = i / waitingNotes.length;
        const when = now + 0.06 + Math.pow(frac, 0.78) * dur * 0.86;
        const midi = noteToMidi(waitingNotes[i]);
        this.rack.playModalNote('celesta', midi, when, 0.36 + frac * 0.24);
        if (i >= waitingNotes.length - 2) {
          this.rack.playModalNote('musicBox', midi, when, 0.26 + frac * 0.16);
        }
      }
      return;
    }

    holdParamSafe(this.musicBus.gain, now);
    const duckTarget = MASTER_MUSIC_GAIN * GACHA_DUCK_GAIN;
    this.musicBus.gain.setValueAtTime(safeExpTarget(this.musicBus.gain.value), now);
    this.musicBus.gain.exponentialRampToValueAtTime(safeExpTarget(duckTarget), now + 0.14);
    this.musicBus.gain.exponentialRampToValueAtTime(
      safeExpTarget(MASTER_MUSIC_GAIN),
      now + dur + 0.45
    );

    if (this.filter) {
      holdParamSafe(this.filter.frequency, now);
      holdParamSafe(this.filter.Q, now);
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

    if ((this.ctx.state as string) !== 'running') return;

    const isSynthesis = SCENE_CHARACTERS[this.currentVariant.scene].family === 'synthesis';
    const riseNotes: readonly number[] = isSynthesis
      ? [146.83, 220.0, 293.66, 329.63, 440.0]
      : [293.66, 329.63, 369.99, 440.0, 554.37, 587.33];
    const pulseCount = Math.min(4, riseNotes.length);
    for (let i = 0; i < pulseCount; i++) {
      const frac = i / Math.max(1, pulseCount);
      const when = now + 0.06 + Math.pow(frac, 0.78) * dur * 0.86;
      this.playGlassPluck(
        riseNotes[i],
        when,
        (isSynthesis ? 0.14 : 0.12) + frac * 0.11,
        isSynthesis ? 0.85 : 0.48
      );
    }
  }

  /**
   * DR12: Bung sáng Fmaj13(#11) + Music Box twin-comb khi lật thẻ hiếm.
   */
  public onRareCardFlip(rarity: CardRarity): void {
    if (this.disposed) return;
    const now = this.ctx.currentTime;

    if (this.rack) {
      if (rarity === 'common') {
        this.rack.playModalNote('celesta', noteToMidi('F5'), now, 0.45);
        return;
      }

      const bloomChord = DR12_VOICINGS['Fmaj13(#11)'];
      const profile = DR12_ZONE_PROFILES[SCENE_CHARACTERS[this.currentVariant.scene].family];

      if (rarity === 'rare') {
        this.playDr12RhodesChord(bloomChord.slice(1), now, 0.42, 1.35);
        const notes = ['F5', 'A5', 'C6'];
        notes.forEach((nt, idx) => {
          const midi = noteToMidi(nt);
          this.rack?.playModalNote('celesta', midi, now + idx * 0.055, 0.56);
          if (idx >= 1) this.rack?.playModalNote('musicBox', midi, now + idx * 0.055, 0.40);
        });
        return;
      }

      // epic / mythic: Fmaj13(#11) bloom + Music Box twin-comb gliss + Pad mở sáng dịu
      const isMythic = rarity === 'mythic';
      this.rack.setPadFilterRange(620, isMythic ? 1620 : 1380, now, 0.22);
      this.rack.setPadFilterRange(profile.padLpfHz[0], profile.padLpfHz[1], now + 0.26, isMythic ? 1.45 : 1.05);

      this.rack.playBassNote(midiToFreq(noteToMidi('F2')), now, isMythic ? 0.72 : 0.58, isMythic ? 2.2 : 1.6);
      this.playDr12RhodesChord(bloomChord.slice(1), now + 0.01, isMythic ? 0.62 : 0.50, isMythic ? 2.1 : 1.6);
      for (const nt of bloomChord.slice(1)) {
        this.rack.playPadVoice(midiToFreq(noteToMidi(nt)), now + 0.02, isMythic ? 0.58 : 0.46, isMythic ? 2.2 : 1.5);
      }

      const gliss = isMythic ? ['E5', 'G5', 'A5', 'B5', 'D6'] : ['E5', 'A5', 'B5', 'D6'];
      gliss.forEach((nt, idx) => {
        const midi = noteToMidi(nt);
        const t = now + idx * 0.058;
        this.rack?.playModalNote('musicBox', midi, t, isMythic ? 0.56 + idx * 0.05 : 0.46 + idx * 0.04);
        this.rack?.playModalNote('celesta', midi, t + 0.01, isMythic ? 0.44 : 0.36);
        if (isMythic) {
          this.rack?.playHarpNote(midi - 12, t, 0.38);
        }
      });
      return;
    }

    const isSynthesis = SCENE_CHARACTERS[this.currentVariant.scene].family === 'synthesis';
    const notes: readonly number[] =
      rarity === 'mythic'
        ? [293.66, 369.99, 440.0, 554.37, 587.33]
        : rarity === 'epic'
          ? [293.66, 349.23, 440.0, 523.25]
          : rarity === 'rare'
            ? [293.66, 369.99, 440.0]
            : [293.66];
    const peakGain = rarity === 'mythic' ? 0.30 : rarity === 'epic' ? 0.24 : 0.18;

    if (rarity !== 'common' && this.filter) {
      const bloomTarget = Math.min(
        4400,
        this.currentVariant.baseCutoffHz * (rarity === 'mythic' ? 1.55 : rarity === 'epic' ? 1.35 : 1.18)
      );
      const bloomHold = rarity === 'mythic' ? 0.24 : 0.16;
      const bloomSettle = rarity === 'mythic' ? 1.45 : rarity === 'epic' ? 1.05 : 0.78;
      holdParamSafe(this.filter.frequency, now);
      this.filter.frequency.setValueAtTime(safeExpTarget(this.filter.frequency.value), now);
      this.filter.frequency.exponentialRampToValueAtTime(safeExpTarget(bloomTarget), now + bloomHold);
      this.filter.frequency.exponentialRampToValueAtTime(
        safeExpTarget(this.currentVariant.baseCutoffHz),
        now + bloomHold + bloomSettle
      );
    }

    const spreadStep = isSynthesis ? 0.085 : 0.058;
    notes.forEach((freq, idx) => {
      this.playGlassPluck(
        freq,
        now + idx * spreadStep,
        peakGain * (idx === notes.length - 1 ? 1.06 : 0.88 + idx * 0.04),
        rarity === 'mythic' ? 1.15 : rarity === 'epic' ? 0.88 : 0.65
      );
    });

    if (rarity === 'epic' || rarity === 'mythic') {
      const bloomPad: readonly number[] =
        rarity === 'mythic' ? [220.0, 277.18, 369.99] : [220.0, 261.63, 349.23];
      this.playWarmPadChord(
        bloomPad,
        now + 0.04,
        rarity === 'mythic' ? 0.26 : 0.20,
        rarity === 'mythic' ? 1.9 : 1.4
      );
    }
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

    if (this.rack) {
      this.rack.dispose();
      this.rack = null;
    }

    if (this.driftLfo) {
      try {
        this.driftLfo.stop();
        this.driftLfo.disconnect();
      } catch {
        // Oscillator có thể đã dừng trước đó
      }
      this.driftLfo = null;
    }
    if (this.driftGain) {
      try {
        this.driftGain.disconnect();
      } catch {
        // noop
      }
      this.driftGain = null;
    }

    try {
      this.musicBus.disconnect();
    } catch {
      // Bỏ qua lỗi disconnect trên node đã gỡ
    }

    const nodes: Array<AudioNode | null> = [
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

  private refreshMotif(cycleIndex: number, force = false): void {
    if (
      !force &&
      this.activeMotif &&
      this.activeMotif.scene === this.currentVariant.scene &&
      this.activeMotif.cycleIndex === cycleIndex
    ) {
      return;
    }
    const phrase = buildMotifPhrase(
      this.currentVariant.scene,
      this.currentVariant.mode,
      cycleIndex,
      2026
    );
    this.activeMotif = phrase;
    this.motifLookup.clear();
    for (const evt of phrase.events) {
      this.motifLookup.set(`${evt.bar}:${evt.step}`, evt);
    }
  }

  private safeScheduleTime(baseWhen: number, offsetSec: number): number {
    return Math.max(this.ctx.currentTime + 0.002, baseWhen + offsetSec);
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
        if (this.rack) {
          this.rack.dispose();
          this.rack = null;
        }
        try {
          this.musicBus.disconnect();
        } catch {
          // noop
        }
        this.ensureEcoGraph();
      }
    } else {
      this.lateStrikes = Math.max(0, this.lateStrikes - 1);
    }

    const family = SCENE_CHARACTERS[this.currentVariant.scene].family;
    const zoneProfile = DR12_ZONE_PROFILES[family];
    const activeBpm = this.rack ? zoneProfile.bpm : this.currentVariant.bpm;
    const activeSwing = this.rack ? zoneProfile.swing : this.currentVariant.swing;
    const stepDur16th = 60 / activeBpm / 4;

    while (this.nextStepTime < this.ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      if (this.rack) {
        const swingOffset = computeSwingOffsetSec(stepDur16th, this.zoneStepIndex, activeSwing);
        this.scheduleDr12Step(
          this.zoneStepIndex % 16,
          Math.floor(this.zoneStepIndex / 16),
          this.nextStepTime + swingOffset,
          stepDur16th
        );
        this.zoneStepIndex += 1;
      } else {
        const swingOffset = computeSwingOffsetSec(stepDur16th, this.stepIndex, activeSwing);
        this.scheduleStep(
          this.stepIndex % 16,
          Math.floor(this.stepIndex / 16),
          this.nextStepTime + swingOffset
        );
      }
      this.nextStepTime += stepDur16th;
      this.stepIndex += 1;
    }

    this.scheduleNextTick();
  }

  private playDr12RhodesChord(
    notes: readonly string[],
    when: number,
    velocity: number,
    durationSec: number,
    strumSec: number = DR12_SCHEDULER_CONFIG.rhodesStrumSec
  ): void {
    if (!this.rack) return;
    for (let i = 0; i < notes.length; i++) {
      const f0 = midiToFreq(noteToMidi(notes[i]));
      this.rack.playRhodesNote(
        f0,
        when + i * strumSec,
        velocity,
        durationSec
      );
    }
  }

  private scheduleDr12Step(
    step: number,
    barIndex: number,
    when: number,
    stepDur16th: number
  ): void {
    const rack = this.rack;
    if (!rack) return;
    const family = SCENE_CHARACTERS[this.currentVariant.scene].family;
    const profile = DR12_ZONE_PROFILES[family];
    const barDurSec = stepDur16th * 16;
    const idleScale = this.readingIdle ? 0.72 : 1.0;

    if (family === 'shop') {
      const safeBarIndex = Math.max(0, Math.floor(barIndex));
      const barIdx = safeBarIndex % AXIOM_SHOP_FULL_BARS;
      const loopIdx = Math.floor(safeBarIndex / AXIOM_SHOP_FULL_BARS);
      const bar = AXIOM_SHOP_FULL_SCORE[barIdx];
      const t = this.safeScheduleTime(when, 0);

      // Tự động hóa Pad LPF, Reverb Return, Groove Bus & Pad swell tại đầu ô nhịp
      if (step === 0) {
        if (barIdx === 0 && safeBarIndex > 0) {
          rack.releaseActivePads(t);
          rack.setPadFilterRange(profile.padLpfHz[0], profile.padLpfHz[1], t, 0.7);
          rack.setReverbReturnGainDb(profile.reverbReturnDb, t, 0.7);
          rack.setGrooveBusGain(DR12_MIX_CONFIG.gains.groove, t, 0.7);
        }
        if (barIdx === 24) {
          rack.setGrooveBusGain(DR12_EXP_FLOOR, t, 0.65);
        } else if (barIdx === 32) {
          rack.releaseActivePads(t);
          rack.setGrooveBusGain(DR12_MIX_CONFIG.gains.groove, t, 0.85);
        }
        if (bar.padLpfHz) {
          rack.setPadFilterRange(bar.padLpfHz[0], bar.padLpfHz[1], t, 0.72);
        }
        if (bar.reverbReturnDb !== undefined) {
          rack.setReverbReturnGainDb(bar.reverbReturnDb, t, 0.85);
        }
        if (bar.padHoldBars && bar.padHoldBars > 0) {
          const padNotes = DR12_VOICINGS[bar.chord].slice(1, 4);
          const padHoldSec = barDurSec * bar.padHoldBars * 0.74;
          const padVel = (bar.padVelocity ?? 0.34) * idleScale;
          for (const nt of padNotes) {
            rack.playPadVoice(midiToFreq(noteToMidi(nt)), t, padVel, padHoldSec);
          }
        }
      }

      // Groove: B1–B24 & B33–B40 (Bridge tắt 100%, vòng 2+ lược tinh tế vài nốt rim)
      for (const hit of buildAxiomShopBarGroove(barIdx, loopIdx)) {
        if (hit.step !== step) continue;
        rack.playPercussion(hit.kind, t, hit.velocity * idleScale);
      }

      // Warm Round Bass
      for (const bs of bar.bass) {
        if (bs.step !== step) continue;
        rack.playBassNote(
          midiToFreq(noteToMidi(bs.note)),
          t,
          bs.velocity * idleScale,
          bs.durSteps * stepDur16th
        );
      }

      // DX7 Rhodes comp (strum 18 ms mặc định, rải mềm hơn ở Bridge)
      for (const rh of bar.rhodes) {
        if (rh.step !== step) continue;
        const chordName =
          bar.splitChord && step >= bar.splitChord.atStep ? bar.splitChord.chord : bar.chord;
        const upperNotes = DR12_VOICINGS[chordName].slice(1);
        this.playDr12RhodesChord(
          upperNotes,
          t,
          rh.velocity * idleScale,
          rh.durSteps * stepDur16th,
          bar.rhodesStrumSec
        );
      }

      // Karplus-Strong Harp / Pizzicato
      for (const hp of bar.harp) {
        if (hp.step !== step) continue;
        rack.playHarpNote(noteToMidi(hp.note), t, hp.velocity * idleScale);
      }

      // Biến tấu tinh tế vòng 2+ cho Lead Celesta, Music Box đối đáp & giữ nguyên chime/pickup B40
      const variation = resolveAxiomShopBarVariation(barIdx, loopIdx);

      // Lead Celesta (+ chồng Music Box từ B9 trở đi ngoài Bridge ở nốt >= G5)
      for (const ld of variation.lead) {
        if (ld.step !== step) continue;
        const midi = noteToMidi(ld.note);
        rack.playModalNote('celesta', midi, t, ld.velocity * idleScale);
        if (shouldDoubleWithMusicBox(barIdx, ld.note)) {
          rack.playModalNote('musicBox', midi, t, Math.min(1, ld.velocity * 0.58 * idleScale));
        }
      }

      // Section B: Music Box đối đáp độc lập với Celesta
      for (const mb of variation.musicBox) {
        if (mb.step !== step) continue;
        rack.playModalNote('musicBox', noteToMidi(mb.note), t, mb.velocity * idleScale);
      }

      // B16 Music Box glissando & B40 ear-candy chime C6–E6–G6
      for (const mb of variation.musicBoxGliss) {
        if (mb.step !== step) continue;
        rack.playModalNote('musicBox', noteToMidi(mb.note), t, mb.velocity * idleScale);
      }
      return;
    }

    if (family === 'reading') {
      // The Codex: half-time 48 BPM (Dm9_open <-> G13sus4(9) -> Bbmaj9(#11)), tắt 100% groove
      const chordName = profile.chords[barIndex % profile.chords.length];
      const voicing = DR12_VOICINGS[chordName];
      if (step === 0) {
        rack.playBassNote(
          midiToFreq(noteToMidi(voicing[0])),
          this.safeScheduleTime(when, 0),
          0.46 * idleScale,
          barDurSec * 0.90
        );
        for (const nt of voicing.slice(1)) {
          rack.playPadVoice(
            midiToFreq(noteToMidi(nt)),
            this.safeScheduleTime(when, 0),
            0.40 * idleScale,
            barDurSec * 0.94
          );
        }
      } else if (barIndex % 2 === 0 && step === 4) {
        const melody = ['A4', 'C5', 'D5', 'E5'];
        const nt = melody[Math.floor(barIndex / 2) % melody.length];
        rack.playModalNote('celesta', noteToMidi(nt), this.safeScheduleTime(when, 0), 0.38 * idleScale);
      } else if (barIndex % 2 === 1 && step === 10) {
        const melody = ['G5', 'F5', 'E5', 'D5'];
        const nt = melody[Math.floor(barIndex / 2) % melody.length];
        rack.playModalNote('celesta', noteToMidi(nt), this.safeScheduleTime(when, 0), 0.34 * idleScale);
      } else if (barIndex % 2 === 1 && step === 2) {
        rack.playHarpNote(noteToMidi(voicing[voicing.length - 1]) + 12, this.safeScheduleTime(when, 0), 0.28 * idleScale);
      }
      return;
    }

    if (family === 'gacha') {
      // Gacha chờ treo: C9sus4_open -> G6/F -> Fmaj9(#11)
      const chordName = profile.chords[barIndex % profile.chords.length];
      const voicing = DR12_VOICINGS[chordName];
      if (step === 0) {
        rack.playBassNote(
          midiToFreq(noteToMidi(voicing[0])),
          this.safeScheduleTime(when, 0),
          0.52,
          barDurSec * 0.78
        );
        this.playDr12RhodesChord(voicing.slice(1), this.safeScheduleTime(when, 0), 0.44, barDurSec * 0.72);
        for (const nt of voicing.slice(1)) {
          rack.playPadVoice(midiToFreq(noteToMidi(nt)), this.safeScheduleTime(when, 0), 0.42, barDurSec * 0.90);
        }
      } else if (step === 6 || step === 12) {
        const upper = voicing.slice(1);
        const pickNote = upper[(step === 6 ? barIndex : barIndex + 2) % upper.length];
        const midi = noteToMidi(pickNote) + 12;
        rack.playModalNote('celesta', midi, this.safeScheduleTime(when, 0), step === 6 ? 0.38 : 0.32);
      }
      return;
    }

    // Synthesis Codex: pedal D2 + Pad sâu (350–780 Hz) + Celesta/Music Box thưa 3–4 phách
    const chordName = profile.chords[barIndex % profile.chords.length];
    const voicing = DR12_VOICINGS[chordName];
    if (step === 0) {
      const pedalMidi = noteToMidi(profile.pedalNote ?? 'D2');
      rack.playBassNote(
        midiToFreq(pedalMidi),
        this.safeScheduleTime(when, 0),
        0.56,
        barDurSec * 0.95
      );
      for (const nt of voicing.slice(1)) {
        rack.playPadVoice(midiToFreq(noteToMidi(nt)), this.safeScheduleTime(when, 0), 0.44, barDurSec * 0.96);
      }
    }
    const sparseStep = barIndex % 2 === 0 ? 12 : 0; // cách nhau 3–4 phách ở 48 BPM
    if (step === sparseStep) {
      const pool = ['D5', 'E5', 'F5', 'A5', 'C5', 'G5'];
      const nt = pool[barIndex % pool.length];
      const kind = barIndex % 2 === 0 ? 'celesta' : 'musicBox';
      rack.playModalNote(kind, noteToMidi(nt), this.safeScheduleTime(when, 0), 0.36);
    }
  }

  private scheduleStep(step: number, barIndex: number, when: number): void {
    const scene = this.currentVariant.scene;
    const char = SCENE_CHARACTERS[scene];
    const localBar = Math.max(0, barIndex - this.phraseBarOffset);
    const barInPhrase = localBar % PHRASING_CONFIG.phraseBars;
    const cycleIndex = Math.floor(localBar / PHRASING_CONFIG.phraseBars);
    this.refreshMotif(cycleIndex);

    if (step === 0 && this.transitionBarsLeft > 0) {
      this.transitionBarsLeft -= 1;
    }

    const phrasePos = (barInPhrase * 16 + step) / (PHRASING_CONFIG.phraseBars * 16 - 1);
    const phraseArch = computePhraseArch(phrasePos);
    const macro = computeMacroPhase(
      Math.max(0, when - this.startElapsedSec),
      this.currentVariant.cycleSec
    );
    const idleScale = this.readingIdle ? 0.72 : 1.0;
    const transitionScale = this.transitionBarsLeft > 0 ? 0.84 : 1.0;
    const barDurSec = (60 / this.currentVariant.bpm) * 4;
    const stepDur16th = barDurSec / 16;
    const chord = getEvolvingBarChord(scene, localBar);
    const isBreathBar = barInPhrase === 3 || barInPhrase === 7;
    const isCadenceTail = barInPhrase === 7 && step >= 10;
    const signedRand = () => this.rng() * 2 - 1;
    const exprBright = (baseMul: number) =>
      Math.max(
        PHRASING_CONFIG.minBrightnessMul,
        Math.min(PHRASING_CONFIG.maxBrightnessMul, baseMul * (0.72 + macro.brightness * 0.28))
      );

    // 1) Bộ gõ có nhịp thở: lược bớt/lắng lại ở ô thở, chuyển cảnh và pha drift
    const drumBreath =
      char.family === 'synthesis'
        ? barInPhrase % 2 === 0 && !isCadenceTail
          ? 0.42
          : 0.0
        : isCadenceTail
          ? 0.30
          : isBreathBar
            ? 0.68
            : 1.0;

    const buffers = this.buffers;
    if (
      buffers &&
      this.kickPattern[step] &&
      macro.density > 0.38 &&
      drumBreath > 0.25 &&
      !(isBreathBar && step > 8 && char.family !== 'gacha')
    ) {
      const h = computeHumanizedNote({
        scene,
        role: 'kick',
        step,
        phrasePos,
        randomSigned: signedRand(),
      });
      // Thỉnh thoảng nhả bớt cú kick phụ ở câu trả lời để tạo khoảng thở
      if (step === 0 || this.rng() > char.breathRestRatio * 0.35) {
        this.playBuffer(
          buffers.kick,
          this.safeScheduleTime(when, h.timeOffsetSec),
          0.72 * h.velocity * idleScale * transitionScale * drumBreath
        );
      }
    }

    if (buffers && this.rimPattern[step] && macro.density > 0.50 && drumBreath > 0.35 && char.family !== 'synthesis') {
      const h = computeHumanizedNote({
        scene,
        role: 'rim',
        step,
        phrasePos,
        randomSigned: signedRand(),
      });
      if (this.rng() > char.breathRestRatio * 0.42) {
        this.playBuffer(
          buffers.rim,
          this.safeScheduleTime(when, h.timeOffsetSec),
          0.42 * h.velocity * idleScale * transitionScale * drumBreath
        );
      }
    } else if (
      buffers &&
      char.family !== 'synthesis' &&
      barInPhrase === 3 &&
      step === 14 &&
      macro.density > 0.55
    ) {
      this.playBuffer(
        buffers.rim,
        this.safeScheduleTime(when, 0.004),
        0.26 * idleScale
      );
    }

    if (
      buffers &&
      this.hatPattern[step] &&
      char.family !== 'synthesis' &&
      (!this.readingIdle || step % 4 === 2) &&
      !isCadenceTail
    ) {
      const h = computeHumanizedNote({
        scene,
        role: 'hat',
        step,
        phrasePos,
        randomSigned: signedRand(),
      });
      const metricAccent = step % 4 === 2 ? 1.0 : 0.58;
      this.playBuffer(
        buffers.hat,
        this.safeScheduleTime(when, h.timeOffsetSec),
        0.28 * macro.density * metricAccent * h.velocity * idleScale * drumBreath
      );
    }

    // 2) Hòa âm & Bass thiết kế riêng cá tính cho từng phân khu
    const padHuman = computeHumanizedNote({
      scene,
      role: 'pad',
      step,
      phrasePos,
      randomSigned: signedRand(),
    });
    const rhodesHuman = computeHumanizedNote({
      scene,
      role: 'rhodes',
      step,
      phrasePos,
      randomSigned: signedRand(),
    });

    if (step === 0) {
      const bassGain = (char.family === 'synthesis' ? 0.68 : 0.64) * idleScale * (0.78 + phraseArch * 0.24);
      const bassDur =
        char.family === 'synthesis'
          ? barDurSec * 0.92
          : char.family === 'reading'
            ? barDurSec * 0.72
            : barDurSec * 0.56;
      this.playVirtualBass(chord.bassHz, when, bassGain, bassDur);

      this.playWarmPadChord(
        chord.padHz,
        when,
        0.27 * macro.brightness * padHuman.velocity * idleScale * transitionScale,
        barDurSec + TIMBRE_CONFIG.padOverlapSec,
        exprBright(padHuman.brightnessMul)
      );

      // Ở sảnh đọc: đôi khi để pad thở riêng ở ô trả lời để không ngột ngạt khi nghe lâu
      const playDownbeatRhodes =
        char.family !== 'reading' || barInPhrase !== 7 || this.transitionBarsLeft > 0;
      if (playDownbeatRhodes) {
        const strumScale =
          char.compStyle === 'ceremonial'
            ? 2.1
            : char.compStyle === 'sustained'
              ? 1.35
              : char.compStyle === 'lounge'
                ? 1.15
                : 0.95;
        this.playFmRhodesChord(
          chord.chordHz,
          this.safeScheduleTime(when, rhodesHuman.timeOffsetSec),
          (char.compStyle === 'lounge' ? 0.28 : 0.30) *
            rhodesHuman.velocity *
            idleScale *
            transitionScale,
          char.compStyle === 'ceremonial' ? barDurSec * 0.96 : barDurSec * 0.74,
          exprBright(rhodesHuman.brightnessMul),
          strumScale
        );
      }
    } else if (char.compStyle === 'lounge') {
      // Axiom Shop: comp Rhodes tinh tế, mời gọi nhưng dịu, chừa khoảng thở ở ô kết
      if (step === 6 && !isCadenceTail && macro.phase !== 'drift') {
        this.playFmRhodesChord(
          chord.chordHz.slice(1),
          this.safeScheduleTime(when, rhodesHuman.timeOffsetSec),
          0.19 * rhodesHuman.velocity * idleScale,
          barDurSec * 0.36,
          exprBright(rhodesHuman.brightnessMul * 1.04),
          1.1
        );
      } else if (step === 8 && macro.phase !== 'drift') {
        const targetBass = barInPhrase % 2 === 1 ? chord.bassHz * 1.25 : chord.bassHz * 1.5;
        this.playVirtualBass(targetBass, when, 0.44 * idleScale * phraseArch, barDurSec * 0.36);
      } else if (step === 10 && !isBreathBar) {
        this.playFmRhodesChord(
          chord.chordHz,
          this.safeScheduleTime(when, rhodesHuman.timeOffsetSec),
          0.20 * rhodesHuman.velocity * idleScale,
          barDurSec * 0.40,
          exprBright(rhodesHuman.brightnessMul),
          1.25
        );
      } else if (step === 14 && barInPhrase % 2 === 0 && !isCadenceTail) {
        this.playVirtualBass(chord.bassHz * 2, when, 0.24 * idleScale, barDurSec * 0.16);
      }
    } else if (char.compStyle === 'anticipation') {
      // Gacha: nâng nhịp khẽ ở bước 6/10/14, đẩy sáng dần cuối câu 4 & 8 ô nhịp
      const buildLift = isBreathBar ? 1.12 : 1.0;
      if (step === 6 && !isCadenceTail) {
        this.playFmRhodesChord(
          chord.chordHz.slice(1),
          this.safeScheduleTime(when, rhodesHuman.timeOffsetSec),
          0.21 * rhodesHuman.velocity * idleScale,
          barDurSec * 0.32,
          exprBright(rhodesHuman.brightnessMul * buildLift),
          0.85
        );
      } else if (step === 8) {
        this.playVirtualBass(
          chord.bassHz * (isBreathBar ? 1.5 : 1.0),
          when,
          0.48 * idleScale * phraseArch,
          barDurSec * 0.34
        );
      } else if (step === 10) {
        this.playFmRhodesChord(
          chord.chordHz,
          this.safeScheduleTime(when, rhodesHuman.timeOffsetSec),
          0.23 * rhodesHuman.velocity * idleScale,
          barDurSec * 0.38,
          exprBright(rhodesHuman.brightnessMul * buildLift),
          0.95
        );
      } else if (step === 14 && !isCadenceTail) {
        this.playVirtualBass(chord.bassHz * 2, when, 0.30 * idleScale, barDurSec * 0.18);
      }
    } else if (char.compStyle === 'ceremonial') {
      // Synthesis Codex (history): chậm rãi trang nghiêm, nhấn thêm quãng 5 huyền bí ở ô chẵn
      if (step === 8 && barInPhrase % 2 === 0 && !isCadenceTail) {
        this.playVirtualBass(chord.bassHz * 1.5, when, 0.36 * idleScale * phraseArch, barDurSec * 0.56);
      } else if (step === 10 && barInPhrase === 4) {
        this.playFmRhodesChord(
          chord.chordHz.slice(1),
          this.safeScheduleTime(when, rhodesHuman.timeOffsetSec),
          0.16 * rhodesHuman.velocity * idleScale,
          barDurSec * 0.62,
          exprBright(rhodesHuman.brightnessMul * 0.90),
          2.2
        );
      }
    } else {
      // The Codex (reading): đường bass & hợp âm mềm, đều nhưng biết lặng ở cuối câu
      if (step === 8 && macro.phase !== 'drift' && !isBreathBar) {
        const nextBass =
          char.bassMotion === 'walking'
            ? chord.bassHz * 1.5
            : char.bassMotion === 'pedal'
              ? chord.bassHz
              : modeDegreeToFreq(this.currentVariant.mode, this.markovState, 0);
        this.playVirtualBass(nextBass, when, 0.42 * idleScale * phraseArch, barDurSec * 0.42);
      } else if (step === 10 && barInPhrase % 2 === 0 && macro.density > 0.62 && !isBreathBar) {
        this.playFmRhodesChord(
          chord.chordHz.slice(1),
          this.safeScheduleTime(when, rhodesHuman.timeOffsetSec),
          0.15 * rhodesHuman.velocity * idleScale,
          barDurSec * 0.48,
          exprBright(rhodesHuman.brightnessMul * 0.95),
          1.45
        );
      }
    }

    // 3) Giai điệu câu hỏi–trả lời theo motif 8 ô nhịp (ưu tiên khoảng thở tự nhiên)
    const motifEvt = this.motifLookup.get(`${barInPhrase}:${step}`);
    if (motifEvt && !isCadenceTail) {
      this.markovState = motifEvt.degree;
      const baseOct =
        motifEvt.role === 'question_echo' && macro.phase === 'bloom' && char.family !== 'synthesis'
          ? 3
          : 2;
      const octave = Math.max(1, Math.min(3, baseOct + motifEvt.octaveShift));
      const freq = modeDegreeToFreq(this.currentVariant.mode, motifEvt.degree, octave);
      const h = computeHumanizedNote({
        scene,
        role: 'pluck',
        step,
        phrasePos,
        contourDir: motifEvt.contourDir,
        randomSigned: signedRand(),
      });
      const pan = this.pluckSide * TIMBRE_CONFIG.pluckPanSpread;
      this.pluckSide = this.pluckSide === 1 ? -1 : 1;
      const durSec = Math.max(0.45, Math.min(1.45, motifEvt.durSteps * stepDur16th * 1.15));
      this.playGlassPluck(
        freq,
        this.safeScheduleTime(when, h.timeOffsetSec),
        0.28 * motifEvt.accent * h.velocity * idleScale * transitionScale,
        durSec,
        pan,
        exprBright(h.brightnessMul)
      );
      return;
    }

    // Điểm xuyết hoa âm rất thưa ở gacha/shop trong pha bloom để giữ sức sống mà không phá motif
    if (
      !isBreathBar &&
      !isCadenceTail &&
      (char.family === 'gacha' || char.family === 'shop') &&
      this.pluckPattern[step] &&
      macro.density > 0.78 &&
      this.rng() < (char.family === 'gacha' ? 0.28 : 0.14) * this.currentVariant.melodyDensity
    ) {
      this.markovState = nextMarkovState(this.currentVariant.mode, this.markovState, this.rng);
      const h = computeHumanizedNote({
        scene,
        role: 'pluck',
        step,
        phrasePos,
        contourDir: 1,
        randomSigned: signedRand(),
      });
      const freq = modeDegreeToFreq(this.currentVariant.mode, this.markovState, 3);
      const pan = this.pluckSide * TIMBRE_CONFIG.pluckPanSpread * 0.85;
      this.pluckSide = this.pluckSide === 1 ? -1 : 1;
      this.playGlassPluck(
        freq,
        this.safeScheduleTime(when, h.timeOffsetSec),
        0.16 * h.velocity * idleScale,
        0.52,
        pan,
        exprBright(h.brightnessMul * 1.06)
      );
    }
  }

  private connectOutput(
    source: AudioNode,
    _pan = 0,
    _reverbSendLevel = 0,
    _delaySendLevel = 0
  ): void {
    source.connect(this.musicBus);
  }

  private playBuffer(
    buffer: AudioBuffer,
    when: number,
    gainValue: number
  ): void {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = gainValue;
    src.connect(g);
    this.connectOutput(g);
    src.start(when);
  }

  /** Virtual Bass tròn ấm qua LPF mềm + hài sin quãng 8/bậc 3 giúp rõ tiếng trên loa điện thoại (>140 Hz). */
  private playVirtualBass(freq: number, when: number, gainValue: number, dur: number): void {
    if (!this.bassWave) return;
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
    dur: number,
    brightnessMul = 1.0
  ): void {
    if (!this.padWave) return;
    const activeFreqs = this.ecoMode ? freqs.slice(0, 2) : freqs;
    const perNote = gainValue / Math.max(1, activeFreqs.length);
    const attack = Math.min(TIMBRE_CONFIG.padMaxAttackSec, dur * TIMBRE_CONFIG.padAttackRatio);
    const baseCut = this.currentVariant.baseCutoffHz * brightnessMul;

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
        const startHz = Math.max(380, baseCut * TIMBRE_CONFIG.padFilterStartMul);
        const peakHz = Math.min(3600, Math.max(720, baseCut * TIMBRE_CONFIG.padFilterPeakMul));
        const endHz = Math.max(340, baseCut * TIMBRE_CONFIG.padFilterEndMul);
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
    dur: number,
    brightnessMul = 1.0,
    strumScale = 1.0
  ): void {
    const perNote = gainValue / Math.max(1, freqs.length);
    const exprModScale = Math.max(0.76, Math.min(1.22, brightnessMul));
    for (let i = 0; i < freqs.length; i++) {
      const freq = freqs[i];
      const startAt = when + i * TIMBRE_CONFIG.rhodesStrumSec * strumScale;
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
      const mod1Peak = safeExpTarget(freq * TIMBRE_CONFIG.rhodesModIndex * exprModScale);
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
        const mod2Peak = safeExpTarget(freq * TIMBRE_CONFIG.rhodesMod2Index * exprModScale);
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
        const bodyCut = Math.max(
          760,
          Math.min(3000, Math.min(TIMBRE_CONFIG.rhodesBodyCutoffHz, freq * 6.5) * brightnessMul)
        );
        const endCut = Math.max(580, TIMBRE_CONFIG.rhodesEndCutoffHz * Math.min(1.15, brightnessMul));
        feltLp.frequency.setValueAtTime(bodyCut, startAt);
        feltLp.frequency.exponentialRampToValueAtTime(endCut, startAt + dur * 0.85);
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
    pan = 0,
    brightnessMul = 1.0
  ): void {
    const safeBright = Math.max(0.65, Math.min(1.42, brightnessMul));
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
      safeExpTarget(freq * TIMBRE_CONFIG.pluckModIndex * (0.82 + safeBright * 0.18)),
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
      const startCut = Math.max(950, Math.min(3600, TIMBRE_CONFIG.pluckCutoffStartHz * safeBright));
      const endCut = Math.max(620, Math.min(1650, TIMBRE_CONFIG.pluckCutoffEndHz * safeBright));
      voiceLp.frequency.setValueAtTime(startCut, when);
      voiceLp.frequency.exponentialRampToValueAtTime(endCut, when + dur * 0.78);
      carrier.connect(voiceLp);
      voiceLp.connect(env);

      // Hài quãng 8 rất khẽ cho độ ngân chuông mượt mà không chói vùng 2.5–4 kHz
      const halo = this.ctx.createOscillator();
      halo.type = 'sine';
      halo.frequency.setValueAtTime(freq * 2, when);
      const haloGain = this.ctx.createGain();
      haloGain.gain.setValueAtTime(EXP_RAMP_FLOOR, when);
      haloGain.gain.exponentialRampToValueAtTime(
        safeExpTarget(gainValue * (0.11 + safeBright * 0.04)),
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

  /** Neo hợp âm trung tính Dsus2 biến sắc tinh tế theo cảm xúc phân khu khi chuyển tab/lĩnh vực. */
  private playNeutralDsus2Anchor(): void {
    if (this.disposed || (this.ctx.state as string) !== 'running') return;
    const now = this.ctx.currentTime;
    const family = SCENE_CHARACTERS[this.currentVariant.scene].family;
    try {
      if (family === 'synthesis') {
        this.playFmRhodesChord([146.83, 220.0, 293.66], now + 0.02, 0.21, 1.85, 0.76, 2.2);
      } else if (family === 'gacha') {
        this.playFmRhodesChord([...DSUS2_FREQS, 293.66], now + 0.01, 0.22, 1.05, 1.18, 0.9);
      } else if (family === 'shop') {
        this.playFmRhodesChord([...DSUS2_FREQS, 277.18], now + 0.01, 0.20, 1.15, 1.05, 1.15);
      } else {
        this.playFmRhodesChord(DSUS2_FREQS, now + 0.01, 0.22, 1.35, 0.92, 1.3);
      }
    } catch {
      // Bỏ qua nếu context vừa bị khóa
    }
  }
}
