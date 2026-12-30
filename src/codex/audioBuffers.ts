/**
 * DR12 Pre-baked Web Audio Buffer Bank cho hệ sinh thái The Codex (v10.3a).
 * - 100% Web Audio / DSP thuần toán học, 0 file MP3/WAV/OGG, 0 npm deps mới.
 * - Tính theo ctx.sampleRate thật, cache theo từng AudioContext bằng WeakMap.
 * - Tổng dung lượng ~11.34 MiB Float32 @ 48 kHz (trong ngưỡng 10.9–12.3 MiB).
 * - Khoảng cách multi-sample <= 4 bán cung => không bao giờ kéo playbackRate quá ±2 bán cung.
 * - Không tạo context âm thanh mới trong module này.
 */

export const DR12_KEY_CONFIG = {
  /** Tâm giọng F Major / F Lydian xen D Dorian. */
  rootMidiF2: 41,
  rootMidiF3: 53,
  rootMidiF4: 65,
  rootMidiD3: 50,
  fMajorSemitones: [0, 2, 4, 5, 7, 9, 11] as readonly number[],
  fLydianSemitones: [0, 2, 4, 6, 7, 9, 11] as readonly number[],
  dDorianSemitones: [0, 2, 3, 5, 7, 9, 10] as readonly number[],
} as const;

export const DR12_BUFFER_CONFIG = {
  /** 12 mẫu Harp/Pizzicato (F2..C#6, bước 4 bán cung => lệch tối đa ±2 bán cung). */
  harpMidis: [41, 45, 49, 53, 57, 61, 65, 69, 73, 77, 81, 85] as readonly number[],
  harpDurLowSec: 2.2,
  harpDurHighSec: 1.1,
  /** 10 mẫu Celesta (A3..A6, bước 4 bán cung => lệch tối đa ±2 bán cung). */
  celestaMidis: [57, 61, 65, 69, 73, 77, 81, 85, 89, 93] as readonly number[],
  celestaDurSec: 2.2,
  /** 8 mẫu Music Box (F4..A6, bước 4 bán cung => lệch tối đa ±2 bán cung). */
  musicBoxMidis: [65, 69, 73, 77, 81, 85, 89, 93] as readonly number[],
  musicBoxDurSec: 1.9,
  /** Velvet Stereo Reverb IR mặc định cho Axiom Shop. */
  reverbPreDelayMs: 25,
  reverbRt60Sec: 1.65,
  reverbDampHz: 4400,
  reverbTotalSec: 2.2,
  /** Ngưỡng bảo vệ Nyquist cho tổng hợp modal. */
  nyquistGuardRatio: 0.42,
  targetPeak: 0.85,
} as const;

export type ModalInstrumentKind = 'celesta' | 'musicBox';

export interface ModalProfile {
  readonly ratios: readonly [number, number, number];
  readonly amps: readonly [number, number, number];
  readonly taus: readonly [number, number, number];
  readonly attackSec: number;
  readonly twinCombRatio: number | null;
}

export const MODAL_PROFILES: Readonly<Record<ModalInstrumentKind, ModalProfile>> = {
  // Celesta free-free bar
  celesta: {
    ratios: [1.0, 2.757, 5.404],
    amps: [1, 0.22, 0.07],
    taus: [0.95, 0.14, 0.055],
    attackSec: 0.002,
    twinCombRatio: null,
  },
  // Music Box clamped-free tine + twin-comb 1.0035x (~6 cents)
  musicBox: {
    ratios: [1.0, 6.267, 17.547],
    amps: [1, 0.24, 0.08],
    taus: [0.75, 0.065, 0.028],
    attackSec: 0.001,
    twinCombRatio: 1.0035,
  },
};

export type PercussionKind = 'shaker' | 'brush' | 'rim' | 'thump';

export const PERCUSSION_DURATIONS_SEC: Readonly<Record<PercussionKind, number>> = {
  shaker: 0.11,
  brush: 0.18,
  rim: 0.09,
  thump: 0.12,
};

export interface MidiBufferEntry {
  readonly midi: number;
  readonly freqHz: number;
  readonly buffer: AudioBuffer;
}

export interface Dr12BufferBank {
  readonly sampleRate: number;
  readonly harp: readonly MidiBufferEntry[];
  readonly celesta: readonly MidiBufferEntry[];
  readonly musicBox: readonly MidiBufferEntry[];
  readonly percussion: Readonly<Record<PercussionKind, AudioBuffer>>;
  readonly reverbIr: AudioBuffer;
}

export interface KarplusParams {
  /** Độ trễ lý thuyết T = sr / f0 - 0.5 (đã trừ 0.5 mẫu của bộ lọc trung bình 2 điểm). */
  readonly T: number;
  /** Độ dài nguyên N của delay line. */
  readonly N: number;
  /** Phần dư phân số d của bộ lọc Thiran allpass bậc 1. */
  readonly d: number;
  /** Hệ số allpass C = (1 - d) / (1 + d). */
  readonly allpassC: number;
  /** Hệ số pre-filter làm ấm nhiễu kích thích trong [0.24, 0.40]. */
  readonly preAlpha: number;
  /** Hệ số suy giảm mỗi chu kỳ trong [0.9918, 0.9985]. */
  readonly damping: number;
  /** Vị trí gảy (tỉ lệ comb excitation) trong [0.14, 0.18]. */
  readonly pickPos: number;
}

export interface VelvetReverbOptions {
  preDelayMs?: number;
  rt60Sec?: number;
  dampHz?: number;
  totalSec?: number;
  seed?: number;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function estimatePitchRate(targetMidi: number, sampleMidi: number): number {
  return Math.pow(2, (targetMidi - sampleMidi) / 12);
}

export function findNearestBufferEntry(
  entries: readonly MidiBufferEntry[],
  targetMidi: number
): MidiBufferEntry {
  let best = entries[0];
  let bestDist = Math.abs(targetMidi - best.midi);
  for (let i = 1; i < entries.length; i++) {
    const dist = Math.abs(targetMidi - entries[i].midi);
    if (dist < bestDist) {
      bestDist = dist;
      best = entries[i];
    }
  }
  return best;
}

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizePeak(samples: Float32Array, targetPeak: number): Float32Array {
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs > 1e-8) {
    const scale = targetPeak / maxAbs;
    for (let i = 0; i < samples.length; i++) {
      samples[i] *= scale;
    }
  }
  return samples;
}

function applyCosineFadeOut(samples: Float32Array, sr: number, fadeSec: number): void {
  const fadeLen = Math.min(samples.length, Math.max(1, Math.floor(sr * fadeSec)));
  const start = samples.length - fadeLen;
  for (let i = 0; i < fadeLen; i++) {
    const w = 0.5 * (1 + Math.cos((Math.PI * i) / fadeLen));
    samples[start + i] *= w;
  }
}

/**
 * RBJ Biquad filter thuần CPU cho bước pre-bake percussion (chạy giống hệt nhau trên Node & Browser).
 */
function applyBiquadInPlace(
  samples: Float32Array,
  sr: number,
  type: 'lowpass' | 'highpass' | 'bandpass',
  freqHz: number,
  q: number
): void {
  const safeFreq = clamp(freqHz, 20, sr * 0.45);
  const safeQ = Math.max(0.2, q);
  const w0 = (2 * Math.PI * safeFreq) / sr;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const alpha = sinW0 / (2 * safeQ);

  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  if (type === 'lowpass') {
    b0 = (1 - cosW0) / 2;
    b1 = 1 - cosW0;
    b2 = (1 - cosW0) / 2;
  } else if (type === 'highpass') {
    b0 = (1 + cosW0) / 2;
    b1 = -(1 + cosW0);
    b2 = (1 + cosW0) / 2;
  } else {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }
  const a0 = 1 + alpha;
  const a1 = -2 * cosW0;
  const a2 = 1 - alpha;

  const nb0 = b0 / a0;
  const nb1 = b1 / a0;
  const nb2 = b2 / a0;
  const na1 = a1 / a0;
  const na2 = a2 / a0;

  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x0 = samples[i];
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    samples[i] = y0;
  }
}

/**
 * Tính tham số đường trễ phân số Karplus-Strong có bảo vệ ổn định allpass (d < 0.1 & N > 4 => N--, d++).
 */
export function computeKarplusParams(f0: number, sr: number): KarplusParams {
  const safeF0 = clamp(f0, 27.5, sr * 0.4);
  const T = sr / safeF0 - 0.5;
  let N = Math.max(2, Math.floor(T));
  let d = T - N;
  if (d < 0.1 && N > 4) {
    N -= 1;
    d += 1;
  }
  const allpassC = (1 - d) / (1 + d);

  // Chuẩn hóa cao độ trong [F2 ≈ 87.31 Hz .. C#6 ≈ 1108.73 Hz]
  const pitchNorm = clamp((Math.log2(safeF0) - Math.log2(87.31)) / (Math.log2(1108.73) - Math.log2(87.31)), 0, 1);
  // Thấp: ấm hơn (preAlpha 0.24), ngân dài hơn (damping 0.9985), pick gần giữa hơn (0.18)
  // Cao: sáng hơn (preAlpha 0.40), tắt êm hơn (damping 0.9918), pick sát ngựa hơn (0.14)
  const preAlpha = 0.24 + (0.40 - 0.24) * pitchNorm;
  const damping = 0.9985 + (0.9918 - 0.9985) * pitchNorm;
  const pickPos = 0.18 + (0.14 - 0.18) * pitchNorm;

  return { T, N, d, allpassC, preAlpha, damping, pickPos };
}

/**
 * Sinh buffer Harp / Pizzicato mono bằng thuật toán Karplus-Strong + Thiran allpass bậc 1.
 */
export function generateKarplusStrongSamples(
  f0: number,
  sr: number,
  durationSec: number,
  seed = 1031
): Float32Array {
  const length = Math.max(16, Math.floor(sr * durationSec));
  const out = new Float32Array(length);
  const params = computeKarplusParams(f0, sr);
  const rng = createSeededRng(seed);

  const exciteLen = params.N + 2;
  const noise = new Float32Array(exciteLen);
  let prev = 0;
  for (let i = 0; i < exciteLen; i++) {
    const w = rng() * 2 - 1;
    // Pre-filter 1 cực làm ấm nhiễu kích thích
    prev = params.preAlpha * w + (1 - params.preAlpha) * prev;
    noise[i] = prev;
  }

  // Pick position comb filter (triệt các hài tại nút gảy)
  const pickDelay = Math.max(1, Math.min(exciteLen - 1, Math.round(params.pickPos * params.N)));
  let mean = 0;
  for (let i = 0; i < exciteLen; i++) {
    const exc = noise[i] - (i >= pickDelay ? noise[i - pickDelay] : 0);
    if (i < length) {
      out[i] = exc;
      mean += exc;
    }
  }
  mean /= Math.max(1, Math.min(length, exciteLen));
  for (let i = 0; i < Math.min(length, exciteLen); i++) {
    out[i] -= mean;
  }

  // Vòng hồi tiếp: trung bình 2 điểm (trễ 0.5 mẫu) + allpass bậc 1 (trễ d) + damping
  let prevAvg = 0;
  let prevAp = 0;
  const { N, allpassC, damping } = params;
  for (let i = exciteLen; i < length; i++) {
    const raw0 = out[i - N];
    const raw1 = out[i - N - 1];
    const avg = 0.5 * (raw0 + raw1);
    const apOut = allpassC * avg + prevAvg - allpassC * prevAp;
    prevAvg = avg;
    prevAp = apOut;
    out[i] = apOut * damping;
  }

  // DC blocker cực nhẹ khử trôi 0 Hz trong vòng hồi tiếp
  let dcX = 0;
  let dcY = 0;
  for (let i = 0; i < length; i++) {
    const x = out[i];
    const y = x - dcX + 0.996 * dcY;
    dcX = x;
    dcY = y;
    out[i] = y;
  }

  applyCosineFadeOut(out, sr, 0.045);
  return normalizePeak(out, DR12_BUFFER_CONFIG.targetPeak);
}

export interface ActiveModalPartial {
  readonly index: number;
  readonly ratio: number;
  readonly freqHz: number;
  readonly amp: number;
  readonly tauSec: number;
}

/**
 * Trả về các mode còn hợp lệ sau Nyquist guard (< 0.42 * sr).
 */
export function getActiveModalPartials(
  f0: number,
  sr: number,
  kind: ModalInstrumentKind
): ActiveModalPartial[] {
  const profile = MODAL_PROFILES[kind];
  const limitHz = DR12_BUFFER_CONFIG.nyquistGuardRatio * sr;
  const maxCopyRatio = profile.twinCombRatio ?? 1.0;
  const active: ActiveModalPartial[] = [];
  for (let i = 0; i < profile.ratios.length; i++) {
    const freqHz = f0 * profile.ratios[i];
    if (freqHz * maxCopyRatio >= limitHz) continue;
    active.push({
      index: i,
      ratio: profile.ratios[i],
      freqHz,
      amp: profile.amps[i],
      tauSec: profile.taus[i],
    });
  }
  return active;
}

/**
 * Sinh buffer tổng hợp Modal cho Celesta hoặc Music Box (có twin-comb 1.0035x và Nyquist guard).
 */
export function generateModalSamples(
  f0: number,
  sr: number,
  durationSec: number,
  kind: ModalInstrumentKind
): Float32Array {
  const profile = MODAL_PROFILES[kind];
  const partials = getActiveModalPartials(f0, sr, kind);
  const length = Math.max(16, Math.floor(sr * durationSec));
  const out = new Float32Array(length);
  const attackSamples = Math.max(1, Math.floor(sr * profile.attackSec));
  const twoPiOverSr = (2 * Math.PI) / sr;
  const twinRatio = profile.twinCombRatio;

  for (let i = 0; i < length; i++) {
    const t = i / sr;
    const onset = i < attackSamples ? 0.5 * (1 - Math.cos((Math.PI * i) / attackSamples)) : 1;
    let sum = 0;
    for (let p = 0; p < partials.length; p++) {
      const mode = partials[p];
      const env = mode.amp * Math.exp(-t / mode.tauSec);
      const w = twoPiOverSr * mode.freqHz * i;
      if (twinRatio !== null) {
        sum += env * (0.56 * Math.sin(w) + 0.44 * Math.sin(w * twinRatio));
      } else {
        sum += env * Math.sin(w);
      }
    }
    out[i] = sum * onset;
  }

  applyCosineFadeOut(out, sr, 0.045);
  return normalizePeak(out, DR12_BUFFER_CONFIG.targetPeak);
}

/**
 * Pre-bake 4 bộ gõ lo-fi mono theo công thức DR12.
 */
export function buildPercussionBuffer(ctx: AudioContext, kind: PercussionKind): AudioBuffer {
  const sr = ctx.sampleRate || 48000;
  const dur = PERCUSSION_DURATIONS_SEC[kind];
  const length = Math.max(16, Math.round(sr * dur));
  const buffer = ctx.createBuffer(1, length, sr);
  const data = buffer.getChannelData(0);

  if (kind === 'shaker') {
    // Soft Shaker: 0.11s white noise -> HPF 3.2k -> BP 6k Q=2
    const rng = createSeededRng(4101);
    for (let i = 0; i < length; i++) {
      data[i] = rng() * 2 - 1;
    }
    applyBiquadInPlace(data, sr, 'highpass', 3200, 0.707);
    applyBiquadInPlace(data, sr, 'bandpass', 6000, 2.0);
    const atk = Math.max(1, Math.floor(sr * 0.008));
    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const onset = i < atk ? 0.5 * (1 - Math.cos((Math.PI * i) / atk)) : 1;
      data[i] *= onset * Math.exp(-t * 34);
    }
    normalizePeak(data, 0.78);
    return buffer;
  }

  if (kind === 'brush') {
    // Soft Brush Sweep: 0.18s pink noise -> BP 4.2k Q=1.4
    const rng = createSeededRng(4109);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = rng() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.25;
    }
    applyBiquadInPlace(data, sr, 'bandpass', 4200, 1.4);
    for (let i = 0; i < length; i++) {
      const frac = i / Math.max(1, length - 1);
      // Bao mượt kiểu chổi quét (lên nhanh vừa, xuống êm)
      const env = Math.sin(Math.PI * Math.pow(frac, 0.65));
      data[i] *= env;
    }
    normalizePeak(data, 0.72);
    return buffer;
  }

  if (kind === 'rim') {
    // Wooden Rim/Clave: sine 430 -> 360 Hz trong 10 ms + 3 ms noise qua BP 2.1k Q=4.5
    const rng = createSeededRng(4127);
    const noiseLen = Math.max(4, Math.floor(sr * 0.003));
    const noiseBuf = new Float32Array(length);
    for (let i = 0; i < noiseLen; i++) {
      noiseBuf[i] = (rng() * 2 - 1) * Math.exp(-i / Math.max(1, noiseLen * 0.45));
    }
    applyBiquadInPlace(noiseBuf, sr, 'bandpass', 2100, 4.5);

    let phase = 0;
    const atk = Math.max(1, Math.floor(sr * 0.0015));
    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const sweepFrac = clamp(t / 0.01, 0, 1);
      const freq = 430 + (360 - 430) * sweepFrac;
      phase += (2 * Math.PI * freq) / sr;
      const onset = i < atk ? 0.5 * (1 - Math.cos((Math.PI * i) / atk)) : 1;
      const tone = Math.sin(phase) * Math.exp(-t * 48) * onset;
      data[i] = tone * 0.8 + noiseBuf[i] * 0.55;
    }
    applyCosineFadeOut(data, sr, 0.012);
    normalizePeak(data, 0.80);
    return buffer;
  }

  // Felt Thump: sine 105 -> 48 Hz trong 45 ms qua LPF 175 Hz
  let phase = 0;
  const atk = Math.max(1, Math.floor(sr * 0.0035));
  for (let i = 0; i < length; i++) {
    const t = i / sr;
    const sweepFrac = clamp(t / 0.045, 0, 1);
    const freq = 105 + (48 - 105) * sweepFrac;
    phase += (2 * Math.PI * freq) / sr;
    const onset = i < atk ? 0.5 * (1 - Math.cos((Math.PI * i) / atk)) : 1;
    data[i] = Math.sin(phase) * Math.exp(-t * 24) * onset;
  }
  applyBiquadInPlace(data, sr, 'lowpass', 175, 0.707);
  applyCosineFadeOut(data, sr, 0.018);
  normalizePeak(data, 0.85);
  return buffer;
}

/**
 * Velvet Stereo Reverb IR (2 kênh, pre-delay 25 ms, RT60 1.65s cho Shop, damp 4400 Hz).
 * Dùng velvet sparse noise + lọc damping 1 cực + khử tương quan L/R an toàn mono.
 */
export function buildVelvetReverbIr(
  ctx: AudioContext,
  opts?: VelvetReverbOptions
): AudioBuffer {
  const sr = ctx.sampleRate || 48000;
  const preDelayMs = opts?.preDelayMs ?? DR12_BUFFER_CONFIG.reverbPreDelayMs;
  const rt60Sec = Math.max(0.4, opts?.rt60Sec ?? DR12_BUFFER_CONFIG.reverbRt60Sec);
  const dampHz = clamp(opts?.dampHz ?? DR12_BUFFER_CONFIG.reverbDampHz, 800, sr * 0.42);
  const totalSec = Math.max(preDelayMs / 1000 + rt60Sec * 1.15, opts?.totalSec ?? DR12_BUFFER_CONFIG.reverbTotalSec);
  const length = Math.max(64, Math.floor(sr * totalSec));
  const preDelaySamples = Math.min(length - 16, Math.max(0, Math.floor((preDelayMs / 1000) * sr)));
  const buffer = ctx.createBuffer(2, length, sr);

  // Decay exp(-decayK * t): tại t = rt60Sec biên độ = 10^(-3) = -60 dB
  const decayK = (Math.LN10 * 3) / rt60Sec;
  // Lọc thông thấp 1 cực damping 4400 Hz
  const dampAlpha = 1 - Math.exp((-2 * Math.PI * dampHz) / sr);
  const fadeOutSamples = Math.max(1, Math.floor(sr * 0.08));
  const baseSeed = opts?.seed ?? 12007;

  let energySum = 0;
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    const rng = createSeededRng(ch === 0 ? baseSeed : baseSeed + 97);
    const densityStep = Math.max(8, Math.floor(sr / 1800));
    let nextImpulse = preDelaySamples + Math.floor(rng() * densityStep);
    let lpState = 0;

    for (let i = preDelaySamples; i < length; i++) {
      let x = 0;
      if (i >= nextImpulse) {
        x = rng() < 0.5 ? 1 : -1;
        nextImpulse = i + 1 + Math.floor(rng() * densityStep * 1.8);
      }
      // Làm dày bằng một chút khuếch tán Gaussian mềm
      const diffuse = (rng() * 2 - 1) * 0.16;
      const t = (i - preDelaySamples) / sr;
      const raw = (x * 0.85 + diffuse) * Math.exp(-decayK * t);

      lpState += dampAlpha * (raw - lpState);
      let sample = lpState;

      if (i > length - fadeOutSamples) {
        const rem = length - i;
        sample *= 0.5 * (1 - Math.cos((Math.PI * rem) / fadeOutSamples));
      }
      out[i] = sample;
      energySum += sample * sample;
    }
  }

  // Chuẩn hóa năng lượng RMS đều hai kênh để convolver.normalize = false vẫn ổn định âm lượng
  const rms = Math.sqrt(energySum / Math.max(1, (length - preDelaySamples) * 2));
  const scale = rms > 1e-8 ? 0.18 / rms : 1;
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    for (let i = preDelaySamples; i < length; i++) {
      out[i] = clamp(out[i] * scale, -0.98, 0.98);
    }
  }

  return buffer;
}

const bufferBankCache = new WeakMap<AudioContext, Dr12BufferBank>();

function toAudioBuffer(ctx: AudioContext, samples: Float32Array): AudioBuffer {
  const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate || 48000);
  buf.getChannelData(0).set(samples);
  return buf;
}

/**
 * Xây dựng (hoặc lấy từ cache WeakMap theo AudioContext) toàn bộ ngân hàng buffer DR12.
 */
export function buildDr12BufferBank(ctx: AudioContext): Dr12BufferBank {
  const cached = bufferBankCache.get(ctx);
  if (cached) return cached;

  const sr = ctx.sampleRate || 48000;

  const harpMin = DR12_BUFFER_CONFIG.harpMidis[0];
  const harpMax = DR12_BUFFER_CONFIG.harpMidis[DR12_BUFFER_CONFIG.harpMidis.length - 1];
  const harp: MidiBufferEntry[] = DR12_BUFFER_CONFIG.harpMidis.map((midi, idx) => {
    const frac = (midi - harpMin) / Math.max(1, harpMax - harpMin);
    const dur =
      DR12_BUFFER_CONFIG.harpDurLowSec +
      (DR12_BUFFER_CONFIG.harpDurHighSec - DR12_BUFFER_CONFIG.harpDurLowSec) * frac;
    const freqHz = midiToFreq(midi);
    const samples = generateKarplusStrongSamples(freqHz, sr, dur, 3100 + idx * 71);
    return { midi, freqHz, buffer: toAudioBuffer(ctx, samples) };
  });

  const celesta: MidiBufferEntry[] = DR12_BUFFER_CONFIG.celestaMidis.map((midi) => {
    const freqHz = midiToFreq(midi);
    const samples = generateModalSamples(freqHz, sr, DR12_BUFFER_CONFIG.celestaDurSec, 'celesta');
    return { midi, freqHz, buffer: toAudioBuffer(ctx, samples) };
  });

  const musicBox: MidiBufferEntry[] = DR12_BUFFER_CONFIG.musicBoxMidis.map((midi) => {
    const freqHz = midiToFreq(midi);
    const samples = generateModalSamples(freqHz, sr, DR12_BUFFER_CONFIG.musicBoxDurSec, 'musicBox');
    return { midi, freqHz, buffer: toAudioBuffer(ctx, samples) };
  });

  const percussion: Record<PercussionKind, AudioBuffer> = {
    shaker: buildPercussionBuffer(ctx, 'shaker'),
    brush: buildPercussionBuffer(ctx, 'brush'),
    rim: buildPercussionBuffer(ctx, 'rim'),
    thump: buildPercussionBuffer(ctx, 'thump'),
  };

  const reverbIr = buildVelvetReverbIr(ctx, {
    preDelayMs: DR12_BUFFER_CONFIG.reverbPreDelayMs,
    rt60Sec: DR12_BUFFER_CONFIG.reverbRt60Sec,
    dampHz: DR12_BUFFER_CONFIG.reverbDampHz,
    totalSec: DR12_BUFFER_CONFIG.reverbTotalSec,
  });

  const bank: Dr12BufferBank = { sampleRate: sr, harp, celesta, musicBox, percussion, reverbIr };
  bufferBankCache.set(ctx, bank);
  return bank;
}

/**
 * Tính tổng dung lượng RAM Float32 (bytes) của toàn bộ ngân hàng buffer DR12.
 */
export function getDr12BufferBankMemoryBytes(bank: Dr12BufferBank): number {
  let samples = 0;
  for (const e of bank.harp) samples += e.buffer.length * e.buffer.numberOfChannels;
  for (const e of bank.celesta) samples += e.buffer.length * e.buffer.numberOfChannels;
  for (const e of bank.musicBox) samples += e.buffer.length * e.buffer.numberOfChannels;
  samples += bank.percussion.shaker.length * bank.percussion.shaker.numberOfChannels;
  samples += bank.percussion.brush.length * bank.percussion.brush.numberOfChannels;
  samples += bank.percussion.rim.length * bank.percussion.rim.numberOfChannels;
  samples += bank.percussion.thump.length * bank.percussion.thump.numberOfChannels;
  samples += bank.reverbIr.length * bank.reverbIr.numberOfChannels;
  return samples * 4;
}
