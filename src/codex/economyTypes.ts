/**
 * Chuẩn kiểu dữ liệu và hằng số kinh tế cho hệ sinh thái v10a:
 * - Lux: tiền mềm
 * - Axiom: mảnh trùng
 * - The Codex: 280 thẻ (7 lĩnh vực × 40 thẻ, tỉ lệ 20C / 12R / 6E / 2M)
 * - Axiom Shop: cửa hàng đổi thẻ trực tiếp xoay tuần & nâng cấp Foil Tier 1
 */

export type CardRarity = 'common' | 'rare' | 'epic' | 'mythic';

export const CARD_RARITIES: readonly CardRarity[] = [
  'common',
  'rare',
  'epic',
  'mythic',
] as const;

export type CodexDomainId =
  | 'arithmetic'
  | 'algebra'
  | 'geometry'
  | 'number_theory'
  | 'combinatorics'
  | 'analysis'
  | 'history';

export interface CodexDomainMeta {
  id: CodexDomainId;
  label: string;
  accent: string;
  cardsPerDomain: number;
  distribution: Readonly<Record<CardRarity, number>>;
}

export const CODEX_DOMAIN_COUNT = 7;
export const CODEX_CARDS_PER_DOMAIN = 40;
export const CODEX_TOTAL_CARDS = CODEX_DOMAIN_COUNT * CODEX_CARDS_PER_DOMAIN;
export const FRONT_HOOK_MAX_LEN = 22;

export const CODEX_RARITY_DISTRIBUTION: Readonly<Record<CardRarity, number>> = {
  common: 20,
  rare: 12,
  epic: 6,
  mythic: 2,
} as const;

export const CODEX_DOMAINS: readonly CodexDomainMeta[] = [
  {
    id: 'arithmetic',
    label: 'Số học',
    accent: '#22D3EE',
    cardsPerDomain: CODEX_CARDS_PER_DOMAIN,
    distribution: CODEX_RARITY_DISTRIBUTION,
  },
  {
    id: 'algebra',
    label: 'Đại số',
    accent: '#60A5FA',
    cardsPerDomain: CODEX_CARDS_PER_DOMAIN,
    distribution: CODEX_RARITY_DISTRIBUTION,
  },
  {
    id: 'geometry',
    label: 'Hình học',
    accent: '#0EA5E9',
    cardsPerDomain: CODEX_CARDS_PER_DOMAIN,
    distribution: CODEX_RARITY_DISTRIBUTION,
  },
  {
    id: 'number_theory',
    label: 'Số lý',
    accent: '#818CF8',
    cardsPerDomain: CODEX_CARDS_PER_DOMAIN,
    distribution: CODEX_RARITY_DISTRIBUTION,
  },
  {
    id: 'combinatorics',
    label: 'Tổ hợp',
    accent: '#A78BFA',
    cardsPerDomain: CODEX_CARDS_PER_DOMAIN,
    distribution: CODEX_RARITY_DISTRIBUTION,
  },
  {
    id: 'analysis',
    label: 'Giải tích',
    accent: '#34D399',
    cardsPerDomain: CODEX_CARDS_PER_DOMAIN,
    distribution: CODEX_RARITY_DISTRIBUTION,
  },
  {
    id: 'history',
    label: 'Lịch sử Toán',
    accent: '#FBBF24',
    cardsPerDomain: CODEX_CARDS_PER_DOMAIN,
    distribution: CODEX_RARITY_DISTRIBUTION,
  },
] as const;

export type FoilTier = 0 | 1;

export interface CodexCard {
  id: string;
  domain: CodexDomainId;
  number: number;
  rarity: CardRarity;
  title: string;
  /** Câu gợi ngắn trên mặt trước thẻ (tối đa 22 ký tự) */
  frontHook: string;
  /** Nội dung giải thích chi tiết ở mặt sau thẻ */
  backDetail: string;
  /** Nguồn gốc / định lý / tác giả tham chiếu */
  source: string;
}

export type PackType = 'standard' | 'theme';

export interface PackSpec {
  type: PackType;
  costLux: number;
  size: number;
  slot5MinRarity: Exclude<CardRarity, 'common'>;
  themeMultiplier: number;
}

export const PACK_CONFIG: Readonly<Record<PackType, PackSpec>> = {
  standard: {
    type: 'standard',
    costLux: 100,
    size: 5,
    slot5MinRarity: 'rare',
    themeMultiplier: 1,
  },
  theme: {
    type: 'theme',
    costLux: 140,
    size: 5,
    slot5MinRarity: 'rare',
    themeMultiplier: 7,
  },
} as const;

export const BASE_PACK_RATES: Readonly<Record<CardRarity, number>> = {
  common: 0.65,
  rare: 0.23,
  epic: 0.095,
  mythic: 0.025,
} as const;

export const PITY_CONFIG = {
  novicePacks: 10,
  epicSoftStart: 6,
  epicSoftStep: 0.25,
  epicHard: 9,
  epicNewCardChance: 0.75,
  mythicSoftStart: 18,
  mythicSoftStep: 0.08,
  mythicHard: 30,
  mythicNewCardChance: 1.0,
} as const;

export interface PityState {
  packsOpened: number;
  noviceMythicReceived: boolean;
  novicePacksRemaining: number;
  /** Số gói liên tiếp chưa ra Epic+ */
  epicCounter: number;
  /** Số gói liên tiếp chưa ra Mythic */
  mythicCounter: number;
}

export interface PityRateSnapshot {
  epicRate: number;
  mythicRate: number;
  noviceHardTriggered: boolean;
  epicSoftActive: boolean;
  epicHardTriggered: boolean;
  mythicSoftActive: boolean;
  mythicHardTriggered: boolean;
}

export const DUPLICATE_REFUND_AXIOM: Readonly<Record<CardRarity, number>> = {
  common: 10,
  rare: 25,
  epic: 80,
  mythic: 250,
} as const;

export const CRAFT_COST_AXIOM: Readonly<Record<CardRarity, number>> = {
  common: 40,
  rare: 100,
  epic: 320,
  mythic: 1000,
} as const;

export type ShopOfferRarity = Exclude<CardRarity, 'common'>;

export const SHOP_DIRECT_PRICE_LUX: Readonly<Record<ShopOfferRarity, number>> = {
  rare: 110,
  epic: 320,
  mythic: 950,
} as const;

export const FOIL_T1_COST_LUX: Readonly<Record<CardRarity, number>> = {
  common: 200,
  rare: 400,
  epic: 800,
  mythic: 1500,
} as const;

export const FOIL_T1_COST_AXIOM: Readonly<Record<CardRarity, number>> = {
  common: 120,
  rare: 300,
  epic: 800,
  mythic: 2000,
} as const;

export type QuestPeriod = 'daily' | 'weekly';

export const QUEST_CONFIG = {
  dailyCount: 3,
  dailyTotalLux: 120,
  dailyRerolls: 1,
  weeklyCount: 3,
  weeklyTotalLux: 400,
  weeklyRerolls: 1,
} as const;

export interface QuestItem {
  id: string;
  templateId: string;
  period: QuestPeriod;
  title: string;
  description: string;
  target: number;
  progress: number;
  rewardLux: number;
  claimed: boolean;
}

export interface QuestBoard {
  daily: QuestItem[];
  dailyRerollsRemaining: number;
  dailyResetKey: string;
  weekly: QuestItem[];
  weeklyRerollsRemaining: number;
  weeklyResetKey: string;
}

export const STREAK_FREEZE_CONFIG = {
  maxFreezes: 2,
  freeEveryDays: 7,
  buyCostLux: 150,
  maxBuyPerWeek: 1,
} as const;

export interface StreakState {
  currentStreak: number;
  longestStreak: number;
  lastActiveDay: string | null;
  freezes: number;
  daysSinceFreeFreeze: number;
  weeklyFreezePurchased: boolean;
  freezePurchaseWeekKey: string | null;
}

export interface ShopOffer {
  cardId: string;
  domain: CodexDomainId;
  rarity: ShopOfferRarity;
  priceLux: number;
  purchased: boolean;
}

export interface AxiomShopState {
  weekKey: string;
  offers: ShopOffer[];
}

export interface EconomyState {
  lux: number;
  axiom: number;
  pity: PityState;
  /** Cờ ghi nhận mọi thẻ đã từng sở hữu để phân biệt thẻ mới vs mảnh trùng */
  ownedHistory: Record<string, true>;
  /** Nâng cấp Foil Tier 1 cho các thẻ đã sở hữu */
  foilCards: Record<string, FoilTier>;
  quests: QuestBoard;
  streak: StreakState;
  shop: AxiomShopState;
}

export interface PulledCardResult {
  card: CodexCard;
  isDuplicate: boolean;
  axiomRefunded: number;
  pitySource: 'none' | 'novice' | 'epic_pity' | 'mythic_pity' | 'slot5_rare_plus';
}

export type EconomyFailureReason =
  | 'insufficient_lux'
  | 'insufficient_axiom'
  | 'invalid_theme_domain'
  | 'card_not_found'
  | 'already_owned'
  | 'not_owned'
  | 'already_foil_t1'
  | 'offer_not_found'
  | 'offer_already_purchased'
  | 'quest_not_found'
  | 'quest_not_completed'
  | 'quest_already_claimed'
  | 'no_rerolls_remaining'
  | 'no_reroll_candidate'
  | 'freeze_cap_reached'
  | 'freeze_weekly_limit';

export type EconomyActionResult<T extends object> =
  | ({ ok: true; state: EconomyState } & T)
  | { ok: false; reason: EconomyFailureReason };
