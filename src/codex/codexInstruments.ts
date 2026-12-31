import { getSharedAudioContext } from '../utils/ambientAudio';
import {
  DR12_BUFFER_CONFIG,
  buildDr12BufferBank,
  estimatePitchRate,
  findNearestBufferEntry,
  type Dr12BufferBank,
  type ModalInstrumentKind,
  type PercussionKind,
} from './audioBuffers';

/**
 * DR12 Master Chain, Channel Buses & Live Voices cho The Codex (v10.3a).
 * - 100% Web Audio thuần, 0 file MP3/WAV/OGG, 0 npm deps mới.
 * - Dùng chung DUY NHẤT AudioContext singleton qua getSharedAudioContext().
 * - TUYỆT ĐỐI KHÔNG tạo context âm thanh mới trong module này.
 * - Mọi exponentialRamp đều kẹp >= DR12_EXP_FLOOR (0.0001).
 * - Mọi voice đều tự disconnect() sạch trong onended.
 */

export const DR12_EXP_FLOOR = 0.0001;
export const MAX_MODAL_VOICES = 12;
export const MAX_PAD_VOICES = 5;

export const BASS_SHAPER_DRIVE = 1.6;
export const BASS_SHAPER_BIAS = 0.25;
export const BASS_SAT_BLEND = 0.55;

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

export const DR12_MIX_CONFIG = {
  masterBusGain: 0.85,
  glueCompressor: {
    thresholdDb: -18,
    ratio: 2.5,
    kneeDb: 12,
    attackSec: 0.02,
    releaseSec: 0.18,
  },
  subHpfHz: 28,
  airShelfHz: 9500,
  airShelfGainDb: -1.5,
  safetyLimiter: {
    thresholdDb: -2,
    ratio: 12,
    attackSec: 0.003,
    releaseSec: 0.1,
    kneeDb: 0,
  },
  reverbReturnHpfHz: 260,
  gains: {
    lead: dbToLinear(-6), // 0.5012 (mốc 0 dB tương đối)
    bass: dbToLinear(-10), // 0.3162
    rhodes: dbToLinear(-12), // 0.2512
    harp: dbToLinear(-14), // 0.1995
    reverbReturn: dbToLinear(-16), // 0.1585
    pad: dbToLinear(-18), // 0.1259
    groove: dbToLinear(-20), // 0.1000
    leadReverbSend: dbToLinear(-10), // 0.3162
  },
  pans: {
    lead: 0,
    bass: 0,
    rhodes: 0.2,
    harp: -0.28,
    chorusLeft: -0.75,
    chorusRight: 0.75,
  },
  rhodes: {
    hpfHz: 140,
    dipHz: 280,
    dipGainDb: -2.0,
    dipQ: 1.2,
    tremoloHz: 4.2,
    tremoloDepth: 0.16,
  },
  harp: {
    hpfHz: 180,
    dipHz: 2400,
    dipGainDb: -1.5,
    dipQ: 1.3,
  },
  pad: {
    hpfHz: 160,
    dipLowHz: 280,
    dipLowGainDb: -3.2,
    dipLowQ: 1.1,
    dipMidHz: 2200,
    dipMidGainDb: -2.5,
    dipMidQ: 1.2,
    lpfMinHz: 500,
    lpfMaxHz: 1140,
    lpfCenterHz: 820,
    lpfDepthHz: 320,
    lpfBreathHz: 0.11,
    lpfQ: 0.707,
    chorusDry: 0.72,
    chorusWet: 0.28,
    chorusHpfHz: 320,
    chorusLfoHz: 0.513,
    chorusBaseDelaySec: 0.007,
    chorusModDepthSec: 0.0018,
    attackSec: 0.6,
    releaseTauSec: 0.36,
    subSquareGain: 0.12,
    detuneCents: 5,
  },
  lead: {
    hpfHz: 240,
  },
  bass: {
    pluckSemitones: 2,
    pluckSec: 0.014,
    cleanLpfHz: 190,
    satHpfSubHz: 28,
    satHpfHz: 105,
    satLpfHz: 760,
  },
} as const;

export interface Dx7StackSpec {
  readonly ratio: number;
  readonly detuneCents: number;
  readonly index: number;
  readonly decaySec: number;
  readonly carrierGain: number;
  readonly velExp: number;
}

/**
 * DX7 E.PIANO 1 Rhodes — Algorithm 5 (3 cặp 2-op song song).
 * Stack C tự động hạ từ 14.0 xuống 7.0 khi f0 > 520 Hz để tránh aliasing.
 */
export const DX7_STACKS: Readonly<{
  A: Dx7StackSpec;
  B: Dx7StackSpec;
  C: Dx7StackSpec;
}> = {
  A: { ratio: 1, detuneCents: 0, index: 0.65, decaySec: 0.48, carrierGain: 0.58, velExp: 1.6 },
  B: { ratio: 2, detuneCents: 4, index: 0.22, decaySec: 0.35, carrierGain: 0.26, velExp: 1.8 },
  C: { ratio: 14, detuneCents: -4, index: 0.32, decaySec: 0.14, carrierGain: 0.2, velExp: 2.4 },
};

export const DX7_ALIAS_GUARD_HZ = 520;
export const DX7_PITCH_ENV_CENTS = 12;
export const DX7_PITCH_ENV_SEC = 0.028;
export const DX7_HAMMER_THUD_VEL_THRESHOLD = 0.65;
export const DX7_HAMMER_THUD_HZ = 97;

export function resolveDx7StackCRatio(f0: number): number {
  return f0 > DX7_ALIAS_GUARD_HZ ? 7.0 : 14.0;
}

function safeExp(value: number): number {
  return Math.max(DR12_EXP_FLOOR, Number.isFinite(value) ? value : DR12_EXP_FLOOR);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function disconnectAll(nodes: readonly (AudioNode | null | undefined)[]): void {
  for (const node of nodes) {
    if (!node) continue;
    try {
      node.disconnect();
    } catch {
      // Bỏ qua nếu node đã gỡ kết nối
    }
  }
}

/**
 * Đường cong WaveShaper bất đối xứng khử DC cho Warm Round Bass:
 * f(x) = tanh(1.6 * (x + 0.25)) - tanh(1.6 * 0.25)  =>  chuẩn H2 ≈ -16.9 dB @ A = 0.70.
 */
export function buildBassShaperCurve(samples = 1025): Float32Array<ArrayBuffer> {
  const safeSamples = Math.max(3, samples % 2 === 0 ? samples + 1 : samples);
  const curve = new Float32Array(new ArrayBuffer(safeSamples * 4));
  const dcOffset = Math.tanh(BASS_SHAPER_DRIVE * BASS_SHAPER_BIAS);
  for (let i = 0; i < safeSamples; i++) {
    const x = (i * 2) / (safeSamples - 1) - 1;
    curve[i] = Math.tanh(BASS_SHAPER_DRIVE * (x + BASS_SHAPER_BIAS)) - dcOffset;
  }
  return curve;
}

export interface Dr12VoiceHandle {
  readonly kind: 'bass' | 'rhodes' | 'pad' | 'harp' | 'celesta' | 'musicBox' | 'percussion';
  stop(when?: number): void;
}

export interface Dr12InstrumentRackDeps {
  /** Singleton AudioContext dùng chung (mặc định gọi getSharedAudioContext()). */
  audioContext?: AudioContext | null;
  destination?: AudioNode;
}

interface TrackedPadVoice {
  readonly stopAtOnce: () => void;
  readonly handle: Dr12VoiceHandle;
}

interface TrackedModalVoice {
  readonly stopAtOnce: () => void;
  readonly handle: Dr12VoiceHandle;
}

export class Dr12InstrumentRack {
  public readonly ctx: AudioContext;
  public readonly buffers: Dr12BufferBank;

  private readonly destination: AudioNode;
  private readonly musicBus: GainNode;
  private readonly glueComp: DynamicsCompressorNode;
  private readonly subHpf: BiquadFilterNode;
  private readonly airShelf: BiquadFilterNode;
  private readonly safetyLimiter: DynamicsCompressorNode;

  private readonly reverbSend: GainNode;
  private readonly reverbNode: ConvolverNode;
  private readonly reverbReturnHpf: BiquadFilterNode;
  private readonly reverbReturnGain: GainNode;

  private readonly leadHpf: BiquadFilterNode;
  private readonly leadGain: GainNode;
  private readonly leadReverbSend: GainNode;

  // Bass TUYỆT ĐỐI không nối vào reverbSend
  private readonly bassBus: GainNode;
  private readonly bassPan: StereoPannerNode;

  private readonly rhodesInput: GainNode;
  private readonly rhodesHpf: BiquadFilterNode;
  private readonly rhodesDip: BiquadFilterNode;
  private readonly rhodesTremoloGain: GainNode;
  private readonly rhodesTremoloLfo: OscillatorNode;
  private readonly rhodesTremoloDepth: GainNode;
  private readonly rhodesPan: StereoPannerNode;
  private readonly rhodesGain: GainNode;

  private readonly harpInput: GainNode;
  private readonly harpHpf: BiquadFilterNode;
  private readonly harpDip: BiquadFilterNode;
  private readonly harpPan: StereoPannerNode;
  private readonly harpGain: GainNode;

  private readonly padInput: GainNode;
  private readonly padLpf1: BiquadFilterNode;
  private readonly padLpf2: BiquadFilterNode;
  private readonly padBreathLfo: OscillatorNode;
  private readonly padBreathDepth: GainNode;
  private readonly padHpf: BiquadFilterNode;
  private readonly padDipLow: BiquadFilterNode;
  private readonly padDipMid: BiquadFilterNode;
  private readonly padChorusDry: GainNode;
  private readonly padChorusHpf: BiquadFilterNode;
  private readonly padChorusDelayL: DelayNode;
  private readonly padChorusDelayR: DelayNode;
  private readonly padChorusLfo: OscillatorNode;
  private readonly padChorusDepthL: GainNode;
  private readonly padChorusDepthR: GainNode;
  private readonly padChorusPanL: StereoPannerNode;
  private readonly padChorusPanR: StereoPannerNode;
  private readonly padChorusWetL: GainNode;
  private readonly padChorusWetR: GainNode;
  private readonly padGain: GainNode;

  private readonly grooveBus: GainNode;
  private readonly bassCurve: Float32Array<ArrayBuffer>;

  private readonly activePadVoices: TrackedPadVoice[] = [];
  private readonly activeModalVoices: TrackedModalVoice[] = [];
  private disposed = false;

  constructor(ctx: AudioContext, destination?: AudioNode) {
    this.ctx = ctx;
    this.destination = destination ?? ctx.destination;
    this.buffers = buildDr12BufferBank(ctx);
    this.bassCurve = buildBassShaperCurve(1025);

    // 1. Master Chain: musicBus (0.85) -> GlueComp -> Sub HPF 28 -> Air HighShelf -> Limiter -> destination
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = DR12_MIX_CONFIG.masterBusGain;

    this.glueComp = ctx.createDynamicsCompressor();
    this.glueComp.threshold.value = DR12_MIX_CONFIG.glueCompressor.thresholdDb;
    this.glueComp.ratio.value = DR12_MIX_CONFIG.glueCompressor.ratio;
    this.glueComp.knee.value = DR12_MIX_CONFIG.glueCompressor.kneeDb;
    this.glueComp.attack.value = DR12_MIX_CONFIG.glueCompressor.attackSec;
    this.glueComp.release.value = DR12_MIX_CONFIG.glueCompressor.releaseSec;

    this.subHpf = ctx.createBiquadFilter();
    this.subHpf.type = 'highpass';
    this.subHpf.frequency.value = DR12_MIX_CONFIG.subHpfHz;
    this.subHpf.Q.value = 0.707;

    this.airShelf = ctx.createBiquadFilter();
    this.airShelf.type = 'highshelf';
    this.airShelf.frequency.value = DR12_MIX_CONFIG.airShelfHz;
    this.airShelf.gain.value = DR12_MIX_CONFIG.airShelfGainDb;

    this.safetyLimiter = ctx.createDynamicsCompressor();
    this.safetyLimiter.threshold.value = DR12_MIX_CONFIG.safetyLimiter.thresholdDb;
    this.safetyLimiter.ratio.value = DR12_MIX_CONFIG.safetyLimiter.ratio;
    this.safetyLimiter.attack.value = DR12_MIX_CONFIG.safetyLimiter.attackSec;
    this.safetyLimiter.release.value = DR12_MIX_CONFIG.safetyLimiter.releaseSec;
    this.safetyLimiter.knee.value = DR12_MIX_CONFIG.safetyLimiter.kneeDb;

    this.musicBus.connect(this.glueComp);
    this.glueComp.connect(this.subHpf);
    this.subHpf.connect(this.airShelf);
    this.airShelf.connect(this.safetyLimiter);
    this.safetyLimiter.connect(this.destination);

    // 2. Velvet Stereo Reverb Bus: Convolver -> HPF 260 Hz -> return -16 dB (0.1585) -> musicBus
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 1.0;

    this.reverbNode = ctx.createConvolver();
    this.reverbNode.normalize = false;
    this.reverbNode.buffer = this.buffers.reverbIr;

    this.reverbReturnHpf = ctx.createBiquadFilter();
    this.reverbReturnHpf.type = 'highpass';
    this.reverbReturnHpf.frequency.value = DR12_MIX_CONFIG.reverbReturnHpfHz;
    this.reverbReturnHpf.Q.value = 0.707;

    this.reverbReturnGain = ctx.createGain();
    this.reverbReturnGain.gain.value = DR12_MIX_CONFIG.gains.reverbReturn;

    this.reverbSend.connect(this.reverbNode);
    this.reverbNode.connect(this.reverbReturnHpf);
    this.reverbReturnHpf.connect(this.reverbReturnGain);
    this.reverbReturnGain.connect(this.musicBus);

    // 3. Lead Bus (tâm mono, HPF 240 Hz, -6 dB = 0.5012, send Reverb -10 dB = 0.3162)
    this.leadHpf = ctx.createBiquadFilter();
    this.leadHpf.type = 'highpass';
    this.leadHpf.frequency.value = DR12_MIX_CONFIG.lead.hpfHz;
    this.leadHpf.Q.value = 0.707;

    this.leadGain = ctx.createGain();
    this.leadGain.gain.value = DR12_MIX_CONFIG.gains.lead;

    this.leadReverbSend = ctx.createGain();
    this.leadReverbSend.gain.value = DR12_MIX_CONFIG.gains.leadReverbSend;

    this.leadHpf.connect(this.leadGain);
    this.leadGain.connect(this.musicBus);
    this.leadGain.connect(this.leadReverbSend);
    this.leadReverbSend.connect(this.reverbSend);

    // 4. Bass Bus (-10 dB = 0.3162, pan 0, TUYỆT ĐỐI KHÔNG gửi vào reverbSend)
    this.bassBus = ctx.createGain();
    this.bassBus.gain.value = DR12_MIX_CONFIG.gains.bass;
    this.bassPan = ctx.createStereoPanner();
    this.bassPan.pan.value = DR12_MIX_CONFIG.pans.bass;
    this.bassBus.connect(this.bassPan);
    this.bassPan.connect(this.musicBus);

    // 5. Rhodes Bus (-12 dB = 0.2512, pan +0.20, HPF 140, dip -2 dB @ 280 Hz, tremolo 4.2 Hz ±16%)
    this.rhodesInput = ctx.createGain();
    this.rhodesInput.gain.value = 1.0;

    this.rhodesHpf = ctx.createBiquadFilter();
    this.rhodesHpf.type = 'highpass';
    this.rhodesHpf.frequency.value = DR12_MIX_CONFIG.rhodes.hpfHz;
    this.rhodesHpf.Q.value = 0.707;

    this.rhodesDip = ctx.createBiquadFilter();
    this.rhodesDip.type = 'peaking';
    this.rhodesDip.frequency.value = DR12_MIX_CONFIG.rhodes.dipHz;
    this.rhodesDip.gain.value = DR12_MIX_CONFIG.rhodes.dipGainDb;
    this.rhodesDip.Q.value = DR12_MIX_CONFIG.rhodes.dipQ;

    this.rhodesTremoloGain = ctx.createGain();
    this.rhodesTremoloGain.gain.value = 1.0;

    this.rhodesTremoloLfo = ctx.createOscillator();
    this.rhodesTremoloLfo.type = 'sine';
    this.rhodesTremoloLfo.frequency.value = DR12_MIX_CONFIG.rhodes.tremoloHz;
    this.rhodesTremoloDepth = ctx.createGain();
    this.rhodesTremoloDepth.gain.value = DR12_MIX_CONFIG.rhodes.tremoloDepth;
    this.rhodesTremoloLfo.connect(this.rhodesTremoloDepth);
    this.rhodesTremoloDepth.connect(this.rhodesTremoloGain.gain);
    this.rhodesTremoloLfo.start();

    this.rhodesPan = ctx.createStereoPanner();
    this.rhodesPan.pan.value = DR12_MIX_CONFIG.pans.rhodes;

    this.rhodesGain = ctx.createGain();
    this.rhodesGain.gain.value = DR12_MIX_CONFIG.gains.rhodes;

    this.rhodesInput.connect(this.rhodesHpf);
    this.rhodesHpf.connect(this.rhodesDip);
    this.rhodesDip.connect(this.rhodesTremoloGain);
    this.rhodesTremoloGain.connect(this.rhodesPan);
    this.rhodesPan.connect(this.rhodesGain);
    this.rhodesGain.connect(this.musicBus);

    // 6. Harp Bus (-14 dB = 0.1995, pan -0.28, HPF 180, dip -1.5 dB @ 2.4 kHz)
    this.harpInput = ctx.createGain();
    this.harpInput.gain.value = 1.0;

    this.harpHpf = ctx.createBiquadFilter();
    this.harpHpf.type = 'highpass';
    this.harpHpf.frequency.value = DR12_MIX_CONFIG.harp.hpfHz;
    this.harpHpf.Q.value = 0.707;

    this.harpDip = ctx.createBiquadFilter();
    this.harpDip.type = 'peaking';
    this.harpDip.frequency.value = DR12_MIX_CONFIG.harp.dipHz;
    this.harpDip.gain.value = DR12_MIX_CONFIG.harp.dipGainDb;
    this.harpDip.Q.value = DR12_MIX_CONFIG.harp.dipQ;

    this.harpPan = ctx.createStereoPanner();
    this.harpPan.pan.value = DR12_MIX_CONFIG.pans.harp;

    this.harpGain = ctx.createGain();
    this.harpGain.gain.value = DR12_MIX_CONFIG.gains.harp;

    this.harpInput.connect(this.harpHpf);
    this.harpHpf.connect(this.harpDip);
    this.harpDip.connect(this.harpPan);
    this.harpPan.connect(this.harpGain);
    this.harpGain.connect(this.musicBus);

    // 7. Pad Bus (-18 dB = 0.1259, dual 12 dB LPF = 24 dB/oct + LFO thở 0.11 Hz 500–1140 Hz,
    //    HPF 160, dip -3.2 dB @ 280 Hz, dip -2.5 dB @ 2.2 kHz, mono-safe Juno Chorus)
    this.padInput = ctx.createGain();
    this.padInput.gain.value = 1.0;

    this.padLpf1 = ctx.createBiquadFilter();
    this.padLpf1.type = 'lowpass';
    this.padLpf1.frequency.value = DR12_MIX_CONFIG.pad.lpfCenterHz;
    this.padLpf1.Q.value = DR12_MIX_CONFIG.pad.lpfQ;

    this.padLpf2 = ctx.createBiquadFilter();
    this.padLpf2.type = 'lowpass';
    this.padLpf2.frequency.value = DR12_MIX_CONFIG.pad.lpfCenterHz;
    this.padLpf2.Q.value = DR12_MIX_CONFIG.pad.lpfQ;

    this.padBreathLfo = ctx.createOscillator();
    this.padBreathLfo.type = 'sine';
    this.padBreathLfo.frequency.value = DR12_MIX_CONFIG.pad.lpfBreathHz;
    this.padBreathDepth = ctx.createGain();
    this.padBreathDepth.gain.value = DR12_MIX_CONFIG.pad.lpfDepthHz;
    this.padBreathLfo.connect(this.padBreathDepth);
    this.padBreathDepth.connect(this.padLpf1.frequency);
    this.padBreathDepth.connect(this.padLpf2.frequency);
    this.padBreathLfo.start();

    this.padHpf = ctx.createBiquadFilter();
    this.padHpf.type = 'highpass';
    this.padHpf.frequency.value = DR12_MIX_CONFIG.pad.hpfHz;
    this.padHpf.Q.value = 0.707;

    this.padDipLow = ctx.createBiquadFilter();
    this.padDipLow.type = 'peaking';
    this.padDipLow.frequency.value = DR12_MIX_CONFIG.pad.dipLowHz;
    this.padDipLow.gain.value = DR12_MIX_CONFIG.pad.dipLowGainDb;
    this.padDipLow.Q.value = DR12_MIX_CONFIG.pad.dipLowQ;

    this.padDipMid = ctx.createBiquadFilter();
    this.padDipMid.type = 'peaking';
    this.padDipMid.frequency.value = DR12_MIX_CONFIG.pad.dipMidHz;
    this.padDipMid.gain.value = DR12_MIX_CONFIG.pad.dipMidGainDb;
    this.padDipMid.Q.value = DR12_MIX_CONFIG.pad.dipMidQ;

    // Mono-safe Juno Chorus: Dry 0.72 + Wet 0.28 qua HPF 320 Hz, tri 0.513 Hz ±1.8 ms, pan ±0.75
    this.padChorusDry = ctx.createGain();
    this.padChorusDry.gain.value = DR12_MIX_CONFIG.pad.chorusDry;

    this.padChorusHpf = ctx.createBiquadFilter();
    this.padChorusHpf.type = 'highpass';
    this.padChorusHpf.frequency.value = DR12_MIX_CONFIG.pad.chorusHpfHz;
    this.padChorusHpf.Q.value = 0.707;

    this.padChorusDelayL = ctx.createDelay(0.05);
    this.padChorusDelayL.delayTime.value = DR12_MIX_CONFIG.pad.chorusBaseDelaySec;
    this.padChorusDelayR = ctx.createDelay(0.05);
    this.padChorusDelayR.delayTime.value = DR12_MIX_CONFIG.pad.chorusBaseDelaySec;

    this.padChorusLfo = ctx.createOscillator();
    this.padChorusLfo.type = 'triangle';
    this.padChorusLfo.frequency.value = DR12_MIX_CONFIG.pad.chorusLfoHz;

    this.padChorusDepthL = ctx.createGain();
    this.padChorusDepthL.gain.value = DR12_MIX_CONFIG.pad.chorusModDepthSec;
    // Đảo pha cho kênh phải giúp tổng hợp mono sạch, không bị hụt comb-filter trên loa điện thoại
    this.padChorusDepthR = ctx.createGain();
    this.padChorusDepthR.gain.value = -DR12_MIX_CONFIG.pad.chorusModDepthSec;

    this.padChorusLfo.connect(this.padChorusDepthL);
    this.padChorusLfo.connect(this.padChorusDepthR);
    this.padChorusDepthL.connect(this.padChorusDelayL.delayTime);
    this.padChorusDepthR.connect(this.padChorusDelayR.delayTime);
    this.padChorusLfo.start();

    this.padChorusPanL = ctx.createStereoPanner();
    this.padChorusPanL.pan.value = DR12_MIX_CONFIG.pans.chorusLeft;
    this.padChorusPanR = ctx.createStereoPanner();
    this.padChorusPanR.pan.value = DR12_MIX_CONFIG.pans.chorusRight;

    this.padChorusWetL = ctx.createGain();
    this.padChorusWetL.gain.value = DR12_MIX_CONFIG.pad.chorusWet;
    this.padChorusWetR = ctx.createGain();
    this.padChorusWetR.gain.value = DR12_MIX_CONFIG.pad.chorusWet;

    this.padGain = ctx.createGain();
    this.padGain.gain.value = DR12_MIX_CONFIG.gains.pad;

    this.padInput.connect(this.padLpf1);
    this.padLpf1.connect(this.padLpf2);
    this.padLpf2.connect(this.padHpf);
    this.padHpf.connect(this.padDipLow);
    this.padDipLow.connect(this.padDipMid);

    this.padDipMid.connect(this.padChorusDry);
    this.padChorusDry.connect(this.padGain);

    this.padDipMid.connect(this.padChorusHpf);
    this.padChorusHpf.connect(this.padChorusDelayL);
    this.padChorusHpf.connect(this.padChorusDelayR);
    this.padChorusDelayL.connect(this.padChorusPanL);
    this.padChorusDelayR.connect(this.padChorusPanR);
    this.padChorusPanL.connect(this.padChorusWetL);
    this.padChorusPanR.connect(this.padChorusWetR);
    this.padChorusWetL.connect(this.padGain);
    this.padChorusWetR.connect(this.padGain);

    this.padGain.connect(this.musicBus);

    // 8. Groove Bus (-20 dB = 0.1000)
    this.grooveBus = ctx.createGain();
    this.grooveBus.gain.value = DR12_MIX_CONFIG.gains.groove;
    this.grooveBus.connect(this.musicBus);
  }

  public getActiveVoiceCounts(): { modal: number; pad: number } {
    return {
      modal: this.activeModalVoices.length,
      pad: this.activePadVoices.length,
    };
  }

  /**
   * Warm Round Bass (pan 0, CẤM gửi vào Reverb):
   * Triangle + pluck +2st -> 0 (14 ms) đi song song:
   * (a) Clean LPF 190 Hz
   * (b) WaveShaper oversample='2x' (tanh(1.6*(x+0.25)) - tanh(1.6*0.25)) -> HPF 28 -> HPF 105 -> LPF 760 -> blend 0.55
   */
  public playBassNote(
    f0: number,
    when: number,
    velocity = 0.8,
    durationSec = 0.7
  ): Dr12VoiceHandle | null {
    if (this.disposed) return null;
    const vel = clamp(velocity, 0.05, 1.0);
    const dur = Math.max(0.08, durationSec);
    const startAt = Math.max(0, when);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const pluckHz = f0 * Math.pow(2, DR12_MIX_CONFIG.bass.pluckSemitones / 12);
    osc.frequency.setValueAtTime(safeExp(pluckHz), startAt);
    osc.frequency.exponentialRampToValueAtTime(safeExp(f0), startAt + DR12_MIX_CONFIG.bass.pluckSec);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(DR12_EXP_FLOOR, startAt);
    env.gain.exponentialRampToValueAtTime(safeExp(vel * 0.85), startAt + 0.012);
    env.gain.exponentialRampToValueAtTime(DR12_EXP_FLOOR, startAt + dur);

    // (a) Clean path: LPF 190 Hz
    const cleanLpf = this.ctx.createBiquadFilter();
    cleanLpf.type = 'lowpass';
    cleanLpf.frequency.value = DR12_MIX_CONFIG.bass.cleanLpfHz;
    cleanLpf.Q.value = 0.707;

    // (b) Saturated harmonic path (H2 = -16.9 dB @ A = 0.70)
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.bassCurve;
    shaper.oversample = '2x';

    const satHpfSub = this.ctx.createBiquadFilter();
    satHpfSub.type = 'highpass';
    satHpfSub.frequency.value = DR12_MIX_CONFIG.bass.satHpfSubHz;
    satHpfSub.Q.value = 0.707;

    const satHpf = this.ctx.createBiquadFilter();
    satHpf.type = 'highpass';
    satHpf.frequency.value = DR12_MIX_CONFIG.bass.satHpfHz;
    satHpf.Q.value = 0.707;

    const satLpf = this.ctx.createBiquadFilter();
    satLpf.type = 'lowpass';
    satLpf.frequency.value = DR12_MIX_CONFIG.bass.satLpfHz;
    satLpf.Q.value = 0.707;

    const satBlend = this.ctx.createGain();
    satBlend.gain.value = BASS_SAT_BLEND;

    osc.connect(cleanLpf);
    cleanLpf.connect(env);

    osc.connect(shaper);
    shaper.connect(satHpfSub);
    satHpfSub.connect(satHpf);
    satHpf.connect(satLpf);
    satLpf.connect(satBlend);
    satBlend.connect(env);

    env.connect(this.bassBus);

    const createdNodes: AudioNode[] = [osc, cleanLpf, shaper, satHpfSub, satHpf, satLpf, satBlend, env];
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      disconnectAll(createdNodes);
    };

    osc.onended = cleanup;
    osc.start(startAt);
    osc.stop(startAt + dur + 0.04);

    return {
      kind: 'bass',
      stop: (stopWhen = this.ctx.currentTime) => {
        try {
          osc.stop(Math.max(startAt, stopWhen));
        } catch {
          cleanup();
        }
      },
    };
  }

  /**
   * DX7 E.PIANO 1 Rhodes — Algorithm 5 (3 cặp 2-op song song).
   * Stack C tự hạ xuống ratio 7.0 khi f0 > 520 Hz tránh aliasing.
   */
  public playRhodesNote(
    f0: number,
    when: number,
    velocity = 0.75,
    durationSec = 1.2
  ): Dr12VoiceHandle | null {
    if (this.disposed) return null;
    const vel = clamp(velocity, 0.05, 1.0);
    const dur = Math.max(0.12, durationSec);
    const startAt = Math.max(0, when);
    const stopAt = startAt + dur + 0.06;
    const sr = this.ctx.sampleRate || 48000;

    const voiceSum = this.ctx.createGain();
    voiceSum.gain.value = 1.0;

    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = clamp(1800 + 1600 * vel, 200, sr * 0.45);
    lpf.Q.value = 0.7;

    voiceSum.connect(lpf);
    lpf.connect(this.rhodesInput);

    const createdNodes: AudioNode[] = [voiceSum, lpf];
    const oscs: OscillatorNode[] = [];
    const stackEntries: Array<{ key: 'A' | 'B' | 'C'; spec: Dx7StackSpec }> = [
      { key: 'A', spec: DX7_STACKS.A },
      { key: 'B', spec: DX7_STACKS.B },
      { key: 'C', spec: DX7_STACKS.C },
    ];

    for (const { key, spec } of stackEntries) {
      const modRatio = key === 'C' ? resolveDx7StackCRatio(f0) : spec.ratio;
      const car = this.ctx.createOscillator();
      car.type = 'sine';
      car.frequency.setValueAtTime(safeExp(f0), startAt);
      car.detune.setValueAtTime(spec.detuneCents + DX7_PITCH_ENV_CENTS, startAt);
      car.detune.linearRampToValueAtTime(spec.detuneCents, startAt + DX7_PITCH_ENV_SEC);

      const mod = this.ctx.createOscillator();
      mod.type = 'sine';
      const modFreq = f0 * modRatio;
      mod.frequency.setValueAtTime(safeExp(modFreq), startAt);

      const modGain = this.ctx.createGain();
      const velScale = Math.pow(vel, spec.velExp);
      const peakModHz = safeExp(modFreq * spec.index * velScale);
      modGain.gain.setValueAtTime(peakModHz, startAt);
      modGain.gain.exponentialRampToValueAtTime(DR12_EXP_FLOOR, startAt + Math.max(0.03, spec.decaySec));

      const carGain = this.ctx.createGain();
      carGain.gain.setValueAtTime(DR12_EXP_FLOOR, startAt);
      carGain.gain.exponentialRampToValueAtTime(safeExp(spec.carrierGain * velScale), startAt + 0.008);
      carGain.gain.exponentialRampToValueAtTime(DR12_EXP_FLOOR, startAt + dur);

      mod.connect(modGain);
      modGain.connect(car.frequency);
      car.connect(carGain);
      carGain.connect(voiceSum);

      oscs.push(car, mod);
      createdNodes.push(car, mod, modGain, carGain);
    }

    // Optional hammer thud 97 Hz khi vel > 0.65
    if (vel > DX7_HAMMER_THUD_VEL_THRESHOLD) {
      const thudOsc = this.ctx.createOscillator();
      thudOsc.type = 'sine';
      thudOsc.frequency.setValueAtTime(DX7_HAMMER_THUD_HZ, startAt);
      const thudGain = this.ctx.createGain();
      const thudAmp = (vel - DX7_HAMMER_THUD_VEL_THRESHOLD) * 0.48;
      thudGain.gain.setValueAtTime(DR12_EXP_FLOOR, startAt);
      thudGain.gain.exponentialRampToValueAtTime(safeExp(thudAmp), startAt + 0.003);
      thudGain.gain.exponentialRampToValueAtTime(DR12_EXP_FLOOR, startAt + 0.038);
      thudOsc.connect(thudGain);
      thudGain.connect(voiceSum);
      thudOsc.start(startAt);
      thudOsc.stop(startAt + 0.05);
      createdNodes.push(thudOsc, thudGain);
    }

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      disconnectAll(createdNodes);
    };

    // Gắn onended trên carrier đầu tiên để giải phóng toàn bộ graph voice
    oscs[0].onended = cleanup;
    for (const o of oscs) {
      o.start(startAt);
      o.stop(stopAt);
    }

    return {
      kind: 'rhodes',
      stop: (stopWhen = this.ctx.currentTime) => {
        for (const o of oscs) {
          try {
            o.stop(Math.max(startAt, stopWhen));
          } catch {
            // Osc có thể đã kết thúc
          }
        }
      },
    };
  }

  /**
   * Juno Warm Pad (max 5 voice đồng thời):
   * Saw(-5c) + Saw(+5c) + Sub Square(-12st, 0.12), attack 0.60s, releaseTau 0.36s.
   */
  public playPadVoice(
    f0: number,
    when: number,
    velocity = 0.7,
    holdSec = 2.0
  ): Dr12VoiceHandle | null {
    if (this.disposed) return null;

    // Voice stealing nếu vượt trần MAX_PAD_VOICES = 5
    while (this.activePadVoices.length >= MAX_PAD_VOICES) {
      const oldest = this.activePadVoices.shift();
      oldest?.stopAtOnce();
    }

    const vel = clamp(velocity, 0.05, 1.0);
    const startAt = Math.max(0, when);
    const attackSec = DR12_MIX_CONFIG.pad.attackSec;
    const releaseTau = DR12_MIX_CONFIG.pad.releaseTauSec;
    const releaseStart = startAt + Math.max(attackSec, holdSec);
    const stopAt = releaseStart + releaseTau * 4;

    const sawL = this.ctx.createOscillator();
    sawL.type = 'sawtooth';
    sawL.frequency.setValueAtTime(safeExp(f0), startAt);
    sawL.detune.setValueAtTime(-DR12_MIX_CONFIG.pad.detuneCents, startAt);

    const sawR = this.ctx.createOscillator();
    sawR.type = 'sawtooth';
    sawR.frequency.setValueAtTime(safeExp(f0), startAt);
    sawR.detune.setValueAtTime(DR12_MIX_CONFIG.pad.detuneCents, startAt);

    const sub = this.ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.setValueAtTime(safeExp(f0 * 0.5), startAt); // -12 semitones

    const subGain = this.ctx.createGain();
    subGain.gain.value = DR12_MIX_CONFIG.pad.subSquareGain;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(DR12_EXP_FLOOR, startAt);
    env.gain.exponentialRampToValueAtTime(safeExp(vel * 0.44), startAt + attackSec);
    env.gain.setValueAtTime(safeExp(vel * 0.44), releaseStart);
    env.gain.setTargetAtTime(DR12_EXP_FLOOR, releaseStart, releaseTau);

    sawL.connect(env);
    sawR.connect(env);
    sub.connect(subGain);
    subGain.connect(env);
    env.connect(this.padInput);

    const createdNodes: AudioNode[] = [sawL, sawR, sub, subGain, env];
    let cleaned = false;
    let entryRef: TrackedPadVoice | null = null;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (entryRef) {
        const idx = this.activePadVoices.indexOf(entryRef);
        if (idx >= 0) this.activePadVoices.splice(idx, 1);
      }
      disconnectAll(createdNodes);
    };

    const stopAtOnce = () => {
      try {
        sawL.stop();
        sawR.stop();
        sub.stop();
      } catch {
        // noop
      }
      cleanup();
    };

    sawL.onended = cleanup;
    sawL.start(startAt);
    sawR.start(startAt);
    sub.start(startAt);
    sawL.stop(stopAt);
    sawR.stop(stopAt);
    sub.stop(stopAt);

    const handle: Dr12VoiceHandle = {
      kind: 'pad',
      stop: (stopWhen = this.ctx.currentTime) => {
        const t = Math.max(startAt, stopWhen);
        try {
          env.gain.cancelScheduledValues(t);
          env.gain.setValueAtTime(safeExp(env.gain.value), t);
          env.gain.setTargetAtTime(DR12_EXP_FLOOR, t, releaseTau);
          const endT = t + releaseTau * 4;
          sawL.stop(endT);
          sawR.stop(endT);
          sub.stop(endT);
        } catch {
          cleanup();
        }
      },
    };

    entryRef = { stopAtOnce, handle };
    this.activePadVoices.push(entryRef);
    return handle;
  }

  private playTrackedBuffer(
    kind: 'harp' | 'celesta' | 'musicBox',
    buffer: AudioBuffer,
    playbackRate: number,
    dest: AudioNode,
    when: number,
    velocity: number
  ): Dr12VoiceHandle | null {
    if (this.disposed) return null;

    while (this.activeModalVoices.length >= MAX_MODAL_VOICES) {
      const oldest = this.activeModalVoices.shift();
      oldest?.stopAtOnce();
    }

    const startAt = Math.max(0, when);
    const vel = clamp(velocity, 0.05, 1.0);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(playbackRate, startAt);

    const gain = this.ctx.createGain();
    gain.gain.value = vel;

    src.connect(gain);
    gain.connect(dest);

    let cleaned = false;
    let entryRef: TrackedModalVoice | null = null;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (entryRef) {
        const idx = this.activeModalVoices.indexOf(entryRef);
        if (idx >= 0) this.activeModalVoices.splice(idx, 1);
      }
      disconnectAll([src, gain]);
    };

    const stopAtOnce = () => {
      try {
        src.stop();
      } catch {
        // noop
      }
      cleanup();
    };

    src.onended = cleanup;
    src.start(startAt);

    const handle: Dr12VoiceHandle = {
      kind,
      stop: (stopWhen = this.ctx.currentTime) => {
        try {
          src.stop(Math.max(startAt, stopWhen));
        } catch {
          cleanup();
        }
      },
    };
    entryRef = { stopAtOnce, handle };
    this.activeModalVoices.push(entryRef);
    return handle;
  }

  /**
   * Karplus-Strong Harp/Pizzicato mono (tối đa ±2 bán cung từ multi-sample gần nhất).
   */
  public playHarpNote(midi: number, when: number, velocity = 0.78): Dr12VoiceHandle | null {
    const clampedMidi = clamp(
      midi,
      DR12_BUFFER_CONFIG.harpMidis[0] - 2,
      DR12_BUFFER_CONFIG.harpMidis[DR12_BUFFER_CONFIG.harpMidis.length - 1] + 2
    );
    const entry = findNearestBufferEntry(this.buffers.harp, clampedMidi);
    const rate = estimatePitchRate(clampedMidi, entry.midi);
    return this.playTrackedBuffer('harp', entry.buffer, rate, this.harpInput, when, velocity);
  }

  /**
   * Celesta hoặc Music Box modal đi qua Lead Bus (tâm mono, HPF 240 Hz, send Reverb -10 dB).
   */
  public playModalNote(
    kind: ModalInstrumentKind,
    midi: number,
    when: number,
    velocity = 0.75
  ): Dr12VoiceHandle | null {
    const table = kind === 'celesta' ? this.buffers.celesta : this.buffers.musicBox;
    const midis = kind === 'celesta' ? DR12_BUFFER_CONFIG.celestaMidis : DR12_BUFFER_CONFIG.musicBoxMidis;
    const clampedMidi = clamp(midi, midis[0] - 2, midis[midis.length - 1] + 2);
    const entry = findNearestBufferEntry(table, clampedMidi);
    const rate = estimatePitchRate(clampedMidi, entry.midi);
    return this.playTrackedBuffer(kind, entry.buffer, rate, this.leadHpf, when, velocity);
  }

  /**
   * Lo-fi percussion pre-baked đi qua Groove Bus (-20 dB = 0.1000).
   */
  public playPercussion(kind: PercussionKind, when: number, velocity = 0.8): Dr12VoiceHandle | null {
    if (this.disposed) return null;
    const startAt = Math.max(0, when);
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.percussion[kind];

    const gain = this.ctx.createGain();
    gain.gain.value = clamp(velocity, 0.05, 1.0);

    src.connect(gain);
    gain.connect(this.grooveBus);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      disconnectAll([src, gain]);
    };

    src.onended = cleanup;
    src.start(startAt);

    return {
      kind: 'percussion',
      stop: (stopWhen = this.ctx.currentTime) => {
        try {
          src.stop(Math.max(startAt, stopWhen));
        } catch {
          cleanup();
        }
      },
    };
  }

  private rampParam(
    param: AudioParam,
    target: number,
    when: number,
    glideSec: number,
    mode: 'exp' | 'lin'
  ): void {
    const startAt = Math.max(0, when);
    const safeVal = mode === 'exp' ? safeExp(target) : target;
    try {
      param.cancelScheduledValues(startAt);
      const current = mode === 'exp' ? safeExp(param.value) : param.value;
      param.setValueAtTime(current, startAt);
      if (glideSec <= 0.005) {
        param.setValueAtTime(safeVal, startAt);
      } else if (mode === 'exp') {
        param.exponentialRampToValueAtTime(safeVal, startAt + glideSec);
      } else {
        param.linearRampToValueAtTime(safeVal, startAt + glideSec);
      }
    } catch {
      param.value = safeVal;
    }
  }

  /** Điều chỉnh dải LPF thở kép 24 dB/oct của Pad Bus khi crossfade vùng nhạc. */
  public setPadFilterRange(
    minHz: number,
    maxHz: number,
    when = this.ctx.currentTime,
    glideSec = 0.7
  ): void {
    if (this.disposed) return;
    const safeMin = clamp(minHz, 120, 4800);
    const safeMax = clamp(maxHz, safeMin + 20, 6000);
    const centerHz = (safeMin + safeMax) * 0.5;
    const depthHz = (safeMax - safeMin) * 0.5;
    this.rampParam(this.padLpf1.frequency, centerHz, when, glideSec, 'exp');
    this.rampParam(this.padLpf2.frequency, centerHz, when, glideSec, 'exp');
    this.rampParam(this.padBreathDepth.gain, depthHz, when, glideSec, 'lin');
  }

  /** Điều chỉnh mức hồi Velvet Stereo Reverb (dB) khi crossfade giữa các vùng nhạc. */
  public setReverbReturnGainDb(
    db: number,
    when = this.ctx.currentTime,
    glideSec = 0.7
  ): void {
    if (this.disposed) return;
    this.rampParam(this.reverbReturnGain.gain, dbToLinear(clamp(db, -48, 0)), when, glideSec, 'exp');
  }

  /** Điều chỉnh âm lượng Groove Bus (kẹp >= DR12_EXP_FLOOR) khi bật/tắt bộ gõ theo vùng. */
  public setGrooveBusGain(
    gain: number,
    when = this.ctx.currentTime,
    glideSec = 0.7
  ): void {
    if (this.disposed) return;
    this.rampParam(this.grooveBus.gain, clamp(gain, DR12_EXP_FLOOR, 1.0), when, glideSec, 'exp');
  }

  /** Nhả mượt toàn bộ pad voice đang ngân bằng releaseTau = 0.36s để tránh click khi đổi vùng. */
  public releaseActivePads(when = this.ctx.currentTime): void {
    if (this.disposed) return;
    for (const entry of [...this.activePadVoices]) {
      entry.handle.stop(when);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    while (this.activePadVoices.length > 0) {
      this.activePadVoices.shift()?.stopAtOnce();
    }
    while (this.activeModalVoices.length > 0) {
      this.activeModalVoices.shift()?.stopAtOnce();
    }

    for (const lfo of [this.rhodesTremoloLfo, this.padBreathLfo, this.padChorusLfo]) {
      try {
        lfo.stop();
      } catch {
        // noop
      }
    }

    try {
      this.reverbNode.buffer = null;
    } catch {
      // noop
    }

    disconnectAll([
      this.musicBus,
      this.glueComp,
      this.subHpf,
      this.airShelf,
      this.safetyLimiter,
      this.reverbSend,
      this.reverbNode,
      this.reverbReturnHpf,
      this.reverbReturnGain,
      this.leadHpf,
      this.leadGain,
      this.leadReverbSend,
      this.bassBus,
      this.bassPan,
      this.rhodesInput,
      this.rhodesHpf,
      this.rhodesDip,
      this.rhodesTremoloGain,
      this.rhodesTremoloLfo,
      this.rhodesTremoloDepth,
      this.rhodesPan,
      this.rhodesGain,
      this.harpInput,
      this.harpHpf,
      this.harpDip,
      this.harpPan,
      this.harpGain,
      this.padInput,
      this.padLpf1,
      this.padLpf2,
      this.padBreathLfo,
      this.padBreathDepth,
      this.padHpf,
      this.padDipLow,
      this.padDipMid,
      this.padChorusDry,
      this.padChorusHpf,
      this.padChorusDelayL,
      this.padChorusDelayR,
      this.padChorusLfo,
      this.padChorusDepthL,
      this.padChorusDepthR,
      this.padChorusPanL,
      this.padChorusPanR,
      this.padChorusWetL,
      this.padChorusWetR,
      this.padGain,
      this.grooveBus,
    ]);
  }
}

/**
 * Factory khởi tạo Dr12InstrumentRack dùng chung singleton getSharedAudioContext().
 */
export function createDr12InstrumentRack(deps?: Dr12InstrumentRackDeps): Dr12InstrumentRack | null {
  const ctx = deps?.audioContext !== undefined ? deps.audioContext : getSharedAudioContext();
  if (!ctx) return null;
  return new Dr12InstrumentRack(ctx, deps?.destination);
}
