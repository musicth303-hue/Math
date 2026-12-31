// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  CodexMusicEngine,
  EXP_RAMP_FLOOR,
  MASTER_MUSIC_GAIN,
  MUSIC_SCENES,
  PHONE_MASTERING_CONFIG,
  PHRASING_CONFIG,
  SCENE_CHARACTERS,
  SCENE_CHORD_PROGRESSIONS,
  TIMBRE_CONFIG,
  buildMotifPhrase,
  buildWarmHallImpulse,
  computeHumanizedNote,
  computeMacroPhase,
  computePhraseArch,
  getEvolvingBarChord,
  getSceneBarChord,
} from '../codexMusic';
import {
  CodexSfxEngine,
  SFX_MASTERING_CONFIG,
  computeTearFreqHz,
  getCardRevealProfile,
} from '../codexSfx';
import { CARD_RARITIES } from '../economyTypes';
import { SYNTHESIS_STEPS } from '../SynthesisRitualModal';
import {
  isCodexAudioActuallyPlaying,
  resolveCodexMusicToggleAction,
  tryStartCodexAudioOnGesture,
  type CodexAudioState,
} from '../CodexHub';

interface RecordedRamp {
  method: 'setValueAtTime' | 'exponentialRampToValueAtTime' | 'linearRampToValueAtTime';
  value: number;
  time: number;
}

function makeMockAudioContext(initialState: string = 'running') {
  const ramps: RecordedRamp[] = [];
  const createdNodes: Array<{ kind: string; disconnected: boolean }> = [];
  const oscillators: Array<{
    type: string;
    startedAt: number | null;
    stoppedAt: number | null;
    freqValues: number[];
    detuneValues: number[];
  }> = [];
  const filters: Array<{
    type: string;
    frequencyValue: number;
    gainValue: number;
    qValue: number;
  }> = [];
  const compressors: Array<{
    threshold: number;
    ratio: number;
    knee: number;
  }> = [];
  const buffersCreated: Array<{
    channels: number;
    length: number;
    sampleRate: number;
    data: Float32Array[];
  }> = [];
  const bufferSources: Array<{ loop: boolean; startedAt: number | null }> = [];
  const delays: Array<{ maxDelayTime: number }> = [];
  const convolvers: Array<{ buffer: AudioBuffer | null; normalize: boolean; disconnected: boolean }> = [];
  const panners: Array<{ panValue: number }> = [];
  const connections: Array<{ from: string; to: string }> = [];
  const listeners = new Map<string, Set<() => void>>();

  const makeParam = (initial = 0, onSet?: (v: number) => void) => {
    const param = {
      value: initial,
      setValueAtTime(v: number, t: number) {
        param.value = v;
        onSet?.(v);
        ramps.push({ method: 'setValueAtTime', value: v, time: t });
        return param;
      },
      exponentialRampToValueAtTime(v: number, t: number) {
        param.value = v;
        onSet?.(v);
        ramps.push({ method: 'exponentialRampToValueAtTime', value: v, time: t });
        return param;
      },
      linearRampToValueAtTime(v: number, t: number) {
        param.value = v;
        onSet?.(v);
        ramps.push({ method: 'linearRampToValueAtTime', value: v, time: t });
        return param;
      },
      setTargetAtTime(v: number, t: number) {
        param.value = v;
        onSet?.(v);
        ramps.push({ method: 'setValueAtTime', value: v, time: t });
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
    const rec = { kind, disconnected: false };
    createdNodes.push(rec);
    return {
      __kind: kind,
      connect: vi.fn((dest?: { __kind?: string }) => {
        connections.push({ from: kind, to: dest?.__kind ?? 'unknown' });
      }),
      disconnect: vi.fn(() => {
        rec.disconnected = true;
      }),
    };
  };

  const ctxObj = {
    state: initialState,
    currentTime: 1.0,
    sampleRate: 44100,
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
    dispatchStateChange(nextState: string) {
      ctxObj.state = nextState;
      listeners.get('statechange')?.forEach((cb) => cb());
    },
    createGain: vi.fn(() => {
      const base = trackNode('gain');
      return { ...base, gain: makeParam(1) };
    }),
    createBiquadFilter: vi.fn(() => {
      const base = trackNode('biquad');
      const rec = { type: 'lowpass', frequencyValue: 350, gainValue: 0, qValue: 1 };
      filters.push(rec);
      const node = {
        ...base,
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: makeParam(350, (v) => {
          rec.frequencyValue = v;
        }),
        gain: makeParam(0, (v) => {
          rec.gainValue = v;
        }),
        Q: makeParam(1, (v) => {
          rec.qValue = v;
        }),
      };
      // Sync direct .value assignments
      const freqRaw = node.frequency;
      Object.defineProperty(freqRaw, 'value', {
        get: () => rec.frequencyValue,
        set: (v: number) => {
          rec.frequencyValue = v;
        },
        configurable: true,
      });
      const gainRaw = node.gain;
      Object.defineProperty(gainRaw, 'value', {
        get: () => rec.gainValue,
        set: (v: number) => {
          rec.gainValue = v;
        },
        configurable: true,
      });
      const qRaw = node.Q;
      Object.defineProperty(qRaw, 'value', {
        get: () => rec.qValue,
        set: (v: number) => {
          rec.qValue = v;
        },
        configurable: true,
      });
      return node;
    }),
    createWaveShaper: vi.fn(() => {
      const base = trackNode('waveshaper');
      return { ...base, curve: null as Float32Array | null, oversample: 'none' };
    }),
    createDynamicsCompressor: vi.fn(() => {
      const base = trackNode('compressor');
      const rec = { threshold: -24, ratio: 12, knee: 30 };
      compressors.push(rec);
      const makeCompParam = (key: keyof typeof rec) => {
        const p = makeParam(rec[key], (v) => {
          rec[key] = v;
        });
        Object.defineProperty(p, 'value', {
          get: () => rec[key],
          set: (v: number) => {
            rec[key] = v;
          },
          configurable: true,
        });
        return p;
      };
      return {
        ...base,
        threshold: makeCompParam('threshold'),
        ratio: makeCompParam('ratio'),
        knee: makeCompParam('knee'),
        attack: makeParam(0.003),
        release: makeParam(0.25),
      };
    }),
    createDelay: vi.fn((maxDelayTime = 1) => {
      const base = trackNode('delay');
      delays.push({ maxDelayTime });
      return { ...base, delayTime: makeParam(0) };
    }),
    createConvolver: vi.fn(() => {
      const base = trackNode('convolver');
      const rec = { buffer: null as AudioBuffer | null, normalize: true, disconnected: false };
      convolvers.push(rec);
      return {
        ...base,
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
    createStereoPanner: vi.fn(() => {
      const base = trackNode('stereoPanner');
      const rec = { panValue: 0 };
      panners.push(rec);
      const panParam = makeParam(0, (v) => {
        rec.panValue = v;
      });
      Object.defineProperty(panParam, 'value', {
        get: () => rec.panValue,
        set: (v: number) => {
          rec.panValue = v;
        },
        configurable: true,
      });
      return { ...base, pan: panParam };
    }),
    createPeriodicWave: vi.fn(() => ({})),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => {
      const channelData = Array.from({ length: channels }, () => new Float32Array(length));
      buffersCreated.push({ channels, length, sampleRate, data: channelData });
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: (ch: number) => channelData[ch] ?? channelData[0],
      };
    }),
    createBufferSource: vi.fn(() => {
      const base = trackNode('bufferSource');
      const rec = { loop: false, startedAt: null as number | null };
      bufferSources.push(rec);
      return {
        ...base,
        buffer: null,
        get loop() {
          return rec.loop;
        },
        set loop(v: boolean) {
          rec.loop = v;
        },
        playbackRate: makeParam(1),
        start: vi.fn((t = 0) => {
          rec.startedAt = t;
        }),
        stop: vi.fn(),
      };
    }),
    createOscillator: vi.fn(() => {
      const base = trackNode('oscillator');
      const rec = {
        type: 'sine',
        startedAt: null as number | null,
        stoppedAt: null as number | null,
        freqValues: [] as number[],
        detuneValues: [] as number[],
      };
      oscillators.push(rec);
      const detuneParam = makeParam(0, (v) => rec.detuneValues.push(v));
      Object.defineProperty(detuneParam, 'value', {
        get: () => rec.detuneValues[rec.detuneValues.length - 1] ?? 0,
        set: (v: number) => {
          rec.detuneValues.push(v);
        },
        configurable: true,
      });
      return {
        ...base,
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: makeParam(440, (v) => rec.freqValues.push(v)),
        detune: detuneParam,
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
    ramps,
    createdNodes,
    oscillators,
    filters,
    compressors,
    buffersCreated,
    bufferSources,
    delays,
    convolvers,
    panners,
    connections,
  };
}

function readCodexFile(name: string): string {
  const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
  return readFileSync(resolve(cwd, 'src/codex', name), 'utf8');
}

describe('codexMusic v10.1 — phone mastering & harmonic depth', () => {
  it('exposes phone-speaker mastering config anchored at ~140 Hz HPF with limiter and makeup gain', () => {
    expect(MASTER_MUSIC_GAIN).toBe(0.16);
    expect(PHONE_MASTERING_CONFIG.highpassHz).toBeGreaterThanOrEqual(135);
    expect(PHONE_MASTERING_CONFIG.highpassHz).toBeLessThanOrEqual(150);
    expect(PHONE_MASTERING_CONFIG.warmthGainDb).toBeGreaterThan(0);
    expect(PHONE_MASTERING_CONFIG.presenceGainDb).toBeGreaterThan(0);
    expect(PHONE_MASTERING_CONFIG.antiBuzzGainDb).toBeLessThan(0);
    expect(PHONE_MASTERING_CONFIG.compressorRatio).toBeGreaterThanOrEqual(4);
    expect(PHONE_MASTERING_CONFIG.makeupGain).toBeGreaterThan(1.5);
  });

  it('defines distinct 4-bar chord progressions for all 9 scenes (especially axiom_shop and gacha)', () => {
    for (const scene of MUSIC_SCENES) {
      const prog = SCENE_CHORD_PROGRESSIONS[scene];
      expect(prog, `missing progression for ${scene}`).toHaveLength(4);
      for (const bar of prog) {
        expect(bar.bassHz).toBeGreaterThanOrEqual(65);
        expect(bar.chordHz.length).toBeGreaterThanOrEqual(3);
      }
    }

    const shop0 = getSceneBarChord('axiom_shop', 0);
    const shop1 = getSceneBarChord('axiom_shop', 1);
    const shopWrap = getSceneBarChord('axiom_shop', 4);
    expect(shop0.bassHz).not.toBe(shop1.bassHz);
    expect(shopWrap).toEqual(shop0);

    const gacha0 = getSceneBarChord('gacha', 0);
    const gacha2 = getSceneBarChord('gacha', 2);
    expect(gacha0.chordHz).not.toEqual(gacha2.chordHz);
  });

  it('builds HPF, EQ, glue compressor, safety limiter, and stereo chorus delays on non-ECO DR12 mode', () => {
    const mock = makeMockAudioContext('running');
    const engine = new CodexMusicEngine({ audioContext: mock.ctx, ecoMode: false });

    const subHpf = mock.filters.find((f) => f.type === 'highpass' && Math.abs(f.frequencyValue - 28) < 0.5);
    expect(subHpf).toBeDefined();

    const peakingFilters = mock.filters.filter((f) => f.type === 'peaking');
    expect(peakingFilters.length).toBeGreaterThanOrEqual(4);
    expect(mock.compressors.length).toBe(2);
    expect(mock.compressors[1].ratio).toBeGreaterThanOrEqual(4);
    expect(mock.delays.length).toBeGreaterThanOrEqual(2);

    engine.setScene('axiom_shop');
    const padLpf = mock.filters.find((f) => f.type === 'lowpass' && f.frequencyValue > 500);
    expect(padLpf).toBeDefined();

    engine.dispose();
  });

  it('skips vinyl and delay nodes in ECO mode and never ramps exponentially to 0', () => {
    const mock = makeMockAudioContext('running');
    const scheduled: Array<() => void> = [];
    let fakeNow = 1000;

    const engine = new CodexMusicEngine({
      audioContext: mock.ctx,
      ecoMode: true,
      nowMsFn: () => fakeNow,
      setTimeoutFn: (cb) => {
        scheduled.push(cb);
        return scheduled.length as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeoutFn: () => {},
    });

    expect(mock.delays).toHaveLength(0);
    engine.setScene('gacha');
    engine.start();

    // Advance lookahead ticks to schedule bar 0 steps
    for (let i = 0; i < 4; i++) {
      fakeNow += 28;
      mock.raw.currentTime += 0.12;
      const fn = scheduled.shift();
      fn?.();
    }

    expect(mock.oscillators.length).toBeGreaterThan(6);
    const expRamps = mock.ramps.filter((r) => r.method === 'exponentialRampToValueAtTime');
    expect(expRamps.length).toBeGreaterThan(0);
    for (const r of expRamps) {
      expect(r.value).toBeGreaterThanOrEqual(EXP_RAMP_FLOOR);
    }

    engine.onGachaOpen(1.2);
    engine.onRareCardFlip('mythic');
    for (const r of mock.ramps.filter((x) => x.method === 'exponentialRampToValueAtTime')) {
      expect(r.value).toBeGreaterThanOrEqual(EXP_RAMP_FLOOR);
    }

    engine.dispose();
  });

  it('pauses scheduler safely when AudioContext becomes interrupted and resumes when running', () => {
    const mock = makeMockAudioContext('suspended');
    const cleared: unknown[] = [];
    const scheduled: Array<() => void> = [];

    const engine = new CodexMusicEngine({
      audioContext: mock.ctx,
      setTimeoutFn: (cb) => {
        scheduled.push(cb);
        return scheduled.length as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeoutFn: (id) => {
        cleared.push(id);
      },
    });

    engine.start();
    expect(mock.raw.resume).toHaveBeenCalled();

    mock.raw.dispatchStateChange('interrupted');
    expect(cleared.length).toBeGreaterThanOrEqual(1);

    mock.raw.dispatchStateChange('running');
    expect(scheduled.length).toBeGreaterThanOrEqual(2);

    engine.dispose();
  });
});

describe('codexSfx v10.1 — tactile pure Web Audio SFX', () => {
  it('defines safe mono phone mastering config and escalating rarity reveal profiles', () => {
    expect(SFX_MASTERING_CONFIG.highpassHz).toBeGreaterThanOrEqual(135);
    expect(SFX_MASTERING_CONFIG.highpassHz).toBeLessThanOrEqual(150);
    expect(SFX_MASTERING_CONFIG.compressorRatio).toBeGreaterThanOrEqual(4);

    // Tear filter sweeps monotonically upward with clamped [0, 1] progress
    expect(computeTearFreqHz(-0.5)).toBe(computeTearFreqHz(0));
    expect(computeTearFreqHz(1.5)).toBe(computeTearFreqHz(1));
    expect(computeTearFreqHz(0.5)).toBeGreaterThan(computeTearFreqHz(0));
    expect(computeTearFreqHz(1)).toBeGreaterThan(computeTearFreqHz(0.5));

    const profiles = CARD_RARITIES.map((r) => getCardRevealProfile(r));
    expect(profiles[0].notesHz.length).toBeLessThan(profiles[1].notesHz.length);
    expect(profiles[1].notesHz.length).toBeLessThan(profiles[2].notesHz.length);
    expect(profiles[2].notesHz.length).toBeLessThan(profiles[3].notesHz.length);
    expect(profiles[3].decaySec).toBeGreaterThan(profiles[0].decaySec);
  });

  it('safely no-ops without crashing when AudioContext is null or disabled', () => {
    const sfx = new CodexSfxEngine(() => null);
    expect(() => {
      sfx.playTearProgress(0.3);
      sfx.playPackOpen('standard');
      sfx.playPackOpen('theme');
      sfx.playCardPreDrop('mythic');
      sfx.playCardFlip('mythic', true);
      sfx.playPurchaseConfirm('offer');
      sfx.playQuestClaim();
      sfx.playUiTick('tab');
      sfx.playSynthesisPhase('seal');
      sfx.resetTearState();
    }).not.toThrow();

    const mock = makeMockAudioContext('running');
    const muted = new CodexSfxEngine(() => mock.ctx);
    muted.setEnabled(false);
    muted.playPackOpen('standard');
    muted.playCardFlip('epic');
    muted.playSynthesisPhase('seal');
    expect(mock.oscillators).toHaveLength(0);
    expect(mock.bufferSources).toHaveLength(0);
  });

  it('reuses cached buffers, routes through HPF + limiter, and never ramps exponentially to 0', () => {
    const mock = makeMockAudioContext('interrupted');
    let nowMs = 1000;
    const sfx = new CodexSfxEngine(() => mock.ctx, { nowMsFn: () => nowMs });

    sfx.playTearProgress(0.1);
    expect(mock.raw.resume).toHaveBeenCalled();

    // Dragging too fast inside throttle window should not spam extra tear bursts
    const burstsAfterFirst = mock.bufferSources.length;
    nowMs += 10;
    sfx.playTearProgress(0.12);
    expect(mock.bufferSources.length).toBe(burstsAfterFirst);

    nowMs += 80;
    sfx.playTearProgress(0.45);
    expect(mock.bufferSources.length).toBeGreaterThan(burstsAfterFirst);

    // Confirm HPF ~140Hz & compressor limiter created once and buffers cached
    expect(mock.filters.some((f) => f.type === 'highpass' && f.frequencyValue >= 135)).toBe(true);
    expect(mock.compressors.length).toBe(1);
    const initialBufferCount = mock.buffersCreated.length;

    sfx.playPackOpen('theme');
    sfx.playCardPreDrop('mythic');
    sfx.playCardFlip('common');
    const oscAfterCommon = mock.oscillators.length;
    sfx.playCardFlip('mythic', true);
    expect(mock.oscillators.length - oscAfterCommon).toBeGreaterThan(4);

    sfx.playPurchaseConfirm('offer');
    sfx.playPurchaseConfirm('freeze');
    sfx.playPurchaseConfirm('shard');
    sfx.playQuestClaim();
    sfx.playUiTick('tab');
    sfx.playUiTick('select');
    sfx.playUiTick('reroll');
    sfx.playUiTick('error');
    for (const step of SYNTHESIS_STEPS) {
      sfx.playSynthesisPhase(step);
    }

    // Buffers are cached per AudioContext (zero per-event allocation)
    expect(mock.buffersCreated.length).toBe(initialBufferCount);

    for (const r of mock.ramps.filter((x) => x.method === 'exponentialRampToValueAtTime')) {
      expect(r.value).toBeGreaterThanOrEqual(EXP_RAMP_FLOOR);
    }
  });

  it('uses lighter synthesis in ECO mode and avoids forbidden APIs in codexSfx.ts', () => {
    const mockFull = makeMockAudioContext('running');
    const full = new CodexSfxEngine(() => mockFull.ctx);
    full.setEcoMode(false);
    full.playCardFlip('mythic');

    const mockEco = makeMockAudioContext('running');
    const eco = new CodexSfxEngine(() => mockEco.ctx);
    eco.setEcoMode(true);
    eco.playCardFlip('mythic');

    expect(mockEco.oscillators.length).toBeLessThanOrEqual(mockFull.oscillators.length);
    expect(mockEco.bufferSources.length).toBeLessThanOrEqual(mockFull.bufferSources.length);

    const src = readCodexFile('codexSfx.ts');
    expect(src).not.toMatch(/new\s+AudioContext\b/);
    expect(src).not.toMatch(/\bsetInterval\b/);
    expect(src).not.toContain("'legendary'");
    expect(src).toContain('getSharedAudioContext');
    expect(src).toContain('interrupted');
    expect(src).toContain('visibilityState');
  });
});

describe('CodexHub audio boot, suspended unlock & recovery', () => {
  it('reports button OFF while AudioContext is suspended and resumes on first gesture instead of requiring Off->On', () => {
    const mock = makeMockAudioContext('suspended');
    let allowUnlock = false;
    mock.raw.resume = vi.fn(() => {
      if (!allowUnlock) {
        // Simulate browser blocking autoplay before user gesture
        return Promise.reject(new Error('Autoplay blocked'));
      }
      mock.raw.state = 'running';
      mock.raw.dispatchStateChange('running');
      return Promise.resolve();
    });

    let uiAudioState: CodexAudioState = 'idle';
    let createdEngine: CodexMusicEngine | null = null;
    const ensureEngine = () => {
      if (!createdEngine) {
        createdEngine = new CodexMusicEngine({ audioContext: mock.ctx, ecoMode: true });
      }
      return createdEngine;
    };

    // 1. Enter CodexHub from Home when AudioContext is suspended and autoplay blocks resume
    tryStartCodexAudioOnGesture({
      musicEnabled: true,
      getContext: () => mock.ctx,
      ensureEngine,
      onAudioState: (s) => {
        uiAudioState = s;
      },
    });

    expect(createdEngine).not.toBeNull();
    const initialResumeCalls = mock.raw.resume.mock.calls.length;
    expect(initialResumeCalls).toBeGreaterThanOrEqual(1);
    expect(uiAudioState).toBe('suspended');
    // Button must NOT falsely show ON while suspended
    expect(isCodexAudioActuallyPlaying(true, uiAudioState)).toBe(false);
    // Clicking the button while suspended should resume, NOT turn music off
    expect(resolveCodexMusicToggleAction(true, uiAudioState)).toBe('resume');

    // 2. First pointer/click gesture inside CodexHub allows AudioContext.resume()
    allowUnlock = true;
    tryStartCodexAudioOnGesture({
      musicEnabled: true,
      getContext: () => mock.ctx,
      ensureEngine,
      onAudioState: (s) => {
        uiAudioState = s;
      },
    });

    expect(mock.raw.resume.mock.calls.length).toBeGreaterThan(initialResumeCalls);
    expect(uiAudioState).toBe('running');
    expect(isCodexAudioActuallyPlaying(true, uiAudioState)).toBe(true);
    expect(resolveCodexMusicToggleAction(true, uiAudioState)).toBe('turn_off');

    (createdEngine as CodexMusicEngine | null)?.dispose();
  });

  it('wires mount boot, statechange sync, unlock listeners, and visibility recovery in CodexHub.tsx without bumping CACHE_VERSION', () => {
    const hubSrc = readCodexFile('CodexHub.tsx');
    expect(hubSrc).toContain('tryStartCodexAudioOnGesture');
    expect(hubSrc).toContain('isCodexAudioActuallyPlaying');
    expect(hubSrc).toContain('resolveCodexMusicToggleAction');
    expect(hubSrc).toContain("addEventListener('pointerdown'");
    expect(hubSrc).toContain("addEventListener('click'");
    expect(hubSrc).toContain("addEventListener('visibilitychange'");
    expect(hubSrc).toContain("addEventListener?.('statechange'");
    expect(hubSrc).toContain('data-audio-state={audioState}');
    expect(hubSrc).toContain('musicEnabledRef.current = false;');
    expect(hubSrc).toContain('musicEnabledRef.current = true;');

    const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
    const ambientSrc = readFileSync(resolve(cwd, 'src/utils/ambientAudio.ts'), 'utf8');
    expect(ambientSrc).toContain("ctxState === 'interrupted'");
  });

  it('catches rejected resume() in CodexMusicEngine and CodexSfxEngine and guards scheduling while suspended', async () => {
    const mock = makeMockAudioContext('suspended');
    mock.raw.resume = vi.fn(() => Promise.reject(new Error('blocked')));

    const scheduled: Array<() => void> = [];
    const engine = new CodexMusicEngine({
      audioContext: mock.ctx,
      ecoMode: true,
      setTimeoutFn: (cb) => {
        scheduled.push(cb);
        return scheduled.length as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeoutFn: () => {},
    });

    engine.setScene('axiom_shop');
    // Switching zone while suspended must not pile up chord oscillators
    expect(mock.oscillators.filter((o) => o.startedAt !== null)).toHaveLength(1); // only driftLfo

    engine.start();
    // Flush lookahead tick while still suspended — must not schedule music notes
    const tick = scheduled.shift();
    tick?.();
    expect(mock.oscillators.filter((o) => o.startedAt !== null)).toHaveLength(1);

    const sfx = new CodexSfxEngine(() => mock.ctx);
    expect(() => sfx.playUiTick('select')).not.toThrow();

    await Promise.resolve();
    engine.dispose();
  });
});

describe('codexMusic v10.2a — timbre, warmth & organic space', () => {
  it('defines warm, anti-harsh synthesis parameters in TIMBRE_CONFIG', () => {
    expect(TIMBRE_CONFIG.padDetuneCents).toBeGreaterThanOrEqual(4);
    expect(TIMBRE_CONFIG.padDetuneCents).toBeLessThanOrEqual(14);
    expect(TIMBRE_CONFIG.rhodesModIndex).toBeGreaterThan(0);
    expect(TIMBRE_CONFIG.rhodesModIndex).toBeLessThan(0.4);
    expect(TIMBRE_CONFIG.rhodesStrumSec).toBeGreaterThanOrEqual(0.01);
    expect(TIMBRE_CONFIG.pluckAttackSec).toBeGreaterThanOrEqual(0.012);
    expect(TIMBRE_CONFIG.pluckModRatio).toBe(2);
    expect(TIMBRE_CONFIG.reverbDurationSec).toBeGreaterThanOrEqual(1.8);
    expect(TIMBRE_CONFIG.highShelfGainDb).toBeLessThan(0);
    expect(PHONE_MASTERING_CONFIG.antiBuzzGainDb).toBeLessThanOrEqual(-3.5);
  });

  it('builds a decorrelated, mono-safe, smoothly decaying stereo warm hall impulse response', () => {
    const mock = makeMockAudioContext('running');
    const ir = buildWarmHallImpulse(mock.ctx, 2.2);

    expect(ir.numberOfChannels).toBe(2);
    const L = ir.getChannelData(0);
    const R = ir.getChannelData(1);
    expect(L.length).toBeGreaterThan(mock.ctx.sampleRate * 2);

    let earlyPeak = 0;
    let bodySumSq = 0;
    let tailSumSq = 0;
    let sumSqL = 0;
    let sumSqR = 0;
    let diffCount = 0;

    const fadeSamples = Math.floor(mock.ctx.sampleRate * 0.008);
    const bodyStart = Math.floor(L.length * 0.04);
    const bodyEnd = Math.floor(L.length * 0.25);
    const tailStart = Math.floor(L.length * 0.75);

    let allFinite = true;
    for (let i = 0; i < L.length; i++) {
      if (!Number.isFinite(L[i]) || !Number.isFinite(R[i])) allFinite = false;
      if (i < fadeSamples) earlyPeak = Math.max(earlyPeak, Math.abs(L[i]));
      if (i >= bodyStart && i < bodyEnd) bodySumSq += L[i] * L[i];
      if (i >= tailStart) tailSumSq += L[i] * L[i];
      sumSqL += L[i] * L[i];
      sumSqR += R[i] * R[i];
      if (Math.abs(L[i] - R[i]) > 1e-5) diffCount++;
    }
    expect(allFinite).toBe(true);

    const bodyRms = Math.sqrt(bodySumSq / Math.max(1, bodyEnd - bodyStart));
    const tailRms = Math.sqrt(tailSumSq / Math.max(1, L.length - tailStart));
    const rmsL = Math.sqrt(sumSqL / L.length);
    const rmsR = Math.sqrt(sumSqR / R.length);

    expect(rmsL).toBeGreaterThan(0.01);
    expect(tailRms).toBeLessThan(bodyRms * 0.25);
    expect(Math.abs(rmsL - rmsR) / rmsL).toBeLessThan(0.25);
    expect(diffCount).toBeGreaterThan(L.length * 0.5);
    expect(earlyPeak).toBeLessThan(0.6);
  });

  it('adds warm hall convolver, highshelf roll-off, detuned pad voices, staggered Rhodes & clean dispose on non-ECO mode', () => {
    const mock = makeMockAudioContext('running');
    const scheduled: Array<() => void> = [];
    let fakeNow = 1000;

    const engine = new CodexMusicEngine({
      audioContext: mock.ctx,
      ecoMode: false,
      nowMsFn: () => fakeNow,
      setTimeoutFn: (cb) => {
        scheduled.push(cb);
        return scheduled.length as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeoutFn: () => {},
    });

    expect(mock.convolvers).toHaveLength(1);
    expect(mock.convolvers[0].buffer).not.toBeNull();
    expect(mock.filters.some((f) => f.type === 'highshelf' && f.gainValue < 0)).toBe(true);
    // Reverb/delay return must NOT loop through WaveShaper distortion; connect into EQ stage (biquad)
    expect(mock.connections.filter((c) => c.from === 'convolver' && c.to === 'biquad').length).toBeGreaterThanOrEqual(1);

    engine.setScene('geometry');
    engine.start();
    fakeNow += 28;
    mock.raw.currentTime += 0.12;
    scheduled.shift()?.();

    const activeOscs = mock.oscillators.filter((o) => o.startedAt !== null);
    // Detuned pad pairs produce non-zero detune offsets for chorus warmth
    const detunedOscs = activeOscs.filter((o) => o.detuneValues.some((d) => Math.abs(d) >= 3));
    expect(detunedOscs.length).toBeGreaterThanOrEqual(4);

    // Subtle stereo panning used on headphones while staying mono-safe
    expect(mock.panners.some((p) => Math.abs(p.panValue) > 0.05 && Math.abs(p.panValue) < 0.6)).toBe(true);

    // Humanized micro-strum: distinct note start times inside bar 0
    const distinctStartTimes = new Set(activeOscs.map((o) => Math.round((o.startedAt ?? 0) * 1000)));
    expect(distinctStartTimes.size).toBeGreaterThanOrEqual(2);

    // DR12 Warm Round Bass & Juno Chorus LFO use triangle oscillators safely filtered/shaped
    expect(activeOscs.some((o) => o.type === 'sawtooth')).toBe(true);
    expect(activeOscs.some((o) => o.type === 'triangle')).toBe(true);

    // Safe dispose disconnects convolver cleanly
    engine.dispose();
    expect(mock.convolvers[0].disconnected).toBe(true);
    expect(mock.convolvers[0].buffer).toBeNull();
  });

  it('keeps ECO mode lightweight (no convolver/delay/panners, 1 idle osc) yet still warm', () => {
    const mock = makeMockAudioContext('running');
    const scheduled: Array<() => void> = [];
    let fakeNow = 1000;

    const engine = new CodexMusicEngine({
      audioContext: mock.ctx,
      ecoMode: true,
      nowMsFn: () => fakeNow,
      setTimeoutFn: (cb) => {
        scheduled.push(cb);
        return scheduled.length as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeoutFn: () => {},
    });

    expect(mock.convolvers).toHaveLength(0);
    expect(mock.delays).toHaveLength(0);
    expect(mock.panners).toHaveLength(0);
    expect(mock.oscillators.filter((o) => o.startedAt !== null)).toHaveLength(1);

    engine.setScene('axiom_shop');
    engine.start();
    fakeNow += 28;
    mock.raw.currentTime += 0.12;
    scheduled.shift()?.();

    const activeOscs = mock.oscillators.filter((o) => o.startedAt !== null);
    // Still uses warm detuned subtle offset and rounded sine bass overtone (no nasal triangle)
    expect(activeOscs.some((o) => o.detuneValues.some((d) => Math.abs(d) > 0))).toBe(true);
    expect(activeOscs.some((o) => o.type === 'triangle')).toBe(false);

    const expRamps = mock.ramps.filter((r) => r.method === 'exponentialRampToValueAtTime');
    for (const r of expRamps) {
      expect(r.value).toBeGreaterThanOrEqual(EXP_RAMP_FLOOR);
    }

    engine.dispose();
  });
});

describe('codexMusic v10.2b — phrasing, human feel & emotional character', () => {
  it('defines distinct emotional character profiles for reading hall, axiom_shop, gacha, and synthesis (history)', () => {
    expect(PHRASING_CONFIG.phraseBars).toBe(8);
    expect(PHRASING_CONFIG.arcBars).toBe(16);
    expect(PHRASING_CONFIG.maxMicroTimingSec).toBeGreaterThan(0.004);
    expect(PHRASING_CONFIG.maxMicroTimingSec).toBeLessThanOrEqual(0.02);

    for (const scene of MUSIC_SCENES) {
      const ch = SCENE_CHARACTERS[scene];
      expect(ch, `missing character for ${scene}`).toBeDefined();
      expect(ch.breathRestRatio).toBeGreaterThan(0);
      expect(ch.breathRestRatio).toBeLessThan(0.85);
      expect(ch.filterArchMul[1]).toBeGreaterThan(ch.filterArchMul[0]);
      expect(ch.velocityRange[1]).toBeGreaterThan(ch.velocityRange[0]);
    }

    expect(SCENE_CHARACTERS.history.family).toBe('synthesis');
    expect(SCENE_CHARACTERS.history.compStyle).toBe('ceremonial');
    expect(SCENE_CHARACTERS.axiom_shop.family).toBe('shop');
    expect(SCENE_CHARACTERS.axiom_shop.compStyle).toBe('lounge');
    expect(SCENE_CHARACTERS.gacha.family).toBe('gacha');
    expect(SCENE_CHARACTERS.gacha.compStyle).toBe('anticipation');
    expect(SCENE_CHARACTERS.arithmetic.family).toBe('reading');
    expect(SCENE_CHARACTERS.geometry.family).toBe('reading');

    // Synthesis (history) has more breathing room & darker velvet ceiling than gacha
    expect(SCENE_CHARACTERS.history.breathRestRatio).toBeGreaterThan(SCENE_CHARACTERS.gacha.breathRestRatio);
    expect(SCENE_CHARACTERS.history.filterArchMul[1]).toBeLessThan(SCENE_CHARACTERS.gacha.filterArchMul[1]);
    // Axiom shop stays refined and inviting (not louder than gacha peak)
    expect(SCENE_CHARACTERS.axiom_shop.velocityRange[1]).toBeLessThanOrEqual(SCENE_CHARACTERS.gacha.velocityRange[1]);
  });

  it('evolves harmony across a 16-bar arc instead of repeating the exact same 4 bars', () => {
    for (const scene of MUSIC_SCENES) {
      const bar0 = getEvolvingBarChord(scene, 0);
      expect(bar0).toEqual(getSceneBarChord(scene, 0));

      let variationDiffCount = 0;
      for (let b = 0; b < 4; b++) {
        const aBar = getEvolvingBarChord(scene, b);
        const bSectionBar = getEvolvingBarChord(scene, b + 8);
        const aPrimeBar = getEvolvingBarChord(scene, b + 4);
        const sameAsA =
          JSON.stringify(aBar) === JSON.stringify(bSectionBar) &&
          JSON.stringify(aBar) === JSON.stringify(aPrimeBar);
        if (!sameAsA) variationDiffCount += 1;
      }
      expect(variationDiffCount, `${scene} must evolve beyond a 4-bar loop`).toBeGreaterThanOrEqual(2);

      // Next 16-bar cycle wraps cleanly
      expect(getEvolvingBarChord(scene, 16)).toEqual(getEvolvingBarChord(scene, 0));
    }
  });

  it('curves macro phase density and brightness smoothly without hard step jumps', () => {
    const cycleSec = 60;
    const beforeBoundary = computeMacroPhase(9.99, cycleSec);
    const afterBoundary = computeMacroPhase(10.01, cycleSec);
    expect(beforeBoundary.phase).toBe('intro');
    expect(afterBoundary.phase).toBe('groove');
    expect(Math.abs(afterBoundary.density - beforeBoundary.density)).toBeLessThan(0.05);
    expect(Math.abs(afterBoundary.brightness - beforeBoundary.brightness)).toBeLessThan(0.05);

    // Mini-climax peak in bloom is higher than quiet drift
    const bloom = computeMacroPhase(25, cycleSec);
    const drift = computeMacroPhase(45, cycleSec);
    expect(bloom.density).toBeGreaterThan(drift.density);
    expect(bloom.brightness).toBeGreaterThan(drift.brightness);
  });

  it('generates question-answer motif sentences with breathing rests and cross-cycle variation', () => {
    const m0 = buildMotifPhrase('geometry', 'lydian', 0, 2026);
    const m1 = buildMotifPhrase('geometry', 'lydian', 1, 2026);

    expect(m0.bars).toBe(8);
    expect(m0.events.length).toBeGreaterThanOrEqual(6);

    const questionEvents = m0.events.filter((e) => e.role === 'question' || e.role === 'question_echo');
    const answerEvents = m0.events.filter((e) => e.role === 'answer' || e.role === 'answer_cadence');
    expect(questionEvents.length).toBeGreaterThan(0);
    expect(answerEvents.length).toBeGreaterThan(0);

    // Question & answer are not identical pitch copies
    const qDegrees = m0.events.filter((e) => e.role === 'question').map((e) => e.degree);
    const aDegrees = m0.events.filter((e) => e.role === 'answer').map((e) => e.degree);
    expect(aDegrees).not.toEqual(qDegrees);

    // Intentional breathing space at the cadence tail of bar 7
    const bar7TailEvents = m0.events.filter((e) => e.bar === 7 && e.step >= 10);
    expect(bar7TailEvents).toHaveLength(0);

    // Cycle 1 varies from Cycle 0 (no robotic verbatim loop)
    const sig0 = m0.events.map((e) => `${e.bar}:${e.step}:${e.degree}`).join('|');
    const sig1 = m1.events.map((e) => `${e.bar}:${e.step}:${e.degree}`).join('|');
    expect(sig1).not.toBe(sig0);

    // Synthesis (history) stays noticeably sparser than gacha
    const synthM = buildMotifPhrase('history', 'majPent', 0, 2026);
    const gachaM = buildMotifPhrase('gacha', 'lydian', 0, 2026);
    expect(synthM.events.length).toBeLessThan(gachaM.events.length);
  });

  it('applies bounded micro-timing, phrase arch dynamics, and expressive brightness variation', () => {
    const peakArch = computePhraseArch(0.5);
    const startArch = computePhraseArch(0.0);
    const endArch = computePhraseArch(0.98);
    expect(peakArch).toBeGreaterThan(startArch);
    expect(peakArch).toBeGreaterThan(endArch);

    const peakHuman = computeHumanizedNote({
      scene: 'geometry',
      role: 'pluck',
      step: 0,
      phrasePos: 0.48,
      contourDir: 1,
      randomSigned: 0.25,
    });
    const tailHuman = computeHumanizedNote({
      scene: 'geometry',
      role: 'pluck',
      step: 14,
      phrasePos: 0.96,
      contourDir: -1,
      randomSigned: 0.25,
    });

    expect(Math.abs(peakHuman.timeOffsetSec)).toBeLessThanOrEqual(PHRASING_CONFIG.maxMicroTimingSec);
    expect(Math.abs(tailHuman.timeOffsetSec)).toBeLessThanOrEqual(PHRASING_CONFIG.maxMicroTimingSec);
    expect(peakHuman.velocity).toBeGreaterThan(tailHuman.velocity);
    expect(peakHuman.brightnessMul).toBeGreaterThan(tailHuman.brightnessMul);

    // Rising peak leans slightly more forward than settling resolution
    expect(peakHuman.timeOffsetSec).toBeLessThan(tailHuman.timeOffsetSec);
  });

  it('schedules rising anticipation on gacha open, soft bright bloom on mythic reveal, and safe smooth scene transitions', () => {
    const mock = makeMockAudioContext('running');
    const scheduled: Array<() => void> = [];
    let fakeNow = 1000;

    const engine = new CodexMusicEngine({
      audioContext: mock.ctx,
      ecoMode: false,
      nowMsFn: () => fakeNow,
      setTimeoutFn: (cb) => {
        scheduled.push(cb);
        return scheduled.length as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeoutFn: () => {},
    });

    engine.setScene('axiom_shop');
    engine.start();

    // Advance enough ticks to traverse multiple bars and verify non-monotonous dynamic phrasing
    for (let i = 0; i < 40; i++) {
      fakeNow += 28;
      mock.raw.currentTime += 0.12;
      scheduled.shift()?.();
    }

    // Smooth cross-scene transition into synthesis (history) and gacha
    const rampsBeforeSwitch = mock.ramps.length;
    engine.setScene('history');
    expect(mock.ramps.length).toBeGreaterThan(rampsBeforeSwitch);

    // Gacha anticipation build adds soft ascending modal pulse notes (DR12 Celesta + Music Box)
    engine.setScene('gacha');
    const srcBeforeOpen = mock.bufferSources.length;
    engine.onGachaOpen(1.2);
    const srcAfterOpen = mock.bufferSources.length;
    expect(srcAfterOpen - srcBeforeOpen).toBeGreaterThanOrEqual(4);

    // Mythic reveal blooms richer and brighter than common (Fmaj13(#11) + Music Box twin-comb + Harp)
    const srcBeforeCommon = mock.bufferSources.length;
    engine.onRareCardFlip('common');
    const commonDelta = mock.bufferSources.length - srcBeforeCommon;

    const srcBeforeMythic = mock.bufferSources.length;
    engine.onRareCardFlip('mythic');
    const mythicDelta = mock.bufferSources.length - srcBeforeMythic;
    expect(mythicDelta).toBeGreaterThan(commonDelta * 2);

    // All exponential ramps strictly respect safety floor
    const expRamps = mock.ramps.filter((r) => r.method === 'exponentialRampToValueAtTime');
    for (const r of expRamps) {
      expect(r.value).toBeGreaterThanOrEqual(EXP_RAMP_FLOOR);
    }

    engine.dispose();
  });
});
