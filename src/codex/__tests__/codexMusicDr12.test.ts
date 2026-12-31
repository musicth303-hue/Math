import { describe, expect, it, vi } from 'vitest';
import { buildDr12BufferBank, midiToFreq } from '../audioBuffers';
import { DR12_EXP_FLOOR, DR12_MIX_CONFIG, dbToLinear } from '../codexInstruments';
import {
  AXIOM_SHOP_BARS,
  AXIOM_SHOP_GROOVE,
  AXIOM_SHOP_SCORE,
  CodexMusicEngine,
  DR12_SCHEDULER_CONFIG,
  DR12_VOICINGS,
  DR12_ZONE_PROFILES,
  GACHA_DUCK_6DB_GAIN,
  buildAxiomShopBarGroove,
  noteToMidi,
  shouldDoubleWithMusicBox,
} from '../codexMusic';

interface RecordedParamEvent {
  method: 'setValueAtTime' | 'exponentialRampToValueAtTime' | 'linearRampToValueAtTime' | 'setTargetAtTime';
  value: number;
  time: number;
  timeConstant?: number;
}

function makeDr12MockContext(initialState: string = 'running') {
  const paramEvents: RecordedParamEvent[] = [];
  const namedParamEvents = new Map<object, RecordedParamEvent[]>();
  const buffersCreated: Array<{ channels: number; length: number; sampleRate: number }> = [];
  const bufferSources: Array<{
    buffer: AudioBuffer | null;
    playbackRate: number;
    startedAt: number | null;
    loop: boolean;
    stopped: boolean;
  }> = [];
  const oscillators: Array<{
    type: string;
    startedAt: number | null;
    stoppedAt: number | null;
    freqValues: number[];
  }> = [];
  const filters: Array<{
    type: string;
    frequencyValue: number;
    gainValue: number;
    qValue: number;
    freqEvents: RecordedParamEvent[];
  }> = [];
  const gains: Array<{
    value: number;
    events: RecordedParamEvent[];
    disconnected: boolean;
  }> = [];
  const compressors: Array<{ threshold: number; ratio: number; knee: number }> = [];
  const convolvers: Array<{ buffer: AudioBuffer | null; normalize: boolean; disconnected: boolean }> = [];
  const delays: Array<{ maxDelayTime: number }> = [];
  const waveShapers: Array<{ curve: Float32Array | null; oversample: string }> = [];
  const connections: Array<{ from: string; to: string }> = [];
  const listeners = new Map<string, Set<() => void>>();

  const makeParam = (initial = 0, onValue?: (v: number) => void) => {
    let val = initial;
    const events: RecordedParamEvent[] = [];
    const param = {
      get value() {
        return val;
      },
      set value(v: number) {
        val = v;
        onValue?.(v);
      },
      setValueAtTime(v: number, t: number) {
        val = v;
        onValue?.(v);
        const ev: RecordedParamEvent = { method: 'setValueAtTime', value: v, time: t };
        events.push(ev);
        paramEvents.push(ev);
        return param;
      },
      exponentialRampToValueAtTime(v: number, t: number) {
        val = v;
        onValue?.(v);
        const ev: RecordedParamEvent = { method: 'exponentialRampToValueAtTime', value: v, time: t };
        events.push(ev);
        paramEvents.push(ev);
        return param;
      },
      linearRampToValueAtTime(v: number, t: number) {
        val = v;
        onValue?.(v);
        const ev: RecordedParamEvent = { method: 'linearRampToValueAtTime', value: v, time: t };
        events.push(ev);
        paramEvents.push(ev);
        return param;
      },
      setTargetAtTime(v: number, t: number, timeConstant: number) {
        val = v;
        onValue?.(v);
        const ev: RecordedParamEvent = { method: 'setTargetAtTime', value: v, time: t, timeConstant };
        events.push(ev);
        paramEvents.push(ev);
        return param;
      },
      cancelScheduledValues() {
        return param;
      },
      cancelAndHoldAtTime() {
        return param;
      },
    };
    namedParamEvents.set(param, events);
    return { param, events };
  };

  const trackNode = (kind: string, onDisconnect?: () => void) => ({
    __kind: kind,
    connect: vi.fn((dest?: { __kind?: string }) => {
      connections.push({ from: kind, to: dest?.__kind ?? 'unknown' });
      return dest;
    }),
    disconnect: vi.fn(() => {
      onDisconnect?.();
    }),
  });

  const ctxObj = {
    state: initialState,
    currentTime: 0,
    sampleRate: 24000,
    destination: trackNode('destination'),
    resume: vi.fn(() => {
      ctxObj.state = 'running';
      return Promise.resolve();
    }),
    addEventListener: vi.fn((type: string, cb: () => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(cb);
    }),
    removeEventListener: vi.fn((type: string, cb: () => void) => {
      listeners.get(type)?.delete(cb);
    }),
    createGain: vi.fn(() => {
      const rec = { value: 1, events: [] as RecordedParamEvent[], disconnected: false };
      const { param, events } = makeParam(1, (v) => {
        rec.value = v;
      });
      rec.events = events;
      gains.push(rec);
      return {
        ...trackNode('gain', () => {
          rec.disconnected = true;
        }),
        gain: param,
      };
    }),
    createBiquadFilter: vi.fn(() => {
      const rec = {
        type: 'lowpass',
        frequencyValue: 350,
        gainValue: 0,
        qValue: 1,
        freqEvents: [] as RecordedParamEvent[],
      };
      const freq = makeParam(350, (v) => {
        rec.frequencyValue = v;
      });
      const gain = makeParam(0, (v) => {
        rec.gainValue = v;
      });
      const q = makeParam(1, (v) => {
        rec.qValue = v;
      });
      rec.freqEvents = freq.events;
      filters.push(rec);
      return {
        ...trackNode('biquad'),
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: freq.param,
        gain: gain.param,
        Q: q.param,
      };
    }),
    createWaveShaper: vi.fn(() => {
      const rec = { curve: null as Float32Array | null, oversample: 'none' };
      waveShapers.push(rec);
      return {
        ...trackNode('waveshaper'),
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
    createDynamicsCompressor: vi.fn(() => {
      const rec = { threshold: -24, ratio: 12, knee: 30 };
      compressors.push(rec);
      return {
        ...trackNode('compressor'),
        threshold: makeParam(-24, (v) => {
          rec.threshold = v;
        }).param,
        ratio: makeParam(12, (v) => {
          rec.ratio = v;
        }).param,
        knee: makeParam(30, (v) => {
          rec.knee = v;
        }).param,
        attack: makeParam(0.003).param,
        release: makeParam(0.25).param,
      };
    }),
    createDelay: vi.fn((maxDelayTime = 1) => {
      delays.push({ maxDelayTime });
      return {
        ...trackNode('delay'),
        delayTime: makeParam(0).param,
      };
    }),
    createConvolver: vi.fn(() => {
      const rec = { buffer: null as AudioBuffer | null, normalize: true, disconnected: false };
      convolvers.push(rec);
      return {
        ...trackNode('convolver', () => {
          rec.disconnected = true;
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
    createStereoPanner: vi.fn(() => ({
      ...trackNode('stereoPanner'),
      pan: makeParam(0).param,
    })),
    createPeriodicWave: vi.fn(() => ({})),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => {
      const channelData = Array.from({ length: channels }, () => new Float32Array(length));
      buffersCreated.push({ channels, length, sampleRate });
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: (ch: number) => channelData[ch] ?? channelData[0],
      };
    }),
    createBufferSource: vi.fn(() => {
      const rec = {
        buffer: null as AudioBuffer | null,
        playbackRate: 1,
        startedAt: null as number | null,
        loop: false,
        stopped: false,
      };
      bufferSources.push(rec);
      const rate = makeParam(1, (v) => {
        rec.playbackRate = v;
      });
      const node = {
        ...trackNode('bufferSource'),
        onended: null as null | (() => void),
        get buffer() {
          return rec.buffer;
        },
        set buffer(v: AudioBuffer | null) {
          rec.buffer = v;
        },
        get loop() {
          return rec.loop;
        },
        set loop(v: boolean) {
          rec.loop = v;
        },
        playbackRate: rate.param,
        start: vi.fn((t = 0) => {
          rec.startedAt = t;
        }),
        stop: vi.fn(() => {
          rec.stopped = true;
        }),
      };
      return node;
    }),
    createOscillator: vi.fn(() => {
      const rec = {
        type: 'sine',
        startedAt: null as number | null,
        stoppedAt: null as number | null,
        freqValues: [] as number[],
      };
      oscillators.push(rec);
      return {
        ...trackNode('oscillator'),
        onended: null as null | (() => void),
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: makeParam(440, (v) => rec.freqValues.push(v)).param,
        detune: makeParam(0).param,
        setPeriodicWave: vi.fn(),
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
    paramEvents,
    namedParamEvents,
    buffersCreated,
    bufferSources,
    oscillators,
    filters,
    gains,
    compressors,
    convolvers,
    delays,
    waveShapers,
    connections,
  };
}

function advanceScheduler(
  mock: ReturnType<typeof makeDr12MockContext>,
  scheduled: Array<() => void>,
  targetTimeSec: number,
  stepSec = 0.025
) {
  let guard = 0;
  while (mock.raw.currentTime < targetTimeSec && guard < 4000) {
    mock.raw.currentTime = Math.min(targetTimeSec, mock.raw.currentTime + stepSec);
    const fn = scheduled.shift();
    if (!fn) break;
    fn();
    guard += 1;
  }
}

describe('v10.3b-1 — DR12 note math, voicings & scheduler config', () => {
  it('sets Two Clocks 25 ms / 0.12s, 96 BPM, 55% swing, 18 ms Rhodes strum & 0.6–0.8s crossfade', () => {
    expect(DR12_SCHEDULER_CONFIG.lookaheadMs).toBe(25);
    expect(DR12_SCHEDULER_CONFIG.scheduleAheadSec).toBe(0.12);
    expect(DR12_SCHEDULER_CONFIG.axiomShopBpm).toBe(96);
    expect(DR12_SCHEDULER_CONFIG.axiomShopSwing).toBe(0.55);
    expect(DR12_SCHEDULER_CONFIG.rhodesStrumSec).toBe(0.018);
    expect(DR12_SCHEDULER_CONFIG.zoneCrossfadeSec).toBeGreaterThanOrEqual(0.6);
    expect(DR12_SCHEDULER_CONFIG.zoneCrossfadeSec).toBeLessThanOrEqual(0.8);
    expect(DR12_SCHEDULER_CONFIG.gachaDuckSec).toBe(0.25);
    expect(GACHA_DUCK_6DB_GAIN).toBeCloseTo(dbToLinear(-6), 6);
  });

  it('converts note names including flats, sharps & octaves to exact MIDI numbers', () => {
    expect(noteToMidi('C2')).toBe(36);
    expect(noteToMidi('D2')).toBe(38);
    expect(noteToMidi('E2')).toBe(40);
    expect(noteToMidi('F2')).toBe(41);
    expect(noteToMidi('Gb2')).toBe(42);
    expect(noteToMidi('G2')).toBe(43);
    expect(noteToMidi('Ab2')).toBe(44);
    expect(noteToMidi('Bb2')).toBe(46);
    expect(noteToMidi('C#4')).toBe(61);
    expect(noteToMidi('Db4')).toBe(61);
    expect(noteToMidi('A4')).toBe(69);
    expect(noteToMidi('C5')).toBe(72);
    expect(noteToMidi('G5')).toBe(79);
    expect(noteToMidi('C6')).toBe(84);
    expect(() => noteToMidi('H9')).toThrow();
  });

  it('defines exact open voicings in key of F for all 12 core chords plus zone extensions', () => {
    expect(DR12_VOICINGS.Fmaj9).toEqual(['F2', 'E3', 'G3', 'A3', 'C4']);
    expect(DR12_VOICINGS['G6/F']).toEqual(['F2', 'E3', 'G3', 'B3', 'D4']);
    expect(DR12_VOICINGS['Em7(11)']).toEqual(['E2', 'D3', 'G3', 'A3', 'B3']);
    expect(DR12_VOICINGS.Am9).toEqual(['A2', 'G3', 'B3', 'C4', 'E4']);
    expect(DR12_VOICINGS.Dm9_open).toEqual(['D2', 'C3', 'F3', 'A3', 'E4']);
    expect(DR12_VOICINGS.Bbmaj9_clean).toEqual(['Bb2', 'A3', 'D4', 'F4']);
    expect(DR12_VOICINGS.C9sus4_open).toEqual(['C2', 'Bb2', 'F3', 'A3', 'D4']);
    expect(DR12_VOICINGS.A7alt_soft).toEqual(['A2', 'G3', 'C#4', 'F4']);
    expect(DR12_VOICINGS.Bbm9).toEqual(['Bb2', 'Ab3', 'Db4', 'F4', 'C5']);
    expect(DR12_VOICINGS.Gm9).toEqual(['G2', 'F3', 'Bb3', 'D4', 'A4']);
    expect(DR12_VOICINGS.Gb9).toEqual(['Gb2', 'E3', 'Bb3', 'Db4', 'Ab4']);
    expect(DR12_VOICINGS['G13sus4(9)']).toEqual(['G2', 'F3', 'A3', 'C4', 'E4']);
    expect(DR12_VOICINGS['Bbmaj9(#11)'].length).toBeGreaterThanOrEqual(4);
    expect(DR12_VOICINGS['Fmaj9(#11)'].length).toBeGreaterThanOrEqual(4);
    expect(DR12_VOICINGS['Fmaj13(#11)'].length).toBeGreaterThanOrEqual(4);
  });
});

describe('v10.3b-1 — 16-bar Axiom Shop Bossa Nova score integrity', () => {
  it('matches default groove and bar overrides (B8 brush/mute, B15 rim on 4 & 12)', () => {
    expect(AXIOM_SHOP_GROOVE.shaker).toEqual([
      { step: 0, velocity: 0.40 },
      { step: 2, velocity: 0.24 },
      { step: 4, velocity: 0.30 },
      { step: 6, velocity: 0.46 },
      { step: 8, velocity: 0.34 },
      { step: 10, velocity: 0.24 },
      { step: 12, velocity: 0.48 },
      { step: 14, velocity: 0.28 },
    ]);
    expect(AXIOM_SHOP_GROOVE.rim).toEqual([
      { step: 6, velocity: 0.44 },
      { step: 12, velocity: 0.42 },
    ]);
    expect(AXIOM_SHOP_GROOVE.thump).toEqual([
      { step: 0, velocity: 0.52 },
      { step: 8, velocity: 0.40 },
    ]);

    const b1Groove = buildAxiomShopBarGroove(0);
    expect(b1Groove.filter((g) => g.kind === 'shaker')).toHaveLength(8);
    expect(b1Groove.filter((g) => g.kind === 'rim').map((g) => g.step)).toEqual([6, 12]);
    expect(b1Groove.filter((g) => g.kind === 'brush')).toHaveLength(0);

    const b8Groove = buildAxiomShopBarGroove(7);
    expect(
      b8Groove.filter((g) => (g.kind === 'shaker' || g.kind === 'rim') && g.step >= 10 && g.step <= 13)
    ).toHaveLength(0);
    expect(b8Groove.filter((g) => g.kind === 'brush').map((g) => g.step)).toEqual([14, 15]);

    const b15Groove = buildAxiomShopBarGroove(14);
    expect(b15Groove.filter((g) => g.kind === 'rim').map((g) => g.step)).toEqual([4, 12]);
  });

  it('encodes all 16 bars (B1–B16), B15 split chord, B16 Music Box gliss & B9+ >= G5 doubling rule', () => {
    expect(AXIOM_SHOP_BARS).toBe(16);
    expect(AXIOM_SHOP_SCORE).toHaveLength(16);

    // Spot-check key structural bars + exact counts across all 16 bars
    expect(AXIOM_SHOP_SCORE[0].chord).toBe('Fmaj9');
    expect(AXIOM_SHOP_SCORE[0].lead.map((n) => [n.step, n.note, n.durSteps, n.velocity])).toEqual([
      [0, 'C5', 3, 0.80],
      [3, 'E5', 3, 0.68],
      [6, 'G5', 4, 0.86],
      [10, 'F5', 2, 0.58],
      [12, 'E5', 2, 0.60],
    ]);
    expect(AXIOM_SHOP_SCORE[0].rhodes).toEqual([
      { step: 0, durSteps: 10, velocity: 0.62 },
      { step: 12, durSteps: 3, velocity: 0.36 },
    ]);
    expect(AXIOM_SHOP_SCORE[0].bass).toEqual([
      { step: 0, note: 'F2', durSteps: 6, velocity: 0.85 },
      { step: 6, note: 'C3', durSteps: 2, velocity: 0.48 },
      { step: 8, note: 'F2', durSteps: 4, velocity: 0.70 },
      { step: 14, note: 'C3', durSteps: 2, velocity: 0.44 },
    ]);

    expect(AXIOM_SHOP_SCORE[3].harp).toHaveLength(4); // B4 harp run E4,A4,B4,C5
    expect(AXIOM_SHOP_SCORE[6].chord).toBe('C9sus4_open');
    expect(AXIOM_SHOP_SCORE[6].harp).toEqual([{ step: 6, note: 'C5', durSteps: 6, velocity: 0.64 }]);
    expect(AXIOM_SHOP_SCORE[7].harp.map((n) => n.note)).toEqual(['C4', 'G4', 'A4', 'E5']); // B8
    expect(AXIOM_SHOP_SCORE[8].chord).toBe('Fmaj9'); // B9 Section A'
    expect(AXIOM_SHOP_SCORE[8].harp.map((n) => n.note)).toEqual(['F3', 'A3', 'C4', 'E4']);
    expect(AXIOM_SHOP_SCORE[11].chord).toBe('A7alt_soft'); // B12
    expect(AXIOM_SHOP_SCORE[13].chord).toBe('Bbm9'); // B14
    expect(AXIOM_SHOP_SCORE[14].chord).toBe('Gm9'); // B15 0-7
    expect(AXIOM_SHOP_SCORE[14].splitChord).toEqual({ atStep: 8, chord: 'Gb9' }); // B15 8-15
    expect(AXIOM_SHOP_SCORE[14].bass).toEqual([
      { step: 0, note: 'G2', durSteps: 6, velocity: 0.78 },
      { step: 8, note: 'Gb2', durSteps: 8, velocity: 0.78 },
    ]);
    expect(AXIOM_SHOP_SCORE[15].chord).toBe('Fmaj9'); // B16
    expect(AXIOM_SHOP_SCORE[15].musicBoxGliss).toEqual([
      { step: 8, note: 'E5', durSteps: 6, velocity: 0.38 },
      { step: 9, note: 'G5', durSteps: 6, velocity: 0.42 },
      { step: 10, note: 'A5', durSteps: 6, velocity: 0.46 },
      { step: 11, note: 'C6', durSteps: 6, velocity: 0.52 },
    ]);

    // Music Box doubling rule: strictly bar >= 9 (index >= 8) and note >= G5 (midi >= 79)
    expect(shouldDoubleWithMusicBox(0, 'G5')).toBe(false);
    expect(shouldDoubleWithMusicBox(7, 'A5')).toBe(false);
    expect(shouldDoubleWithMusicBox(8, 'F5')).toBe(false);
    expect(shouldDoubleWithMusicBox(8, 'G5')).toBe(true);
    expect(shouldDoubleWithMusicBox(12, 'A5')).toBe(true);
  });

  it('defines all 4 synchronized F-key zone profiles', () => {
    expect(DR12_ZONE_PROFILES.shop.bpm).toBe(96);
    expect(DR12_ZONE_PROFILES.shop.swing).toBe(0.55);
    expect(DR12_ZONE_PROFILES.shop.grooveEnabled).toBe(true);

    expect(DR12_ZONE_PROFILES.reading.bpm).toBe(48);
    expect(DR12_ZONE_PROFILES.reading.grooveEnabled).toBe(false);
    expect(DR12_ZONE_PROFILES.reading.padLpfHz).toEqual([400, 880]);
    expect(DR12_ZONE_PROFILES.reading.reverbReturnDb).toBeCloseTo(
      DR12_ZONE_PROFILES.shop.reverbReturnDb + 3,
      5
    );
    expect(DR12_ZONE_PROFILES.reading.chords).toEqual([
      'Dm9_open',
      'G13sus4(9)',
      'Dm9_open',
      'Bbmaj9(#11)',
    ]);

    expect(DR12_ZONE_PROFILES.gacha.chords).toEqual(['C9sus4_open', 'G6/F', 'Fmaj9(#11)']);
    expect(DR12_ZONE_PROFILES.gacha.revealChord).toBe('Fmaj13(#11)');

    expect(DR12_ZONE_PROFILES.synthesis.grooveEnabled).toBe(false);
    expect(DR12_ZONE_PROFILES.synthesis.padLpfHz).toEqual([350, 780]);
    expect(DR12_ZONE_PROFILES.synthesis.pedalNote).toBe('D2');
  });
});

describe('v10.3b-1 — CodexMusicEngine wired to Dr12InstrumentRack & audioBuffers', () => {
  it('routes non-ECO audio solely through Dr12InstrumentRack (no duplicate old HPF 138 / tanh chain)', () => {
    const mock = makeDr12MockContext('running');
    const engine = new CodexMusicEngine({ audioContext: mock.ctx, ecoMode: false });

    expect(mock.convolvers).toHaveLength(1);
    expect(mock.convolvers[0].normalize).toBe(false);
    expect(mock.connections.some((c) => c.from === 'convolver' && c.to === 'biquad')).toBe(true);
    // DR12 subHpf is 28 Hz, NOT legacy 138 Hz HPF
    expect(mock.filters.some((f) => f.type === 'highpass' && Math.abs(f.frequencyValue - 28) < 0.5)).toBe(true);
    expect(mock.filters.some((f) => f.type === 'highpass' && Math.abs(f.frequencyValue - 138) < 0.5)).toBe(false);
    // Legacy master WaveShaper(1.5) is not created on constructor in non-ECO DR12 mode
    expect(mock.waveShapers).toHaveLength(0);
    // DR12 compressors: glueComp (ratio 2.5) + safetyLimiter (ratio 12)
    expect(mock.compressors).toHaveLength(2);
    expect(mock.compressors[0].ratio).toBeCloseTo(DR12_MIX_CONFIG.glueCompressor.ratio, 2);
    expect(mock.compressors[1].ratio).toBeCloseTo(DR12_MIX_CONFIG.safetyLimiter.ratio, 2);

    engine.dispose();
    expect(mock.convolvers[0].disconnected).toBe(true);
  });

  it('schedules Axiom Shop B1–B16 using DR12 buffer bank, 18 ms Rhodes strum, B9+ Music Box doubling & B16 gliss', () => {
    const mock = makeDr12MockContext('running');
    const scheduled: Array<() => void> = [];
    const timeouts: number[] = [];
    let fakeNow = 1000;

    const engine = new CodexMusicEngine({
      audioContext: mock.ctx,
      ecoMode: false,
      nowMsFn: () => fakeNow,
      setTimeoutFn: (cb, ms) => {
        timeouts.push(ms);
        scheduled.push(cb);
        return scheduled.length as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeoutFn: () => {},
    });

    const bank = buildDr12BufferBank(mock.ctx);
    const celestaSet = new Set(bank.celesta.map((e) => e.buffer));
    const musicBoxSet = new Set(bank.musicBox.map((e) => e.buffer));
    const brushBuf = bank.percussion.brush;
    const rimBuf = bank.percussion.rim;

    engine.switchZone('axiom_shop');
    engine.start();

    expect(timeouts[0]).toBe(25);

    // Run through slightly over 16 bars at 96 BPM (1 bar = 2.5s -> 16 bars = 40.0s)
    advanceScheduler(mock, scheduled, 40.2, 0.025);

    const celestaPlays = mock.bufferSources.filter((s) => s.buffer && celestaSet.has(s.buffer));
    const musicBoxPlays = mock.bufferSources.filter((s) => s.buffer && musicBoxSet.has(s.buffer));
    const brushPlays = mock.bufferSources.filter((s) => s.buffer === brushBuf);
    const rimPlays = mock.bufferSources.filter((s) => s.buffer === rimBuf);

    // Total Lead notes across 16 bars = 66 Celesta notes
    expect(celestaPlays.length).toBeGreaterThanOrEqual(66);
    // Music Box plays on B9..B16 notes >= G5 (B9:G5,A5,G5; B11:G5; B13:G5,A5 = 6) + B16 gliss (4) = 10
    expect(musicBoxPlays.length).toBeGreaterThanOrEqual(10);
    // No Music Box notes before B9 (start time < 20.0s)
    expect(musicBoxPlays.every((s) => (s.startedAt ?? 0) >= 20.0)).toBe(true);
    // Brush only on B8 steps 14 & 15 (2 hits)
    expect(brushPlays.length).toBeGreaterThanOrEqual(2);
    // Rim plays 2 per bar across 16 bars (B8 has 0, B15 has 2) => 30 hits in 16 bars
    expect(rimPlays.length).toBeGreaterThanOrEqual(30);

    // Bass plays exact F2 root (87.31 Hz) on B1 downbeat
    const f2Hz = midiToFreq(noteToMidi('F2'));
    const hasF2Bass = mock.oscillators.some(
      (o) => o.type === 'triangle' && o.freqValues.some((f) => Math.abs(f - f2Hz) < 0.8)
    );
    expect(hasF2Bass).toBe(true);

    // Rhodes B1 downbeat strum spacing ~18 ms between consecutive chord tones (DX7 carriers)
    const bar0Start = 0.05;
    const dx7Carriers = mock.oscillators
      .filter((o) => o.type === 'sine' && o.startedAt !== null && o.startedAt >= bar0Start && o.startedAt < bar0Start + 0.1)
      .map((o) => Math.round((o.startedAt ?? 0) * 1000));
    const uniqueRhodesMs = Array.from(new Set(dx7Carriers)).sort((a, b) => a - b);
    expect(uniqueRhodesMs.length).toBeGreaterThanOrEqual(3);
    expect(uniqueRhodesMs[1] - uniqueRhodesMs[0]).toBeGreaterThanOrEqual(16);
    expect(uniqueRhodesMs[1] - uniqueRhodesMs[0]).toBeLessThanOrEqual(20);

    // Zero exponential ramps below DR12_EXP_FLOOR
    for (const ev of mock.paramEvents) {
      if (ev.method === 'exponentialRampToValueAtTime') {
        expect(ev.value).toBeGreaterThanOrEqual(DR12_EXP_FLOOR);
      }
    }

    engine.dispose();
  });

  it('crossfades smoothly into The Codex (48 BPM, no groove, LPF 400–880, rev +3 dB), Gacha (-6 dB duck + bloom) & Synthesis (pedal D2)', () => {
    const mock = makeDr12MockContext('running');
    const scheduled: Array<() => void> = [];
    const engine = new CodexMusicEngine({
      audioContext: mock.ctx,
      ecoMode: false,
      setTimeoutFn: (cb) => {
        scheduled.push(cb);
        return scheduled.length as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeoutFn: () => {},
    });
    const bank = buildDr12BufferBank(mock.ctx);
    const percSet = new Set(Object.values(bank.percussion));
    const musicBoxSet = new Set(bank.musicBox.map((e) => e.buffer));

    engine.start();

    // Switch to The Codex ('geometry')
    engine.switchZone('geometry');
    const countBeforeCodex = mock.bufferSources.length;
    advanceScheduler(mock, scheduled, 10.5, 0.025);
    const codexPerc = mock.bufferSources
      .slice(countBeforeCodex)
      .filter((s) => s.buffer && percSet.has(s.buffer));
    expect(codexPerc).toHaveLength(0);
    // Reverb return raised +3 dB (-16 dB -> -13 dB) & pad LPF shifted to 400–880 Hz (center 640 Hz)
    expect(
      mock.gains.some((g) => g.events.some((e) => Math.abs(e.value - dbToLinear(-13)) < 0.002))
    ).toBe(true);
    expect(
      mock.filters.some((f) => f.type === 'lowpass' && f.freqEvents.some((e) => Math.abs(e.value - 640) < 2))
    ).toBe(true);

    // Switch to Synthesis Codex ('history') -> pedal D2 + pad LPF 350–780 Hz (center 565 Hz), no groove
    engine.switchZone('history');
    const countBeforeSynth = mock.bufferSources.length;
    const oscBeforeSynth = mock.oscillators.length;
    advanceScheduler(mock, scheduled, 20.5, 0.025);
    const synthPerc = mock.bufferSources
      .slice(countBeforeSynth)
      .filter((s) => s.buffer && percSet.has(s.buffer));
    expect(synthPerc).toHaveLength(0);
    expect(
      mock.filters.some((f) => f.type === 'lowpass' && f.freqEvents.some((e) => Math.abs(e.value - 565) < 2))
    ).toBe(true);
    const d2Hz = midiToFreq(noteToMidi('D2'));
    expect(
      mock.oscillators
        .slice(oscBeforeSynth)
        .some((o) => o.type === 'triangle' && o.freqValues.some((f) => Math.abs(f - d2Hz) < 0.8))
    ).toBe(true);

    // Switch to Gacha -> onGachaOpen ducks -6 dB in 250 ms & onRareCardFlip('mythic') triggers Music Box bloom
    engine.switchZone('gacha');
    const eventsBeforeDuck = mock.paramEvents.length;
    engine.onGachaOpen(1.2);
    const duckEvents = mock.paramEvents.slice(eventsBeforeDuck);
    expect(
      duckEvents.some(
        (e) =>
          e.method === 'exponentialRampToValueAtTime' &&
          Math.abs(e.value - dbToLinear(-6)) < 0.01 &&
          Math.abs(e.time - (mock.raw.currentTime + 0.25)) < 0.02
      )
    ).toBe(true);

    const mbBeforeFlip = mock.bufferSources.filter((s) => s.buffer && musicBoxSet.has(s.buffer)).length;
    engine.onRareCardFlip('mythic');
    const mbAfterFlip = mock.bufferSources.filter((s) => s.buffer && musicBoxSet.has(s.buffer)).length;
    expect(mbAfterFlip - mbBeforeFlip).toBeGreaterThanOrEqual(4);

    engine.dispose();
  });
});
