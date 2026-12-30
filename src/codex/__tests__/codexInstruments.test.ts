// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  DR12_BUFFER_CONFIG,
  MODAL_PROFILES,
  PERCUSSION_DURATIONS_SEC,
  buildDr12BufferBank,
  buildPercussionBuffer,
  buildVelvetReverbIr,
  computeKarplusParams,
  estimatePitchRate,
  findNearestBufferEntry,
  generateKarplusStrongSamples,
  generateModalSamples,
  getActiveModalPartials,
  getDr12BufferBankMemoryBytes,
} from '../audioBuffers';
import {
  BASS_SHAPER_BIAS,
  BASS_SHAPER_DRIVE,
  DR12_EXP_FLOOR,
  DR12_MIX_CONFIG,
  DX7_STACKS,
  MAX_MODAL_VOICES,
  MAX_PAD_VOICES,
  buildBassShaperCurve,
  createDr12InstrumentRack,
  dbToLinear,
  resolveDx7StackCRatio,
} from '../codexInstruments';

interface RecordedParamOp {
  method: 'setValueAtTime' | 'exponentialRampToValueAtTime' | 'linearRampToValueAtTime' | 'setTargetAtTime';
  value: number;
  time: number;
}

function makeMockAudioContext(sampleRate = 48000) {
  const paramOps: RecordedParamOp[] = [];
  const connections: Array<{ from: string; to: string; fromId: number; toId: number }> = [];
  const nodes: Array<{ id: number; kind: string; disconnected: boolean }> = [];
  const gains: Array<{ id: number; value: number }> = [];
  const filters: Array<{ id: number; type: string; frequency: number; gain: number; q: number }> = [];
  const compressors: Array<{
    id: number;
    threshold: number;
    ratio: number;
    knee: number;
    attack: number;
    release: number;
  }> = [];
  const shapers: Array<{ id: number; curve: Float32Array | null; oversample: string }> = [];
  const panners: Array<{ id: number; pan: number }> = [];
  const delays: Array<{ id: number; maxDelayTime: number; delayTime: number }> = [];
  const convolvers: Array<{ id: number; buffer: AudioBuffer | null; normalize: boolean; disconnected: boolean }> = [];
  const oscillators: Array<{
    id: number;
    type: string;
    freq: number;
    detune: number;
    startedAt: number | null;
    stoppedAt: number | null;
    disconnected: boolean;
    onended: (() => void) | null;
  }> = [];
  const bufferSources: Array<{
    id: number;
    buffer: AudioBuffer | null;
    playbackRate: number;
    startedAt: number | null;
    stoppedAt: number | null;
    disconnected: boolean;
    onended: (() => void) | null;
  }> = [];
  let nextId = 1;

  const makeParam = (initial: number, onSet?: (v: number) => void) => {
    let val = initial;
    const param = {
      get value() {
        return val;
      },
      set value(v: number) {
        val = v;
        onSet?.(v);
      },
      setValueAtTime(v: number, t: number) {
        val = v;
        onSet?.(v);
        paramOps.push({ method: 'setValueAtTime', value: v, time: t });
        return param;
      },
      exponentialRampToValueAtTime(v: number, t: number) {
        val = v;
        onSet?.(v);
        paramOps.push({ method: 'exponentialRampToValueAtTime', value: v, time: t });
        return param;
      },
      linearRampToValueAtTime(v: number, t: number) {
        val = v;
        onSet?.(v);
        paramOps.push({ method: 'linearRampToValueAtTime', value: v, time: t });
        return param;
      },
      setTargetAtTime(v: number, t: number) {
        val = v;
        onSet?.(v);
        paramOps.push({ method: 'setTargetAtTime', value: v, time: t });
        return param;
      },
      cancelScheduledValues() {
        return param;
      },
      cancelAndHoldAtTime() {
        return param;
      },
    };
    return param;
  };

  const trackNode = (kind: string) => {
    const id = nextId++;
    const rec = { id, kind, disconnected: false };
    nodes.push(rec);
    return {
      __id: id,
      __kind: kind,
      connect: vi.fn((dest?: { __id?: number; __kind?: string }) => {
        connections.push({
          from: kind,
          to: dest?.__kind ?? 'param',
          fromId: id,
          toId: dest?.__id ?? -1,
        });
        return dest;
      }),
      disconnect: vi.fn(() => {
        rec.disconnected = true;
      }),
      rec,
    };
  };

  const ctxObj = {
    state: 'running',
    currentTime: 2.0,
    sampleRate,
    destination: (() => {
      const base = trackNode('destination');
      return { __id: base.__id, __kind: base.__kind, connect: base.connect, disconnect: base.disconnect };
    })(),
    createBuffer: vi.fn((channels: number, length: number, sr: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate: sr,
        duration: length / sr,
        getChannelData: (ch: number) => data[ch] ?? data[0],
      };
    }),
    createGain: vi.fn(() => {
      const base = trackNode('gain');
      const rec = { id: base.__id, value: 1 };
      gains.push(rec);
      return {
        __id: base.__id,
        __kind: base.__kind,
        connect: base.connect,
        disconnect: base.disconnect,
        gain: makeParam(1, (v) => {
          rec.value = v;
        }),
      };
    }),
    createBiquadFilter: vi.fn(() => {
      const base = trackNode('biquad');
      const rec = { id: base.__id, type: 'lowpass', frequency: 350, gain: 0, q: 1 };
      filters.push(rec);
      return {
        __id: base.__id,
        __kind: base.__kind,
        connect: base.connect,
        disconnect: base.disconnect,
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: makeParam(350, (v) => {
          rec.frequency = v;
        }),
        gain: makeParam(0, (v) => {
          rec.gain = v;
        }),
        Q: makeParam(1, (v) => {
          rec.q = v;
        }),
      };
    }),
    createDynamicsCompressor: vi.fn(() => {
      const base = trackNode('compressor');
      const rec = { id: base.__id, threshold: -24, ratio: 12, knee: 30, attack: 0.003, release: 0.25 };
      compressors.push(rec);
      return {
        __id: base.__id,
        __kind: base.__kind,
        connect: base.connect,
        disconnect: base.disconnect,
        threshold: makeParam(-24, (v) => {
          rec.threshold = v;
        }),
        ratio: makeParam(12, (v) => {
          rec.ratio = v;
        }),
        knee: makeParam(30, (v) => {
          rec.knee = v;
        }),
        attack: makeParam(0.003, (v) => {
          rec.attack = v;
        }),
        release: makeParam(0.25, (v) => {
          rec.release = v;
        }),
      };
    }),
    createWaveShaper: vi.fn(() => {
      const base = trackNode('waveshaper');
      const rec = { id: base.__id, curve: null as Float32Array | null, oversample: 'none' };
      shapers.push(rec);
      return {
        __id: base.__id,
        __kind: base.__kind,
        connect: base.connect,
        disconnect: base.disconnect,
        get curve() {
          return rec.curve;
        },
        set curve(v: Float32Array | null) {
          rec.curve = v;
        },
        get oversample() {
          return rec.oversample;
        },
        set oversample(v: string) {
          rec.oversample = v;
        },
      };
    }),
    createStereoPanner: vi.fn(() => {
      const base = trackNode('panner');
      const rec = { id: base.__id, pan: 0 };
      panners.push(rec);
      return {
        __id: base.__id,
        __kind: base.__kind,
        connect: base.connect,
        disconnect: base.disconnect,
        pan: makeParam(0, (v) => {
          rec.pan = v;
        }),
      };
    }),
    createDelay: vi.fn((maxDelayTime = 1) => {
      const base = trackNode('delay');
      const rec = { id: base.__id, maxDelayTime, delayTime: 0 };
      delays.push(rec);
      return {
        __id: base.__id,
        __kind: base.__kind,
        connect: base.connect,
        disconnect: base.disconnect,
        delayTime: makeParam(0, (v) => {
          rec.delayTime = v;
        }),
      };
    }),
    createConvolver: vi.fn(() => {
      const base = trackNode('convolver');
      const rec = { id: base.__id, buffer: null as AudioBuffer | null, normalize: true, disconnected: false };
      convolvers.push(rec);
      return {
        __id: base.__id,
        __kind: base.__kind,
        connect: base.connect,
        disconnect: vi.fn(() => {
          rec.disconnected = true;
          base.disconnect();
        }),
        get buffer() {
          return rec.buffer;
        },
        set buffer(v: AudioBuffer | null) {
          rec.buffer = v;
        },
        get normalize() {
          return rec.normalize;
        },
        set normalize(v: boolean) {
          rec.normalize = v;
        },
      };
    }),
    createOscillator: vi.fn(() => {
      const base = trackNode('oscillator');
      const rec = {
        id: base.__id,
        type: 'sine',
        freq: 440,
        detune: 0,
        startedAt: null as number | null,
        stoppedAt: null as number | null,
        disconnected: false,
        onended: null as (() => void) | null,
      };
      oscillators.push(rec);
      return {
        __id: base.__id,
        __kind: base.__kind,
        connect: base.connect,
        disconnect: vi.fn(() => {
          rec.disconnected = true;
          base.disconnect();
        }),
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: makeParam(440, (v) => {
          rec.freq = v;
        }),
        detune: makeParam(0, (v) => {
          rec.detune = v;
        }),
        get onended() {
          return rec.onended;
        },
        set onended(cb: (() => void) | null) {
          rec.onended = cb;
        },
        start: vi.fn((t = 0) => {
          rec.startedAt = t;
        }),
        stop: vi.fn((t = 0) => {
          rec.stoppedAt = t;
        }),
      };
    }),
    createBufferSource: vi.fn(() => {
      const base = trackNode('bufferSource');
      const rec = {
        id: base.__id,
        buffer: null as AudioBuffer | null,
        playbackRate: 1,
        startedAt: null as number | null,
        stoppedAt: null as number | null,
        disconnected: false,
        onended: null as (() => void) | null,
      };
      bufferSources.push(rec);
      return {
        __id: base.__id,
        __kind: base.__kind,
        connect: base.connect,
        disconnect: vi.fn(() => {
          rec.disconnected = true;
          base.disconnect();
        }),
        get buffer() {
          return rec.buffer;
        },
        set buffer(v: AudioBuffer | null) {
          rec.buffer = v;
        },
        playbackRate: makeParam(1, (v) => {
          rec.playbackRate = v;
        }),
        get onended() {
          return rec.onended;
        },
        set onended(cb: (() => void) | null) {
          rec.onended = cb;
        },
        start: vi.fn((t = 0) => {
          rec.startedAt = t;
        }),
        stop: vi.fn((t = 0) => {
          rec.stoppedAt = t;
        }),
      };
    }),
  };

  return {
    ctx: ctxObj as unknown as AudioContext,
    raw: ctxObj,
    paramOps,
    connections,
    nodes,
    gains,
    filters,
    compressors,
    shapers,
    panners,
    delays,
    convolvers,
    oscillators,
    bufferSources,
  };
}

function measureHarmonicDb(
  fn: (x: number) => number,
  amplitude: number,
  numSamples = 4096
): { dc: number; h1: number; h2: number; h2RelDb: number } {
  let dc = 0;
  let h1Cos = 0;
  let h1Sin = 0;
  let h2Cos = 0;
  let h2Sin = 0;
  for (let i = 0; i < numSamples; i++) {
    const theta = (2 * Math.PI * i) / numSamples;
    const y = fn(amplitude * Math.cos(theta));
    dc += y;
    h1Cos += y * Math.cos(theta);
    h1Sin += y * Math.sin(theta);
    h2Cos += y * Math.cos(2 * theta);
    h2Sin += y * Math.sin(2 * theta);
  }
  const dcAvg = dc / numSamples;
  const h1 = (2 / numSamples) * Math.hypot(h1Cos, h1Sin);
  const h2 = (2 / numSamples) * Math.hypot(h2Cos, h2Sin);
  const h2RelDb = 20 * Math.log10(Math.max(1e-12, h2) / Math.max(1e-12, h1));
  return { dc: dcAvg, h1, h2, h2RelDb };
}

function estimateAutocorrelationFreq(
  samples: Float32Array,
  sr: number,
  targetHz: number,
  startSec: number,
  windowLen = 4096
): number {
  const start = Math.floor(startSec * sr);
  const minLag = Math.max(4, Math.floor((sr / targetHz) * 0.65));
  const maxLag = Math.min(samples.length - start - windowLen - 2, Math.ceil((sr / targetHz) * 1.45));
  const corr = (lag: number) => {
    let sum = 0;
    for (let i = 0; i < windowLen; i++) {
      sum += samples[start + i] * samples[start + i + lag];
    }
    return sum;
  };
  let bestLag = minLag;
  let bestVal = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const val = corr(lag);
    if (val > bestVal) {
      bestVal = val;
      bestLag = lag;
    }
  }
  // Nội suy parabol 3 điểm đạt độ chính xác dưới 1 mẫu (sub-sample)
  const yL = corr(bestLag - 1);
  const yC = bestVal;
  const yR = corr(bestLag + 1);
  const denom = 2 * (2 * yC - yL - yR);
  const delta = Math.abs(denom) > 1e-12 ? (yR - yL) / denom : 0;
  return sr / (bestLag + delta);
}

describe('DR12 audioBuffers — Karplus-Strong, Modal, Percussion & Velvet IR', () => {
  it('computes exact Karplus-Strong Thiran allpass delay parameters and guards d < 0.1', () => {
    const sr = 48000;
    const p440 = computeKarplusParams(440, sr);
    expect(p440.T).toBeCloseTo(sr / 440 - 0.5, 6);
    expect(p440.N + 0.5 + p440.d).toBeCloseTo(sr / 440, 6);
    expect(p440.allpassC).toBeCloseTo((1 - p440.d) / (1 + p440.d), 6);
    expect(p440.preAlpha).toBeGreaterThanOrEqual(0.24);
    expect(p440.preAlpha).toBeLessThanOrEqual(0.40);
    expect(p440.damping).toBeGreaterThanOrEqual(0.9918);
    expect(p440.damping).toBeLessThanOrEqual(0.9985);
    expect(p440.pickPos).toBeGreaterThanOrEqual(0.14);
    expect(p440.pickPos).toBeLessThanOrEqual(0.18);

    // Pick a frequency where raw frac(sr/f0 - 0.5) < 0.1 to trigger N-- / d++ guard
    const fEdge = sr / 100.55; // T = 100.05 -> raw d = 0.05 < 0.1
    const pEdge = computeKarplusParams(fEdge, sr);
    expect(pEdge.N).toBe(99);
    expect(pEdge.d).toBeCloseTo(1.05, 4);
    expect(pEdge.N + 0.5 + pEdge.d).toBeCloseTo(sr / fEdge, 5);
    expect(pEdge.allpassC).toBeCloseTo((1 - pEdge.d) / (1 + pEdge.d), 6);
  });

  it('generates normalized Karplus-Strong Harp samples tuned accurately to f0', () => {
    const sr = 48000;
    const f0 = 349.23; // F4
    const samples = generateKarplusStrongSamples(f0, sr, 1.0, 42);
    expect(samples.length).toBe(sr);

    let peak = 0;
    let sumSqTail = 0;
    let sumSqHead = 0;
    for (let i = 0; i < samples.length; i++) {
      expect(Number.isFinite(samples[i])).toBe(true);
      peak = Math.max(peak, Math.abs(samples[i]));
      if (i < sr * 0.2) sumSqHead += samples[i] * samples[i];
      if (i >= sr * 0.7) sumSqTail += samples[i] * samples[i];
    }
    expect(peak).toBeCloseTo(0.85, 2);
    expect(Math.sqrt(sumSqTail)).toBeLessThan(Math.sqrt(sumSqHead));

    const estFreq = estimateAutocorrelationFreq(samples, sr, f0, 0.2);
    expect(Math.abs(estFreq - f0) / f0).toBeLessThan(0.01);
  });

  it('enforces exact modal synthesis bar ratios, twin-comb music box & Nyquist guard (< 0.42 * sr)', () => {
    expect(MODAL_PROFILES.celesta.ratios).toEqual([1.0, 2.757, 5.404]);
    expect(MODAL_PROFILES.celesta.amps).toEqual([1, 0.22, 0.07]);
    expect(MODAL_PROFILES.celesta.taus).toEqual([0.95, 0.14, 0.055]);

    expect(MODAL_PROFILES.musicBox.ratios).toEqual([1.0, 6.267, 17.547]);
    expect(MODAL_PROFILES.musicBox.amps).toEqual([1, 0.24, 0.08]);
    expect(MODAL_PROFILES.musicBox.taus).toEqual([0.75, 0.065, 0.028]);
    expect(MODAL_PROFILES.musicBox.twinCombRatio).toBeCloseTo(1.0035, 6);

    const sr = 48000;
    // G6 = 1567.98 Hz -> mode 2 = 27513 Hz >= 0.42 * 48000 = 20160 Hz -> dropped!
    const partialsG6 = getActiveModalPartials(1567.98, sr, 'musicBox');
    expect(partialsG6.length).toBe(2);
    for (const p of partialsG6) {
      expect(p.freqHz).toBeLessThan(0.42 * sr);
    }

    // Low Celesta F4 = 349.23 Hz -> all 3 modes kept at 48 kHz
    const partialsF4 = getActiveModalPartials(349.23, sr, 'celesta');
    expect(partialsF4.length).toBe(3);

    const mbSamples = generateModalSamples(698.46, sr, 0.6, 'musicBox');
    expect(mbSamples.length).toBe(Math.floor(sr * 0.6));
    let peak = 0;
    for (let i = 0; i < mbSamples.length; i++) {
      expect(Number.isFinite(mbSamples[i])).toBe(true);
      peak = Math.max(peak, Math.abs(mbSamples[i]));
    }
    expect(peak).toBeCloseTo(0.85, 2);
  });

  it('builds Velvet Stereo Reverb IR with 25ms pre-delay, RT60 1.65s decay & 4400 Hz damping', () => {
    const mock = makeMockAudioContext(48000);
    const ir = buildVelvetReverbIr(mock.ctx, { preDelayMs: 25, rt60Sec: 1.65, dampHz: 4400 });
    expect(ir.numberOfChannels).toBe(2);
    const L = ir.getChannelData(0);
    const R = ir.getChannelData(1);

    const preDelaySamples = Math.floor(0.025 * 48000);
    let preDelayMax = 0;
    for (let i = 0; i < preDelaySamples - 1; i++) {
      preDelayMax = Math.max(preDelayMax, Math.abs(L[i]), Math.abs(R[i]));
    }
    expect(preDelayMax).toBe(0);

    // Check L/R decorrelation and RT60 decay envelope
    let diff = 0;
    let earlyEnergy = 0;
    let lateEnergy = 0;
    const earlyStart = preDelaySamples + Math.floor(0.02 * 48000);
    const earlyEnd = preDelaySamples + Math.floor(0.22 * 48000);
    const lateStart = preDelaySamples + Math.floor(1.45 * 48000);
    const lateEnd = Math.min(L.length, preDelaySamples + Math.floor(1.65 * 48000));
    for (let i = earlyStart; i < earlyEnd; i++) {
      earlyEnergy += L[i] * L[i];
      if (Math.abs(L[i] - R[i]) > 1e-6) diff++;
    }
    for (let i = lateStart; i < lateEnd; i++) {
      lateEnergy += L[i] * L[i];
    }
    expect(diff).toBeGreaterThan(100);
    expect(Math.sqrt(lateEnergy)).toBeLessThan(Math.sqrt(earlyEnergy) * 0.05);
  });

  it('pre-bakes all 4 lo-fi percussion buffers with exact durations and caches DR12 bank (~10.9–12.3 MiB @ 48 kHz)', () => {
    const mock = makeMockAudioContext(48000);
    const shaker = buildPercussionBuffer(mock.ctx, 'shaker');
    const brush = buildPercussionBuffer(mock.ctx, 'brush');
    const rim = buildPercussionBuffer(mock.ctx, 'rim');
    const thump = buildPercussionBuffer(mock.ctx, 'thump');

    expect(shaker.length).toBe(Math.round(PERCUSSION_DURATIONS_SEC.shaker * 48000));
    expect(brush.length).toBe(Math.round(PERCUSSION_DURATIONS_SEC.brush * 48000));
    expect(PERCUSSION_DURATIONS_SEC.shaker).toBeCloseTo(0.11, 3);
    expect(PERCUSSION_DURATIONS_SEC.brush).toBeCloseTo(0.18, 3);
    expect(rim.length).toBeGreaterThan(100);
    expect(thump.length).toBeGreaterThan(100);

    const bankA = buildDr12BufferBank(mock.ctx);
    const bankB = buildDr12BufferBank(mock.ctx);
    // Cached per AudioContext singleton
    expect(bankB).toBe(bankA);

    const totalMiB = getDr12BufferBankMemoryBytes(bankA) / (1024 * 1024);
    expect(totalMiB).toBeGreaterThanOrEqual(10.9);
    expect(totalMiB).toBeLessThanOrEqual(12.3);

    // Every note inside supported keyboard range stays within ±2 semitones of nearest multi-sample
    for (let midi = DR12_BUFFER_CONFIG.harpMidis[0] - 2; midi <= DR12_BUFFER_CONFIG.harpMidis[DR12_BUFFER_CONFIG.harpMidis.length - 1] + 2; midi++) {
      const entry = findNearestBufferEntry(bankA.harp, midi);
      const rate = estimatePitchRate(midi, entry.midi);
      expect(Math.abs(12 * Math.log2(rate))).toBeLessThanOrEqual(2.001);
    }
  });
});

describe('DR12 codexInstruments — Master Chain, Bass H2, DX7 Nyquist Guard & Voices', () => {
  it('defines exact linear gain staging anchored at Lead -6 dB = 0.5012', () => {
    expect(DR12_MIX_CONFIG.masterBusGain).toBe(0.85);
    expect(dbToLinear(-6)).toBeCloseTo(0.5012, 4);
    expect(DR12_MIX_CONFIG.gains.lead).toBeCloseTo(0.5012, 4);
    expect(DR12_MIX_CONFIG.gains.bass).toBeCloseTo(0.3162, 4);
    expect(DR12_MIX_CONFIG.gains.rhodes).toBeCloseTo(0.2512, 4);
    expect(DR12_MIX_CONFIG.gains.harp).toBeCloseTo(0.1995, 4);
    expect(DR12_MIX_CONFIG.gains.pad).toBeCloseTo(0.1259, 4);
    expect(DR12_MIX_CONFIG.gains.groove).toBeCloseTo(0.1000, 4);
    expect(DR12_MIX_CONFIG.gains.reverbReturn).toBeCloseTo(0.1585, 4);
    expect(DR12_MIX_CONFIG.gains.leadReverbSend).toBeCloseTo(0.3162, 4);
    expect(DR12_MIX_CONFIG.pans.bass).toBe(0);
    expect(DR12_MIX_CONFIG.pans.rhodes).toBe(0.20);
    expect(DR12_MIX_CONFIG.pans.harp).toBe(-0.28);
    expect(DR12_MIX_CONFIG.pans.lead).toBe(0);
  });

  it('builds asymmetric Bass WaveShaper curve with DC removed and H2 near -16.9 dB', () => {
    expect(BASS_SHAPER_DRIVE).toBe(1.6);
    expect(BASS_SHAPER_BIAS).toBe(0.25);

    const curve = buildBassShaperCurve(2049);
    const midIdx = (curve.length - 1) / 2;
    // Exact DC cancellation at x = 0
    expect(curve[midIdx]).toBeCloseTo(0, 6);

    // Verify exact transfer formula tanh(1.6*(x+0.25)) - tanh(1.6*0.25)
    const testX = 0.5;
    const expected = Math.tanh(1.6 * (testX + 0.25)) - Math.tanh(1.6 * 0.25);
    expect(curve[Math.round(midIdx + testX * midIdx)]).toBeCloseTo(expected, 4);

    // Verify asymmetric even harmonic H2 ≈ -16.9 dB at nominal bass drive (A = 0.70)
    const spec = measureHarmonicDb(
      (x) => Math.tanh(BASS_SHAPER_DRIVE * (x + BASS_SHAPER_BIAS)) - Math.tanh(BASS_SHAPER_DRIVE * BASS_SHAPER_BIAS),
      0.70
    );
    expect(spec.h2RelDb).toBeCloseTo(-16.9, 0.2);
  });

  it('drops DX7 Stack C modulator ratio from 14.0 to 7.0 when f0 > 520 Hz to prevent aliasing', () => {
    expect(DX7_STACKS.A.ratio).toBe(1);
    expect(DX7_STACKS.A.index).toBe(0.65);
    expect(DX7_STACKS.A.decaySec).toBe(0.48);
    expect(DX7_STACKS.A.carrierGain).toBe(0.58);
    expect(DX7_STACKS.A.velExp).toBe(1.6);

    expect(DX7_STACKS.B.ratio).toBe(2);
    expect(DX7_STACKS.B.detuneCents).toBe(4);
    expect(DX7_STACKS.B.index).toBe(0.22);
    expect(DX7_STACKS.B.decaySec).toBe(0.35);
    expect(DX7_STACKS.B.carrierGain).toBe(0.26);
    expect(DX7_STACKS.B.velExp).toBe(1.8);

    expect(DX7_STACKS.C.detuneCents).toBe(-4);
    expect(DX7_STACKS.C.index).toBe(0.32);
    expect(DX7_STACKS.C.decaySec).toBe(0.14);
    expect(DX7_STACKS.C.carrierGain).toBe(0.20);
    expect(DX7_STACKS.C.velExp).toBe(2.4);

    expect(resolveDx7StackCRatio(349.23)).toBe(14);
    expect(resolveDx7StackCRatio(520)).toBe(14);
    expect(resolveDx7StackCRatio(520.01)).toBe(7);
    expect(resolveDx7StackCRatio(698.46)).toBe(7);
  });

  it('wires master chain, Juno chorus, bass isolation (no reverb), polyphony caps & auto-disconnect', () => {
    const mock = makeMockAudioContext(48000);
    const rack = createDr12InstrumentRack({ audioContext: mock.ctx });
    expect(rack).not.toBeNull();

    // Master glue compressor (-18 dB, ratio 2.5, knee 12, attack 0.02, release 0.18)
    expect(
      mock.compressors.some(
        (c) => c.threshold === -18 && c.ratio === 2.5 && c.knee === 12 && c.attack === 0.02 && c.release === 0.18
      )
    ).toBe(true);
    // Safety limiter (-2 dB, ratio 12, attack 0.003, release 0.10, knee 0)
    expect(
      mock.compressors.some(
        (c) => c.threshold === -2 && c.ratio === 12 && c.knee === 0 && c.attack === 0.003 && c.release === 0.10
      )
    ).toBe(true);
    // Sub HPF 28 Hz & Air HighShelf -1.5 dB @ 9500 Hz
    expect(mock.filters.some((f) => f.type === 'highpass' && f.frequency === 28)).toBe(true);
    expect(mock.filters.some((f) => f.type === 'highshelf' && f.frequency === 9500 && f.gain === -1.5)).toBe(true);
    // Reverb HPF 260 Hz
    expect(mock.filters.some((f) => f.type === 'highpass' && f.frequency === 260)).toBe(true);
    // Pad Chorus HPF 320 Hz and stereo pan ±0.75
    expect(mock.filters.some((f) => f.type === 'highpass' && f.frequency === 320)).toBe(true);
    expect(mock.panners.some((p) => p.pan === -0.75)).toBe(true);
    expect(mock.panners.some((p) => p.pan === 0.75)).toBe(true);
    // Pad breathing LFO 0.11 Hz, Rhodes tremolo 4.2 Hz, Chorus triangle 0.513 Hz
    expect(mock.oscillators.some((o) => o.freq === 0.11)).toBe(true);
    expect(mock.oscillators.some((o) => o.freq === 4.2)).toBe(true);
    expect(mock.oscillators.some((o) => o.type === 'triangle' && o.freq === 0.513)).toBe(true);

    // Bass voice: triangle + WaveShaper oversample='2x' + strictly unreachable from reverb convolver
    const convolverIds = new Set(mock.convolvers.map((c) => c.id));
    const shapersBeforeBass = mock.shapers.length;
    const oscsBeforeBass = mock.oscillators.length;
    const bassHandle = rack!.playBassNote(87.31, 2.0, 0.8, 0.8); // F2
    expect(bassHandle).not.toBeNull();
    expect(mock.shapers.length).toBe(shapersBeforeBass + 1);
    expect(mock.shapers[mock.shapers.length - 1].oversample).toBe('2x');
    const bassOsc = mock.oscillators[oscsBeforeBass];
    expect(bassOsc.type).toBe('triangle');
    expect(bassOsc.startedAt).toBe(2.0);
    // BFS from bass oscillator output: must NEVER reach any ConvolverNode
    const visited = new Set<number>();
    const queue = [bassOsc.id];
    let reachesReverb = false;
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      if (convolverIds.has(id)) {
        reachesReverb = true;
        break;
      }
      for (const c of mock.connections) {
        if (c.fromId === id && c.toId > 0) queue.push(c.toId);
      }
    }
    expect(reachesReverb).toBe(false);

    // DX7 Rhodes > 520 Hz uses Stack C ratio 7.0 (f0 * 7 = 4889.22 Hz, NOT 14x = 9778.44 Hz)
    const oscStartIdx = mock.oscillators.length;
    rack!.playRhodesNote(698.46, 2.1, 0.85, 0.8); // F5 > 520 Hz, vel > 0.65 adds 97 Hz hammer thud
    const rhodesOscs = mock.oscillators.slice(oscStartIdx);
    expect(rhodesOscs.some((o) => Math.abs(o.freq - 698.46 * 7) < 1)).toBe(true);
    expect(rhodesOscs.some((o) => Math.abs(o.freq - 698.46 * 14) < 1)).toBe(false);
    expect(rhodesOscs.some((o) => Math.abs(o.freq - 97) < 1)).toBe(true);

    // Pad polyphony cap = 5
    for (let i = 0; i < MAX_PAD_VOICES + 2; i++) {
      rack!.playPadVoice(220 + i * 20, 2.2, 0.6, 2.0);
    }
    expect(rack!.getActiveVoiceCounts().pad).toBeLessThanOrEqual(MAX_PAD_VOICES);

    // Modal polyphony cap = 12
    for (let i = 0; i < MAX_MODAL_VOICES + 3; i++) {
      rack!.playHarpNote(57 + (i % 12), 2.3, 0.7);
    }
    expect(rack!.getActiveVoiceCounts().modal).toBeLessThanOrEqual(MAX_MODAL_VOICES);

    // All exponential ramps strictly >= 0.0001
    for (const op of mock.paramOps) {
      if (op.method === 'exponentialRampToValueAtTime') {
        expect(op.value).toBeGreaterThanOrEqual(DR12_EXP_FLOOR);
      }
    }

    // Trigger onended on last bufferSource and confirm disconnect
    const lastSrc = mock.bufferSources[mock.bufferSources.length - 1];
    lastSrc.onended?.();
    expect(lastSrc.disconnected).toBe(true);

    // Verify clean dispose disconnects convolver and clears buffer
    rack!.dispose();
    expect(mock.convolvers[0].disconnected).toBe(true);
    expect(mock.convolvers[0].buffer).toBeNull();
  });

  it('never creates new AudioContext inside audioBuffers.ts or codexInstruments.ts', () => {
    const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
    const bufSrc = readFileSync(resolve(cwd, 'src/codex/audioBuffers.ts'), 'utf8');
    const instSrc = readFileSync(resolve(cwd, 'src/codex/codexInstruments.ts'), 'utf8');
    for (const src of [bufSrc, instSrc]) {
      expect(src).not.toMatch(/new\s+AudioContext\b/);
      expect(src).not.toMatch(/\beval\s*\(/);
      expect(src).not.toMatch(/new\s+Function\b/);
    }
    expect(instSrc).toContain('getSharedAudioContext');
  });
});
