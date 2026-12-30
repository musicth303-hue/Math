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

/** Hợp âm neo trung tính Dsus2 (D3, E3, A3) khi đổi tab/lĩnh vực. */
export const DSUS2_FREQS: readonly number[] = [146.83, 164.81, 220.0] as const;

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
    bpms: [84, 92, 98],
    cycleSecs: [50, 62, 74],
    swing: 0.58,
    baseCutoffHz: 2050,
    kickPulses: [4, 4, 5],
    rimPulses: [2, 3, 4],
    hatPulses: [6, 7, 8],
    pluckPulses: [4, 5, 6],
    melodyDensity: 0.60,
  },
  gacha: {
    mode: 'lydian',
    bpms: [96, 102, 108],
    cycleSecs: [45, 54, 66],
    swing: 0.62,
    baseCutoffHz: 2300,
    kickPulses: [4, 5, 6],
    rimPulses: [3, 4, 4],
    hatPulses: [7, 8, 10],
    pluckPulses: [5, 6, 8],
    melodyDensity: 0.72,
  },
};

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

const PHASE_DENSITY: readonly number[] = [0.42, 0.78, 1.0, 0.65, 0.35, 0.55];
const PHASE_BRIGHTNESS: readonly number[] = [0.72, 0.94, 1.15, 0.85, 0.62, 0.80];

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

function buildPreSynthBuffers(
  ctx: AudioContext,
  ecoMode: boolean
): PreSynthBuffers {
  const sr = ctx.sampleRate;
  const rng = localNoiseRng(7342);

  // Kick lo-fi mono
  const kickLen = Math.floor(sr * 0.22);
  const kick = ctx.createBuffer(1, kickLen, sr);
  const kickData = kick.getChannelData(0);
  let kickPhase = 0;
  for (let i = 0; i < kickLen; i++) {
    const t = i / sr;
    const freq = 115 * Math.exp(-t * 24) + 46;
    kickPhase += (2 * Math.PI * freq) / sr;
    const env = Math.exp(-t * 14);
    kickData[i] = Math.sin(kickPhase) * env * 0.85;
  }

  // Rim / brush mono
  const rimLen = Math.floor(sr * 0.08);
  const rim = ctx.createBuffer(1, rimLen, sr);
  const rimData = rim.getChannelData(0);
  for (let i = 0; i < rimLen; i++) {
    const t = i / sr;
    const tone = Math.sin(2 * Math.PI * 620 * t) * Math.exp(-t * 58);
    const click = (rng() * 2 - 1) * Math.exp(-t * 85) * 0.35;
    rimData[i] = (tone + click) * 0.55;
  }

  // Closed hi-hat mềm mono
  const hatLen = Math.floor(sr * 0.06);
  const hat = ctx.createBuffer(1, hatLen, sr);
  const hatData = hat.getChannelData(0);
  let prev = 0;
  for (let i = 0; i < hatLen; i++) {
    const t = i / sr;
    const white = rng() * 2 - 1;
    const hp = white - prev * 0.75;
    prev = white;
    hatData[i] = hp * Math.exp(-t * 68) * 0.28;
  }

  // Vinyl lo-fi tiền tổng hợp (bỏ hẳn khi ở chế độ ECO)
  let vinyl: AudioBuffer | null = null;
  if (!ecoMode) {
    const vinylLen = Math.floor(sr * 2.5);
    vinyl = ctx.createBuffer(1, vinylLen, sr);
    const vData = vinyl.getChannelData(0);
    for (let i = 0; i < vinylLen; i++) {
      const dust = (rng() * 2 - 1) * 0.008;
      const crackle = rng() > 0.9992 ? (rng() * 2 - 1) * 0.14 : 0;
      vData[i] = dust + crackle;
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
  private readonly bassWave: PeriodicWave;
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

    this.musicBus.connect(this.filter);
    this.filter.connect(this.saturator);
    this.saturator.connect(this.destination);

    // Virtual Bass PeriodicWave pha sin chuẩn hóa
    const real = new Float32Array(VIRTUAL_BASS_IMAG.length);
    const imag = new Float32Array(VIRTUAL_BASS_IMAG);
    this.bassWave = this.ctx.createPeriodicWave(real, imag, {
      disableNormalization: true,
    });

    // 1 LFO drift nhẹ 0.28 Hz
    this.driftLfo = this.ctx.createOscillator();
    this.driftLfo.type = 'sine';
    this.driftLfo.frequency.value = LFO_DRIFT_HZ;
    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.value = 65;
    this.driftLfo.connect(this.driftGain);
    this.driftGain.connect(this.filter.frequency);
    this.driftLfo.start();

    this.buffers = buildPreSynthBuffers(this.ctx, this.ecoMode);
    this.currentVariant = MUSIC_VARIANTS[0];
    this.rebuildPatterns();

    this.onUnlockBound = () => {
      this.resumeContextSafe();
    };
    this.onVisibilityBound = () => {
      if (typeof document === 'undefined') return;
      if (document.visibilityState === 'hidden') {
        this.pauseScheduler();
      } else if (this.running && !this.disposed) {
        this.resumeContextSafe();
        this.scheduleNextTick();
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
      ? Math.max(760, this.currentVariant.baseCutoffHz * 0.52)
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
    const peakGain = rarity === 'mythic' ? 0.24 : rarity === 'epic' ? 0.19 : 0.14;

    notes.forEach((freq, idx) => {
      this.playGlassPluck(freq, now + idx * 0.055, peakGain, rarity === 'mythic' ? 0.9 : 0.55);
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();

    if (typeof window !== 'undefined') {
      window.removeEventListener('touchend', this.onUnlockBound);
      window.removeEventListener('pointerdown', this.onUnlockBound);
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
      this.filter.disconnect();
      this.saturator.disconnect();
    } catch {
      // Bỏ qua lỗi disconnect trên node đã gỡ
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
        void this.ctx.resume?.();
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
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.vinyl;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = 0.25;
    src.connect(g);
    g.connect(this.musicBus);
    src.start();
    this.vinylSource = src;
    this.vinylGain = g;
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
      this.scheduleStep(this.stepIndex % 16, this.nextStepTime + swingOffset);
      this.nextStepTime += stepDur16th;
      this.stepIndex += 1;
    }

    this.scheduleNextTick();
  }

  private scheduleStep(step: number, when: number): void {
    const macro = computeMacroPhase(
      Math.max(0, when - this.startElapsedSec),
      this.currentVariant.cycleSec
    );
    const idleScale = this.readingIdle ? 0.55 : 1.0;

    if (this.kickPattern[step] && macro.density > 0.35) {
      this.playBuffer(this.buffers.kick, when, 0.55 * idleScale);
    }
    if (this.rimPattern[step] && macro.density > 0.5) {
      this.playBuffer(this.buffers.rim, when, 0.32 * idleScale);
    }
    if (this.hatPattern[step] && !this.readingIdle) {
      this.playBuffer(this.buffers.hat, when, 0.22 * macro.density);
    }

    if (step === 0) {
      this.playVirtualBass(ROOT_FREQ_D2, when, 0.42 * idleScale, 0.9);
      this.playFmRhodesChord(DSUS2_FREQS, when, 0.16 * macro.brightness * idleScale, 1.4);
    } else if (step === 8 && macro.phase !== 'drift') {
      const degreeFreq = modeDegreeToFreq(this.currentVariant.mode, this.markovState, 0);
      this.playVirtualBass(degreeFreq, when, 0.32 * idleScale, 0.65);
    }

    if (this.pluckPattern[step] && this.rng() < this.currentVariant.melodyDensity * macro.density) {
      this.markovState = nextMarkovState(this.currentVariant.mode, this.markovState, this.rng);
      const freq = modeDegreeToFreq(this.currentVariant.mode, this.markovState, 2);
      this.playGlassPluck(freq, when, 0.18 * idleScale, 0.42);
    }
  }

  private playBuffer(buffer: AudioBuffer, when: number, gainValue: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = gainValue;
    src.connect(g);
    g.connect(this.musicBus);
    src.start(when);
  }

  private playVirtualBass(freq: number, when: number, gainValue: number, dur: number): void {
    const osc = this.ctx.createOscillator();
    osc.setPeriodicWave(this.bassWave);
    osc.frequency.setValueAtTime(freq, when);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(EXP_RAMP_FLOOR, when);
    g.gain.exponentialRampToValueAtTime(safeExpTarget(gainValue), when + 0.025);
    g.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur);

    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(when);
    osc.stop(when + dur + 0.04);
  }

  /**
   * FM Rhodes: 3 toán tử (carrier + 2 modulator) ở chế độ thường; giảm còn 2 toán tử ở ECO.
   */
  private playFmRhodesChord(
    freqs: readonly number[],
    when: number,
    gainValue: number,
    dur: number
  ): void {
    const perNote = gainValue / Math.max(1, freqs.length);
    for (const freq of freqs) {
      const carrier = this.ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(freq, when);

      const mod1 = this.ctx.createOscillator();
      mod1.type = 'sine';
      mod1.frequency.setValueAtTime(freq * 2, when);
      const mod1Gain = this.ctx.createGain();
      mod1Gain.gain.setValueAtTime(freq * 0.5, when);
      mod1Gain.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur * 0.5);
      mod1.connect(mod1Gain);
      mod1Gain.connect(carrier.frequency);

      let mod2: OscillatorNode | null = null;
      if (!this.ecoMode) {
        mod2 = this.ctx.createOscillator();
        mod2.type = 'sine';
        mod2.frequency.setValueAtTime(freq * 3, when);
        const mod2Gain = this.ctx.createGain();
        mod2Gain.gain.setValueAtTime(freq * 0.18, when);
        mod2Gain.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur * 0.28);
        mod2.connect(mod2Gain);
        mod2Gain.connect(mod1.frequency);
      }

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(EXP_RAMP_FLOOR, when);
      env.gain.exponentialRampToValueAtTime(safeExpTarget(perNote), when + 0.03);
      env.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur);

      carrier.connect(env);
      env.connect(this.musicBus);

      carrier.start(when);
      mod1.start(when);
      mod2?.start(when);

      const stopAt = when + dur + 0.05;
      carrier.stop(stopAt);
      mod1.stop(stopAt);
      mod2?.stop(stopAt);
    }
  }

  /** Glass pluck 2 toán tử (carrier + 1 modulator). */
  private playGlassPluck(freq: number, when: number, gainValue: number, dur: number): void {
    const carrier = this.ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, when);

    const mod = this.ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2.5, when);
    const modGain = this.ctx.createGain();
    modGain.gain.setValueAtTime(freq * 0.4, when);
    modGain.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur * 0.35);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(EXP_RAMP_FLOOR, when);
    env.gain.exponentialRampToValueAtTime(safeExpTarget(gainValue), when + 0.01);
    env.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, when + dur);

    carrier.connect(env);
    env.connect(this.musicBus);

    carrier.start(when);
    mod.start(when);
    carrier.stop(when + dur + 0.04);
    mod.stop(when + dur + 0.04);
  }

  /** Neo hợp âm trung tính Dsus2 khi chuyển tab/lĩnh vực. */
  private playNeutralDsus2Anchor(): void {
    if (this.disposed) return;
    const now = this.ctx.currentTime;
    this.playFmRhodesChord(DSUS2_FREQS, now + 0.01, 0.14, 0.9);
  }
}
