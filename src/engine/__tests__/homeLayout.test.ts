// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_HUB_MODE_IDS } from '../modeGuides';
import { TOUR_STEPS } from '../tour';
import type { HubCategoryId, ModeId } from '../types';
import {
  FEATURED_BANNER_MODES,
  MODE_ARTWORK_META_MAP,
  buildHybridRows,
  getCardLayout,
  getModeArtworkMeta,
} from '../../utils/homeLayout';

function readRepoFile(relPath: string): string {
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return readFileSync(resolve(cwd, relPath), 'utf8');
}

const HUB_CATEGORY_MODES: Record<HubCategoryId, readonly ModeId[]> = {
  all: ALL_HUB_MODE_IDS,
  reflex: ['arithmetic', 'fractions', 'raindrops'],
  visual: ['compare', 'estimation', 'balance', 'angles'],
  logic: ['sequence', 'operators', 'game24', 'sumplete', 'mathler', 'calcudoku'],
  hsg: ['algebra', 'numtheory', 'prime'],
  memory: ['schulte', 'flash', 'nback'],
};

describe('homeLayout pure helpers (v8a-2)', () => {
  it('features flagship modes as wide 1-column banners and keeps others as 2-column tiles', () => {
    expect(FEATURED_BANNER_MODES.has('game24')).toBe(true);
    expect(FEATURED_BANNER_MODES.has('calcudoku')).toBe(true);
    expect(FEATURED_BANNER_MODES.has('raindrops')).toBe(true);
    expect(getCardLayout('game24')).toBe('banner');
    expect(getCardLayout('calcudoku')).toBe('banner');
    expect(getCardLayout('arithmetic')).toBe('tile');
    expect(getCardLayout('compare')).toBe('tile');
  });

  it('builds balanced hybrid rows with zero orphan half-rows across every hub tab', () => {
    const tabs: HubCategoryId[] = ['all', 'reflex', 'visual', 'logic', 'hsg', 'memory'];

    for (const tab of tabs) {
      const input = HUB_CATEGORY_MODES[tab];
      const rows = buildHybridRows(input, tab);
      const flattened: ModeId[] = [];

      for (const row of rows) {
        if (row.kind === 'banner') {
          flattened.push(row.mode);
        } else {
          expect(row.modes.length).toBe(2);
          flattened.push(row.modes[0], row.modes[1]);
        }
      }

      // Every mode appears exactly once — none dropped, none duplicated
      expect(flattened.length).toBe(input.length);
      expect(new Set(flattened)).toEqual(new Set(input));
    }

    // All tab starts with featured banner rhythm and includes both Game 24 and Calcudoku as banners
    const allRows = buildHybridRows(ALL_HUB_MODE_IDS, 'all');
    const allBanners = allRows.filter((r) => r.kind === 'banner').map((r) => r.mode);
    expect(allBanners).toContain('game24');
    expect(allBanners).toContain('calcudoku');
    expect(allBanners).toContain('raindrops');
    expect(allRows.some((r) => r.kind === 'pair')).toBe(true);
  });

  it('handles odd non-featured mode lists without producing a 1-item pair', () => {
    const rows = buildHybridRows(['arithmetic', 'compare', 'operators'], 'all');
    const flattened = rows.flatMap((r) => (r.kind === 'banner' ? [r.mode] : [...r.modes]));
    expect(new Set(flattened)).toEqual(new Set(['arithmetic', 'compare', 'operators']));
    for (const row of rows) {
      if (row.kind === 'pair') {
        expect(row.modes.length).toBe(2);
      }
    }
  });

  it('defines artwork metadata, safe right padding, tilt, and display title for all 19 modes plus adaptive', () => {
    const allSessionModes = [...ALL_HUB_MODE_IDS, 'adaptive'] as const;
    expect(MODE_ARTWORK_META_MAP.size).toBe(allSessionModes.length);

    for (const mode of allSessionModes) {
      const meta = getModeArtworkMeta(mode);
      expect(meta.displayTitle.length).toBeGreaterThan(0);
      expect(meta.family.length).toBeGreaterThan(0);
      expect(meta.accentHex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(meta.tintRgba).toContain('rgba(');
      expect(Number.isFinite(meta.tiltDeg)).toBe(true);
      expect(Math.abs(meta.tiltDeg)).toBeLessThanOrEqual(20);
      expect(meta.bannerSafeRightPx).toBeGreaterThanOrEqual(104);
      expect(meta.tileSafeRightPx).toBeGreaterThanOrEqual(40);
    }

    expect(getModeArtworkMeta('adaptive').displayTitle).toBe('LUYỆN THÍCH ỨNG');
    expect(getModeArtworkMeta('game24').displayTitle).toBe('GAME 24');
    expect(getModeArtworkMeta('calcudoku').displayTitle).toBe('CALCUDOKU');
  });

  it('preserves all 6 SpotlightTour data-tour anchors and v8a-2 constraints in HomeScreen', () => {
    const homeSrc = readRepoFile('src/components/HomeScreen.tsx');
    for (const step of TOUR_STEPS) {
      const attrMatch = /data-tour="([^"]+)"/.exec(step.selector);
      expect(attrMatch).not.toBeNull();
      const id = attrMatch![1];
      const attrPattern = new RegExp(`data-tour=(?:"${id}"|\\{[^}]*'${id}'[^}]*\\})`);
      expect(homeSrc).toMatch(attrPattern);
    }

    // Uses v8a-1 design tokens and preserves pb-24 & non-invasive constraints
    expect(homeSrc).toContain('mr-surface-raised');
    expect(homeSrc).toContain('mr-surface-recessed');
    expect(homeSrc).toContain('mr-surface-badge');
    expect(homeSrc).toContain('pb-24');
    expect(homeSrc).not.toContain('touch-none');
  });
});
