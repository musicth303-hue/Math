// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AMBIENT_MODE_OPTIONS,
  AMBIENT_TRACK_LABEL_MAP,
  DEFAULT_AMBIENT_VOLUME,
  MASTERING_CONFIG,
  TRACK_PROFILES,
  clampAmbientVolume,
  computeEffectiveMasterGain,
  getAmbientCategoryForMode,
  getStepDurationSec,
  getTrackBpm,
  resolveAmbientTrack,
} from '../../utils/ambientAudio';
import { shouldTriggerTimerExpire } from '../../utils/timerGuard';
import {
  createDefaultState,
  exportStateJson,
  importStateJson,
  normalizeAmbientMode,
} from '../storage';

function readRepoFile(relPath: string): string {
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return readFileSync(resolve(cwd, relPath), 'utf8');
}

describe('resolveAmbientTrack (v7.5 Musical Groove Engine)', () => {
  it('maps auto preference by screen, category, and Zen mode to the bright track palette', () => {
    expect(resolveAmbientTrack('auto', 'home', 'all', false)).toBe('breeze');
    expect(resolveAmbientTrack('auto', 'summary', 'reflex', false)).toBe('breeze');

    expect(resolveAmbientTrack('auto', 'play', 'reflex', false)).toBe('groove');
    expect(resolveAmbientTrack('auto', 'play', 'instant', false)).toBe('groove');

    expect(resolveAmbientTrack('auto', 'play', 'memory', false)).toBe('dew');

    expect(resolveAmbientTrack('auto', 'play', 'hsg', false)).toBe('marimba');
    expect(resolveAmbientTrack('auto', 'play', 'visual', false)).toBe('marimba');
    expect(resolveAmbientTrack('auto', 'play', 'logic', false)).toBe('marimba');
    expect(resolveAmbientTrack('auto', 'play', 'all', false)).toBe('marimba');

    // Zen mode eases reflex/logic/hsg/visual back to relaxed breeze, keeps dew for memory
    expect(resolveAmbientTrack('auto', 'play', 'reflex', true)).toBe('breeze');
    expect(resolveAmbientTrack('auto', 'play', 'instant', true)).toBe('breeze');
    expect(resolveAmbientTrack('auto', 'play', 'hsg', true)).toBe('breeze');
    expect(resolveAmbientTrack('auto', 'play', 'visual', true)).toBe('breeze');
    expect(resolveAmbientTrack('auto', 'play', 'logic', true)).toBe('breeze');
    expect(resolveAmbientTrack('auto', 'play', 'all', true)).toBe('breeze');
    expect(resolveAmbientTrack('auto', 'play', 'memory', true)).toBe('dew');
  });

  it('respects explicit locked preferences over context', () => {
    expect(resolveAmbientTrack('off', 'play', 'reflex', false)).toBe('off');
    expect(resolveAmbientTrack('breeze', 'play', 'memory', false)).toBe('breeze');
    expect(resolveAmbientTrack('dew', 'home', 'all', false)).toBe('dew');
    expect(resolveAmbientTrack('groove', 'play', 'logic', true)).toBe('groove');
    expect(resolveAmbientTrack('marimba', 'summary', 'reflex', false)).toBe('marimba');
  });
});

describe('getAmbientCategoryForMode', () => {
  it('maps all 19 modes + adaptive to the intended hub ambient groups', () => {
    expect(getAmbientCategoryForMode('arithmetic', 'standard', 60)).toBe('reflex');
    expect(getAmbientCategoryForMode('fractions', 'standard', 60)).toBe('reflex');
    expect(getAmbientCategoryForMode('raindrops', 'standard', 60)).toBe('reflex');

    // Timed instant mode elevates to reflex groove
    expect(getAmbientCategoryForMode('operators', 'instant', 60)).toBe('reflex');
    expect(getAmbientCategoryForMode('adaptive', 'instant', 60)).toBe('reflex');
    expect(getAmbientCategoryForMode('algebra', 'instant', null)).toBe('hsg');

    expect(getAmbientCategoryForMode('schulte', 'standard', 60)).toBe('memory');
    expect(getAmbientCategoryForMode('flash', 'standard', 60)).toBe('memory');
    expect(getAmbientCategoryForMode('nback', 'standard', 60)).toBe('memory');

    expect(getAmbientCategoryForMode('algebra', 'standard', 60)).toBe('hsg');
    expect(getAmbientCategoryForMode('numtheory', 'standard', 60)).toBe('hsg');
    expect(getAmbientCategoryForMode('prime', 'standard', 60)).toBe('hsg');

    expect(getAmbientCategoryForMode('compare', 'standard', 60)).toBe('visual');
    expect(getAmbientCategoryForMode('estimation', 'standard', 60)).toBe('visual');
    expect(getAmbientCategoryForMode('balance', 'standard', 60)).toBe('visual');
    expect(getAmbientCategoryForMode('angles', 'standard', 60)).toBe('visual');

    expect(getAmbientCategoryForMode('sequence', 'standard', 60)).toBe('logic');
    expect(getAmbientCategoryForMode('operators', 'standard', 60)).toBe('logic');
    expect(getAmbientCategoryForMode('game24', 'standard', 60)).toBe('logic');
    expect(getAmbientCategoryForMode('sumplete', 'standard', 60)).toBe('logic');
    expect(getAmbientCategoryForMode('mathler', 'standard', 60)).toBe('logic');
    expect(getAmbientCategoryForMode('calcudoku', 'standard', 60)).toBe('logic');
  });
});

describe('v7.5 Musical Groove profiles & anti-buzz mastering', () => {
  it('defines complete 16-step bright musical profiles for all 4 playable tracks', () => {
    const playable = ['breeze', 'marimba', 'groove', 'dew'] as const;
    expect(AMBIENT_MODE_OPTIONS.map((o) => o.id)).toEqual([
      'off',
      'auto',
      'breeze',
      'marimba',
      'groove',
      'dew',
    ]);
    for (const id of playable) {
      const p = TRACK_PROFILES[id];
      expect(AMBIENT_TRACK_LABEL_MAP.get(id)).toBeTruthy();
      expect(p.baseBpm).toBeGreaterThanOrEqual(80);
      expect(p.urgentBpm).toBeGreaterThan(p.baseBpm);
      expect(p.chords.length).toBe(4);
      expect(p.bassRoots.length).toBe(4);
      expect(p.melody.length).toBe(16);
      expect(p.comboMelody.length).toBe(16);
      expect(p.kickSteps.length).toBeGreaterThan(0);
      expect(p.rimSteps.length).toBeGreaterThan(0);
      expect(p.chimeScale.length).toBeGreaterThanOrEqual(4);
      // Every note must sit in a clean, phone-speaker-friendly register
      for (const freq of p.bassRoots) {
        expect(freq).toBeGreaterThanOrEqual(90);
        expect(freq).toBeLessThanOrEqual(300);
      }
      for (const chord of p.chords) {
        expect(chord.length).toBeGreaterThanOrEqual(3);
        for (const freq of chord) {
          expect(freq).toBeGreaterThanOrEqual(160);
          expect(freq).toBeLessThanOrEqual(1200);
        }
      }
    }
  });

  it('computes BPM urgency and swing step pairs that preserve exact bar tempo', () => {
    expect(getTrackBpm('groove', false)).toBe(118);
    expect(getTrackBpm('groove', true)).toBeGreaterThan(getTrackBpm('groove', false));
    expect(getTrackBpm('breeze', false)).toBe(96);

    const evenSec = getStepDurationSec('breeze', 0, false);
    const oddSec = getStepDurationSec('breeze', 1, false);
    const expectedPair = (60 / 96) / 2; // two 16th notes = one 8th note
    expect(evenSec).toBeGreaterThan(oddSec); // laid-back swing feel
    expect(evenSec + oddSec).toBeCloseTo(expectedPair, 6);

    const straightEven = getStepDurationSec('groove', 0, false);
    const straightOdd = getStepDurationSec('groove', 1, false);
    expect(straightEven + straightOdd).toBeCloseTo((60 / 118) / 2, 6);
  });

  it('enforces phone-speaker anti-buzz mastering and zero noise/harsh-wave synthesis', () => {
    expect(MASTERING_CONFIG.highpassHz).toBeGreaterThanOrEqual(105);
    expect(MASTERING_CONFIG.highpassHz).toBeLessThanOrEqual(140);
    expect(MASTERING_CONFIG.antiBuzzGainDb).toBeLessThan(0);
    expect(MASTERING_CONFIG.antiBuzzHz).toBeGreaterThanOrEqual(2400);
    expect(MASTERING_CONFIG.antiBuzzHz).toBeLessThanOrEqual(3600);
    expect(MASTERING_CONFIG.compressorRatio).toBeGreaterThanOrEqual(2.5);
    expect(MASTERING_CONFIG.pausedCutoffHz).toBeGreaterThanOrEqual(450);

    expect(computeEffectiveMasterGain(0, false)).toBe(0);
    expect(computeEffectiveMasterGain(0.35, false)).toBeGreaterThan(0.08);
    expect(computeEffectiveMasterGain(0.35, true)).toBeLessThan(
      computeEffectiveMasterGain(0.35, false)
    );
    expect(computeEffectiveMasterGain(1, false)).toBeLessThanOrEqual(0.65);

    const engineSrc = readRepoFile('src/utils/ambientAudio.ts');
    // Must contain ZERO white/pink noise buffers, ZERO harsh saw/square waves, ZERO immortal drones
    expect(engineSrc).not.toContain('createBuffer(');
    expect(engineSrc).not.toContain('pink-noise');
    expect(engineSrc).not.toContain('Math.random');
    expect(engineSrc).not.toContain("'sawtooth'");
    expect(engineSrc).not.toContain("'square'");
    expect(engineSrc).not.toContain('droneOsc');
    expect(engineSrc).not.toContain('shimmerOscs');
    expect(engineSrc).toContain('createDynamicsCompressor');
    expect(engineSrc).toContain("highpass");
  });
});

describe('clampAmbientVolume & storage migration (default auto)', () => {
  it('clamps invalid and out-of-range volumes safely', () => {
    expect(clampAmbientVolume(0)).toBe(0);
    expect(clampAmbientVolume(0.42)).toBe(0.42);
    expect(clampAmbientVolume(1)).toBe(1);
    expect(clampAmbientVolume(-0.5)).toBe(0);
    expect(clampAmbientVolume(2.4)).toBe(1);
    expect(clampAmbientVolume(Number.NaN)).toBe(DEFAULT_AMBIENT_VOLUME);
    expect(clampAmbientVolume(Number.POSITIVE_INFINITY)).toBe(DEFAULT_AMBIENT_VOLUME);
  });

  it('defaults ambientMode to auto and ambientVolume to 0.35 for new and pre-v7.4 saves', () => {
    const def = createDefaultState();
    expect(def.preferences.ambientMode).toBe('auto');
    expect(def.preferences.ambientVolume).toBe(0.35);

    const legacy = JSON.stringify({
      schemaVersion: 1,
      preferences: { durationSec: 60, rangeId: 'auto', soundEnabled: true, hapticsEnabled: true },
    });
    const res = importStateJson(legacy);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.preferences.ambientMode).toBe('auto');
    expect(res.state.preferences.ambientVolume).toBe(0.35);
  });

  it('preserves explicit off from old saves and migrates legacy v7.4 track ids safely', () => {
    expect(normalizeAmbientMode('off')).toBe('off');
    expect(normalizeAmbientMode('auto')).toBe('auto');
    expect(normalizeAmbientMode('lofi')).toBe('breeze');
    expect(normalizeAmbientMode('rain')).toBe('dew');
    expect(normalizeAmbientMode('pulse')).toBe('groove');
    expect(normalizeAmbientMode('focus')).toBe('marimba');
    expect(normalizeAmbientMode('dubstep')).toBe('auto');
    expect(normalizeAmbientMode(undefined)).toBe('auto');

    const offSave = JSON.stringify({
      schemaVersion: 1,
      preferences: { ambientMode: 'off', ambientVolume: 0.4 },
    });
    const offRes = importStateJson(offSave);
    expect(offRes.ok).toBe(true);
    if (offRes.ok) {
      expect(offRes.state.preferences.ambientMode).toBe('off');
      expect(offRes.state.preferences.ambientVolume).toBe(0.4);
    }

    const oldPulse = JSON.stringify({
      schemaVersion: 1,
      preferences: { ambientMode: 'pulse', ambientVolume: 0.5 },
    });
    const pulseRes = importStateJson(oldPulse);
    expect(pulseRes.ok).toBe(true);
    if (pulseRes.ok) {
      expect(pulseRes.state.preferences.ambientMode).toBe('groove');
      expect(pulseRes.state.preferences.ambientVolume).toBe(0.5);
    }
  });

  it('round-trips valid v7.5 ambient preferences and sanitizes unknown values to auto', () => {
    const state = createDefaultState();
    state.preferences.ambientMode = 'marimba';
    state.preferences.ambientVolume = 0.65;
    const roundTrip = importStateJson(exportStateJson(state));
    expect(roundTrip.ok).toBe(true);
    if (roundTrip.ok) {
      expect(roundTrip.state.preferences.ambientMode).toBe('marimba');
      expect(roundTrip.state.preferences.ambientVolume).toBe(0.65);
    }

    const bad = JSON.stringify({
      schemaVersion: 1,
      preferences: {
        ambientMode: 'dubstep',
        ambientVolume: 9,
      },
    });
    const sanitized = importStateJson(bad);
    expect(sanitized.ok).toBe(true);
    if (sanitized.ok) {
      expect(sanitized.state.preferences.ambientMode).toBe('auto');
      expect(sanitized.state.preferences.ambientVolume).toBe(1);
    }
  });
});

describe('Timer expire guard', () => {
  it('triggers expire exactly once when remaining <= 0 and not paused', () => {
    expect(
      shouldTriggerTimerExpire({ durationSec: null, remainingSec: 0, paused: false, hasExpired: false })
    ).toBe(false);
    expect(
      shouldTriggerTimerExpire({ durationSec: 60, remainingSec: 1, paused: false, hasExpired: false })
    ).toBe(false);
    expect(
      shouldTriggerTimerExpire({ durationSec: 60, remainingSec: 0, paused: true, hasExpired: false })
    ).toBe(false);
    expect(
      shouldTriggerTimerExpire({ durationSec: 60, remainingSec: 0, paused: false, hasExpired: true })
    ).toBe(false);
    expect(
      shouldTriggerTimerExpire({ durationSec: 60, remainingSec: 0, paused: false, hasExpired: false })
    ).toBe(true);
    expect(
      shouldTriggerTimerExpire({ durationSec: 60, remainingSec: -2, paused: false, hasExpired: false })
    ).toBe(true);
  });

  it('keeps Timer expire logic decoupled from interval cleanup and reports remaining seconds', () => {
    const timerSrc = readRepoFile('src/components/Timer.tsx');
    expect(timerSrc).toContain('hasExpiredRef');
    expect(timerSrc).toContain('onTickRemaining');
    expect(timerSrc).toContain('shouldTriggerTimerExpire');
    expect(timerSrc).toContain('[durationSec, remainingSec, paused]');
  });

  it('keeps PlayScreen exit button compact below 420px so Xong never clips', () => {
    const playSrc = readRepoFile('src/components/PlayScreen.tsx');
    expect(playSrc).toContain('aria-label="Thoát"');
    expect(playSrc).toContain('min-[420px]:inline');
  });
});
