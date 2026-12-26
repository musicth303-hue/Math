import { describe, expect, it } from 'vitest';
import {
  TOUR_STEPS,
  computeTooltipPlacement,
  type TourRect,
} from '../tour';

describe('TOUR_STEPS', () => {
  it('defines the 6 core HomeScreen spotlight anchors in order', () => {
    expect(TOUR_STEPS.map((s) => s.id)).toEqual([
      'hero-elo',
      'adaptive-cta',
      'duration-picker',
      'input-mode',
      'category-tabs',
      'mode-guide-btn',
    ]);
    for (const step of TOUR_STEPS) {
      expect(step.selector).toBe(`[data-tour="${step.id}"]`);
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.description.length).toBeGreaterThan(0);
    }
  });
});

describe('computeTooltipPlacement', () => {
  const viewportW = 390;
  const viewportH = 844;

  it('places tooltip BELOW target when target is in the upper half', () => {
    const rect: TourRect = { top: 90, left: 16, width: 358, height: 140 };
    const pos = computeTooltipPlacement(rect, viewportW, viewportH);

    expect(pos.placement).toBe('bottom');
    expect(pos.top).toBeGreaterThanOrEqual(rect.top + rect.height);
    expect(pos.left).toBeGreaterThanOrEqual(12);
    expect(pos.left + pos.width).toBeLessThanOrEqual(viewportW - 12);
  });

  it('places tooltip ABOVE target when target is in the lower half', () => {
    const rect: TourRect = { top: 610, left: 16, width: 358, height: 48 };
    const pos = computeTooltipPlacement(rect, viewportW, viewportH);

    expect(pos.placement).toBe('top');
    expect(pos.top).toBeLessThan(rect.top);
    expect(pos.top).toBeGreaterThanOrEqual(12);
    expect(pos.left).toBeGreaterThanOrEqual(12);
    expect(pos.left + pos.width).toBeLessThanOrEqual(viewportW - 12);
  });

  it('clamps horizontal left edge to >= 12px for target hugging the left edge', () => {
    const rect: TourRect = { top: 120, left: 2, width: 40, height: 40 };
    const pos = computeTooltipPlacement(rect, viewportW, viewportH);

    expect(pos.left).toBe(12);
    expect(pos.left + pos.width).toBeLessThanOrEqual(viewportW - 12);
  });

  it('clamps horizontal right edge to >= 12px margin for target hugging the right edge', () => {
    const rect: TourRect = { top: 580, left: 344, width: 32, height: 32 };
    const pos = computeTooltipPlacement(rect, viewportW, viewportH);

    expect(pos.left).toBeGreaterThanOrEqual(12);
    expect(pos.left + pos.width).toBeLessThanOrEqual(viewportW - 12);
  });

  it('never overflows narrow mobile viewports (320px)', () => {
    const narrowW = 320;
    const rect: TourRect = { top: 100, left: 10, width: 300, height: 80 };
    const pos = computeTooltipPlacement(rect, narrowW, 640);

    expect(pos.width).toBeLessThanOrEqual(narrowW - 24);
    expect(pos.left).toBeGreaterThanOrEqual(12);
    expect(pos.left + pos.width).toBeLessThanOrEqual(narrowW - 12);
  });

  it('clamps vertical top within viewport on very short screens', () => {
    const shortH = 380;
    const rect: TourRect = { top: 200, left: 20, width: 200, height: 60 };
    const pos = computeTooltipPlacement(rect, viewportW, shortH, {
      tooltipHeight: 190,
      margin: 12,
    });

    expect(pos.top).toBeGreaterThanOrEqual(12);
    expect(pos.top + 190).toBeLessThanOrEqual(shortH - 12);
  });
});
