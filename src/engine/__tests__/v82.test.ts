// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODE_GUIDE_MAP } from '../modeGuides';
import {
  MAX_BACKDROP_RIPPLES,
  computePointerNormalized,
  computePointerParallax,
  createBackdropScene,
  createPointerState,
  evaluateRippleFrame,
  spawnBackdropRipple,
  stepBackdropRipples,
  stepPointerState,
} from '../../utils/mathBackdrop';
import {
  MAX_CARD_TILT_DEG,
  computeArtworkScrollOffset,
  computeCardTilt,
} from '../../utils/tactileTouch';

function readRepoFile(relPath: string): string {
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return readFileSync(resolve(cwd, relPath), 'utf8');
}

describe('v8.2 tactileTouch pure helpers', () => {
  it('computes neutral tilt at card center and physically accurate 2.5D tilt near edges', () => {
    const center = computeCardTilt({
      clientX: 100,
      clientY: 150,
      rectLeft: 0,
      rectTop: 50,
      rectWidth: 200,
      rectHeight: 200,
    });
    expect(center.normX).toBeCloseTo(0, 6);
    expect(center.normY).toBeCloseTo(0, 6);
    expect(center.rotateX).toBeCloseTo(0, 6);
    expect(center.rotateY).toBeCloseTo(0, 6);
    expect(center.spotXPx).toBeCloseTo(100, 6);
    expect(center.spotYPx).toBeCloseTo(100, 6);

    // Pressing top-right tilts top away (+rotateX) and right away (+rotateY)
    const topRight = computeCardTilt({
      clientX: 200,
      clientY: 50,
      rectLeft: 0,
      rectTop: 50,
      rectWidth: 200,
      rectHeight: 200,
    });
    expect(topRight.normX).toBeCloseTo(1, 6);
    expect(topRight.normY).toBeCloseTo(-1, 6);
    expect(topRight.rotateX).toBeCloseTo(MAX_CARD_TILT_DEG, 6);
    expect(topRight.rotateY).toBeCloseTo(MAX_CARD_TILT_DEG, 6);

    // Pressing bottom-left tilts bottom away (-rotateX) and left away (-rotateY)
    const bottomLeft = computeCardTilt({
      clientX: 0,
      clientY: 250,
      rectLeft: 0,
      rectTop: 50,
      rectWidth: 200,
      rectHeight: 200,
    });
    expect(bottomLeft.rotateX).toBeCloseTo(-MAX_CARD_TILT_DEG, 6);
    expect(bottomLeft.rotateY).toBeCloseTo(-MAX_CARD_TILT_DEG, 6);
  });

  it('clamps out-of-bounds pointer coordinates and handles zero/NaN rect dimensions safely', () => {
    const outside = computeCardTilt({
      clientX: 999,
      clientY: -500,
      rectLeft: 10,
      rectTop: 20,
      rectWidth: 100,
      rectHeight: 120,
      maxDeg: 8,
    });
    expect(outside.normX).toBe(1);
    expect(outside.normY).toBe(-1);
    expect(outside.rotateX).toBe(8);
    expect(outside.rotateY).toBe(8);
    expect(outside.spotXPx).toBe(100);
    expect(outside.spotYPx).toBe(0);

    const invalid = computeCardTilt({
      clientX: Number.NaN,
      clientY: 50,
      rectLeft: 0,
      rectTop: 0,
      rectWidth: 0,
      rectHeight: -10,
    });
    expect(invalid.normX).toBe(0);
    expect(invalid.normY).toBe(0);
    expect(invalid.rotateX).toBe(0);
    expect(invalid.rotateY).toBe(0);
    expect(Number.isFinite(invalid.spotXPx)).toBe(true);
    expect(Number.isFinite(invalid.spotYPx)).toBe(true);
  });

  it('computes bounded artwork scroll parallax offset relative to viewport center', () => {
    expect(computeArtworkScrollOffset(400, 800, 14)).toBeCloseTo(0, 6);
    const upper = computeArtworkScrollOffset(100, 800, 14);
    const lower = computeArtworkScrollOffset(700, 800, 14);
    expect(upper).not.toBe(0);
    expect(upper).toBeCloseTo(-lower, 6);
    expect(Math.abs(computeArtworkScrollOffset(-5000, 800, 14))).toBeLessThanOrEqual(14);
    expect(Math.abs(computeArtworkScrollOffset(9000, 800, 14))).toBeLessThanOrEqual(14);
    expect(computeArtworkScrollOffset(Number.NaN, 800, 14)).toBe(0);
    expect(computeArtworkScrollOffset(200, 0, 14)).toBe(0);
  });
});

describe('v8.2 mathBackdrop vivid contrast, pointer parallax & ripples', () => {
  it('boosts contrast across far/mid/near layers while staying readable beneath foreground content', () => {
    const scene = createBackdropScene(390, 844, 42);
    const maxGlyphAlpha = Math.max(...scene.glyphs.map((g) => g.alpha));
    const maxCurveAlpha = Math.max(...scene.curves.map((c) => c.alpha));
    const maxStreamAlpha = Math.max(...scene.streams.map((s) => s.alpha));
    const maxAxisAlpha = Math.max(...scene.axes.map((a) => a.alpha));

    // Must be clearly visible on real Android OLED screens
    expect(maxGlyphAlpha).toBeGreaterThanOrEqual(0.26);
    expect(maxCurveAlpha).toBeGreaterThanOrEqual(0.24);
    expect(maxStreamAlpha).toBeGreaterThanOrEqual(0.22);
    expect(maxAxisAlpha).toBeGreaterThanOrEqual(0.16);

    // Still restrained enough not to overpower cards or PlayScreen prompts
    expect(maxGlyphAlpha).toBeLessThanOrEqual(0.42);
    expect(maxCurveAlpha).toBeLessThanOrEqual(0.4);
    expect(maxStreamAlpha).toBeLessThanOrEqual(0.36);
    expect(maxAxisAlpha).toBeLessThanOrEqual(0.3);

    // Includes extra mid-lower stream framing mobile cards
    expect(scene.streams.length).toBeGreaterThanOrEqual(3);
  });

  it('computes bounded normalized pointer parallax and smooth spring-back when inactive', () => {
    const center = computePointerNormalized(195, 422, 390, 844);
    expect(center.normX).toBeCloseTo(0, 6);
    expect(center.normY).toBeCloseTo(0, 6);

    const edge = computePointerNormalized(999, -200, 390, 844);
    expect(edge.normX).toBe(1);
    expect(edge.normY).toBe(-1);

    const farShift = computePointerParallax(1, -1, 0.14, 48);
    const nearShift = computePointerParallax(1, -1, 0.46, 48);
    expect(Math.abs(nearShift.x)).toBeGreaterThan(Math.abs(farShift.x));
    expect(Math.abs(nearShift.y)).toBeGreaterThan(Math.abs(farShift.y));
    expect(Math.abs(nearShift.x)).toBeLessThanOrEqual(48);

    const active = {
      ...createPointerState(),
      targetNormX: 0.8,
      targetNormY: -0.6,
      active: true,
    };
    const moved = stepPointerState(active, 0.12);
    expect(moved.normX).toBeGreaterThan(0);
    expect(moved.normY).toBeLessThan(0);

    const released = { ...moved, active: false };
    const settled = stepPointerState(released, 3);
    expect(settled.normX).toBe(0);
    expect(settled.normY).toBe(0);
    expect(settled.targetNormX).toBe(0);
    expect(settled.targetNormY).toBe(0);
  });

  it('manages bounded expanding mathematical touch ripples and drops expired entries', () => {
    let ripples = spawnBackdropRipple([], { x: 100, y: 200, maxRadius: 150, strength: 1 });
    expect(ripples).toHaveLength(1);

    const start = evaluateRippleFrame(ripples[0]);
    expect(start.progress).toBe(0);
    expect(start.alpha).toBeGreaterThan(0);

    ripples = stepBackdropRipples(ripples, 0.25);
    const mid = evaluateRippleFrame(ripples[0]);
    expect(mid.radius).toBeGreaterThan(start.radius);
    expect(mid.alpha).toBeLessThan(start.alpha);

    for (let i = 0; i < MAX_BACKDROP_RIPPLES + 3; i++) {
      ripples = spawnBackdropRipple(ripples, { x: i * 10, y: 50, durationSec: 0.8 });
    }
    expect(ripples.length).toBeLessThanOrEqual(MAX_BACKDROP_RIPPLES);

    ripples = stepBackdropRipples(ripples, 2);
    expect(ripples).toHaveLength(0);
  });
});

describe('v8.2 UI polish & non-blocking Android touch invariants', () => {
  it('shortens Calcudoku shortDesc so it fits cleanly without awkward truncation on mobile banners', () => {
    const desc = MODE_GUIDE_MAP.get('calcudoku')!.shortDesc;
    expect(desc.length).toBeLessThanOrEqual(36);
    expect(desc).toContain('3×3');
    expect(desc).toContain('4×4');
  });

  it('keeps MathBackdrop passive, non-blocking, and free of shadowBlur/preventDefault', () => {
    const src = readRepoFile('src/components/MathBackdrop.tsx');
    expect(src).toContain('pointerdown');
    expect(src).toContain('pointermove');
    expect(src).toContain('passive: true');
    expect(src).not.toContain('preventDefault');
    expect(src).not.toContain('shadowBlur');
    expect(src).not.toContain('touch-none');
  });

  it('keeps TactileCard and HomeScreen free of preventDefault and touch-none', () => {
    const cardSrc = readRepoFile('src/components/TactileCard.tsx');
    expect(cardSrc).toContain('onPointerDown');
    expect(cardSrc).toContain('onPointerMove');
    expect(cardSrc).toContain('onPointerUp');
    expect(cardSrc).toContain('onPointerCancel');
    expect(cardSrc).toContain('perspective(');
    expect(cardSrc).not.toContain('preventDefault');
    expect(cardSrc).not.toContain('setPointerCapture');
    expect(cardSrc).not.toContain('touch-none');

    const homeSrc = readRepoFile('src/components/HomeScreen.tsx');
    expect(homeSrc).not.toContain('preventDefault');
    expect(homeSrc).not.toContain('touch-none');

    const artSrc = readRepoFile('src/components/ModeCardArtwork.tsx');
    expect(artSrc).not.toContain('feGaussianBlur');
    expect(artSrc).not.toContain('shadowBlur');
  });
});
