import type {
  AmbientMode,
  AmbientTrack,
  HubCategoryId,
  InputMode,
  SessionModeId,
} from '../engine/types';

export type AmbientScreen = 'home' | 'play' | 'summary';
export type AmbientCategory = HubCategoryId | 'instant' | null | undefined;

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

export const DEFAULT_AMBIENT_VOLUME = 0.35;

export const AMBIENT_MODE_OPTIONS: readonly { id: AmbientMode; label: string }[] = [
  { id: 'off', label: 'Tắt' },
  { id: 'auto', label: 'Tự động' },
  { id: 'lofi', label: 'Lo-Fi' },
  { id: 'rain', label: 'Mưa' },
  { id: 'pulse', label: 'Nhịp' },
  { id: 'focus', label: 'Focus' },
];

export const AMBIENT_TRACK_LABEL_MAP: ReadonlyMap<AmbientTrack, string> = new Map<
  AmbientTrack,
  string
>([
  ['off', 'Đang tắt'],
  ['lofi', 'Lo-Fi ấm'],
  ['rain', 'Mưa nhẹ'],
  ['pulse', 'Nhịp phản xạ'],
  ['focus', 'Focus HSG'],
]);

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
    return 'lofi';
  }
  if (category === 'memory') {
    return 'rain';
  }
  if (isZen) {
    return 'lofi';
  }
  if (category === 'reflex' || category === 'instant') {
    return 'pulse';
  }
  if (category === 'hsg' || category === 'visual') {
    return 'focus';
  }
  return 'lofi';
}

// ---------------------------------------------------------------------------
// Adaptive Web Audio API Engine (100% pure synthesis, zero external assets)
// ---------------------------------------------------------------------------

interface ActiveTrackHandle {
  track: Exclude<AmbientTrack, 'off'>;
  output: GainNode;
  dispose: () => void;
}

const LOFI_CHORDS: readonly (readonly number[])[] = [
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [164.81, 196.0, 246.94, 293.66], // Em7
  [146.83, 174.61, 220.0, 261.63], // Dm7
  [130.81, 164.81, 196.0, 246.94], // Cmaj7
];

const PULSE_BASS_NOTES: readonly number[] = [110.0, 110.0, 98.0, 87.31];
const PULSE_ARP_NOTES: readonly number[] = [
  220.0, 261.63, 329.63, 392.0,
  329.63, 261.63, 293.66, 392.0,
];

const FOCUS_NOTES: readonly number[] = [
  261.63, 392.0, 587.33, 659.25,
  493.88, 392.0, 440.0, 659.25,
];

const BASE_CUTOFF_MAP: ReadonlyMap<Exclude<AmbientTrack, 'off'>, number> = new Map([
  ['lofi', 1600],
  ['rain', 2100],
  ['pulse', 1900],
  ['focus', 2600],
]);

type TrackListener = (track: AmbientTrack) => void;

class AdaptiveAmbientEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private shimmerGain: GainNode | null = null;
  private shimmerOscs: OscillatorNode[] = [];
  private activeTrackHandle: ActiveTrackHandle | null = null;
  private retiringHandles: number[] = [];
  private visibilityBound = false;
  private unlocked = false;
  private pageHidden = false;
  private currentTrack: AmbientTrack = 'off';
  private lastTickedSec: number | null = null;
  private lastComboChime = 0;
  private suspendTimer: number | null = null;
  private listeners = new Set<TrackListener>();

  private state: AmbientContext = {
    pref: 'off',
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

  subscribe(listener: TrackListener): () => void {
    this.listeners.add(listener);
    listener(this.currentTrack);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitTrack(next: AmbientTrack) {
    if (this.currentTrack === next) return;
    this.currentTrack = next;
    for (const listener of this.listeners) {
      try {
        listener(next);
      } catch {
        // Ignore listener errors
      }
    }
  }

  private handleVisibilityChange = () => {
    try {
      this.pageHidden = typeof document !== 'undefined' && document.hidden;
      if (!this.ctx || !this.masterGain) return;
      if (this.pageHidden) {
        this.rampMasterGain(0, 0.08);
        this.scheduleSuspend(360);
      } else {
        this.cancelSuspend();
        if (this.shouldPlay()) {
          void this.ctx.resume().catch(() => {});
          this.applyDynamicParameters();
        }
      }
    } catch {
      // Ignore visibility errors
    }
  };

  private bindVisibility() {
    if (this.visibilityBound || typeof document === 'undefined') return;
    try {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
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
        this.ctx = new AudioCtx();
        const masterFilter = this.ctx.createBiquadFilter();
        masterFilter.type = 'lowpass';
        masterFilter.frequency.setValueAtTime(1600, this.ctx.currentTime);
        masterFilter.Q.setValueAtTime(0.6, this.ctx.currentTime);

        const masterGain = this.ctx.createGain();
        masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);

        masterFilter.connect(masterGain);
        masterGain.connect(this.ctx.destination);

        // Subtle high harmonic shimmer bed revealed when combo >= 3
        const shimmerGain = this.ctx.createGain();
        shimmerGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        shimmerGain.connect(masterFilter);

        const shimmerFreqs = [523.25, 783.99, 1046.5];
        this.shimmerOscs = shimmerFreqs.map((freq, idx) => {
          const osc = this.ctx!.createOscillator();
          const voiceGain = this.ctx!.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, this.ctx!.currentTime);
          voiceGain.gain.setValueAtTime(idx === 0 ? 0.45 : 0.28, this.ctx!.currentTime);
          osc.connect(voiceGain);
          voiceGain.connect(shimmerGain);
          osc.start();
          return osc;
        });

        this.masterFilter = masterFilter;
        this.masterGain = masterGain;
        this.shimmerGain = shimmerGain;
        this.bindVisibility();
      }

      if (this.ctx.state === 'suspended' && this.shouldPlay() && !this.pageHidden) {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getTargetTrack(): AmbientTrack {
    if (!this.state.soundEnabled || this.state.volume <= 0.001) {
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
    return this.getTargetTrack() !== 'off' && !this.pageHidden;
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
        if (this.ctx && this.ctx.state === 'running' && (this.pageHidden || !this.shouldPlay())) {
          void this.ctx.suspend().catch(() => {});
        }
      } catch {
        // Ignore suspend errors
      }
    }, delayMs);
  }

  private rampMasterGain(target: number, timeConstant: number) {
    if (!this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const safe = Math.max(0.0001, target);
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(safe, now, timeConstant);
    } catch {
      // Ignore Web Audio scheduling errors
    }
  }

  private applyDynamicParameters() {
    if (!this.ctx || !this.masterFilter || !this.shimmerGain || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const targetTrack = this.getTargetTrack();
      if (targetTrack === 'off' || this.pageHidden) {
        this.rampMasterGain(0, 0.08);
        this.shimmerGain.gain.setTargetAtTime(0.0001, now, 0.08);
        this.scheduleSuspend(380);
        return;
      }

      this.cancelSuspend();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }

      const isUrgent =
        this.state.screen === 'play' &&
        !this.state.isZen &&
        !this.state.paused &&
        this.state.remainingSec !== null &&
        this.state.remainingSec <= 15 &&
        this.state.remainingSec > 0;

      const hasComboShimmer = this.state.screen === 'play' && this.state.combo >= 3;
      const baseVol = clampAmbientVolume(this.state.volume) * 0.42;
      const targetVol = this.state.paused ? baseVol * 0.62 : baseVol;
      this.rampMasterGain(targetVol, 0.16);

      const baseCutoff = BASE_CUTOFF_MAP.get(targetTrack) ?? 1800;
      const targetCutoff = this.state.paused
        ? 380
        : baseCutoff + (hasComboShimmer ? 320 : 0) + (isUrgent ? 480 : 0);
      this.masterFilter.frequency.setTargetAtTime(targetCutoff, now, this.state.paused ? 0.14 : 0.2);

      const shimmerTarget = hasComboShimmer && !this.state.paused ? 0.045 : 0.0001;
      this.shimmerGain.gain.setTargetAtTime(shimmerTarget, now, 0.25);
    } catch {
      // Ignore Web Audio errors
    }
  }

  private playComboSparkle() {
    if (!this.ctx || !this.masterFilter || !this.shouldPlay() || this.state.paused) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const note = 783.99 * (this.state.combo >= 6 ? 1.25 : 1);
      osc.frequency.setValueAtTime(note, now);
      osc.frequency.linearRampToValueAtTime(note * 1.125, now + 0.14);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      osc.connect(gain);
      gain.connect(this.masterFilter);
      osc.start(now);
      osc.stop(now + 0.45);
    } catch {
      // Ignore audio errors
    }
  }

  private playWoodTick(strong: boolean) {
    if (!this.ctx || !this.masterGain || !this.shouldPlay() || this.state.paused) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      const startFreq = strong ? 920 : 680;
      const endFreq = strong ? 340 : 280;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.038);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(strong ? 950 : 720, now);
      filter.Q.setValueAtTime(2.2, now);

      const peak = clampAmbientVolume(this.state.volume) * (strong ? 0.28 : 0.16);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(Math.max(0.001, peak), now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {
      // Ignore audio errors
    }
  }

  private createLofiTrack(ctx: AudioContext, dest: AudioNode): ActiveTrackHandle {
    const output = ctx.createGain();
    output.gain.setValueAtTime(0.0001, ctx.currentTime);
    output.connect(dest);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(840, ctx.currentTime);
    filter.Q.setValueAtTime(0.7, ctx.currentTime);
    filter.connect(output);

    const chordGain = ctx.createGain();
    chordGain.gain.setValueAtTime(0.18, ctx.currentTime);
    chordGain.connect(filter);

    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.18, ctx.currentTime);
    lfoDepth.gain.setValueAtTime(140, ctx.currentTime);
    lfo.connect(lfoDepth);
    lfoDepth.connect(filter.frequency);
    lfo.start();

    const voices: OscillatorNode[] = LOFI_CHORDS[0].map((freq, idx) => {
      const osc = ctx.createOscillator();
      const vg = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      vg.gain.setValueAtTime(idx === 0 ? 0.36 : 0.24, ctx.currentTime);
      osc.connect(vg);
      vg.connect(chordGain);
      osc.start();
      return osc;
    });

    let chordIdx = 0;
    let disposed = false;
    let timerId: number | null = null;

    const advanceChord = () => {
      if (disposed) return;
      chordIdx = (chordIdx + 1) % LOFI_CHORDS.length;
      const chord = LOFI_CHORDS[chordIdx];
      const now = ctx.currentTime;
      voices.forEach((osc, i) => {
        osc.frequency.setTargetAtTime(chord[i], now, 0.24);
      });
      timerId = window.setTimeout(advanceChord, 4600);
    };
    timerId = window.setTimeout(advanceChord, 4600);

    return {
      track: 'lofi',
      output,
      dispose: () => {
        disposed = true;
        if (timerId !== null) window.clearTimeout(timerId);
        try {
          lfo.stop();
          voices.forEach((v) => v.stop());
          output.disconnect();
        } catch {
          // Ignore already stopped nodes
        }
      },
    };
  }

  private createRainTrack(ctx: AudioContext, dest: AudioNode): ActiveTrackHandle {
    const output = ctx.createGain();
    output.gain.setValueAtTime(0.0001, ctx.currentTime);
    output.connect(dest);

    const sampleRate = ctx.sampleRate || 44100;
    const length = sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Simple Paul Kellet pink-noise approximation for warm rain texture
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }

    // Softly crossfade tail into head to guarantee click-free loop seam
    const fadeSamples = Math.min(2048, Math.floor(length / 8));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      data[length - fadeSamples + i] =
        data[length - fadeSamples + i] * (1 - t) + data[i] * t;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(760, ctx.currentTime);
    band.Q.setValueAtTime(0.55, ctx.currentTime);

    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(1450, ctx.currentTime);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.95, ctx.currentTime);

    source.connect(band);
    band.connect(low);
    low.connect(rainGain);
    rainGain.connect(output);
    source.start();

    return {
      track: 'rain',
      output,
      dispose: () => {
        try {
          source.stop();
          output.disconnect();
        } catch {
          // Ignore already stopped source
        }
      },
    };
  }

  private createPulseTrack(ctx: AudioContext, dest: AudioNode): ActiveTrackHandle {
    const output = ctx.createGain();
    output.gain.setValueAtTime(0.0001, ctx.currentTime);
    output.connect(dest);

    const busFilter = ctx.createBiquadFilter();
    busFilter.type = 'lowpass';
    busFilter.frequency.setValueAtTime(1100, ctx.currentTime);
    busFilter.Q.setValueAtTime(0.7, ctx.currentTime);
    busFilter.connect(output);

    let step = 0;
    let disposed = false;
    let timerId: number | null = null;

    const tick = () => {
      if (disposed) return;
      if (this.shouldPlay() && !this.state.paused && ctx.state === 'running') {
        try {
          const now = ctx.currentTime;
          // Soft arpeggio pluck every 8th note
          const arpOsc = ctx.createOscillator();
          const arpGain = ctx.createGain();
          arpOsc.type = 'sine';
          arpOsc.frequency.setValueAtTime(PULSE_ARP_NOTES[step % PULSE_ARP_NOTES.length], now);
          arpGain.gain.setValueAtTime(0.0001, now);
          arpGain.gain.linearRampToValueAtTime(0.11, now + 0.015);
          arpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
          arpOsc.connect(arpGain);
          arpGain.connect(busFilter);
          arpOsc.start(now);
          arpOsc.stop(now + 0.26);

          // Warm pulse bass on downbeats
          if (step % 2 === 0) {
            const bassOsc = ctx.createOscillator();
            const bassGain = ctx.createGain();
            bassOsc.type = 'triangle';
            const bassFreq = PULSE_BASS_NOTES[Math.floor(step / 2) % PULSE_BASS_NOTES.length];
            bassOsc.frequency.setValueAtTime(bassFreq, now);
            bassGain.gain.setValueAtTime(0.0001, now);
            bassGain.gain.linearRampToValueAtTime(0.24, now + 0.018);
            bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
            bassOsc.connect(bassGain);
            bassGain.connect(busFilter);
            bassOsc.start(now);
            bassOsc.stop(now + 0.42);
          }
        } catch {
          // Ignore individual step error
        }
      }
      step += 1;

      const isUrgent =
        this.state.screen === 'play' &&
        !this.state.isZen &&
        this.state.remainingSec !== null &&
        this.state.remainingSec <= 15;
      const bpm = isUrgent ? 122 : 108;
      const eighthMs = Math.round((60000 / bpm) / 2);
      timerId = window.setTimeout(tick, eighthMs);
    };

    tick();

    return {
      track: 'pulse',
      output,
      dispose: () => {
        disposed = true;
        if (timerId !== null) window.clearTimeout(timerId);
        try {
          output.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      },
    };
  }

  private createFocusTrack(ctx: AudioContext, dest: AudioNode): ActiveTrackHandle {
    const output = ctx.createGain();
    output.gain.setValueAtTime(0.0001, ctx.currentTime);
    output.connect(dest);

    // Very soft drone bed to glue minimalist glass plucks together
    const droneOsc = ctx.createOscillator();
    const droneGain = ctx.createGain();
    droneOsc.type = 'sine';
    droneOsc.frequency.setValueAtTime(130.81, ctx.currentTime);
    droneGain.gain.setValueAtTime(0.08, ctx.currentTime);
    droneOsc.connect(droneGain);
    droneGain.connect(output);
    droneOsc.start();

    let noteIdx = 0;
    let disposed = false;
    let timerId: number | null = null;

    const scheduleNote = () => {
      if (disposed) return;
      if (this.shouldPlay() && !this.state.paused && ctx.state === 'running') {
        try {
          const now = ctx.currentTime;
          const freq = FOCUS_NOTES[noteIdx % FOCUS_NOTES.length];
          const main = ctx.createOscillator();
          const overtone = ctx.createOscillator();
          const env = ctx.createGain();

          main.type = 'sine';
          main.frequency.setValueAtTime(freq, now);
          overtone.type = 'triangle';
          overtone.frequency.setValueAtTime(freq * 2, now);

          const overGain = ctx.createGain();
          overGain.gain.setValueAtTime(0.14, now);

          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(0.14, now + 0.035);
          env.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

          main.connect(env);
          overtone.connect(overGain);
          overGain.connect(env);
          env.connect(output);

          main.start(now);
          overtone.start(now);
          main.stop(now + 1.5);
          overtone.stop(now + 1.5);
        } catch {
          // Ignore individual note errors
        }
      }
      noteIdx += 1;
      timerId = window.setTimeout(scheduleNote, 1250);
    };

    scheduleNote();

    return {
      track: 'focus',
      output,
      dispose: () => {
        disposed = true;
        if (timerId !== null) window.clearTimeout(timerId);
        try {
          droneOsc.stop();
          output.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      },
    };
  }

  private transitionToTrack(targetTrack: AmbientTrack) {
    this.emitTrack(targetTrack);

    if (targetTrack === 'off') {
      if (this.activeTrackHandle && this.ctx) {
        this.retireHandle(this.activeTrackHandle, this.ctx);
        this.activeTrackHandle = null;
      }
      this.applyDynamicParameters();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterFilter) return;

    if (this.activeTrackHandle?.track === targetTrack) {
      this.applyDynamicParameters();
      return;
    }

    if (this.activeTrackHandle) {
      this.retireHandle(this.activeTrackHandle, ctx);
      this.activeTrackHandle = null;
    }

    try {
      const next =
        targetTrack === 'lofi'
          ? this.createLofiTrack(ctx, this.masterFilter)
          : targetTrack === 'rain'
            ? this.createRainTrack(ctx, this.masterFilter)
            : targetTrack === 'pulse'
              ? this.createPulseTrack(ctx, this.masterFilter)
              : this.createFocusTrack(ctx, this.masterFilter);
      next.output.gain.setTargetAtTime(1.0, ctx.currentTime, 0.28);
      this.activeTrackHandle = next;
    } catch {
      this.activeTrackHandle = null;
    }

    this.applyDynamicParameters();
  }

  private retireHandle(handle: ActiveTrackHandle, ctx: AudioContext) {
    try {
      handle.output.gain.cancelScheduledValues(ctx.currentTime);
      handle.output.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
    } catch {
      // Ignore fade errors
    }
    if (typeof window !== 'undefined') {
      const tid = window.setTimeout(() => {
        handle.dispose();
        this.retiringHandles = this.retiringHandles.filter((id) => id !== tid);
      }, 900);
      this.retiringHandles.push(tid);
    } else {
      handle.dispose();
    }
  }

  unlock() {
    this.unlocked = true;
    const targetTrack = this.getTargetTrack();
    if (targetTrack !== 'off') {
      this.transitionToTrack(targetTrack);
    } else {
      this.emitTrack('off');
    }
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
      this.emitTrack(this.getTargetTrack());
    }
  }

  updateRemaining(remainingSec: number | null) {
    this.state.remainingSec = remainingSec;
    if (!this.unlocked) return;

    this.applyDynamicParameters();

    if (
      remainingSec === null ||
      this.state.screen !== 'play' ||
      this.state.isZen ||
      this.state.paused
    ) {
      this.lastTickedSec = null;
      return;
    }

    if (remainingSec > 0 && remainingSec <= 15 && this.lastTickedSec !== remainingSec) {
      this.lastTickedSec = remainingSec;
      this.playWoodTick(remainingSec <= 5);
    } else if (remainingSec > 15) {
      this.lastTickedSec = null;
    }
  }

  stop() {
    this.cancelSuspend();
    if (this.activeTrackHandle && this.ctx) {
      this.retireHandle(this.activeTrackHandle, this.ctx);
      this.activeTrackHandle = null;
    }
    this.rampMasterGain(0, 0.08);
    this.emitTrack('off');
  }

  dispose() {
    this.cancelSuspend();
    for (const id of this.retiringHandles) {
      if (typeof window !== 'undefined') window.clearTimeout(id);
    }
    this.retiringHandles = [];

    if (this.activeTrackHandle) {
      this.activeTrackHandle.dispose();
      this.activeTrackHandle = null;
    }
    for (const osc of this.shimmerOscs) {
      try {
        osc.stop();
      } catch {
        // Ignore already stopped oscillators
      }
    }
    this.shimmerOscs = [];

    if (this.visibilityBound && typeof document !== 'undefined') {
      try {
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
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
    this.masterGain = null;
    this.masterFilter = null;
    this.shimmerGain = null;
    this.emitTrack('off');
  }
}

export const ambientAudio = new AdaptiveAmbientEngine();
