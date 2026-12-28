// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ARENA_DEVICE_TIP,
  ARENA_LAYOUT_SPECS,
  DEAD_ZONE_DP_2PA,
  DEAD_ZONE_MM_2PA,
  GAP_MM_STANDARD,
  HANDICAP_DEFINITIONS,
  OKABE_ITO_PLAYERS,
  PLAYER_IDS,
  PROMPT_CENTER_MM_3PB,
  PROMPT_PAD_MM,
  contrastRatio,
  getDefaultLayoutForCount,
  splitDisambiguatedDigits,
} from '../arenaTypes';
import {
  ARENA_GAME_MAP,
  ARENA_GAME_REGISTRY,
  getGamesForLayout,
  type ArenaGameDefinition,
  createArenaRegistry,
} from '../gameRegistry';

function readRepoFile(relPath: string): string {
  const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
  return readFileSync(resolve(cwd, relPath), 'utf8');
}

describe('arenaTypes — Okabe-Ito dual-encoded tokens & WCAG ≥ 4.5:1', () => {
  it('defines exact Okabe-Ito colors, shapes, and text colors with contrast ≥ 4.5:1', () => {
    expect(OKABE_ITO_PLAYERS.p1).toMatchObject({ bgHex: '#E69F00', textHex: '#000000', symbol: '●' });
    expect(OKABE_ITO_PLAYERS.p2).toMatchObject({ bgHex: '#0072B2', textHex: '#FFFFFF', symbol: '■' });
    expect(OKABE_ITO_PLAYERS.p3).toMatchObject({ bgHex: '#009E73', textHex: '#000000', symbol: '▲' });
    expect(OKABE_ITO_PLAYERS.p4).toMatchObject({ bgHex: '#D55E00', textHex: '#000000', symbol: '◆' });

    for (const id of PLAYER_IDS) {
      const token = OKABE_ITO_PLAYERS[id];
      const ratio = contrastRatio(token.bgHex, token.textHex);
      expect(ratio, `${id} contrast (${token.bgHex} vs ${token.textHex})`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('defines 5 transparent handicap switches and DR2 geometric layout specs', () => {
    expect(HANDICAP_DEFINITIONS).toHaveLength(5);
    expect(DEAD_ZONE_MM_2PA).toBe(14);
    expect(DEAD_ZONE_DP_2PA).toBe(88);
    expect(GAP_MM_STANDARD).toBe(10);
    expect(PROMPT_CENTER_MM_3PB).toBe(36);
    expect(PROMPT_PAD_MM).toBe(6);
    expect(ARENA_DEVICE_TIP).toContain('3 ngón');

    expect(Object.keys(ARENA_LAYOUT_SPECS).sort()).toEqual([
      '2p-a',
      '3p-b',
      '4p-b',
      '4p-c',
      'pass-and-play',
    ]);
    expect(getDefaultLayoutForCount(2)).toBe('2p-a');
    expect(getDefaultLayoutForCount(3)).toBe('3p-b');
    expect(getDefaultLayoutForCount(4)).toBe('4p-b');
    expect(getDefaultLayoutForCount('pass-and-play')).toBe('pass-and-play');
  });

  it('splits strings to underline 6 and 9 cleanly without modifying other digits', () => {
    const parts = splitDisambiguatedDigits('68 + 9 = 77 (69)');
    expect(parts.filter((p) => p.underline).map((p) => p.text)).toEqual(['6', '9', '6', '9']);
    expect(parts.map((p) => p.text).join('')).toBe('68 + 9 = 77 (69)');
  });
});

describe('gameRegistry — Step 2 parallel extension contract', () => {
  it('registers placeholder games cleanly and supports adding new definitions without mutating globals', () => {
    expect(ARENA_GAME_REGISTRY.length).toBeGreaterThanOrEqual(3);
    for (const game of ARENA_GAME_REGISTRY) {
      expect(ARENA_GAME_MAP.get(game.id)).toBe(game);
      expect(game.supportedLayouts.length).toBeGreaterThan(0);
    }
    expect(getGamesForLayout('2p-a').length).toBeGreaterThan(0);
    expect(getGamesForLayout('pass-and-play').length).toBeGreaterThan(0);

    const custom: ArenaGameDefinition = {
      id: 'demo-step2',
      title: 'Demo Step 2',
      shortTitle: 'Demo',
      tagline: 'Plugin mới',
      accentHex: '#22D3EE',
      inputKind: 'buzzer',
      supportedLayouts: ['2p-a', '4p-b'],
      scoringProfile: 'mcq',
      scoringRule: { correct: 10, wrong: -5, timeout: -5 },
      disambiguateDigits: true,
      status: 'ready',
      createPrompt: () => ({ text: '6 × 9 = ?', options: ['54', '56'] }),
    };

    const registry = createArenaRegistry([...ARENA_GAME_REGISTRY, custom]);
    expect(registry.getById('demo-step2')?.title).toBe('Demo Step 2');
    expect(registry.forLayout('4p-b').some((g) => g.id === 'demo-step2')).toBe(true);
    expect(ARENA_GAME_MAP.has('demo-step2')).toBe(false);
  });

  it('keeps ArenaHub and ArenaLayout free of preventDefault, touch-none, eval, and new Function', () => {
    const hub = readRepoFile('src/arena/ArenaHub.tsx');
    const layout = readRepoFile('src/arena/ArenaLayout.tsx');
    const types = readRepoFile('src/arena/arenaTypes.ts');
    const engine = readRepoFile('src/arena/buzzerEngine.ts');

    for (const [name, src] of [
      ['ArenaHub.tsx', hub],
      ['ArenaLayout.tsx', layout],
      ['arenaTypes.ts', types],
      ['buzzerEngine.ts', engine],
    ] as const) {
      expect(src, `${name} must not use touch-none`).not.toContain('touch-none');
      expect(src, `${name} must not use preventDefault`).not.toContain('preventDefault');
      expect(src, `${name} must not use eval(`).not.toContain('eval(');
      expect(src, `${name} must not use new Function`).not.toContain('new Function');
    }
  });
});
