// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in used only inside Vitest node environment (no @types/node in stack)
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CODEX_CARDS_PER_DOMAIN,
  CODEX_DOMAIN_COUNT,
  CODEX_DOMAINS,
  CODEX_RARITY_DISTRIBUTION,
  CODEX_TOTAL_CARDS,
  CRAFT_COST_AXIOM,
  DUPLICATE_REFUND_AXIOM,
  FOIL_T1_COST_AXIOM,
  FOIL_T1_COST_LUX,
  FRONT_HOOK_MAX_LEN,
  MACRO_PHASES,
  MARKOV_MATRICES,
  MASTER_MUSIC_GAIN,
  MUSIC_MODES,
  MUSIC_SCENES,
  MUSIC_VARIANTS,
  PACK_CONFIG,
  PITY_CONFIG,
  QUEST_CONFIG,
  ROOT_FREQ_D2,
  SATURATOR_DRIVE,
  SHOP_DIRECT_PRICE_LUX,
  STREAK_FREEZE_CONFIG,
  VIRTUAL_BASS_IMAG,
  buildCodexCatalog,
  buyShopOffer,
  buyStreakFreeze,
  claimQuest,
  computeMacroPhase,
  computeSwingOffsetSec,
  craftCard,
  createInitialEconomyState,
  generateEuclideanPattern,
  getPityRates,
  isValidFrontHook,
  mulberry32,
  openPack,
  progressQuest,
  recordDailyActivity,
  rerollQuest,
  rotateWeeklyShop,
  upgradeCardToFoil,
  type CardRarity,
} from '../index';

function readCodexFile(fileName: string): string {
  const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
  return readFileSync(resolve(cwd, 'src/codex', fileName), 'utf8');
}

describe('codexCore — economy constants & catalog structure', () => {
  it('defines 280 cards across 7 domains with exact 20C / 12R / 6E / 2M ratio', () => {
    expect(CODEX_DOMAIN_COUNT).toBe(7);
    expect(CODEX_CARDS_PER_DOMAIN).toBe(40);
    expect(CODEX_TOTAL_CARDS).toBe(280);
    expect(CODEX_DOMAINS).toHaveLength(7);
    expect(CODEX_RARITY_DISTRIBUTION).toEqual({
      common: 20,
      rare: 12,
      epic: 6,
      mythic: 2,
    });

    const catalog = buildCodexCatalog();
    expect(catalog).toHaveLength(280);

    for (const domain of CODEX_DOMAINS) {
      const domainCards = catalog.filter((c) => c.domain === domain.id);
      expect(domainCards).toHaveLength(40);
      expect(domainCards.filter((c) => c.rarity === 'common')).toHaveLength(20);
      expect(domainCards.filter((c) => c.rarity === 'rare')).toHaveLength(12);
      expect(domainCards.filter((c) => c.rarity === 'epic')).toHaveLength(6);
      expect(domainCards.filter((c) => c.rarity === 'mythic')).toHaveLength(2);
    }

    for (const card of catalog) {
      expect(isValidFrontHook(card.frontHook)).toBe(true);
      expect(card.frontHook.length).toBeLessThanOrEqual(FRONT_HOOK_MAX_LEN);
      expect(card.backDetail.length).toBeGreaterThan(0);
      expect(card.source.length).toBeGreaterThan(0);
    }
  });

  it('keeps exact 1:4 duplicate refund vs craft cost ratios', () => {
    const rarities: CardRarity[] = ['common', 'rare', 'epic', 'mythic'];
    expect(DUPLICATE_REFUND_AXIOM).toEqual({
      common: 10,
      rare: 25,
      epic: 80,
      mythic: 250,
    });
    expect(CRAFT_COST_AXIOM).toEqual({
      common: 40,
      rare: 100,
      epic: 320,
      mythic: 1000,
    });
    for (const rarity of rarities) {
      expect(CRAFT_COST_AXIOM[rarity]).toBe(DUPLICATE_REFUND_AXIOM[rarity] * 4);
    }
  });

  it('enforces exact pack, shop, foil T1, quest, and freeze pricing', () => {
    expect(PACK_CONFIG.standard.costLux).toBe(100);
    expect(PACK_CONFIG.standard.size).toBe(5);
    expect(PACK_CONFIG.theme.costLux).toBe(140);
    expect(PACK_CONFIG.theme.themeMultiplier).toBe(7);

    expect(SHOP_DIRECT_PRICE_LUX).toEqual({ rare: 110, epic: 320, mythic: 950 });
    expect(FOIL_T1_COST_LUX).toEqual({ common: 200, rare: 400, epic: 800, mythic: 1500 });
    expect(FOIL_T1_COST_AXIOM).toEqual({ common: 120, rare: 300, epic: 800, mythic: 2000 });

    expect(QUEST_CONFIG.dailyCount).toBe(3);
    expect(QUEST_CONFIG.dailyTotalLux).toBe(120);
    expect(QUEST_CONFIG.dailyRerolls).toBe(1);
    expect(QUEST_CONFIG.weeklyCount).toBe(3);
    expect(QUEST_CONFIG.weeklyTotalLux).toBe(400);
    expect(QUEST_CONFIG.weeklyRerolls).toBe(1);

    expect(STREAK_FREEZE_CONFIG.maxFreezes).toBe(2);
    expect(STREAK_FREEZE_CONFIG.freeEveryDays).toBe(7);
    expect(STREAK_FREEZE_CONFIG.buyCostLux).toBe(150);
    expect(STREAK_FREEZE_CONFIG.maxBuyPerWeek).toBe(1);
  });
});

describe('codexCore — deterministic PRNG mulberry32', () => {
  it('produces identical sequences for the same seed and stays in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const c = mulberry32(43);

    const seqA = Array.from({ length: 20 }, () => a());
    const seqB = Array.from({ length: 20 }, () => b());
    const seqC = Array.from({ length: 20 }, () => c());

    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('codexCore — gacha packs & shared pity rules', () => {
  const catalog = buildCodexCatalog();

  it('guarantees slot 5 of Standard pack is always Rare+ across 100 seeded pulls', () => {
    let state = createInitialEconomyState({ lux: 100_000 });
    const rng = mulberry32(1337);

    for (let i = 0; i < 100; i++) {
      const res = openPack(state, 'standard', catalog, rng);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      state = res.state;
      expect(res.cards).toHaveLength(5);
      expect(res.cards[4].card.rarity).not.toBe('common');
    }
  });

  it('produces identical pack results for identical seeds', () => {
    const start = createInitialEconomyState({ lux: 1000 });
    const r1 = openPack(start, 'standard', catalog, mulberry32(9001));
    const r2 = openPack(start, 'standard', catalog, mulberry32(9001));
    expect(r1).toEqual(r2);
  });

  it('weights theme pack domain at 7x compared to other domains', () => {
    const rng = mulberry32(2026);
    let state = createInitialEconomyState({ lux: 140 * 300 });
    let geometryHits = 0;
    let totalCards = 0;

    for (let i = 0; i < 300; i++) {
      const res = openPack(state, 'theme', catalog, rng, 'geometry');
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      state = res.state;
      for (const pulled of res.cards) {
        totalCards++;
        if (pulled.card.domain === 'geometry') geometryHits++;
      }
    }

    // Expected share = 7 / (7 + 6) = ~53.8% (vs 1/7 = ~14.3%)
    const ratio = geometryHits / totalCards;
    expect(ratio).toBeGreaterThan(0.45);
    expect(ratio).toBeLessThan(0.65);
  });

  it('triggers Novice Mythic guarantee within the first 10 packs', () => {
    const neverLucky = () => 0.999999; // always rolls common/lowest possible
    let state = createInitialEconomyState({ lux: 2000 });
    let gotMythic = false;

    for (let i = 0; i < PITY_CONFIG.novicePacks; i++) {
      const res = openPack(state, 'standard', catalog, neverLucky);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      state = res.state;
      if (res.cards.some((c) => c.card.rarity === 'mythic')) {
        gotMythic = true;
      }
    }

    expect(gotMythic).toBe(true);
    expect(state.pity.noviceMythicReceived).toBe(true);
    expect(state.pity.novicePacksRemaining).toBe(0);
  });

  it('ramps Epic soft pity at pack 6 (+25%) and hard pity at pack 9 (100%, 75% new)', () => {
    const baseRates = getPityRates({
      packsOpened: 10,
      noviceMythicReceived: true,
      novicePacksRemaining: 0,
      epicCounter: 0,
      mythicCounter: 0,
    });
    const soft6 = getPityRates({
      packsOpened: 15,
      noviceMythicReceived: true,
      novicePacksRemaining: 0,
      epicCounter: 5, // upcoming pack 6
      mythicCounter: 0,
    });
    const hard9 = getPityRates({
      packsOpened: 18,
      noviceMythicReceived: true,
      novicePacksRemaining: 0,
      epicCounter: 8, // upcoming pack 9
      mythicCounter: 0,
    });

    expect(soft6.epicRate).toBeCloseTo(Math.min(1, baseRates.epicRate + 0.25), 6);
    expect(hard9.epicRate).toBe(1);
    expect(hard9.epicHardTriggered).toBe(true);

    // Unlucky RNG still hits Epic+ on the 9th dry pack
    let state = createInitialEconomyState({
      lux: 1000,
      pity: {
        packsOpened: 12,
        noviceMythicReceived: true,
        novicePacksRemaining: 0,
        epicCounter: 8,
        mythicCounter: 0,
      },
    });
    const res = openPack(state, 'standard', catalog, () => 0.999999);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.cards.some((c) => c.card.rarity === 'epic' || c.card.rarity === 'mythic')).toBe(
      true
    );
    expect(res.state.pity.epicCounter).toBe(0);
  });

  it('ramps Mythic soft pity at pack 18 (+8%) and hard pity at pack 30 (100% new)', () => {
    const baseRates = getPityRates({
      packsOpened: 10,
      noviceMythicReceived: true,
      novicePacksRemaining: 0,
      epicCounter: 0,
      mythicCounter: 0,
    });
    const soft18 = getPityRates({
      packsOpened: 27,
      noviceMythicReceived: true,
      novicePacksRemaining: 0,
      epicCounter: 0,
      mythicCounter: 17, // upcoming pack 18
    });
    const hard30 = getPityRates({
      packsOpened: 39,
      noviceMythicReceived: true,
      novicePacksRemaining: 0,
      epicCounter: 0,
      mythicCounter: 29, // upcoming pack 30
    });

    expect(soft18.mythicRate).toBeCloseTo(Math.min(1, baseRates.mythicRate + 0.08), 6);
    expect(hard30.mythicRate).toBe(1);
    expect(hard30.mythicHardTriggered).toBe(true);

    // Pre-own all mythics except 1 -> hard pity MUST grant that exact unowned mythic
    const mythics = catalog.filter((c) => c.rarity === 'mythic');
    const ownedHistory: Record<string, true> = {};
    for (let i = 0; i < mythics.length - 1; i++) {
      ownedHistory[mythics[i].id] = true;
    }
    const missingMythic = mythics[mythics.length - 1];

    const state = createInitialEconomyState({
      lux: 500,
      ownedHistory,
      pity: {
        packsOpened: 40,
        noviceMythicReceived: true,
        novicePacksRemaining: 0,
        epicCounter: 0,
        mythicCounter: 29,
      },
    });
    const res = openPack(state, 'standard', catalog, () => 0.999999);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const pulledMythic = res.cards.find((c) => c.card.rarity === 'mythic');
    expect(pulledMythic?.card.id).toBe(missingMythic.id);
    expect(pulledMythic?.isDuplicate).toBe(false);
    expect(res.state.pity.mythicCounter).toBe(0);
    expect(res.state.ownedHistory[missingMythic.id]).toBe(true);
  });

  it('refunds Axiom for duplicate cards and preserves ownedHistory', () => {
    const ownedHistory: Record<string, true> = {};
    for (const card of catalog) ownedHistory[card.id] = true;

    const state = createInitialEconomyState({ lux: 100, axiom: 0, ownedHistory });
    const res = openPack(state, 'standard', catalog, mulberry32(7));
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const expectedRefund = res.cards.reduce(
      (sum, entry) => sum + DUPLICATE_REFUND_AXIOM[entry.card.rarity],
      0
    );
    expect(res.cards.every((c) => c.isDuplicate)).toBe(true);
    expect(res.totalAxiomRefunded).toBe(expectedRefund);
    expect(res.state.axiom).toBe(expectedRefund);
  });

  it('rejects pack opening when Lux is insufficient', () => {
    const state = createInitialEconomyState({ lux: 99 });
    const res = openPack(state, 'standard', catalog, mulberry32(1));
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.reason).toBe('insufficient_lux');
  });
});

describe('codexCore — crafting, Axiom shop, Foil T1, quests, streak freeze', () => {
  const catalog = buildCodexCatalog();

  it('crafts an unowned card at exact 1:4 Axiom cost and sets ownedHistory', () => {
    const epicCard = catalog.find((c) => c.rarity === 'epic')!;
    const state = createInitialEconomyState({ axiom: 320 });
    const res = craftCard(state, epicCard.id, catalog);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.axiom).toBe(0);
    expect(res.state.ownedHistory[epicCard.id]).toBe(true);

    const dup = craftCard(res.state, epicCard.id, catalog);
    expect(dup.ok).toBe(false);
  });

  it('rotates weekly Axiom shop direct offers with R 110 / E 320 / M 950 Lux prices', () => {
    let state = createInitialEconomyState({ lux: 2000 });
    state = rotateWeeklyShop(state, '2026-W53', catalog, mulberry32(55));

    expect(state.shop.offers).toHaveLength(3);
    const byRarity = new Map(state.shop.offers.map((o) => [o.rarity, o]));
    expect(byRarity.get('rare')?.priceLux).toBe(110);
    expect(byRarity.get('epic')?.priceLux).toBe(320);
    expect(byRarity.get('mythic')?.priceLux).toBe(950);

    const epicOffer = byRarity.get('epic')!;
    const buy = buyShopOffer(state, epicOffer.cardId);
    expect(buy.ok).toBe(true);
    if (!buy.ok) return;
    expect(buy.state.lux).toBe(2000 - 320);
    expect(buy.state.ownedHistory[epicOffer.cardId]).toBe(true);
  });

  it('upgrades owned cards to Foil Tier 1 using either Lux or Axiom', () => {
    const common = catalog.find((c) => c.rarity === 'common')!;
    const mythic = catalog.find((c) => c.rarity === 'mythic')!;
    const state = createInitialEconomyState({
      lux: 2000,
      axiom: 2000,
      ownedHistory: { [common.id]: true, [mythic.id]: true },
    });

    const luxUp = upgradeCardToFoil(state, common.id, 'lux', catalog);
    expect(luxUp.ok).toBe(true);
    if (!luxUp.ok) return;
    expect(luxUp.state.lux).toBe(1800);
    expect(luxUp.state.foilCards[common.id]).toBe(1);

    const axiomUp = upgradeCardToFoil(luxUp.state, mythic.id, 'axiom', catalog);
    expect(axiomUp.ok).toBe(true);
    if (!axiomUp.ok) return;
    expect(axiomUp.state.axiom).toBe(0);
    expect(axiomUp.state.foilCards[mythic.id]).toBe(1);

    // Cannot upgrade twice
    const repeat = upgradeCardToFoil(axiomUp.state, common.id, 'lux', catalog);
    expect(repeat.ok).toBe(false);
  });

  it('caps Daily quests at 3 / 120 Lux (1 reroll) and Weekly at 3 / 400 Lux (1 reroll)', () => {
    let state = createInitialEconomyState({ lux: 0 }, { seed: 101, dayKey: '2026-12-30', weekKey: '2026-W53' });
    expect(state.quests.daily).toHaveLength(3);
    expect(state.quests.daily.reduce((s, q) => s + q.rewardLux, 0)).toBe(120);
    expect(state.quests.dailyRerollsRemaining).toBe(1);

    expect(state.quests.weekly).toHaveLength(3);
    expect(state.quests.weekly.reduce((s, q) => s + q.rewardLux, 0)).toBe(400);
    expect(state.quests.weeklyRerollsRemaining).toBe(1);

    // Reroll once preserves total 120 Lux
    const firstDailyId = state.quests.daily[0].id;
    const rr1 = rerollQuest(state, 'daily', firstDailyId, mulberry32(202));
    expect(rr1.ok).toBe(true);
    if (!rr1.ok) return;
    state = rr1.state;
    expect(state.quests.dailyRerollsRemaining).toBe(0);
    expect(state.quests.daily.reduce((s, q) => s + q.rewardLux, 0)).toBe(120);

    // Second reroll rejected
    const rr2 = rerollQuest(state, 'daily', state.quests.daily[1].id, mulberry32(303));
    expect(rr2.ok).toBe(false);

    // Progress & claim all daily quests -> exactly 120 Lux
    for (const q of state.quests.daily) {
      state = progressQuest(state, 'daily', q.id, q.target);
      const c = claimQuest(state, 'daily', q.id);
      expect(c.ok).toBe(true);
      if (!c.ok) return;
      state = c.state;
    }
    expect(state.lux).toBe(120);

    // Progress & claim all weekly quests -> +400 Lux = 520 Lux
    for (const q of state.quests.weekly) {
      state = progressQuest(state, 'weekly', q.id, q.target);
      const c = claimQuest(state, 'weekly', q.id);
      expect(c.ok).toBe(true);
      if (!c.ok) return;
      state = c.state;
    }
    expect(state.lux).toBe(520);
  });

  it('caps Streak Freeze at 2, grants 1 free every 7 days, and allows max 1 purchase/week at 150 Lux', () => {
    let state = createInitialEconomyState({ lux: 500 });
    expect(state.streak.freezes).toBe(0);

    // Buy 1 freeze in W53
    const b1 = buyStreakFreeze(state, '2026-W53');
    expect(b1.ok).toBe(true);
    if (!b1.ok) return;
    state = b1.state;
    expect(state.streak.freezes).toBe(1);
    expect(state.lux).toBe(350);

    // Second buy same week rejected
    const b2 = buyStreakFreeze(state, '2026-W53');
    expect(b2.ok).toBe(false);

    // New week allows buying 2nd freeze (reaches cap 2)
    const b3 = buyStreakFreeze(state, '2027-W01');
    expect(b3.ok).toBe(true);
    if (!b3.ok) return;
    state = b3.state;
    expect(state.streak.freezes).toBe(2);
    expect(state.lux).toBe(200);

    // Third freeze capped at 2
    const b4 = buyStreakFreeze(state, '2027-W02');
    expect(b4.ok).toBe(false);

    // Missing 1 day consumes 1 freeze and keeps streak alive
    state = recordDailyActivity(state, '2026-12-01');
    state = recordDailyActivity(state, '2026-12-03'); // missed Dec 2
    expect(state.streak.currentStreak).toBe(2);
    expect(state.streak.freezes).toBe(1);

    // 7 consecutive days earn a free freeze (back to cap 2)
    for (let day = 4; day <= 10; day++) {
      const dd = String(day).padStart(2, '0');
      state = recordDailyActivity(state, `2026-12-${dd}`);
    }
    expect(state.streak.freezes).toBe(2);
  });
});

describe('codexCore — codexMusic math, variants & static safety', () => {
  it('verifies core tuning, bass harmonics, 6 macro phases, and 27 variants', () => {
    expect(MASTER_MUSIC_GAIN).toBe(0.16);
    expect(SATURATOR_DRIVE).toBe(1.5);
    expect(ROOT_FREQ_D2).toBe(73.42);
    expect(VIRTUAL_BASS_IMAG).toEqual([0, 0.60, 0.50, 0.35, 0.18]);
    expect(MACRO_PHASES).toEqual(['intro', 'groove', 'bloom', 'bridge', 'drift', 'return']);
    expect(MUSIC_SCENES).toHaveLength(9);
    expect(MUSIC_VARIANTS).toHaveLength(27);

    for (const v of MUSIC_VARIANTS) {
      expect(v.bpm).toBeGreaterThanOrEqual(72);
      expect(v.bpm).toBeLessThanOrEqual(108);
      expect([16, 24, 32]).toContain(v.bars);
      expect(v.cycleSec).toBeGreaterThanOrEqual(45);
      expect(v.cycleSec).toBeLessThanOrEqual(90);
      expect(v.swing).toBeGreaterThanOrEqual(0.54);
      expect(v.swing).toBeLessThanOrEqual(0.62);
    }

    const p0 = computeMacroPhase(0, 60);
    const pMid = computeMacroPhase(25, 60);
    expect(p0.phase).toBe('intro');
    expect(pMid.phase).toBe('bloom');
    expect(pMid.progress).toBeGreaterThanOrEqual(0);
    expect(pMid.progress).toBeLessThanOrEqual(1);
  });

  it('locks downbeat on Euclidean patterns and computes exact pulse counts', () => {
    const p5_16 = generateEuclideanPattern(16, 5);
    expect(p5_16).toHaveLength(16);
    expect(p5_16[0]).toBe(true);
    expect(p5_16.filter(Boolean)).toHaveLength(5);

    const p4_16 = generateEuclideanPattern(16, 4);
    expect(p4_16[0]).toBe(true);
    expect(p4_16.filter(Boolean)).toHaveLength(4);
    expect(p4_16).toEqual([
      true, false, false, false,
      true, false, false, false,
      true, false, false, false,
      true, false, false, false,
    ]);

    expect(generateEuclideanPattern(16, 0).every((x) => !x)).toBe(true);
    expect(generateEuclideanPattern(8, 8).every(Boolean)).toBe(true);
  });

  it('keeps every Markov 6x6 row summing to 1.0 across all 6 modes', () => {
    expect(MUSIC_MODES).toEqual(['dorian', 'lydian', 'mixolydian', 'aeolian', 'minPent', 'majPent']);
    for (const mode of MUSIC_MODES) {
      const mat = MARKOV_MATRICES[mode];
      expect(mat).toHaveLength(6);
      for (const row of mat) {
        expect(row).toHaveLength(6);
        const sum = row.reduce((acc, w) => acc + w, 0);
        expect(sum).toBeCloseTo(1, 9);
        for (const w of row) {
          expect(w).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('applies MPC swing offsets strictly to odd 16th steps within 54–62%', () => {
    const stepSec = 0.125;
    expect(computeSwingOffsetSec(stepSec, 0, 0.58)).toBe(0);
    expect(computeSwingOffsetSec(stepSec, 2, 0.62)).toBe(0);
    expect(computeSwingOffsetSec(stepSec, 1, 0.54)).toBeCloseTo(0.08 * stepSec, 9);
    expect(computeSwingOffsetSec(stepSec, 3, 0.62)).toBeCloseTo(0.24 * stepSec, 9);
  });

  it('passes strict static safety checks across src/codex/', () => {
    const musicSrc = readCodexFile('codexMusic.ts');
    const typesSrc = readCodexFile('economyTypes.ts');
    const engineSrc = readCodexFile('economyEngine.ts');

    // Forbidden patterns in codexMusic.ts
    expect(musicSrc).not.toMatch(/new\s+AudioContext\b/);
    expect(musicSrc).not.toMatch(/\bsetInterval\b/);
    expect(musicSrc).not.toContain("'legendary'");
    expect(musicSrc).toContain('this.musicBus.disconnect()');
    expect(musicSrc).toContain('cancelAndHoldAtTime');
    expect(musicSrc).toContain('audioSession');
    expect(musicSrc).toContain('visibilitychange');
    expect(musicSrc).toContain('interrupted');
    expect(musicSrc).toContain('disableNormalization: true');
    expect(musicSrc).toContain('5200');
    expect(musicSrc).toContain('0.28');
    expect(musicSrc).toContain('Dsus2');

    // Forbidden 'legendary' and eval/new Function everywhere in economy files
    for (const src of [typesSrc, engineSrc]) {
      expect(src).not.toContain("'legendary'");
      expect(src).not.toMatch(/\beval\s*\(/);
      expect(src).not.toMatch(/new\s+Function\b/);
    }
  });
});
