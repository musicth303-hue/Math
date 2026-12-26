// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function readRepoFile(relPath: string): string {
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return readFileSync(resolve(cwd, relPath), 'utf8');
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

const MINI_GAME_FILES = [
  'src/components/PrimePlayScreen.tsx',
  'src/components/SchultePlayScreen.tsx',
  'src/components/FlashPlayScreen.tsx',
  'src/components/Game24PlayScreen.tsx',
  'src/components/SumpletePlayScreen.tsx',
  'src/components/MathlerPlayScreen.tsx',
  'src/components/BalancePlayScreen.tsx',
  'src/components/AnglesPlayScreen.tsx',
  'src/components/NBackPlayScreen.tsx',
  'src/components/RaindropsPlayScreen.tsx',
  'src/components/CalcudokuPlayScreen.tsx',
] as const;

describe('MathReflex v8b — PlayScreen, NumericKeypad 2.5D, Mini-games & SummaryScreen', () => {
  it('upgrades PlayScreen with v8a-1 2.5D surfaces, backdrop reactions, and compact <420px header', () => {
    const src = readRepoFile('src/components/PlayScreen.tsx');
    expect(src).toContain('mr-surface-raised');
    expect(src).toContain('mr-surface-recessed');
    expect(src).toContain('mr-surface-well');
    expect(src).toContain('mr-surface-key');
    expect(src).toContain('mr-surface-badge');
    expect(src).toContain('mr-surface-cta');
    expect(src).toContain('emitBackdropReaction');
    expect(src).toContain("kind: nextCombo >= 3 ? 'combo' : 'correct'");
    expect(src).toContain("kind: 'wrong'");
    // Compact mobile header guarantees Xong is never clipped under 420px
    expect(src).toContain('aria-label="Thoát"');
    expect(src).toContain('min-[420px]:inline');
    expect(src).toContain('whitespace-nowrap');
    expect(src).toContain('shrink-0');
    expect(src).not.toContain('shadowBlur');
    expect(stripComments(src)).not.toContain('<input');
  });

  it('upgrades NumericKeypad to tactile 2.5D keys inside a recessed deck without native input or shadowBlur', () => {
    const src = readRepoFile('src/components/NumericKeypad.tsx');
    expect(src).toContain('mr-surface-recessed');
    expect(src).toContain('mr-surface-key');
    expect(src).toContain('active:translate-y-[2px]');
    expect(stripComments(src)).not.toContain('<input');
    expect(src).not.toContain('shadowBlur');
  });

  it('syncs all 11 mini-game containers to v8a-1 2.5D tokens while preserving pb-24 and backdrop reactions', () => {
    for (const file of MINI_GAME_FILES) {
      const src = readRepoFile(file);
      expect(src, `${file} should use mr-surface-raised or mr-surface-well`).toMatch(
        /mr-surface-raised|mr-surface-well/
      );
      expect(src, `${file} should use mr-surface-recessed`).toContain('mr-surface-recessed');
      expect(src, `${file} should use mr-surface-key`).toContain('mr-surface-key');
      expect(src, `${file} should emit backdrop reactions`).toContain('emitBackdropReaction');
      expect(src, `${file} should keep pb-24`).toContain('pb-24');
      expect(src, `${file} must not use shadowBlur`).not.toContain('shadowBlur');
      expect(stripComments(src), `${file} must not use native <input`).not.toContain('<input');
      expect(src, `${file} must not use touch-none`).not.toContain('touch-none');
    }
  });

  it('keeps touch-none strictly on ScratchpadDrawer canvas only', () => {
    const scratchSrc = readRepoFile('src/components/ScratchpadDrawer.tsx');
    const occurrences = scratchSrc.match(/touch-none/g) ?? [];
    expect(occurrences.length).toBe(1);
    expect(scratchSrc).toContain('mr-surface-well');
    expect(readRepoFile('src/components/PlayScreen.tsx')).not.toContain('touch-none');
    expect(readRepoFile('src/components/SummaryScreen.tsx')).not.toContain('touch-none');
  });

  it('upgrades SummaryScreen with 2.5D ELO/Rank showcase, compact CTAs, and backdrop reaction', () => {
    const src = readRepoFile('src/components/SummaryScreen.tsx');
    expect(src).toContain('mr-surface-raised');
    expect(src).toContain('mr-surface-well');
    expect(src).toContain('mr-surface-recessed');
    expect(src).toContain('mr-surface-badge');
    expect(src).toContain('mr-surface-key');
    expect(src).toContain('emitBackdropReaction');
    expect(src).toContain('eloRank.title');
    expect(src).toContain('pb-24');
    expect(src).not.toContain('shadowBlur');
  });
});
