import {
  BASE_PACK_RATES,
  CODEX_CARDS_PER_DOMAIN,
  CODEX_DOMAINS,
  CODEX_RARITY_DISTRIBUTION,
  CRAFT_COST_AXIOM,
  DUPLICATE_REFUND_AXIOM,
  FOIL_T1_COST_AXIOM,
  FOIL_T1_COST_LUX,
  FRONT_HOOK_MAX_LEN,
  PACK_CONFIG,
  PITY_CONFIG,
  QUEST_CONFIG,
  SHOP_DIRECT_PRICE_LUX,
  STREAK_FREEZE_CONFIG,
  type AxiomShopState,
  type CardRarity,
  type CodexCard,
  type CodexDomainId,
  type EconomyActionResult,
  type EconomyState,
  type PackType,
  type PityRateSnapshot,
  type PityState,
  type PulledCardResult,
  type QuestBoard,
  type QuestItem,
  type QuestPeriod,
  type ShopOffer,
  type ShopOfferRarity,
} from './economyTypes';

export type RngFn = () => number;

/**
 * PRNG tất định mulberry32 trả về số thực trong [0, 1).
 */
export function mulberry32(seed: number): RngFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 0.999999999;
  return value;
}

function pickFrom<T>(items: readonly T[], rng: RngFn): T {
  const idx = Math.floor(clampUnit(rng()) * items.length);
  return items[idx];
}

export function isValidFrontHook(hook: string): boolean {
  const trimmed = hook.trim();
  return trimmed.length > 0 && trimmed.length <= FRONT_HOOK_MAX_LEN;
}

const DOMAIN_HOOK_PREFIX: Readonly<Record<CodexDomainId, string>> = {
  arithmetic: 'Số',
  algebra: 'ĐS',
  geometry: 'HH',
  number_theory: 'SL',
  combinatorics: 'TH',
  analysis: 'GT',
  history: 'LS',
};

const RARITY_ORDER_EXPANDED: readonly CardRarity[] = (() => {
  const list: CardRarity[] = [];
  for (let i = 0; i < CODEX_RARITY_DISTRIBUTION.common; i++) list.push('common');
  for (let i = 0; i < CODEX_RARITY_DISTRIBUTION.rare; i++) list.push('rare');
  for (let i = 0; i < CODEX_RARITY_DISTRIBUTION.epic; i++) list.push('epic');
  for (let i = 0; i < CODEX_RARITY_DISTRIBUTION.mythic; i++) list.push('mythic');
  return list;
})();

/**
 * Sinh khung 280 thẻ chuẩn (7 lĩnh vực × 40 thẻ, tỉ lệ 20C/12R/6E/2M)
 * để engine thuần chạy tất định mà không cần I/O.
 */
export function buildCodexCatalog(): CodexCard[] {
  const cards: CodexCard[] = [];
  for (const domain of CODEX_DOMAINS) {
    for (let i = 0; i < CODEX_CARDS_PER_DOMAIN; i++) {
      const rarity = RARITY_ORDER_EXPANDED[i];
      const num = i + 1;
      const padded = String(num).padStart(2, '0');
      const shortPrefix = DOMAIN_HOOK_PREFIX[domain.id];
      const frontHook = `${shortPrefix} #${padded} · ${rarity[0].toUpperCase()}`;
      cards.push({
        id: `${domain.id}_${padded}`,
        domain: domain.id,
        number: num,
        rarity,
        title: `${domain.label} #${padded}`,
        frontHook,
        backDetail: `Thẻ tri thức ${domain.label} số ${num} thuộc bậc ${rarity}.`,
        source: `The Codex · ${domain.label}`,
      });
    }
  }
  return cards;
}

interface QuestTemplate {
  templateId: string;
  title: string;
  description: string;
  target: number;
}

const DAILY_QUEST_POOLS: readonly (readonly QuestTemplate[])[] = [
  [
    {
      templateId: 'd_play_3',
      title: 'Khởi động nhanh',
      description: 'Hoàn thành 3 phiên luyện bất kỳ.',
      target: 3,
    },
    {
      templateId: 'd_combo_10',
      title: 'Chuỗi ổn định',
      description: 'Đạt chuỗi đúng 10 câu liên tiếp.',
      target: 10,
    },
    {
      templateId: 'd_zen_20',
      title: 'Nhịp thở đều',
      description: 'Trả lời 20 câu ở chế độ Zen.',
      target: 20,
    },
  ],
  [
    {
      templateId: 'd_solve_30',
      title: 'Tăng tốc phản xạ',
      description: 'Giải đúng 30 câu trong ngày.',
      target: 30,
    },
    {
      templateId: 'd_accuracy_90',
      title: 'Độ chuẩn xác cao',
      description: 'Đạt 2 phiên từ 90% chính xác trở lên.',
      target: 2,
    },
    {
      templateId: 'd_modes_2',
      title: 'Đổi gió tư duy',
      description: 'Luyện 2 chế độ khác nhau.',
      target: 2,
    },
  ],
  [
    {
      templateId: 'd_adaptive_2',
      title: 'Luyện thích ứng',
      description: 'Hoàn thành 2 bài tập Adaptive.',
      target: 2,
    },
    {
      templateId: 'd_logic_1',
      title: 'Thử thách logic',
      description: 'Thắng 1 ván Calcudoku hoặc Sumplete.',
      target: 1,
    },
    {
      templateId: 'd_no_hint_15',
      title: 'Nhẩm sạch không nháp',
      description: 'Trả lời đúng 15 câu liên tục không mở nháp.',
      target: 15,
    },
  ],
];

const DAILY_REWARD_SPLIT = [30, 40, 50] as const;

const WEEKLY_QUEST_POOLS: readonly (readonly QuestTemplate[])[] = [
  [
    {
      templateId: 'w_sessions_15',
      title: 'Kỷ luật tuần lễ',
      description: 'Hoàn thành 15 phiên luyện trong tuần.',
      target: 15,
    },
    {
      templateId: 'w_days_5',
      title: 'Giữ nhịp 5 ngày',
      description: 'Luyện tập ít nhất 5 ngày trong tuần.',
      target: 5,
    },
  ],
  [
    {
      templateId: 'w_solve_200',
      title: 'Thợ săn tốc độ',
      description: 'Giải đúng 200 câu trong tuần.',
      target: 200,
    },
    {
      templateId: 'w_combo_30',
      title: 'Dòng chảy tập trung',
      description: 'Đạt tổng cộng 3 lần chuỗi 15 câu đúng.',
      target: 3,
    },
  ],
  [
    {
      templateId: 'w_domains_5',
      title: 'Khám phá toàn diện',
      description: 'Chơi qua 5 chế độ khác nhau trong tuần.',
      target: 5,
    },
    {
      templateId: 'w_packs_3',
      title: 'Mở rộng Codex',
      description: 'Mở 3 gói thẻ trong tuần.',
      target: 3,
    },
  ],
];

const WEEKLY_REWARD_SPLIT = [100, 140, 160] as const;

export function generateDailyQuests(rng: RngFn, resetKey: string): QuestItem[] {
  return DAILY_QUEST_POOLS.map((pool, slot) => {
    const tpl = pickFrom(pool, rng);
    return {
      id: `daily_${resetKey}_${slot}_${tpl.templateId}`,
      templateId: tpl.templateId,
      period: 'daily',
      title: tpl.title,
      description: tpl.description,
      target: tpl.target,
      progress: 0,
      rewardLux: DAILY_REWARD_SPLIT[slot],
      claimed: false,
    };
  });
}

export function generateWeeklyQuests(rng: RngFn, resetKey: string): QuestItem[] {
  return WEEKLY_QUEST_POOLS.map((pool, slot) => {
    const tpl = pickFrom(pool, rng);
    return {
      id: `weekly_${resetKey}_${slot}_${tpl.templateId}`,
      templateId: tpl.templateId,
      period: 'weekly',
      title: tpl.title,
      description: tpl.description,
      target: tpl.target,
      progress: 0,
      rewardLux: WEEKLY_REWARD_SPLIT[slot],
      claimed: false,
    };
  });
}

export function createInitialPityState(): PityState {
  return {
    packsOpened: 0,
    noviceMythicReceived: false,
    novicePacksRemaining: PITY_CONFIG.novicePacks,
    epicCounter: 0,
    mythicCounter: 0,
  };
}

export function createInitialEconomyState(
  overrides: Partial<EconomyState> = {},
  options: { seed?: number; dayKey?: string; weekKey?: string } = {}
): EconomyState {
  const rng = mulberry32(options.seed ?? 20261230);
  const dayKey = options.dayKey ?? '2026-12-30';
  const weekKey = options.weekKey ?? '2026-W53';

  const defaultQuests: QuestBoard = {
    daily: generateDailyQuests(rng, dayKey),
    dailyRerollsRemaining: QUEST_CONFIG.dailyRerolls,
    dailyResetKey: dayKey,
    weekly: generateWeeklyQuests(rng, weekKey),
    weeklyRerollsRemaining: QUEST_CONFIG.weeklyRerolls,
    weeklyResetKey: weekKey,
  };

  const defaultShop: AxiomShopState = {
    weekKey,
    offers: [],
  };

  return {
    lux: overrides.lux ?? 0,
    axiom: overrides.axiom ?? 0,
    pity: overrides.pity ? { ...overrides.pity } : createInitialPityState(),
    ownedHistory: overrides.ownedHistory ? { ...overrides.ownedHistory } : {},
    foilCards: overrides.foilCards ? { ...overrides.foilCards } : {},
    quests: overrides.quests
      ? {
          ...overrides.quests,
          daily: overrides.quests.daily.map((q) => ({ ...q })),
          weekly: overrides.quests.weekly.map((q) => ({ ...q })),
        }
      : defaultQuests,
    streak: overrides.streak
      ? { ...overrides.streak }
      : {
          currentStreak: 0,
          longestStreak: 0,
          lastActiveDay: null,
          freezes: 0,
          daysSinceFreeFreeze: 0,
          weeklyFreezePurchased: false,
          freezePurchaseWeekKey: null,
        },
    shop: overrides.shop
      ? {
          weekKey: overrides.shop.weekKey,
          offers: overrides.shop.offers.map((o) => ({ ...o })),
        }
      : defaultShop,
  };
}

/**
 * Tính tỉ lệ Epic/Mythic cho gói kế tiếp dựa trên trạng thái bảo hiểm dùng chung.
 * - Novice: bảo đảm 1 Mythic trong 10 gói đầu.
 * - Epic: Soft từ gói 6 (+25% mỗi gói), Hard ở gói 9 (100%).
 * - Mythic: Soft từ gói 18 (+8% mỗi gói), Hard ở gói 30 (100%).
 */
export function getPityRates(pity: PityState): PityRateSnapshot {
  const nextPackOrdinal = pity.packsOpened + 1;
  const nextEpicCount = pity.epicCounter + 1;
  const nextMythicCount = pity.mythicCounter + 1;

  const noviceHardTriggered =
    !pity.noviceMythicReceived && nextPackOrdinal >= PITY_CONFIG.novicePacks;

  const epicHardTriggered = nextEpicCount >= PITY_CONFIG.epicHard;
  const epicSoftActive =
    !epicHardTriggered && nextEpicCount >= PITY_CONFIG.epicSoftStart;
  let epicRate = BASE_PACK_RATES.epic;
  if (epicHardTriggered) {
    epicRate = 1;
  } else if (epicSoftActive) {
    const softSteps = nextEpicCount - (PITY_CONFIG.epicSoftStart - 1);
    epicRate = Math.min(1, BASE_PACK_RATES.epic + softSteps * PITY_CONFIG.epicSoftStep);
  }

  const mythicHardTriggered = nextMythicCount >= PITY_CONFIG.mythicHard;
  const mythicSoftActive =
    !mythicHardTriggered && nextMythicCount >= PITY_CONFIG.mythicSoftStart;
  let mythicRate = BASE_PACK_RATES.mythic;
  if (noviceHardTriggered || mythicHardTriggered) {
    mythicRate = 1;
  } else if (mythicSoftActive) {
    const softSteps = nextMythicCount - (PITY_CONFIG.mythicSoftStart - 1);
    mythicRate = Math.min(1, BASE_PACK_RATES.mythic + softSteps * PITY_CONFIG.mythicSoftStep);
  }

  return {
    epicRate,
    mythicRate,
    noviceHardTriggered,
    epicSoftActive,
    epicHardTriggered,
    mythicSoftActive,
    mythicHardTriggered,
  };
}

function rollSlotRarity(
  rng: RngFn,
  isSlot5: boolean,
  epicRate: number,
  mythicRate: number
): CardRarity {
  const roll = clampUnit(rng());
  if (roll < mythicRate) return 'mythic';
  if (roll < mythicRate + epicRate) return 'epic';
  if (isSlot5) return 'rare';

  const remaining = Math.max(0, 1 - mythicRate - epicRate);
  if (remaining <= 0) return 'rare';
  const rareShare =
    BASE_PACK_RATES.rare / (BASE_PACK_RATES.rare + BASE_PACK_RATES.common);
  const rareThreshold = mythicRate + epicRate + remaining * rareShare;
  return roll < rareThreshold ? 'rare' : 'common';
}

function pickDomain(
  rng: RngFn,
  packType: PackType,
  themeDomain?: CodexDomainId
): CodexDomainId {
  if (packType !== 'theme' || !themeDomain) {
    return pickFrom(CODEX_DOMAINS, rng).id;
  }
  const mult = PACK_CONFIG.theme.themeMultiplier;
  const totalWeight = mult + (CODEX_DOMAINS.length - 1);
  let cursor = clampUnit(rng()) * totalWeight;
  for (const domain of CODEX_DOMAINS) {
    const weight = domain.id === themeDomain ? mult : 1;
    if (cursor < weight) return domain.id;
    cursor -= weight;
  }
  return themeDomain;
}

function pickCardForPull(
  catalog: readonly CodexCard[],
  rarity: CardRarity,
  ownedHistory: Readonly<Record<string, true>>,
  packType: PackType,
  rng: RngFn,
  preferNewChance: number,
  themeDomain?: CodexDomainId
): CodexCard {
  const sameRarity = catalog.filter((c) => c.rarity === rarity);
  const unownedSameRarity = sameRarity.filter((c) => !ownedHistory[c.id]);

  let pool: readonly CodexCard[] = sameRarity;
  if (
    preferNewChance > 0 &&
    unownedSameRarity.length > 0 &&
    (preferNewChance >= 1 || clampUnit(rng()) < preferNewChance)
  ) {
    pool = unownedSameRarity;
  }

  const targetDomain = pickDomain(rng, packType, themeDomain);
  const domainMatches = pool.filter((c) => c.domain === targetDomain);
  if (domainMatches.length > 0) {
    return pickFrom(domainMatches, rng);
  }
  return pickFrom(pool, rng);
}

/**
 * Mở 1 gói thẻ (Standard 100 Lux / Theme 140 Lux, 5 thẻ, ô thứ 5 chắc chắn Rare+).
 * Cập nhật bảo hiểm dùng chung, cờ `ownedHistory` và hoàn mảnh `Axiom` khi trùng.
 */
export function openPack(
  state: EconomyState,
  packType: PackType,
  catalog: readonly CodexCard[],
  rng: RngFn,
  themeDomain?: CodexDomainId
): EconomyActionResult<{ cards: PulledCardResult[]; totalAxiomRefunded: number }> {
  const spec = PACK_CONFIG[packType];
  if (state.lux < spec.costLux) {
    return { ok: false, reason: 'insufficient_lux' };
  }
  if (packType === 'theme') {
    const validDomain = CODEX_DOMAINS.some((d) => d.id === themeDomain);
    if (!validDomain) {
      return { ok: false, reason: 'invalid_theme_domain' };
    }
  }

  const pityRates = getPityRates(state.pity);
  const nextOwnedHistory: Record<string, true> = { ...state.ownedHistory };
  let nextAxiom = state.axiom;
  let totalAxiomRefunded = 0;

  let sawEpic = false;
  let sawMythic = false;

  const cards: PulledCardResult[] = [];
  for (let slot = 0; slot < spec.size; slot++) {
    const isSlot5 = slot === spec.size - 1;
    const useNoviceHard = isSlot5 && !sawMythic && pityRates.noviceHardTriggered;
    const useMythicHard = isSlot5 && !sawMythic && pityRates.mythicHardTriggered;
    const useEpicHard = isSlot5 && !sawEpic && !sawMythic && pityRates.epicHardTriggered;

    const slotEpicRate =
      isSlot5 && !sawEpic && !sawMythic ? pityRates.epicRate : BASE_PACK_RATES.epic;
    const slotMythicRate = isSlot5 && !sawMythic ? pityRates.mythicRate : BASE_PACK_RATES.mythic;

    let rarity: CardRarity;
    let pitySource: PulledCardResult['pitySource'] = isSlot5 ? 'slot5_rare_plus' : 'none';
    let preferNewChance = 0;

    if (useNoviceHard) {
      rarity = 'mythic';
      pitySource = 'novice';
      preferNewChance = PITY_CONFIG.mythicNewCardChance;
    } else if (useMythicHard) {
      rarity = 'mythic';
      pitySource = 'mythic_pity';
      preferNewChance = PITY_CONFIG.mythicNewCardChance;
    } else if (useEpicHard) {
      rarity = 'epic';
      pitySource = 'epic_pity';
      preferNewChance = PITY_CONFIG.epicNewCardChance;
    } else {
      rarity = rollSlotRarity(rng, isSlot5, slotEpicRate, slotMythicRate);
      if (isSlot5 && !sawMythic && rarity === 'mythic' && pityRates.mythicSoftActive) {
        pitySource = 'mythic_pity';
        preferNewChance = PITY_CONFIG.mythicNewCardChance;
      } else if (
        isSlot5 &&
        !sawEpic &&
        !sawMythic &&
        rarity === 'epic' &&
        pityRates.epicSoftActive
      ) {
        pitySource = 'epic_pity';
        preferNewChance = PITY_CONFIG.epicNewCardChance;
      }
    }

    if (rarity === 'epic') sawEpic = true;
    if (rarity === 'mythic') sawMythic = true;

    const card = pickCardForPull(
      catalog,
      rarity,
      nextOwnedHistory,
      packType,
      rng,
      preferNewChance,
      themeDomain
    );

    const isDuplicate = Boolean(nextOwnedHistory[card.id]);
    let axiomRefunded = 0;
    if (isDuplicate) {
      axiomRefunded = DUPLICATE_REFUND_AXIOM[card.rarity];
      nextAxiom += axiomRefunded;
      totalAxiomRefunded += axiomRefunded;
    } else {
      nextOwnedHistory[card.id] = true;
    }

    cards.push({
      card,
      isDuplicate,
      axiomRefunded,
      pitySource,
    });
  }

  const nextPacksOpened = state.pity.packsOpened + 1;
  const noviceMythicReceived = state.pity.noviceMythicReceived || sawMythic;
  const nextPity: PityState = {
    packsOpened: nextPacksOpened,
    noviceMythicReceived,
    novicePacksRemaining: noviceMythicReceived
      ? 0
      : Math.max(0, PITY_CONFIG.novicePacks - nextPacksOpened),
    epicCounter: sawEpic || sawMythic ? 0 : state.pity.epicCounter + 1,
    mythicCounter: sawMythic ? 0 : state.pity.mythicCounter + 1,
  };

  return {
    ok: true,
    cards,
    totalAxiomRefunded,
    state: {
      ...state,
      lux: state.lux - spec.costLux,
      axiom: nextAxiom,
      pity: nextPity,
      ownedHistory: nextOwnedHistory,
    },
  };
}

/**
 * Chế tạo thẻ chưa sở hữu bằng mảnh Axiom (tỉ lệ 1:4 so với hoàn mảnh trùng).
 */
export function craftCard(
  state: EconomyState,
  cardId: string,
  catalog: readonly CodexCard[]
): EconomyActionResult<{ card: CodexCard; spentAxiom: number }> {
  const card = catalog.find((c) => c.id === cardId);
  if (!card) return { ok: false, reason: 'card_not_found' };
  if (state.ownedHistory[card.id]) return { ok: false, reason: 'already_owned' };

  const cost = CRAFT_COST_AXIOM[card.rarity];
  if (state.axiom < cost) return { ok: false, reason: 'insufficient_axiom' };

  return {
    ok: true,
    card,
    spentAxiom: cost,
    state: {
      ...state,
      axiom: state.axiom - cost,
      ownedHistory: {
        ...state.ownedHistory,
        [card.id]: true,
      },
    },
  };
}

const SHOP_RARITIES: readonly ShopOfferRarity[] = ['rare', 'epic', 'mythic'];

/**
 * Xoay 3 ưu đãi thẻ trực tiếp hằng tuần trong Axiom Shop (R 110 / E 320 / M 950 Lux).
 */
export function rotateWeeklyShop(
  state: EconomyState,
  weekKey: string,
  catalog: readonly CodexCard[],
  rng: RngFn
): EconomyState {
  const offers: ShopOffer[] = SHOP_RARITIES.map((rarity) => {
    const byRarity = catalog.filter((c) => c.rarity === rarity);
    const unowned = byRarity.filter((c) => !state.ownedHistory[c.id]);
    const pool = unowned.length > 0 ? unowned : byRarity;
    const picked = pickFrom(pool, rng);
    return {
      cardId: picked.id,
      domain: picked.domain,
      rarity,
      priceLux: SHOP_DIRECT_PRICE_LUX[rarity],
      purchased: false,
    };
  });

  return {
    ...state,
    shop: {
      weekKey,
      offers,
    },
  };
}

export function buyShopOffer(
  state: EconomyState,
  cardId: string
): EconomyActionResult<{ offer: ShopOffer; isDuplicate: boolean; axiomRefunded: number }> {
  const idx = state.shop.offers.findIndex((o) => o.cardId === cardId);
  if (idx === -1) return { ok: false, reason: 'offer_not_found' };

  const offer = state.shop.offers[idx];
  if (offer.purchased) return { ok: false, reason: 'offer_already_purchased' };
  if (state.lux < offer.priceLux) return { ok: false, reason: 'insufficient_lux' };

  const isDuplicate = Boolean(state.ownedHistory[offer.cardId]);
  const axiomRefunded = isDuplicate ? DUPLICATE_REFUND_AXIOM[offer.rarity] : 0;
  const nextOffers = state.shop.offers.map((o, i) =>
    i === idx ? { ...o, purchased: true } : { ...o }
  );

  return {
    ok: true,
    offer: nextOffers[idx],
    isDuplicate,
    axiomRefunded,
    state: {
      ...state,
      lux: state.lux - offer.priceLux,
      axiom: state.axiom + axiomRefunded,
      ownedHistory: isDuplicate
        ? state.ownedHistory
        : { ...state.ownedHistory, [offer.cardId]: true },
      shop: {
        ...state.shop,
        offers: nextOffers,
      },
    },
  };
}

/**
 * Nâng cấp thẻ đã sở hữu lên Foil Tier 1 bằng Lux (200/400/800/1500)
 * hoặc Axiom (120/300/800/2000).
 */
export function upgradeCardToFoil(
  state: EconomyState,
  cardId: string,
  currency: 'lux' | 'axiom',
  catalog: readonly CodexCard[]
): EconomyActionResult<{ cardId: string; cost: number; currency: 'lux' | 'axiom' }> {
  const card = catalog.find((c) => c.id === cardId);
  if (!card) return { ok: false, reason: 'card_not_found' };
  if (!state.ownedHistory[card.id]) return { ok: false, reason: 'not_owned' };
  if ((state.foilCards[card.id] ?? 0) >= 1) {
    return { ok: false, reason: 'already_foil_t1' };
  }

  const cost =
    currency === 'lux' ? FOIL_T1_COST_LUX[card.rarity] : FOIL_T1_COST_AXIOM[card.rarity];

  if (currency === 'lux' && state.lux < cost) {
    return { ok: false, reason: 'insufficient_lux' };
  }
  if (currency === 'axiom' && state.axiom < cost) {
    return { ok: false, reason: 'insufficient_axiom' };
  }

  return {
    ok: true,
    cardId: card.id,
    cost,
    currency,
    state: {
      ...state,
      lux: currency === 'lux' ? state.lux - cost : state.lux,
      axiom: currency === 'axiom' ? state.axiom - cost : state.axiom,
      foilCards: {
        ...state.foilCards,
        [card.id]: 1,
      },
    },
  };
}

export function rerollQuest(
  state: EconomyState,
  period: QuestPeriod,
  questId: string,
  rng: RngFn
): EconomyActionResult<{ quest: QuestItem }> {
  const rerollsKey =
    period === 'daily' ? 'dailyRerollsRemaining' : 'weeklyRerollsRemaining';
  if (state.quests[rerollsKey] <= 0) {
    return { ok: false, reason: 'no_rerolls_remaining' };
  }

  const list = period === 'daily' ? state.quests.daily : state.quests.weekly;
  const slot = list.findIndex((q) => q.id === questId);
  if (slot === -1) return { ok: false, reason: 'quest_not_found' };

  const current = list[slot];
  if (current.claimed) return { ok: false, reason: 'quest_already_claimed' };

  const pool = (period === 'daily' ? DAILY_QUEST_POOLS : WEEKLY_QUEST_POOLS)[slot];
  const candidates = pool.filter((tpl) => tpl.templateId !== current.templateId);
  if (candidates.length === 0) {
    return { ok: false, reason: 'no_reroll_candidate' };
  }

  const chosen = pickFrom(candidates, rng);
  const resetKey =
    period === 'daily' ? state.quests.dailyResetKey : state.quests.weeklyResetKey;
  const nextQuest: QuestItem = {
    id: `${period}_${resetKey}_${slot}_${chosen.templateId}_rr`,
    templateId: chosen.templateId,
    period,
    title: chosen.title,
    description: chosen.description,
    target: chosen.target,
    progress: 0,
    rewardLux: current.rewardLux,
    claimed: false,
  };

  const nextList = list.map((q, i) => (i === slot ? nextQuest : { ...q }));

  return {
    ok: true,
    quest: nextQuest,
    state: {
      ...state,
      quests: {
        ...state.quests,
        daily: period === 'daily' ? nextList : state.quests.daily.map((q) => ({ ...q })),
        weekly: period === 'weekly' ? nextList : state.quests.weekly.map((q) => ({ ...q })),
        [rerollsKey]: state.quests[rerollsKey] - 1,
      },
    },
  };
}

export function progressQuest(
  state: EconomyState,
  period: QuestPeriod,
  questId: string,
  delta: number
): EconomyState {
  if (!Number.isFinite(delta) || delta <= 0) return state;
  const list = period === 'daily' ? state.quests.daily : state.quests.weekly;
  const nextList = list.map((q) =>
    q.id === questId && !q.claimed
      ? { ...q, progress: Math.min(q.target, q.progress + Math.floor(delta)) }
      : { ...q }
  );

  return {
    ...state,
    quests: {
      ...state.quests,
      daily: period === 'daily' ? nextList : state.quests.daily.map((q) => ({ ...q })),
      weekly: period === 'weekly' ? nextList : state.quests.weekly.map((q) => ({ ...q })),
    },
  };
}

export function claimQuest(
  state: EconomyState,
  period: QuestPeriod,
  questId: string
): EconomyActionResult<{ rewardLux: number }> {
  const list = period === 'daily' ? state.quests.daily : state.quests.weekly;
  const idx = list.findIndex((q) => q.id === questId);
  if (idx === -1) return { ok: false, reason: 'quest_not_found' };

  const quest = list[idx];
  if (quest.claimed) return { ok: false, reason: 'quest_already_claimed' };
  if (quest.progress < quest.target) return { ok: false, reason: 'quest_not_completed' };

  const nextList = list.map((q, i) => (i === idx ? { ...q, claimed: true } : { ...q }));

  return {
    ok: true,
    rewardLux: quest.rewardLux,
    state: {
      ...state,
      lux: state.lux + quest.rewardLux,
      quests: {
        ...state.quests,
        daily: period === 'daily' ? nextList : state.quests.daily.map((q) => ({ ...q })),
        weekly: period === 'weekly' ? nextList : state.quests.weekly.map((q) => ({ ...q })),
      },
    },
  };
}

const MS_PER_DAY = 86_400_000;

function parseDayKeyUtcMs(dayKey: string): number {
  const parts = dayKey.split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return Number.NaN;
  }
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

/**
 * Ghi nhận hoạt động theo ngày ISO (`YYYY-MM-DD`):
 * - Nghỉ ngày sẽ tự dùng Streak Freeze nếu đủ số lượng.
 * - Mỗi 7 ngày duy trì liên tiếp tặng miễn phí 1 Freeze (tối đa giữ 2).
 */
export function recordDailyActivity(state: EconomyState, dayKey: string): EconomyState {
  const { streak } = state;
  if (streak.lastActiveDay === dayKey) return state;

  let currentStreak = streak.currentStreak;
  let freezes = streak.freezes;
  let daysSinceFreeFreeze = streak.daysSinceFreeFreeze;

  if (streak.lastActiveDay === null) {
    currentStreak = 1;
    daysSinceFreeFreeze = 1;
  } else {
    const prevMs = parseDayKeyUtcMs(streak.lastActiveDay);
    const nextMs = parseDayKeyUtcMs(dayKey);
    const diffDays = Math.round((nextMs - prevMs) / MS_PER_DAY);

    if (!Number.isFinite(diffDays) || diffDays <= 0) {
      return state;
    }

    if (diffDays === 1) {
      currentStreak += 1;
      daysSinceFreeFreeze += 1;
    } else {
      const missedDays = diffDays - 1;
      if (freezes >= missedDays) {
        freezes -= missedDays;
        currentStreak += 1;
        daysSinceFreeFreeze += 1;
      } else {
        currentStreak = 1;
        daysSinceFreeFreeze = 1;
      }
    }
  }

  if (daysSinceFreeFreeze >= STREAK_FREEZE_CONFIG.freeEveryDays) {
    freezes = Math.min(STREAK_FREEZE_CONFIG.maxFreezes, freezes + 1);
    daysSinceFreeFreeze = 0;
  }

  return {
    ...state,
    streak: {
      ...streak,
      currentStreak,
      longestStreak: Math.max(streak.longestStreak, currentStreak),
      lastActiveDay: dayKey,
      freezes,
      daysSinceFreeFreeze,
    },
  };
}

/**
 * Mua 1 Streak Freeze bằng 150 Lux (tối đa 1 lần/tuần, trần nắm giữ 2).
 */
export function buyStreakFreeze(
  state: EconomyState,
  weekKey: string
): EconomyActionResult<{ freezes: number; spentLux: number }> {
  const alreadyBoughtThisWeek =
    state.streak.freezePurchaseWeekKey === weekKey && state.streak.weeklyFreezePurchased;
  if (alreadyBoughtThisWeek) {
    return { ok: false, reason: 'freeze_weekly_limit' };
  }
  if (state.streak.freezes >= STREAK_FREEZE_CONFIG.maxFreezes) {
    return { ok: false, reason: 'freeze_cap_reached' };
  }
  if (state.lux < STREAK_FREEZE_CONFIG.buyCostLux) {
    return { ok: false, reason: 'insufficient_lux' };
  }

  const nextFreezes = state.streak.freezes + 1;
  return {
    ok: true,
    freezes: nextFreezes,
    spentLux: STREAK_FREEZE_CONFIG.buyCostLux,
    state: {
      ...state,
      lux: state.lux - STREAK_FREEZE_CONFIG.buyCostLux,
      streak: {
        ...state.streak,
        freezes: nextFreezes,
        weeklyFreezePurchased: true,
        freezePurchaseWeekKey: weekKey,
      },
    },
  };
}
