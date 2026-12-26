// Pure Web Audio API + safe Vibration feedback helper (no external audio assets)

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedCtx) {
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function playTone(params: {
  freq: number;
  endFreq?: number;
  duration: number;
  gainPeak: number;
  type?: OscillatorType;
  delay?: number;
}) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + (params.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = params.type ?? 'sine';
    osc.frequency.setValueAtTime(params.freq, start);
    if (params.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(params.endFreq, start + params.duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(params.gainPeak, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + params.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + params.duration + 0.02);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

function vibrate(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported vibration
  }
}

export function playTap(soundEnabled: boolean, hapticsEnabled: boolean) {
  if (soundEnabled) {
    playTone({ freq: 620, endFreq: 420, duration: 0.032, gainPeak: 0.03, type: 'triangle' });
  }
  if (hapticsEnabled) {
    vibrate(8);
  }
}

export function playCorrect(combo: number, soundEnabled: boolean, hapticsEnabled: boolean) {
  if (soundEnabled) {
    const step = Math.min(Math.max(0, combo - 1), 8);
    const base = 523.25 * Math.pow(1.05946, step); // C5 scaling up gently in semitones
    playTone({ freq: base, duration: 0.14, gainPeak: 0.07, type: 'sine', delay: 0 });
    playTone({ freq: base * 1.25, duration: 0.18, gainPeak: 0.055, type: 'triangle', delay: 0.055 });
  }
  if (hapticsEnabled) {
    vibrate(14);
  }
}

export function playWrong(soundEnabled: boolean, hapticsEnabled: boolean) {
  if (soundEnabled) {
    playTone({ freq: 190, endFreq: 130, duration: 0.18, gainPeak: 0.08, type: 'sawtooth', delay: 0 });
  }
  if (hapticsEnabled) {
    vibrate(45);
  }
}

export function playSessionEnd(
  leveledUp: boolean,
  soundEnabled: boolean,
  hapticsEnabled: boolean
) {
  if (soundEnabled) {
    const notes = leveledUp
      ? [523.25, 659.25, 783.99, 1046.5]
      : [440, 554.37, 659.25];
    notes.forEach((freq, idx) => {
      playTone({
        freq,
        duration: idx === notes.length - 1 ? 0.34 : 0.16,
        gainPeak: 0.065,
        type: 'triangle',
        delay: idx * 0.085,
      });
    });
  }
  if (hapticsEnabled) {
    vibrate(leveledUp ? [20, 40, 30] : 22);
  }
}
