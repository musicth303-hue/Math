// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AMBIENT_VOLUME,
  clampAmbientVolume,
  getAmbientCategoryForMode,
  resolveAmbientTrack,
} from '../../utils/ambientAudio';
import { shouldTriggerTimerExpire } from '../../utils/timerGuard';
import {
  createDefaultState,
  exportStateJson,
  importStateJson,
} from '../storage';

function readRepoFile(relPath: string): string {
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return readFileSync(resolve(cwd, relPath), 'utf8');
}

describe('resolveAmbientTrack', () => {
  it('maps auto preference by screen, category, and Zen mode', () => {
    expect(resolveAmbientTrack('auto', 'home', 'all', false)).toBe('lofi');
    expect(resolveAmbientTrack('auto', 'summary', 'reflex', false)).toBe('lofi');

    expect(resolveAmbientTrack('auto', 'play', 'reflex', false)).toBe('pulse');
    expect(resolveAmbientTrack('auto', 'play', 'instant', false)).toBe('pulse');

    expect(resolveAmbientTrack('auto', 'play', 'memory', false)).toBe('rain');

    expect(resolveAmbientTrack('auto', 'play', 'hsg', false)).toBe('focus');
    expect(resolveAmbientTrack('auto', 'play', 'visual', false)).toBe('focus');

    expect(resolveAmbientTrack('auto', 'play', 'logic', false)).toBe('lofi');

    // Zen mode overrides timed pulse/focus back to calm lofi
    expect(resolveAmbientTrack('auto', 'play', 'reflex', true)).toBe('lofi');
    expect(resolveAmbientTrack('auto', 'play', 'instant', true)).toBe('lofi');
    expect(resolveAmbientTrack('auto', 'play', 'hsg', true)).toBe('lofi');
    expect(resolveAmbientTrack('auto', 'play', 'memory', true)).toBe('rain');
  });

  it('respects explicit locked preferences over context', () => {
    expect(resolveAmbientTrack('off', 'play', 'reflex', false)).toBe('off');
    expect(resolveAmbientTrack('lofi', 'play', 'memory', false)).toBe('lofi');
    expect(resolveAmbientTrack('rain', 'home', 'all', false)).toBe('rain');
    expect(resolveAmbientTrack('pulse', 'play', 'logic', true)).toBe('pulse');
    expect(resolveAmbientTrack('focus', 'summary', 'reflex', false)).toBe('focus');
  });
});

describe('getAmbientCategoryForMode', () => {
  it('maps modes to the intended hub ambient groups', () => {
    expect(getAmbientCategoryForMode('arithmetic', 'standard', 60)).toBe('reflex');
    expect(getAmbientCategoryForMode('fractions', 'standard', 60)).toBe('reflex');
    expect(getAmbientCategoryForMode('raindrops', 'standard', 60)).toBe('reflex');

    // Timed instant mode elevates to pulse category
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

describe('clampAmbientVolume & storage sanitization', () => {
  it('clamps invalid and out-of-range volumes safely', () => {
    expect(clampAmbientVolume(0)).toBe(0);
    expect(clampAmbientVolume(0.42)).toBe(0.42);
    expect(clampAmbientVolume(1)).toBe(1);
    expect(clampAmbientVolume(-0.5)).toBe(0);
    expect(clampAmbientVolume(2.4)).toBe(1);
    expect(clampAmbientVolume(Number.NaN)).toBe(DEFAULT_AMBIENT_VOLUME);
    expect(clampAmbientVolume(Number.POSITIVE_INFINITY)).toBe(DEFAULT_AMBIENT_VOLUME);
  });

  it('defaults ambientMode to off and ambientVolume to 0.35 for legacy saves', () => {
    const def = createDefaultState();
    expect(def.preferences.ambientMode).toBe('off');
    expect(def.preferences.ambientVolume).toBe(0.35);

    const legacy = JSON.stringify({
      schemaVersion: 1,
      preferences: { durationSec: 60, rangeId: 'auto', soundEnabled: true, hapticsEnabled: true },
    });
    const res = importStateJson(legacy);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.preferences.ambientMode).toBe('off');
    expect(res.state.preferences.ambientVolume).toBe(0.35);
  });

  it('round-trips valid ambient preferences and sanitizes invalid values', () => {
    const state = createDefaultState();
    state.preferences.ambientMode = 'focus';
    state.preferences.ambientVolume = 0.65;
    const roundTrip = importStateJson(exportStateJson(state));
    expect(roundTrip.ok).toBe(true);
    if (roundTrip.ok) {
      expect(roundTrip.state.preferences.ambientMode).toBe('focus');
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
      expect(sanitized.state.preferences.ambientMode).toBe('off');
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
