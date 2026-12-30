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
  SCENE_CHORD_PROGRESSIONS,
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
  const buffersCreated: Array<{ channels: number; length: number; sampleRate: number }> = [];
  const bufferSources: Array<{ loop: boolean; startedAt: number | null }> = [];
  const delays: Array<{ maxDelayTime: number }> = [];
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
      connect: vi.fn(),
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
    createPeriodicWave: vi.fn(() => ({})),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => {
      buffersCreated.push({ channels, length, sampleRate });
      const data = new Float32Array(length);
      return {
        getChannelData: () => data,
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
      };
      oscillators.push(rec);
      return {
        ...base,
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: makeParam(440, (v) => rec.freqValues.push(v)),
        detune: makeParam(0),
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

  it('builds HPF, EQ, makeup gain, compressor limiter, and filtered delay bus on non-ECO mode', () => {
    const mock = makeMockAudioContext('running');
    const engine = new CodexMusicEngine({ audioContext: mock.ctx, ecoMode: false });

    const hpf = mock.filters.find((f) => f.type === 'highpass');
    expect(hpf).toBeDefined();
    expect(hpf!.frequencyValue).toBeCloseTo(PHONE_MASTERING_CONFIG.highpassHz, 0);

    const peakingFilters = mock.filters.filter((f) => f.type === 'peaking');
    expect(peakingFilters.length).toBeGreaterThanOrEqual(2);
    expect(mock.compressors.length).toBeGreaterThanOrEqual(1);
    expect(mock.compressors[0].ratio).toBeGreaterThanOrEqual(4);
    expect(mock.delays.length).toBeGreaterThanOrEqual(1);

    engine.setScene('axiom_shop');
    const mainLpf = mock.filters.find((f) => f.type === 'lowpass' && f.frequencyValue > 1900);
    expect(mainLpf).toBeDefined();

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
