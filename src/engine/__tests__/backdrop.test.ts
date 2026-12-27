// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  PI_STREAM,
  clampDpr,
  computeCurveY,
  computeParallaxOffset,
  createBackdropScene,
  createPulseState,
  emitBackdropBeat,
  emitBackdropReaction,
  resetBackdropSubscribersForTest,
  stepPulseState,
  subscribeBackdropEvents,
} from '../../utils/mathBackdrop';

function readRepoFile(relPath: string): string {
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return readFileSync(resolve(cwd, relPath), 'utf8');
}

describe('mathBackdrop pure helpers (v8a-1)', () => {
  it('exposes the pi decimal stream starting with 3,141592653589793', () => {
    expect(PI_STREAM).toContain('3,141592653589793');
    expect(PI_STREAM.endsWith('...')).toBe(true);
  });

  it('clamps device pixel ratio safely for Android 60fps battery budget', () => {
    expect(clampDpr(1)).toBe(1);
    expect(clampDpr(1.5)).toBe(1.5);
    expect(clampDpr(3)).toBe(1.5);
    expect(clampDpr(2.75, 1.75)).toBe(1.75);
    expect(clampDpr(0)).toBe(1);
    expect(clampDpr(-2)).toBe(1);
    expect(clampDpr(Number.NaN)).toBe(1);
    expect(clampDpr(Number.POSITIVE_INFINITY)).toBe(1);
  });

  it('creates a deterministic 3-layer scene with axes, curves, geometry, pi stream, and math glyphs', () => {
    const sceneA = createBackdropScene(390, 844, 42);
    const sceneB = createBackdropScene(390, 844, 42);

    expect(sceneA).toEqual(sceneB);
    expect(sceneA.axes.length).toBeGreaterThanOrEqual(2);
    expect(sceneA.curves.length).toBeGreaterThanOrEqual(3);
    expect(sceneA.geometry.length).toBeGreaterThanOrEqual(2);
    expect(sceneA.glyphs.length).toBeGreaterThanOrEqual(16);
    expect(sceneA.streams.length).toBeGreaterThanOrEqual(1);
    expect(sceneA.streams.some((s) => s.text.includes('3,141592653589793'))).toBe(true);

    const layers = new Set(sceneA.glyphs.map((g) => g.layer));
    expect(layers.has('far')).toBe(true);
    expect(layers.has('mid')).toBe(true);
    expect(layers.has('near')).toBe(true);

    const allTexts = sceneA.glyphs.map((g) => g.text);
    for (const required of ['π', 'e', 'φ', '∑', '∫']) {
      expect(allTexts).toContain(required);
    }

    // v8.2 vivid cinematic contrast: clearly visible on Android OLED yet bounded below foreground UI
    for (const g of sceneA.glyphs) {
      expect(g.alpha).toBeGreaterThan(0);
      expect(g.alpha).toBeLessThanOrEqual(0.42);
    }
    for (const c of sceneA.curves) {
      expect(c.alpha).toBeGreaterThan(0);
      expect(c.alpha).toBeLessThanOrEqual(0.4);
    }
  });

  it('handles zero or negative dimensions without throwing or producing NaN', () => {
    const scene = createBackdropScene(0, -10, 7);
    expect(scene.width).toBeGreaterThan(0);
    expect(scene.height).toBeGreaterThan(0);
    for (const g of scene.glyphs) {
      expect(Number.isFinite(g.x)).toBe(true);
      expect(Number.isFinite(g.y)).toBe(true);
    }
  });

  it('computes bounded smooth scroll parallax offset by depth', () => {
    expect(computeParallaxOffset(0, 0.25)).toBe(0);
    const far = computeParallaxOffset(400, 0.08);
    const near = computeParallaxOffset(400, 0.28);
    expect(Math.abs(near)).toBeGreaterThan(Math.abs(far));
    expect(computeParallaxOffset(100000, 0.5, 96)).toBe(-96);
    expect(computeParallaxOffset(-5000, 0.5, 96)).toBe(96);
    expect(computeParallaxOffset(Number.NaN, 0.2)).toBe(0);
  });

  it('evaluates finite curve points for all supported graph types', () => {
    const kinds = ['parabola', 'sine', 'cubic', 'arc'] as const;
    for (const kind of kinds) {
      for (const x of [-1, -0.5, 0, 0.5, 1]) {
        const y = computeCurveY(kind, x, 0.4, 1.0);
        expect(Number.isFinite(y)).toBe(true);
      }
    }
    // Parabola is symmetric around 0 at phase 0
    expect(computeCurveY('parabola', -0.5, 0, 1)).toBeCloseTo(computeCurveY('parabola', 0.5, 0, 1), 6);
  });

  it('decays beat and combo pulse states smoothly back to zero', () => {
    const initial = createPulseState();
    expect(initial.beat).toBe(0);
    expect(initial.reaction).toBe(0);

    const active = {
      ...initial,
      beat: 0.9,
      reaction: 1.0,
      wrongFlash: 0.6,
    };

    const afterShort = stepPulseState(active, 0.1);
    expect(afterShort.beat).toBeLessThan(active.beat);
    expect(afterShort.beat).toBeGreaterThan(0);
    expect(afterShort.reaction).toBeLessThan(active.reaction);
    expect(afterShort.reaction).toBeGreaterThan(0);
    expect(afterShort.wrongFlash).toBeLessThan(active.wrongFlash);

    const afterLong = stepPulseState(active, 5);
    expect(afterLong.beat).toBe(0);
    expect(afterLong.reaction).toBe(0);
    expect(afterLong.wrongFlash).toBe(0);
  });

  it('dispatches beat and reaction events cleanly and unsubscribes properly', () => {
    resetBackdropSubscribersForTest();
    const handler = vi.fn();
    const unsubscribe = subscribeBackdropEvents(handler);

    emitBackdropBeat({ kind: 'kick', intensity: 1.8 });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenLastCalledWith({
      type: 'beat',
      kind: 'kick',
      intensity: 1,
    });

    emitBackdropReaction({ kind: 'combo', combo: 6, accent: '#22D3EE' });
    expect(handler).toHaveBeenCalledTimes(2);
    expect(handler).toHaveBeenLastCalledWith({
      type: 'reaction',
      kind: 'combo',
      combo: 6,
      accent: '#22D3EE',
    });

    unsubscribe();
    emitBackdropBeat({ kind: 'downbeat', intensity: 0.7 });
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('keeps #root isolated and MathBackdrop non-interactive without eval or heavy shadowBlur', () => {
    const css = readRepoFile('src/index.css');
    expect(css).toContain('isolation: isolate');
    expect(css).toContain('--mr-surface-raised');
    expect(css).toContain('--mr-surface-recessed');
    expect(css).toContain('.mr-surface-raised');
    expect(css).toContain('.mr-surface-recessed');
    expect(css).toContain('.mr-surface-cta');
    expect(css).toContain('.mr-surface-key');
    expect(css).toContain('.mr-surface-badge');
    expect(css).toContain('overflow-x: clip');
    expect(css).not.toContain('background-attachment: fixed');

    const backdropSrc = readRepoFile('src/components/MathBackdrop.tsx');
    expect(backdropSrc).toContain('-z-10');
    expect(backdropSrc).toContain('pointer-events-none');
    expect(backdropSrc).toContain('prefers-reduced-motion');
    expect(backdropSrc).toContain('visibilitychange');
    expect(backdropSrc).toContain('pagehide');
    expect(backdropSrc).not.toContain('shadowBlur');
    expect(backdropSrc).not.toContain('eval(');
    expect(backdropSrc).not.toContain('new Function');
  });
});
