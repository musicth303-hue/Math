// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readdirSync, readFileSync, statSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ALL_HUB_MODE_IDS } from '../../engine/modeGuides';
import { SCHEMA_VERSION, STORAGE_KEY } from '../../engine/storage';
import {
  CODEX_SCHEMA_VERSION,
  CODEX_STARTER_CATALOG,
  CODEX_STARTER_LUX,
  CODEX_STORAGE_KEY,
  SYNTHESIS_SETS,
  createInitialCodexState,
  loadCodexState,
  saveCodexState,
} from '../codexCatalog';
import {
  isCodexAudioActuallyPlaying,
  resolveCodexMusicToggleAction,
  tryStartCodexAudioOnGesture,
  type CodexAudioState,
} from '../CodexHub';
import { CARD_RARITIES, CODEX_DOMAINS, FRONT_HOOK_MAX_LEN } from '../economyTypes';
import {
  GACHA_BEATS,
  GACHA_QUICK_OPEN_MS,
  GACHA_TIMINGS,
  getGachaBeatAt,
  shouldAutoPauseQuickOpen,
} from '../GachaRevealModal';
import {
  SYNTHESIS_SEAL_TEXT,
  SYNTHESIS_SILENCE_MS,
  SYNTHESIS_TOTAL_MS,
  getSynthesisStepAt,
} from '../SynthesisRitualModal';

function getRepoRoot(): string {
  return (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
}

function readRepoFile(relPath: string): string {
  return readFileSync(resolve(getRepoRoot(), relPath), 'utf8');
}

function listCodexProdFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === '__tests__') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...listCodexProdFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe('codexCatalog — starter dataset, Unicode quality & isolated storage', () => {
  it('covers all 7 domains and all 4 rarities without forbidden legendary label', () => {
    const domainsSeen = new Set(CODEX_STARTER_CATALOG.map((c) => c.domain));
    for (const domain of CODEX_DOMAINS) {
      expect(domainsSeen.has(domain.id), `missing domain ${domain.id}`).toBe(true);
    }

    const raritiesSeen = new Set(CODEX_STARTER_CATALOG.map((c) => c.rarity));
    for (const rarity of CARD_RARITIES) {
      expect(raritiesSeen.has(rarity), `missing rarity ${rarity}`).toBe(true);
    }
    expect(raritiesSeen.has('legendary' as never)).toBe(false);

    // Every domain should contain at least 1 card of each rarity for Theme Packs
    for (const domain of CODEX_DOMAINS) {
      const domainRarities = new Set(
        CODEX_STARTER_CATALOG.filter((c) => c.domain === domain.id).map((c) => c.rarity)
      );
      for (const rarity of CARD_RARITIES) {
        expect(
          domainRarities.has(rarity),
          `domain ${domain.id} missing rarity ${rarity}`
        ).toBe(true);
      }
    }
  });

  it('uses unique ids, clean Unicode math, frontHook <= 22 chars, backDetail, and source', () => {
    const ids = new Set<string>();
    const rawLatexPattern = /\\(?:frac|sqrt|sum|int|alpha|beta|pi|theta|lim|infty)\b|\$[^$]+\$/;

    for (const card of CODEX_STARTER_CATALOG) {
      expect(ids.has(card.id), `duplicate id ${card.id}`).toBe(false);
      ids.add(card.id);
      expect(card.frontHook.trim().length, `${card.id} frontHook empty`).toBeGreaterThan(0);
      expect(
        card.frontHook.length,
        `${card.id} frontHook "${card.frontHook}" exceeds ${FRONT_HOOK_MAX_LEN}`
      ).toBeLessThanOrEqual(FRONT_HOOK_MAX_LEN);
      expect(card.backDetail.trim().length, `${card.id} backDetail empty`).toBeGreaterThan(10);
      expect(card.source.trim().length, `${card.id} source empty`).toBeGreaterThan(3);
      expect(rawLatexPattern.test(card.frontHook), `${card.id} raw latex in frontHook`).toBe(false);
      expect(rawLatexPattern.test(card.backDetail), `${card.id} raw latex in backDetail`).toBe(false);
    }
  });

  it('defines at least 2 Synthesis Codex sets with 4 unique shards each', () => {
    expect(SYNTHESIS_SETS.length).toBeGreaterThanOrEqual(2);
    for (const set of SYNTHESIS_SETS) {
      expect(set.shards).toHaveLength(4);
      const shardIds = new Set(set.shards.map((s) => s.id));
      expect(shardIds.size).toBe(4);
      expect(set.resultCard.frontHook.length).toBeLessThanOrEqual(FRONT_HOOK_MAX_LEN);
      expect(set.resultCard.source.trim().length).toBeGreaterThan(3);
    }
  });

  it('uses isolated storage key mathreflex_codex_v1, schemaVersion 1, and 500 Lux starter gift', () => {
    expect(CODEX_STORAGE_KEY).toBe('mathreflex_codex_v1');
    expect(CODEX_SCHEMA_VERSION).toBe(1);
    expect(CODEX_STARTER_LUX).toBe(500);

    const fresh = createInitialCodexState();
    expect(fresh.schemaVersion).toBe(1);
    expect(fresh.economy.lux).toBe(500);
    expect(fresh.economy.shop.offers).toHaveLength(3);

    // At least one Synthesis set starts ready at 4/4 so user can experience the ritual immediately
    const hasReadySet = SYNTHESIS_SETS.some((set) =>
      set.shards.every((s) => fresh.ownedShards.includes(s.id))
    );
    expect(hasReadySet).toBe(true);

    // Safe read/write with in-memory mock storage
    const bag = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => bag.get(k) ?? null,
      setItem: (k: string, v: string) => {
        bag.set(k, v);
      },
    };
    saveCodexState(fresh, mockStorage);
    expect(bag.has('mathreflex_codex_v1')).toBe(true);
    const loaded = loadCodexState(mockStorage);
    expect(loaded.economy.lux).toBe(500);

    // Corrupted JSON falls back cleanly
    bag.set('mathreflex_codex_v1', '{broken-json');
    const recovered = loadCodexState(mockStorage);
    expect(recovered.economy.lux).toBe(500);
  });
});

describe('GachaRevealModal — 5-beat DR10 timing & quick-open rules', () => {
  it('matches exact DR10 total durations and golden pre-drop silence per rarity', () => {
    expect(GACHA_BEATS).toEqual([
      'anticipation',
      'tension',
      'pre_drop',
      'reveal',
      'afterglow',
    ]);
    expect(GACHA_TIMINGS.common.totalMs).toBe(970);
    expect(GACHA_TIMINGS.rare.totalMs).toBe(1350);
    expect(GACHA_TIMINGS.epic.totalMs).toBe(1960);
    expect(GACHA_TIMINGS.mythic.totalMs).toBe(2860);

    expect(GACHA_TIMINGS.common.preDropMs).toBe(30);
    expect(GACHA_TIMINGS.rare.preDropMs).toBe(30);
    expect(GACHA_TIMINGS.epic.preDropMs).toBe(80);
    expect(GACHA_TIMINGS.mythic.preDropMs).toBe(160);

    expect(GACHA_QUICK_OPEN_MS).toBe(180);

    for (const rarity of CARD_RARITIES) {
      const t = GACHA_TIMINGS[rarity];
      expect(t.anticipationMs + t.tensionMs + t.preDropMs + t.revealMs + t.afterglowMs).toBe(
        t.totalMs
      );
      expect(getGachaBeatAt(rarity, 0)).toBe('anticipation');
      expect(getGachaBeatAt(rarity, t.anticipationMs + 5)).toBe('tension');
      expect(getGachaBeatAt(rarity, t.anticipationMs + t.tensionMs + 5)).toBe('pre_drop');
      expect(getGachaBeatAt(rarity, t.totalMs)).toBe('afterglow');
    }
  });

  it('auto-pauses quick-open only on NEW epic or mythic cards', () => {
    const sample = CODEX_STARTER_CATALOG[0];
    expect(
      shouldAutoPauseQuickOpen({
        card: { ...sample, rarity: 'mythic' },
        isDuplicate: false,
        axiomRefunded: 0,
        pitySource: 'none',
      })
    ).toBe(true);
    expect(
      shouldAutoPauseQuickOpen({
        card: { ...sample, rarity: 'epic' },
        isDuplicate: false,
        axiomRefunded: 0,
        pitySource: 'none',
      })
    ).toBe(true);
    expect(
      shouldAutoPauseQuickOpen({
        card: { ...sample, rarity: 'mythic' },
        isDuplicate: true,
        axiomRefunded: 250,
        pitySource: 'none',
      })
    ).toBe(false);
    expect(
      shouldAutoPauseQuickOpen({
        card: { ...sample, rarity: 'rare' },
        isDuplicate: false,
        axiomRefunded: 0,
        pitySource: 'none',
      })
    ).toBe(false);
  });
});

describe('SynthesisRitualModal — 2.2 s 5-step crystallization timing', () => {
  it('uses 2200 ms total, 160 ms platinum silence, and exact seal text', () => {
    expect(SYNTHESIS_TOTAL_MS).toBe(2200);
    expect(SYNTHESIS_SILENCE_MS).toBe(160);
    expect(SYNTHESIS_SEAL_TEXT).toBe('SYNTH · 04/04 · ĐÃ KẾT TINH');

    expect(getSynthesisStepAt(0)).toBe('locate');
    expect(getSynthesisStepAt(500)).toBe('converge');
    expect(getSynthesisStepAt(1050)).toBe('silence');
    expect(getSynthesisStepAt(1400)).toBe('engrave');
    expect(getSynthesisStepAt(2000)).toBe('seal');
  });
});

describe('v10c static & architectural invariants', () => {
  it('never creates a second AudioContext inside src/codex/ and imports codexTheme.css only in CodexHub.tsx', () => {
    const prodFiles = listCodexProdFiles(resolve(getRepoRoot(), 'src/codex'));
    let cssImportCount = 0;

    for (const filePath of prodFiles) {
      const content = readFileSync(filePath, 'utf8');
      expect(content, `${filePath} must not call new AudioContext`).not.toMatch(
        /new\s+AudioContext\b/
      );
      if (/import\s+['"]\.\/codexTheme\.css['"]/.test(content)) {
        cssImportCount += 1;
        expect(filePath.endsWith('CodexHub.tsx'), `unexpected CSS import in ${filePath}`).toBe(true);
      }
    }
    expect(cssImportCount).toBe(1);
  });

  it('keeps pan-x strictly scoped to the 48px tear strip in AxiomShopView.tsx', () => {
    const shopSrc = readRepoFile('src/codex/AxiomShopView.tsx');
    expect(shopSrc).toContain('pan-x');
    expect(shopSrc).toContain('48');
    expect(shopSrc).toContain('ĐÃ SỞ HỮU');
    expect(shopSrc).toContain('Tỷ lệ rơi (p)');
    expect(shopSrc).toContain('Sealed Specimen Folio');
    expect(shopSrc).toContain('tabular-nums');
    expect(shopSrc).not.toContain('touch-none');
  });

  it('keeps gacha audio sync, skip button at t=0, vibrate(0), reduced motion guards, and clean copy', () => {
    const gachaSrc = readRepoFile('src/codex/GachaRevealModal.tsx');
    expect(gachaSrc).toContain('onGachaOpen');
    expect(gachaSrc).toContain('onRareCardFlip');
    expect(gachaSrc).toContain('Bỏ qua');
    expect(gachaSrc).toContain('Mở nhanh');
    expect(gachaSrc).toContain('vibrate(0)');
    expect(gachaSrc).toContain('prefers-reduced-motion');
    expect(gachaSrc).toContain('Sealed Specimen Folio');
    expect(gachaSrc).not.toContain('totalMs} ms');
    expect(gachaSrc).not.toContain('preDropMs} ms');
  });

  it('wires CodexHub lazily in App.tsx, adds entry in HomeScreen.tsx, preserves invariants & CACHE_VERSION v10.3', () => {
    expect(STORAGE_KEY).toBe('mathreflex40_state');
    expect(SCHEMA_VERSION).toBe(1);
    expect(ALL_HUB_MODE_IDS.length).toBe(19);

    const appSrc = readRepoFile('src/App.tsx');
    expect(appSrc).toContain("import('./codex/CodexHub')");
    expect(appSrc).toContain('onOpenCodex');

    const homeSrc = readRepoFile('src/components/HomeScreen.tsx');
    expect(homeSrc).toContain('onOpenCodex');

    const swSrc = readRepoFile('public/sw.js');
    expect(swSrc).toContain("const CACHE_VERSION = 'mathreflex-v10.3';");
    expect(swSrc).toContain('./icon.svg?v=5');

    const ambientSrc = readRepoFile('src/utils/ambientAudio.ts');
    expect(ambientSrc).toContain('getSharedAudioContext');

    const hubSrc = readRepoFile('src/codex/CodexHub.tsx');
    expect(hubSrc).toContain('switchZone');
    expect(hubSrc).toContain('getSharedAudioContext');
    expect(hubSrc).toContain('ECO');
    expect(hubSrc).toContain('codexSfx');
    expect(hubSrc).toContain('playPackOpen');
    expect(hubSrc).toContain('playPurchaseConfirm');

    const shopSrc = readRepoFile('src/codex/AxiomShopView.tsx');
    expect(shopSrc).toContain('playTearProgress');

    const gachaSrc = readRepoFile('src/codex/GachaRevealModal.tsx');
    expect(gachaSrc).toContain('playCardFlip');

    const synthSrc = readRepoFile('src/codex/SynthesisRitualModal.tsx');
    expect(synthSrc).toContain('playSynthesisPhase');
  });
});

describe('v10.3b-2b — AudioContext unlock/resume on suspended & interrupted states', () => {
  it('re-starts engine after async resume() resolves from both suspended and interrupted states', async () => {
    for (const initialState of ['suspended', 'interrupted'] as const) {
      let resolveResume: () => void = () => {};
      const mockCtx = {
        state: initialState as string,
        resume: vi.fn(
          () =>
            new Promise<void>((resolve) => {
              resolveResume = () => {
                mockCtx.state = 'running';
                resolve();
              };
            })
        ),
      };
      const fakeEngine = { start: vi.fn() };
      const states: CodexAudioState[] = [];

      const afterSync = tryStartCodexAudioOnGesture({
        musicEnabled: true,
        getContext: () => mockCtx as unknown as AudioContext,
        ensureEngine: () => fakeEngine as unknown as import('../codexMusic').CodexMusicEngine,
        onAudioState: (s) => states.push(s),
      });

      expect(afterSync).toBe(initialState);
      expect(mockCtx.resume).toHaveBeenCalledTimes(1);
      expect(isCodexAudioActuallyPlaying(true, afterSync)).toBe(false);
      expect(resolveCodexMusicToggleAction(true, afterSync)).toBe('resume');

      const callsBeforeResolve = fakeEngine.start.mock.calls.length;
      resolveResume();
      await Promise.resolve();
      await Promise.resolve();

      expect(states[states.length - 1]).toBe('running');
      expect(isCodexAudioActuallyPlaying(true, states[states.length - 1])).toBe(true);
      expect(fakeEngine.start.mock.calls.length).toBeGreaterThan(callsBeforeResolve);
    }
  });

  it('binds pageshow, visibilitychange, ctx.onstatechange & capture-phase gesture unlock in CodexHub and ambientAudio', () => {
    const hubSrc = readRepoFile('src/codex/CodexHub.tsx');
    expect(hubSrc).toContain("addEventListener('pageshow'");
    expect(hubSrc).toContain("addEventListener('visibilitychange'");
    expect(hubSrc).toContain("addEventListener('pointerdown'");
    expect(hubSrc).toContain("addEventListener('touchend'");
    expect(hubSrc).toContain("addEventListener('keydown'");
    expect(hubSrc).toContain('capture: true');
    expect(hubSrc).toContain('onstatechange');
    expect(hubSrc).toContain('data-codex-music-toggle');

    const ambientSrc = readRepoFile('src/utils/ambientAudio.ts');
    expect(ambientSrc).toContain("addEventListener('pageshow'");
    expect(ambientSrc).toContain("ctxState === 'suspended' || ctxState === 'interrupted'");
    expect(ambientSrc).toContain('onstatechange');
  });
});

