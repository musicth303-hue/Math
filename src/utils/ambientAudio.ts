import { DEFAULT_AMBIENT_MODE, normalizeAmbientMode } from '../engine/storage';
import type {
  AmbientMode,
  AmbientTrack,
  HubCategoryId,
  InputMode,
  SessionModeId,
} from '../engine/types';

export { DEFAULT_AMBIENT_MODE, normalizeAmbientMode };

export type AmbientScreen = 'home' | 'play' | 'summary';
export type AmbientCategory = HubCategoryId | 'instant' | null | undefined;
export type PlayableTrack = Exclude<AmbientTrack, 'off'>;

export interface AmbientContext {
  pref: AmbientMode;
  volume: number;
  soundEnabled: boolean;
  screen: AmbientScreen;
  category: AmbientCategory;
  isZen: boolean;
  paused: boolean;
  combo: number;
  remainingSec: number | null;
}

export interface AmbientSnapshot {
  track: AmbientTrack;
  bpm: number;
  unlocked: boolean;
  playing: boolean;
  paused: boolean;
  pageHidden: boolean;
}

export interface AmbientBeatEvent {
  kind: 'kick' | 'downbeat' | 'sparkle';
  intensity: number;
  track: PlayableTrack;
  delayMs: number;
}

export interface AmbientModeOption {
  id: AmbientMode;
  label: string;
  subtitle: string;
  accent: string;
}

export interface TrackProfile {
  id: PlayableTrack;
  baseBpm: number;
  urgentBpm: number;
  /** Offset ratio inside each 16th-note pair (0 = straight, 0.18 = laid-back chill-hop swing) */
  swing: number;
  baseCutoffHz: number;
  delayTimeSec: number;
  delaySendLevel: number;
  rimFreqHz: number;
  rimGain: number;
  kickGain: number;
  chordGain: number;
  bassGain: number;
  melodyGain: number;
  chords: readonly (readonly number[])[];
  bassRoots: readonly number[];
  /** Syncopated 16-step chord comping indices */
  chordSteps: readonly number[];
  /** Syncopated 16-step bass indices */
  bassSteps: readonly number[];
  kickSteps: readonly number[];
  rimSteps: readonly number[];
  tickSteps: readonly number[];
  melody: readonly (number | null)[];
  comboMelody: readonly (number | null)[];
  chimeScale: readonly number[];
}

export const DEFAULT_AMBIENT_VOLUME = 0.35;

/**
 * Small-speaker mastering chain calibrated for Android phone transducers:
 * - High-pass 115Hz removes sub-bass rattle & preserves compressor headroom
 * - Peaking +1.5dB @ 320Hz restores warm body
 * - Peaking -3.5dB @ 2.9kHz tames metallic phone-speaker harshness/buzz
 * - DynamicsCompressor prevents clipping peaks when voices coincide
 */
export const MASTERING_CONFIG = {
  highpassHz: 115,
  highpassQ: 0.65,
  warmthHz: 320,
  warmthGainDb: 1.5,
  warmthQ: 0.9,
  antiBuzzHz: 2900,
  antiBuzzGainDb: -3.5,
  antiBuzzQ: 1.4,
  compressorThresholdDb: -14,
  compressorKneeDb: 18,
  compressorRatio: 4,
  compressorAttackSec: 0.008,
  compressorReleaseSec: 0.14,
  pausedCutoffHz: 520,
  delayLowpassHz: 1900,
  delayFeedback: 0.22,
  delaySendLevel: 0.2,
  lookaheadMs: 25,
  scheduleAheadSec: 0.12,
} as const;

export const AMBIENT_MODE_OPTIONS: readonly AmbientModeOption[] = [
  { id: 'off', label: 'Tắt', subtitle: 'Im lặng', accent: '#64748B' },
  { id: 'auto', label: 'Tự động', subtitle: 'Theo màn chơi', accent: '#2DD4BF' },
  { id: 'breeze', label: 'Nắng', subtitle: 'Lo-Fi vui · 96', accent: '#22D3EE' },
  { id: 'marimba', label: 'Marimba', subtitle: 'Suy luận · 106', accent: '#FBBF24' },
  { id: 'groove', label: 'Tăng Tốc', subtitle: 'Phản xạ · 118', accent: '#FB7185' },
  { id: 'dew', label: 'Giọt Sương', subtitle: 'Trí nhớ · 84', accent: '#A78BFA' },
];

export const AMBIENT_TRACK_LABEL_MAP: ReadonlyMap<AmbientTrack, string> = new Map<
  AmbientTrack,
  string
>([
  ['off', 'Đang tắt'],
  ['breeze', 'Nắng Nhẹ'],
  ['marimba', 'Marimba Tươi'],
  ['groove', 'Đà Phản Xạ'],
  ['dew', 'Giọt Sương'],
]);

export const AMBIENT_TRACK_ACCENT_MAP: ReadonlyMap<AmbientTrack, string> = new Map<
  AmbientTrack,
  string
>([
  ['off', '#64748B'],
  ['breeze', '#22D3EE'],
  ['marimba', '#FBBF24'],
  ['groove', '#FB7185'],
  ['dew', '#A78BFA'],
]);

/**
 * Pure tonal musical profiles (ZERO noise buffers, ZERO harsh waves, ZERO static drones).
 * All progressions use bright major / maj9 voicings with smooth voice-leading.
 */
export const TRACK_PROFILES: Readonly<Record<PlayableTrack, TrackProfile>> = {
  // C Major Royal Road (Fmaj9 -> G6 -> Em11 -> Am9): sunny Nintendo chill-hop study beat
  breeze: {
    id: 'breeze',
    baseBpm: 96,
    urgentBpm: 106,
    swing: 0.18,
    baseCutoffHz: 2450,
    delayTimeSec: 0.3125,
    delaySendLevel: 0.2,
    rimFreqHz: 620,
    rimGain: 0.12,
    kickGain: 0.24,
    chordGain: 0.13,
    bassGain: 0.19,
    melodyGain: 0.12,
    chords: [
      [220.0, 261.63, 329.63, 392.0], // Fmaj9 upper (over F3)
      [246.94, 293.66, 329.63, 392.0], // G6 (over G3)
      [246.94, 293.66, 392.0, 440.0], // Em11 (over E3)
      [261.63, 329.63, 392.0, 493.88], // Am9 (over A3)
    ],
    bassRoots: [174.61, 196.0, 164.81, 220.0],
    chordSteps: [0, 6, 10],
    bassSteps: [0, 7, 10, 14],
    kickSteps: [0, 7, 10],
    rimSteps: [4, 12],
    tickSteps: [2, 6, 10, 14],
    melody: [
      523.25, null, null, 659.25,
      null, null, 587.33, null,
      523.25, null, 392.0, null,
      440.0, null, 523.25, null,
    ],
    comboMelody: [
      null, null, 783.99, null,
      null, 880.0, null, null,
      null, null, 783.99, null,
      null, 1046.5, null, null,
    ],
    chimeScale: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5],
  },

  // G Major bright wooden marimba ostinato (Gmaj7 -> Dadd9 -> Em9 -> Cadd9)
  marimba: {
    id: 'marimba',
    baseBpm: 106,
    urgentBpm: 118,
    swing: 0.06,
    baseCutoffHz: 2750,
    delayTimeSec: 0.283,
    delaySendLevel: 0.22,
    rimFreqHz: 780,
    rimGain: 0.1,
    kickGain: 0.2,
    chordGain: 0.09,
    bassGain: 0.17,
    melodyGain: 0.15,
    chords: [
      [246.94, 293.66, 369.99, 493.88], // Gmaj7 (over G3)
      [220.0, 293.66, 329.63, 369.99], // Dadd9 (over F#3)
      [246.94, 293.66, 329.63, 369.99], // Em9 (over E3)
      [246.94, 261.63, 293.66, 329.63], // Cadd9 (over C3)
    ],
    bassRoots: [196.0, 185.0, 164.81, 130.81],
    chordSteps: [0, 8],
    bassSteps: [0, 6, 8, 14],
    kickSteps: [0, 6, 8, 14],
    rimSteps: [2, 4, 10, 12],
    tickSteps: [3, 7, 11, 15],
    melody: [
      392.0, null, 493.88, null,
      587.33, null, 493.88, 659.25,
      null, 587.33, null, 493.88,
      440.0, null, 587.33, null,
    ],
    comboMelody: [
      783.99, null, null, null,
      987.77, null, null, null,
      783.99, null, 880.0, null,
      null, null, 987.77, null,
    ],
    chimeScale: [392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 987.77],
  },

  // D Major upbeat nu-disco arcade groove (Gmaj7 -> A6 -> F#m7 -> Bm7/D)
  groove: {
    id: 'groove',
    baseBpm: 118,
    urgentBpm: 130,
    swing: 0,
    baseCutoffHz: 2950,
    delayTimeSec: 0.254,
    delaySendLevel: 0.18,
    rimFreqHz: 880,
    rimGain: 0.13,
    kickGain: 0.26,
    chordGain: 0.12,
    bassGain: 0.2,
    melodyGain: 0.13,
    chords: [
      [246.94, 293.66, 369.99, 440.0], // Gmaj7 (over G3)
      [277.18, 329.63, 369.99, 440.0], // A6 (over A3)
      [220.0, 277.18, 329.63, 440.0], // F#m7 (over F#3)
      [246.94, 293.66, 369.99, 440.0], // Bm7/D (over D3)
    ],
    bassRoots: [196.0, 220.0, 185.0, 146.83],
    chordSteps: [2, 6, 10, 14],
    bassSteps: [0, 2, 4, 6, 8, 10, 12, 14],
    kickSteps: [0, 4, 8, 12],
    rimSteps: [4, 12],
    tickSteps: [2, 6, 10, 14],
    melody: [
      587.33, null, 739.99, null,
      null, 659.25, null, 587.33,
      493.88, null, 587.33, null,
      659.25, null, 739.99, null,
    ],
    comboMelody: [
      880.0, null, null, 987.77,
      null, null, 880.0, null,
      1174.66, null, null, 987.77,
      null, 880.0, null, null,
    ],
    chimeScale: [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66],
  },

  // C Major pure celesta droplets for working memory (Cmaj7 -> Fmaj7 -> Am7 -> G6)
  dew: {
    id: 'dew',
    baseBpm: 84,
    urgentBpm: 94,
    swing: 0,
    baseCutoffHz: 2650,
    delayTimeSec: 0.357,
    delaySendLevel: 0.28,
    rimFreqHz: 1046.5,
    rimGain: 0.06,
    kickGain: 0.14,
    chordGain: 0.1,
    bassGain: 0.14,
    melodyGain: 0.13,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7 (over C3)
      [261.63, 329.63, 349.23, 440.0], // Fmaj7 (over F3)
      [261.63, 329.63, 392.0, 440.0], // Am7 (over A3)
      [246.94, 293.66, 329.63, 392.0], // G6 (over G3)
    ],
    bassRoots: [130.81, 174.61, 220.0, 196.0],
    chordSteps: [0],
    bassSteps: [0, 8],
    kickSteps: [0, 8],
    rimSteps: [4, 12],
    tickSteps: [],
    melody: [
      523.25, null, null, null,
      659.25, null, 783.99, null,
      659.25, null, null, null,
      587.33, null, 523.25, null,
    ],
    comboMelody: [
      null, null, 1046.5, null,
      null, null, null, null,
      880.0, null, null, null,
      null, null, 783.99, null,
    ],
    chimeScale: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5],
  },
};

const MODE_AMBIENT_CATEGORY_MAP: ReadonlyMap<SessionModeId, HubCategoryId> = new Map<
  SessionModeId,
  HubCategoryId
>([
  ['arithmetic', 'reflex'],
  ['fractions', 'reflex'],
  ['raindrops', 'reflex'],
  ['compare', 'visual'],
  ['estimation', 'visual'],
  ['balance', 'visual'],
  ['angles', 'visual'],
  ['sequence', 'logic'],
  ['operators', 'logic'],
  ['game24', 'logic'],
  ['sumplete', 'logic'],
  ['mathler', 'logic'],
  ['calcudoku', 'logic'],
  ['algebra', 'hsg'],
  ['numtheory', 'hsg'],
  ['prime', 'hsg'],
  ['schulte', 'memory'],
  ['flash', 'memory'],
  ['nback', 'memory'],
  ['adaptive', 'all'],
]);

export function clampAmbientVolume(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_AMBIENT_VOLUME;
  }
  return Math.max(0, Math.min(1, value));
}

export function getAmbientCategoryForMode(
  mode: SessionModeId | null | undefined,
  inputMode?: InputMode,
  durationSec?: number | null
): HubCategoryId {
  if (!mode) return 'all';
  const isTimed = mode === 'raindrops' || (durationSec !== null && durationSec !== undefined);
  if (inputMode === 'instant' && isTimed) {
    return 'reflex';
  }
  return MODE_AMBIENT_CATEGORY_MAP.get(mode) ?? 'all';
}

export function resolveAmbientTrack(
  pref: AmbientMode,
  screen: AmbientScreen,
  category: AmbientCategory,
  isZen: boolean
): AmbientTrack {
  if (pref !== 'auto') {
    return pref;
  }
  if (screen === 'home' || screen === 'summary') {
    return 'breeze';
  }
  if (category === 'memory') {
    return 'dew';
  }
  if (isZen) {
    return 'breeze';
  }
  if (category === 'reflex' || category === 'instant') {
    return 'groove';
  }
  return 'marimba';
}

export function getTrackBpm(track: PlayableTrack, isUrgent: boolean): number {
  const profile = TRACK_PROFILES[track];
  return isUrgent ? profile.urgentBpm : profile.baseBpm;
}

/**
 * Computes exact duration of a 16th-note step with musical swing applied.
 * Even/odd pairs always sum to exactly one 8th note so BPM stays locked.
 */
export function getStepDurationSec(
  track: PlayableTrack,
  stepIndex: number,
  isUrgent: boolean
): number {
  const profile = TRACK_PROFILES[track];
  const bpm = getTrackBpm(track, isUrgent);
  const sixteenth = 60 / bpm / 4;
  const clampedSwing = Math.max(0, Math.min(0.3, profile.swing));
  return stepIndex % 2 === 0 ? sixteenth * (1 + clampedSwing) : sixteenth * (1 - clampedSwing);
}

/**
 * Perceptual volume curve calibrated so default 35% sounds warm & present
 * on small Android speakers without fighting SFX or clipping.
 */
export function computeEffectiveMasterGain(volume: number, paused: boolean): number {
  const safe = clampAmbientVolume(volume);
  if (safe <= 0.001) return 0;
  const curved = Math.pow(safe, 1.35) * 0.56;
  return paused ? curved * 0.48 : curved;
}

// ---------------------------------------------------------------------------
// Musical Groove Engine (100% pure Web Audio API, lookahead-scheduled)
// ---------------------------------------------------------------------------

type TrackListener = (track: AmbientTrack) => void;
type SnapshotListener = (snapshot: AmbientSnapshot) => void;
type BeatListener = (event: AmbientBeatEvent) => void;

const KICK_STEPS_MAP: ReadonlyMap<PlayableTrack, ReadonlySet<number>> = new Map(
  (Object.keys(TRACK_PROFILES) as PlayableTrack[]).map((k) => [k, new Set(TRACK_PROFILES[k].kickSteps)])
);
const RIM_STEPS_MAP: ReadonlyMap<PlayableTrack, ReadonlySet<number>> = new Map(
  (Object.keys(TRACK_PROFILES) as PlayableTrack[]).map((k) => [k, new Set(TRACK_PROFILES[k].rimSteps)])
);
const TICK_STEPS_MAP: ReadonlyMap<PlayableTrack, ReadonlySet<number>> = new Map(
  (Object.keys(TRACK_PROFILES) as PlayableTrack[]).map((k) => [k, new Set(TRACK_PROFILES[k].tickSteps)])
);
const CHORD_STEPS_MAP: ReadonlyMap<PlayableTrack, ReadonlySet<number>> = new Map(
  (Object.keys(TRACK_PROFILES) as PlayableTrack[]).map((k) => [k, new Set(TRACK_PROFILES[k].chordSteps)])
);
const BASS_STEPS_MAP: ReadonlyMap<PlayableTrack, ReadonlySet<number>> = new Map(
  (Object.keys(TRACK_PROFILES) as PlayableTrack[]).map((k) => [k, new Set(TRACK_PROFILES[k].bassSteps)])
);

class MusicalGrooveEngine {
  private ctx: AudioContext | null = null;
  private trackBus: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayWetGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;

  private activeTrack: PlayableTrack | null = null;
  private stepInLoop = 0;
  private nextStepTime = 0;
  private schedulerId: number | null = null;
  private suspendTimer: number | null = null;
  private trackSwitchTimer: number | null = null;

  private unlocked = false;
  private externalOwnerActive = false;
  private pageHidden = false;
  private visibilityBound = false;
  private lastTickedSec: number | null = null;
  private lastComboChime = 0;

  private lastSnapshotKey = '';
  private currentTrack: AmbientTrack = 'breeze';
  private trackListeners = new Set<TrackListener>();
  private snapshotListeners = new Set<SnapshotListener>();
  private beatListeners = new Set<BeatListener>();

  private state: AmbientContext = {
    pref: DEFAULT_AMBIENT_MODE,
    volume: DEFAULT_AMBIENT_VOLUME,
    soundEnabled: true,
    screen: 'home',
    category: 'all',
    isZen: false,
    paused: false,
    combo: 0,
    remainingSec: null,
  };

  getCurrentTrack(): AmbientTrack {
    return this.currentTrack;
  }

  private isUrgentState(): boolean {
    return (
      this.state.screen === 'play' &&
      !this.state.isZen &&
      !this.state.paused &&
      this.state.remainingSec !== null &&
      this.state.remainingSec <= 15 &&
      this.state.remainingSec > 0
    );
  }

  getSnapshot(): AmbientSnapshot {
    const targetTrack = this.getTargetTrack();
    const bpm = targetTrack === 'off' ? 0 : getTrackBpm(targetTrack, this.isUrgentState());
    const playing =
      targetTrack !== 'off' &&
      this.unlocked &&
      !this.pageHidden &&
      this.ctx !== null &&
      this.ctx.state === 'running';
    return {
      track: targetTrack,
      bpm,
      unlocked: this.unlocked,
      playing,
      paused: this.state.paused,
      pageHidden: this.pageHidden,
    };
  }

  subscribe(listener: TrackListener): () => void {
    this.trackListeners.add(listener);
    listener(this.currentTrack);
    return () => {
      this.trackListeners.delete(listener);
    };
  }

  subscribeState(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  subscribeBeat(listener: BeatListener): () => void {
    this.beatListeners.add(listener);
    return () => {
      this.beatListeners.delete(listener);
    };
  }

  private emitBeat(event: AmbientBeatEvent) {
    if (this.beatListeners.size === 0) return;
    for (const listener of this.beatListeners) {
      try {
        listener(event);
      } catch {
        // Never allow visual beat subscribers to interrupt audio scheduling
      }
    }
  }

  private emitState() {
    const snap = this.getSnapshot();
    const trackChanged = this.currentTrack !== snap.track;
    this.currentTrack = snap.track;
    if (trackChanged) {
      for (const listener of this.trackListeners) {
        try {
          listener(snap.track);
        } catch {
          // Ignore subscriber errors
        }
      }
    }
    const key = `${snap.track}|${snap.bpm}|${snap.unlocked}|${snap.playing}|${snap.paused}|${snap.pageHidden}`;
    if (key !== this.lastSnapshotKey) {
      this.lastSnapshotKey = key;
      for (const listener of this.snapshotListeners) {
        try {
          listener(snap);
        } catch {
          // Ignore subscriber errors
        }
      }
    }
  }

  private getTargetTrack(): AmbientTrack {
    if (!this.state.soundEnabled || clampAmbientVolume(this.state.volume) <= 0.001) {
      return 'off';
    }
    return resolveAmbientTrack(
      this.state.pref,
      this.state.screen,
      this.state.category,
      this.state.isZen
    );
  }

  private shouldPlay(): boolean {
    return (
      !this.externalOwnerActive &&
      this.getTargetTrack() !== 'off' &&
      !this.pageHidden &&
      this.unlocked
    );
  }

  private handlePageShow = () => {
    try {
      this.pageHidden = false;
      if (!this.ctx || !this.masterGain) {
        this.emitState();
        return;
      }
      this.cancelSuspend();
      const ctxState = this.ctx.state as string;
      if ((ctxState === 'suspended' || ctxState === 'interrupted') && this.shouldPlay()) {
        void this.ctx.resume().then(() => {
          this.resetClockToNow();
          this.ensureScheduler();
          this.applyDynamicParameters();
          this.emitState();
        }).catch(() => {});
      }
      this.emitState();
    } catch {
      // Ignore pageshow errors
    }
  };

  private handleVisibilityChange = () => {
    try {
      this.pageHidden = typeof document !== 'undefined' && document.hidden;
      if (!this.ctx || !this.masterGain) {
        this.emitState();
        return;
      }
      if (this.pageHidden) {
        this.stopScheduler();
        this.rampMasterGain(0, 0.06);
        this.scheduleSuspend(260);
      } else {
        this.cancelSuspend();
        const ctxState = this.ctx.state as string;
        if (this.shouldPlay()) {
          if (ctxState === 'suspended' || ctxState === 'interrupted') {
            void this.ctx.resume().then(() => {
              this.resetClockToNow();
              this.ensureScheduler();
              this.applyDynamicParameters();
              this.emitState();
            }).catch(() => {});
          } else if (ctxState === 'running') {
            this.resetClockToNow();
            this.ensureScheduler();
            this.applyDynamicParameters();
          }
        }
      }
      this.emitState();
    } catch {
      // Ignore visibility errors
    }
  };

  private bindVisibility() {
    if (this.visibilityBound || typeof document === 'undefined') return;
    try {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.addEventListener('pageshow', this.handlePageShow, { passive: true });
      }
      this.pageHidden = Boolean(document.hidden);
      this.visibilityBound = true;
    } catch {
      // Ignore restricted environments
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.unlocked) return null;
    try {
      if (typeof window === 'undefined') return null;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      if (!this.ctx) {
        const ctx = new AudioCtx();
        this.ctx = ctx;
        const now = ctx.currentTime;

        // Track bus feeds dry path + gentle filtered echo send
        const trackBus = ctx.createGain();
        trackBus.gain.setValueAtTime(1.0, now);

        const highpass = ctx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.setValueAtTime(MASTERING_CONFIG.highpassHz, now);
        highpass.Q.setValueAtTime(MASTERING_CONFIG.highpassQ, now);

        const warmth = ctx.createBiquadFilter();
        warmth.type = 'peaking';
        warmth.frequency.setValueAtTime(MASTERING_CONFIG.warmthHz, now);
        warmth.Q.setValueAtTime(MASTERING_CONFIG.warmthQ, now);
        warmth.gain.setValueAtTime(MASTERING_CONFIG.warmthGainDb, now);

        const antiBuzz = ctx.createBiquadFilter();
        antiBuzz.type = 'peaking';
        antiBuzz.frequency.setValueAtTime(MASTERING_CONFIG.antiBuzzHz, now);
        antiBuzz.Q.setValueAtTime(MASTERING_CONFIG.antiBuzzQ, now);
        antiBuzz.gain.setValueAtTime(MASTERING_CONFIG.antiBuzzGainDb, now);

        const masterFilter = ctx.createBiquadFilter();
        masterFilter.type = 'lowpass';
        masterFilter.frequency.setValueAtTime(TRACK_PROFILES.breeze.baseCutoffHz, now);
        masterFilter.Q.setValueAtTime(0.55, now);

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.0001, now);

        // Soft mastering compressor prevents clipping & harsh peaks on small speakers
        let dynamicsTarget: AudioNode = masterGain;
        if (typeof ctx.createDynamicsCompressor === 'function') {
          const compressor = ctx.createDynamicsCompressor();
          compressor.threshold.setValueAtTime(MASTERING_CONFIG.compressorThresholdDb, now);
          compressor.knee.setValueAtTime(MASTERING_CONFIG.compressorKneeDb, now);
          compressor.ratio.setValueAtTime(MASTERING_CONFIG.compressorRatio, now);
          compressor.attack.setValueAtTime(MASTERING_CONFIG.compressorAttackSec, now);
          compressor.release.setValueAtTime(MASTERING_CONFIG.compressorReleaseSec, now);
          compressor.connect(masterGain);
          dynamicsTarget = compressor;
        }

        // Warm low-passed slap delay for spacious modern puzzle-game polish
        const delayNode = ctx.createDelay(1.0);
        delayNode.delayTime.setValueAtTime(TRACK_PROFILES.breeze.delayTimeSec, now);
        const delayFilter = ctx.createBiquadFilter();
        delayFilter.type = 'lowpass';
        delayFilter.frequency.setValueAtTime(MASTERING_CONFIG.delayLowpassHz, now);
        const delayFeedback = ctx.createGain();
        delayFeedback.gain.setValueAtTime(MASTERING_CONFIG.delayFeedback, now);
        const delayWetGain = ctx.createGain();
        delayWetGain.gain.setValueAtTime(MASTERING_CONFIG.delaySendLevel, now);

        trackBus.connect(highpass);
        trackBus.connect(delayNode);
        delayNode.connect(delayFilter);
        delayFilter.connect(delayFeedback);
        delayFeedback.connect(delayNode);
        delayFilter.connect(delayWetGain);
        delayWetGain.connect(highpass);

        highpass.connect(warmth);
        warmth.connect(antiBuzz);
        antiBuzz.connect(masterFilter);
        masterFilter.connect(dynamicsTarget);
        masterGain.connect(ctx.destination);

        this.trackBus = trackBus;
        this.delayNode = delayNode;
        this.delayWetGain = delayWetGain;
        this.masterFilter = masterFilter;
        this.masterGain = masterGain;

        const handleCtxStateChange = () => {
          const nextState = ctx.state as string;
          if (nextState === 'running' && this.shouldPlay()) {
            this.resetClockToNow();
            this.ensureScheduler();
            this.applyDynamicParameters();
          }
          this.emitState();
        };
        ctx.addEventListener?.('statechange', handleCtxStateChange);
        const prevOnStateChange = ctx.onstatechange ?? null;
        try {
          ctx.onstatechange = function (ev) {
            handleCtxStateChange();
            if (typeof prevOnStateChange === 'function') {
              prevOnStateChange.call(this, ev);
            }
          };
        } catch {
          // Ignore read-only onstatechange hosts
        }
        this.bindVisibility();
      }

      const ctxState = this.ctx.state as string;
      if ((ctxState === 'suspended' || ctxState === 'interrupted') && this.shouldPlay()) {
        void this.ctx.resume().then(() => {
          this.resetClockToNow();
          this.applyDynamicParameters();
          this.emitState();
        }).catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private cancelSuspend() {
    if (this.suspendTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
  }

  private scheduleSuspend(delayMs: number) {
    this.cancelSuspend();
    if (typeof window === 'undefined' || !this.ctx) return;
    this.suspendTimer = window.setTimeout(() => {
      this.suspendTimer = null;
      try {
        if (
          this.ctx &&
          this.ctx.state === 'running' &&
          !this.externalOwnerActive &&
          (this.pageHidden || !this.shouldPlay())
        ) {
          void this.ctx.suspend().catch(() => {});
        }
      } catch {
        // Ignore suspend errors
      }
    }, delayMs);
  }

  private cancelTrackSwitchTimer() {
    if (this.trackSwitchTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.trackSwitchTimer);
      this.trackSwitchTimer = null;
    }
  }

  private resetClockToNow() {
    if (!this.ctx) return;
    this.nextStepTime = this.ctx.currentTime + 0.045;
  }

  private stopScheduler() {
    if (this.schedulerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private ensureScheduler() {
    if (this.schedulerId !== null || typeof window === 'undefined' || !this.shouldPlay()) return;
    this.schedulerId = window.setInterval(() => {
      this.runSchedulerTick();
    }, MASTERING_CONFIG.lookaheadMs);
    this.runSchedulerTick();
  }

  private rampMasterGain(target: number, timeConstant: number) {
    if (!this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const safe = Math.max(0.0001, target);
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(safe, now, timeConstant);
    } catch {
      // Ignore scheduling errors
    }
  }

  private applyDynamicParameters() {
    if (!this.ctx || !this.masterFilter || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const targetTrack = this.getTargetTrack();
      if (targetTrack === 'off' || this.pageHidden) {
        this.rampMasterGain(0, 0.07);
        this.stopScheduler();
        this.scheduleSuspend(280);
        return;
      }

      this.cancelSuspend();
      const ctxState = this.ctx.state as string;
      if (ctxState === 'suspended' || ctxState === 'interrupted') {
        void this.ctx.resume().catch(() => {});
      }

      const profile = TRACK_PROFILES[this.activeTrack ?? targetTrack];
      const isUrgent = this.isUrgentState();
      const hasComboLift = this.state.screen === 'play' && this.state.combo >= 3;

      const targetVol = computeEffectiveMasterGain(this.state.volume, this.state.paused);
      this.rampMasterGain(targetVol, 0.14);

      const targetCutoff = this.state.paused
        ? MASTERING_CONFIG.pausedCutoffHz
        : Math.min(3400, profile.baseCutoffHz + (hasComboLift ? 260 : 0) + (isUrgent ? 260 : 0));
      this.masterFilter.frequency.setTargetAtTime(targetCutoff, now, this.state.paused ? 0.12 : 0.18);

      if (this.delayNode && this.delayWetGain) {
        this.delayNode.delayTime.setTargetAtTime(profile.delayTimeSec, now, 0.18);
        this.delayWetGain.gain.setTargetAtTime(
          this.state.paused ? profile.delaySendLevel * 0.4 : profile.delaySendLevel,
          now,
          0.16
        );
      }
    } catch {
      // Ignore parameter errors
    }
  }

  // -------------------------------------------------------------------------
  // Clean Tonal Synthesizers (0% noise, 0% sawtooth/square, zero-click ramps)
  // -------------------------------------------------------------------------

  private playKick(ctx: AudioContext, dest: AudioNode, time: number, gainPeak: number) {
    // Main round punch body (lands cleanly near highpass knee, zero rattle)
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(160, time);
    bodyOsc.frequency.exponentialRampToValueAtTime(68, time + 0.085);

    bodyGain.gain.setValueAtTime(0.0001, time);
    bodyGain.gain.linearRampToValueAtTime(gainPeak, time + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(dest);
    bodyOsc.start(time);
    bodyOsc.stop(time + 0.19);

    // Subtle upper harmonic knock so phone speakers perceive tight kick punch
    const punchOsc = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punchOsc.type = 'sine';
    punchOsc.frequency.setValueAtTime(240, time);
    punchOsc.frequency.exponentialRampToValueAtTime(125, time + 0.032);

    punchGain.gain.setValueAtTime(0.0001, time);
    punchGain.gain.linearRampToValueAtTime(gainPeak * 0.28, time + 0.002);
    punchGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);

    punchOsc.connect(punchGain);
    punchGain.connect(dest);
    punchOsc.start(time);
    punchOsc.stop(time + 0.06);
  }

  private playWoodRim(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    baseFreq: number,
    gainPeak: number
  ) {
    // Pure harmonic woodblock pair — crisp organic backbeat with zero white-noise snap
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g1 = ctx.createGain();
    const g2 = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(baseFreq, time);
    osc1.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, time + 0.038);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(baseFreq * 1.5, time);

    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(gainPeak, time + 0.003);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(gainPeak * 0.35, time + 0.002);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + 0.028);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(dest);
    g2.connect(dest);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + 0.075);
    osc2.stop(time + 0.05);
  }

  private playSoftTick(ctx: AudioContext, dest: AudioNode, time: number, gainPeak: number) {
    // Tonal micro-sparkle shaker (replaces hissy noise hi-hats completely)
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const env = ctx.createGain();
    oscA.type = 'sine';
    oscB.type = 'sine';
    oscA.frequency.setValueAtTime(2093.0, time);
    oscB.frequency.setValueAtTime(2637.02, time);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.026);

    oscA.connect(env);
    oscB.connect(env);
    env.connect(dest);
    oscA.start(time);
    oscB.start(time);
    oscA.stop(time + 0.04);
    oscB.stop(time + 0.04);
  }

  private playBassNote(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    freq: number,
    durationSec: number,
    gainPeak: number
  ) {
    // Missing-fundamental voicing: fundamental + warm 2nd harmonic so Android phones hear bass clearly
    const fund = ctx.createOscillator();
    const oct = ctx.createOscillator();
    const fundGain = ctx.createGain();
    const octGain = ctx.createGain();

    fund.type = 'sine';
    oct.type = 'sine';
    fund.frequency.setValueAtTime(freq, time);
    oct.frequency.setValueAtTime(freq * 2, time);

    const end = time + Math.max(0.1, durationSec);
    fundGain.gain.setValueAtTime(0.0001, time);
    fundGain.gain.linearRampToValueAtTime(gainPeak * 0.62, time + 0.009);
    fundGain.gain.exponentialRampToValueAtTime(0.0001, end);

    octGain.gain.setValueAtTime(0.0001, time);
    octGain.gain.linearRampToValueAtTime(gainPeak * 0.36, time + 0.008);
    octGain.gain.exponentialRampToValueAtTime(0.0001, end * 0.85 + time * 0.15);

    fund.connect(fundGain);
    oct.connect(octGain);
    fundGain.connect(dest);
    octGain.connect(dest);
    fund.start(time);
    oct.start(time);
    fund.stop(end + 0.03);
    oct.stop(end + 0.03);
  }

  private playChordStab(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    chord: readonly number[],
    durationSec: number,
    gainPeak: number,
    track: PlayableTrack
  ) {
    const perVoice = gainPeak / Math.max(1, chord.length);
    const attack = track === 'dew' ? 0.03 : 0.014;
    const end = time + durationSec;

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      // Tiny detune adds warm chorus shimmer without buzzing
      osc.frequency.setValueAtTime(freq, time);
      if (idx === 1 || idx === 3) {
        osc.detune.setValueAtTime(idx === 1 ? -3 : 3, time);
      }

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(perVoice, time + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(env);
      env.connect(dest);
      osc.start(time);
      osc.stop(end + 0.035);

      // Gentle electric-piano tine overtone on breeze / groove
      if ((track === 'breeze' || track === 'groove') && idx < 2) {
        const bell = ctx.createOscillator();
        const bellGain = ctx.createGain();
        bell.type = 'triangle';
        bell.frequency.setValueAtTime(freq * 2, time);
        bellGain.gain.setValueAtTime(0.0001, time);
        bellGain.gain.linearRampToValueAtTime(perVoice * 0.22, time + 0.007);
        bellGain.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.26, durationSec * 0.55));
        bell.connect(bellGain);
        bellGain.connect(dest);
        bell.start(time);
        bell.stop(time + Math.min(0.29, durationSec * 0.6));
      }
    });
  }

  private playPluck(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    freq: number,
    track: PlayableTrack,
    gainPeak: number
  ) {
    const main = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const mainEnv = ctx.createGain();
    const overEnv = ctx.createGain();

    main.type = track === 'groove' ? 'triangle' : 'sine';
    main.frequency.setValueAtTime(freq, time);

    // Authentic harmonic signature per instrument
    const harmonicMult = track === 'marimba' ? 4 : track === 'dew' ? 3 : 2;
    const harmonicDecay = track === 'marimba' ? 0.04 : track === 'dew' ? 0.28 : 0.14;
    const harmonicGain = track === 'marimba' ? 0.18 : track === 'dew' ? 0.14 : 0.22;
    const decaySec = track === 'dew' ? 0.68 : track === 'breeze' ? 0.44 : track === 'marimba' ? 0.3 : 0.26;

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * harmonicMult, time);

    mainEnv.gain.setValueAtTime(0.0001, time);
    mainEnv.gain.linearRampToValueAtTime(gainPeak, time + 0.006);
    mainEnv.gain.exponentialRampToValueAtTime(0.0001, time + decaySec);

    overEnv.gain.setValueAtTime(0.0001, time);
    overEnv.gain.linearRampToValueAtTime(gainPeak * harmonicGain, time + 0.004);
    overEnv.gain.exponentialRampToValueAtTime(0.0001, time + harmonicDecay);

    main.connect(mainEnv);
    overtone.connect(overEnv);
    mainEnv.connect(dest);
    overEnv.connect(dest);
    main.start(time);
    overtone.start(time);
    main.stop(time + decaySec + 0.03);
    overtone.stop(time + harmonicDecay + 0.03);
  }

  private scheduleStep(stepIndex: number, time: number, track: PlayableTrack) {
    if (!this.ctx || !this.trackBus) return;
    const ctx = this.ctx;
    const bus = this.trackBus;
    const profile = TRACK_PROFILES[track];
    const isPaused = this.state.paused;
    const combo = this.state.screen === 'play' ? this.state.combo : 0;
    const barIdx = Math.floor(stepIndex / 16) % 4;
    const stepInBar = stepIndex % 16;
    const isUrgent = this.isUrgentState();
    const beatSec = 60 / getTrackBpm(track, isUrgent);

    const chord = profile.chords[barIdx];
    const bassFreq = profile.bassRoots[barIdx];

    // Keep soft chords ticking calmly when paused/reading help
    if (CHORD_STEPS_MAP.get(track)?.has(stepInBar)) {
      const chordDur = track === 'dew' ? beatSec * 3.4 : track === 'groove' ? beatSec * 0.42 : beatSec * 1.45;
      this.playChordStab(ctx, bus, time, chord, chordDur, profile.chordGain, track);
    }

    if (isPaused) {
      return;
    }

    if (KICK_STEPS_MAP.get(track)?.has(stepInBar)) {
      this.playKick(ctx, bus, time, profile.kickGain);
      if (this.beatListeners.size > 0) {
        const isDownbeat = stepInBar === 0;
        this.emitBeat({
          kind: isDownbeat ? 'downbeat' : 'kick',
          intensity: isDownbeat ? 0.85 : 0.52,
          track,
          delayMs: Math.max(0, (time - ctx.currentTime) * 1000),
        });
      }
    }

    if (RIM_STEPS_MAP.get(track)?.has(stepInBar)) {
      this.playWoodRim(ctx, bus, time, profile.rimFreqHz, profile.rimGain);
    }

    const shouldTick =
      TICK_STEPS_MAP.get(track)?.has(stepInBar) ||
      (track === 'dew' && combo >= 6 && (stepInBar === 6 || stepInBar === 14));
    if (shouldTick) {
      const accent = stepInBar % 4 === 2 ? 1.0 : 0.65;
      this.playSoftTick(ctx, bus, time, (combo >= 6 ? 0.032 : 0.022) * accent);
    }

    if (BASS_STEPS_MAP.get(track)?.has(stepInBar)) {
      const useOctave = track === 'groove' && stepInBar % 4 === 2;
      const bassDur = track === 'groove' ? beatSec * 0.36 : track === 'dew' ? beatSec * 1.55 : beatSec * 0.58;
      this.playBassNote(ctx, bus, time, useOctave ? bassFreq * 1.5 : bassFreq, bassDur, profile.bassGain);
    }

    // Main melody with subtle call-and-response lift on bars 2 & 4
    const baseNote = profile.melody[stepInBar];
    if (baseNote !== null) {
      const noteFreq = barIdx === 3 && stepInBar === 14 ? chord[chord.length - 1] * 2 : baseNote;
      const safeFreq = noteFreq > 1200 ? noteFreq / 2 : noteFreq;
      this.playPluck(ctx, bus, time, safeFreq, track, profile.melodyGain);
    }

    // Dynamic combo counter-melody layered seamlessly on the beat when combo >= 3
    if (combo >= 3) {
      const comboNote = profile.comboMelody[stepInBar];
      if (comboNote !== null) {
        this.playPluck(ctx, bus, time, comboNote, 'dew', combo >= 6 ? 0.095 : 0.068);
      }
    }
  }

  private runSchedulerTick() {
    if (!this.ctx || !this.shouldPlay() || this.ctx.state !== 'running') return;
    const track = this.activeTrack;
    if (!track) return;

    const now = this.ctx.currentTime;
    // If tab/CPU stalled, catch up smoothly instead of bursting queued notes
    if (this.nextStepTime < now - 0.1) {
      this.nextStepTime = now + 0.02;
    }

    const isUrgent = this.isUrgentState();
    const horizon = now + MASTERING_CONFIG.scheduleAheadSec;

    try {
      while (this.nextStepTime < horizon) {
        this.scheduleStep(this.stepInLoop, this.nextStepTime, track);
        this.nextStepTime += getStepDurationSec(track, this.stepInLoop, isUrgent);
        this.stepInLoop = (this.stepInLoop + 1) % 64;
      }
    } catch {
      // Ignore transient Web Audio scheduling errors
    }
  }

  private playComboSparkle() {
    if (!this.ctx || !this.trackBus || !this.shouldPlay() || this.state.paused) return;
    const active = this.activeTrack ?? 'breeze';
    const scale = TRACK_PROFILES[active].chimeScale;
    const idx = Math.min(scale.length - 2, Math.max(0, this.state.combo - 3));
    const f1 = scale[idx];
    const f2 = scale[Math.min(scale.length - 1, idx + 1)];
    const now = this.ctx.currentTime;
    try {
      this.playPluck(this.ctx, this.trackBus, now, f1, 'dew', 0.11);
      this.playPluck(this.ctx, this.trackBus, now + 0.075, f2, 'dew', 0.12);
      if (this.beatListeners.size > 0) {
        this.emitBeat({
          kind: 'sparkle',
          intensity: 0.9,
          track: active,
          delayMs: 0,
        });
      }
    } catch {
      // Ignore sparkle errors
    }
  }

  private playUrgentTick(strong: boolean) {
    if (!this.ctx || !this.trackBus || !this.shouldPlay() || this.state.paused) return;
    const active = this.activeTrack ?? 'breeze';
    const scale = TRACK_PROFILES[active].chimeScale;
    const note = strong ? scale[2] : scale[0];
    const peak = strong ? 0.14 : 0.085;
    try {
      this.playWoodRim(this.ctx, this.trackBus, this.ctx.currentTime, note, peak);
    } catch {
      // Ignore tick errors
    }
  }

  private transitionToTrack(targetTrack: AmbientTrack) {
    if (targetTrack === 'off') {
      this.cancelTrackSwitchTimer();
      this.activeTrack = null;
      this.stopScheduler();
      this.applyDynamicParameters();
      this.emitState();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterFilter) {
      this.emitState();
      return;
    }

    if (this.activeTrack === targetTrack) {
      this.applyDynamicParameters();
      this.ensureScheduler();
      this.emitState();
      return;
    }

    // Smoothly dip gain and swap musical groove cleanly without abrupt pop
    this.cancelTrackSwitchTimer();
    const hadPrev = this.activeTrack !== null;
    if (hadPrev && typeof window !== 'undefined') {
      this.rampMasterGain(0, 0.07);
      this.trackSwitchTimer = window.setTimeout(() => {
        this.trackSwitchTimer = null;
        this.activeTrack = targetTrack;
        this.stepInLoop = 0;
        this.resetClockToNow();
        this.applyDynamicParameters();
        this.ensureScheduler();
        this.emitState();
      }, 110);
    } else {
      this.activeTrack = targetTrack;
      this.stepInLoop = 0;
      this.resetClockToNow();
      this.applyDynamicParameters();
      this.ensureScheduler();
      this.emitState();
    }
  }

  /**
   * Unlocks / resumes AudioContext cleanly after first user gesture (Android/iOS autoplay policy).
   * Returns true if AudioContext is actively running or resume has been triggered successfully.
   */
  unlock(): boolean {
    this.unlocked = true;
    const targetTrack = this.getTargetTrack();
    if (targetTrack !== 'off') {
      this.transitionToTrack(targetTrack);
    } else {
      this.emitState();
    }
    return this.ctx !== null && this.ctx.state === 'running';
  }

  updateContext(partial: Partial<AmbientContext>) {
    const prevCombo = this.state.combo;
    this.state = {
      ...this.state,
      ...partial,
      volume:
        partial.volume !== undefined
          ? clampAmbientVolume(partial.volume)
          : this.state.volume,
    };

    if (this.state.screen !== 'play') {
      this.lastTickedSec = null;
      this.lastComboChime = 0;
    }

    if (this.unlocked) {
      const targetTrack = this.getTargetTrack();
      this.transitionToTrack(targetTrack);
      if (
        this.state.screen === 'play' &&
        !this.state.paused &&
        this.state.combo >= 3 &&
        this.state.combo > prevCombo &&
        this.state.combo !== this.lastComboChime
      ) {
        this.lastComboChime = this.state.combo;
        this.playComboSparkle();
      }
      if (this.state.combo < 3) {
        this.lastComboChime = 0;
      }
    } else {
      this.emitState();
    }
  }

  updateRemaining(remainingSec: number | null) {
    this.state.remainingSec = remainingSec;
    if (!this.unlocked) return;

    this.applyDynamicParameters();
    this.emitState();

    if (
      remainingSec === null ||
      this.state.screen !== 'play' ||
      this.state.isZen ||
      this.state.paused
    ) {
      this.lastTickedSec = null;
      return;
    }

    if (remainingSec > 0 && remainingSec <= 10 && this.lastTickedSec !== remainingSec) {
      this.lastTickedSec = remainingSec;
      this.playUrgentTick(remainingSec <= 5);
    } else if (remainingSec > 10) {
      this.lastTickedSec = null;
    }
  }

  stop() {
    this.cancelSuspend();
    this.cancelTrackSwitchTimer();
    this.stopScheduler();
    this.activeTrack = null;
    this.rampMasterGain(0, 0.06);
    this.scheduleSuspend(200);
    this.emitState();
  }

  /**
   * Returns the app-wide singleton AudioContext (creating it lazily on first user gesture).
   * Used by CodexMusicEngine so no second AudioContext is ever instantiated.
   */
  getSharedAudioContext(): AudioContext | null {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    const state = ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      try {
        const res = ctx.resume?.();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          void (res as Promise<void>).catch(() => {});
        }
      } catch {
        // Ignore resume errors outside user gesture
      }
    }
    return ctx;
  }

  /**
   * Lets CodexMusicEngine borrow the shared AudioContext while pausing the ambient groove loop
   * without suspending or closing the underlying AudioContext.
   */
  setExternalMusicOwner(active: boolean) {
    this.externalOwnerActive = active;
    if (active) {
      this.cancelSuspend();
      this.cancelTrackSwitchTimer();
      this.stopScheduler();
      this.rampMasterGain(0, 0.08);
      this.emitState();
      return;
    }
    if (this.unlocked && !this.pageHidden) {
      const targetTrack = this.getTargetTrack();
      if (targetTrack !== 'off') {
        this.transitionToTrack(targetTrack);
        return;
      }
    }
    this.emitState();
  }

  dispose() {
    this.cancelSuspend();
    this.cancelTrackSwitchTimer();
    this.stopScheduler();
    this.activeTrack = null;

    if (this.visibilityBound && typeof document !== 'undefined') {
      try {
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
        if (typeof window !== 'undefined') {
          window.removeEventListener('pageshow', this.handlePageShow);
        }
      } catch {
        // Ignore removal errors
      }
      this.visibilityBound = false;
    }

    if (this.ctx) {
      try {
        void this.ctx.close().catch(() => {});
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
    }
    this.trackBus = null;
    this.delayNode = null;
    this.delayWetGain = null;
    this.masterFilter = null;
    this.masterGain = null;
    this.emitState();
  }
}

export const ambientAudio = new MusicalGrooveEngine();

export function getSharedAudioContext(): AudioContext | null {
  return ambientAudio.getSharedAudioContext();
}
