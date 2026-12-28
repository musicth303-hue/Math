import type { ComponentType } from 'react';
import {
  ARENA_SCORING_RULES,
  type ArenaHandicaps,
  type ArenaLayoutId,
  type ArenaScoringProfile,
  type ArenaScoringRule,
  type PlayerId,
} from './arenaTypes';

export type ArenaGameInputKind = 'buzzer' | 'mcq2' | 'mcq3' | 'mcq4' | 'pass-turn';

export interface ArenaPromptPayload {
  readonly text: string;
  readonly hint?: string;
  readonly options?: readonly string[];
  readonly comparePair?: readonly [string, string];
  readonly disambiguateDigits?: boolean;
  readonly visualType?: 'text' | 'compare' | 'svg';
}

export interface ArenaRoundContext {
  readonly layoutId: ArenaLayoutId;
  readonly players: readonly PlayerId[];
  readonly roundIndex: number;
  readonly scoring: ArenaScoringRule;
  readonly rng: () => number;
}

export interface ArenaGameRuntimeProps {
  readonly layoutId: ArenaLayoutId;
  readonly players: readonly PlayerId[];
  readonly handicaps: ArenaHandicaps;
  readonly handicappedPlayers: readonly PlayerId[];
  readonly scoring: ArenaScoringRule;
  readonly onExit: () => void;
  readonly onFinish?: (scores: Readonly<Record<PlayerId, number>>) => void;
}

/**
 * Clean plugin contract for Step 2 parallel game branches.
 * New games only need to export an ArenaGameDefinition and add it to ARENA_GAME_REGISTRY.
 */
export interface ArenaGameDefinition {
  readonly id: string;
  readonly title: string;
  readonly shortTitle: string;
  readonly tagline: string;
  readonly accentHex: string;
  readonly inputKind: ArenaGameInputKind;
  readonly supportedLayouts: readonly ArenaLayoutId[];
  readonly scoringProfile: ArenaScoringProfile;
  readonly scoringRule: ArenaScoringRule;
  readonly disambiguateDigits: boolean;
  readonly forbidSharedCompareSymbols?: boolean;
  readonly status: 'ready' | 'coming-soon';
  readonly createPrompt?: (ctx: ArenaRoundContext) => ArenaPromptPayload;
  readonly renderComponent?: ComponentType<ArenaGameRuntimeProps>;
}

export interface ArenaGameRegistry {
  readonly games: readonly ArenaGameDefinition[];
  readonly byId: ReadonlyMap<string, ArenaGameDefinition>;
  readonly getById: (id: string) => ArenaGameDefinition | undefined;
  readonly forLayout: (layoutId: ArenaLayoutId) => readonly ArenaGameDefinition[];
}

export function createArenaRegistry(games: readonly ArenaGameDefinition[]): ArenaGameRegistry {
  const byId = new Map<string, ArenaGameDefinition>();
  for (const game of games) {
    byId.set(game.id, game);
  }
  return {
    games,
    byId,
    getById: (id: string) => byId.get(id),
    forLayout: (layoutId: ArenaLayoutId) =>
      games.filter((g) => g.supportedLayouts.includes(layoutId)),
  };
}

/**
 * Placeholder catalog for v9a foundation.
 * Step 2 branches add live games here via their own files + register in ARENA_GAME_REGISTRY.
 */
export const ARENA_GAME_REGISTRY: readonly ArenaGameDefinition[] = [
  {
    id: 'quick-buzzer',
    title: 'Đấu Buzzer Phản Xạ',
    shortTitle: 'Buzzer',
    tagline: 'Chạm nhanh · Rebound · +10 / -5',
    accentHex: '#E69F00',
    inputKind: 'buzzer',
    supportedLayouts: ['2p-a', '3p-b', '4p-b', '4p-c'],
    scoringProfile: 'mcq',
    scoringRule: ARENA_SCORING_RULES.mcq,
    disambiguateDigits: true,
    forbidSharedCompareSymbols: true,
    status: 'coming-soon',
  },
  {
    id: 'compare-3way',
    title: 'So Sánh 3 Chiều',
    shortTitle: 'So sánh',
    tagline: 'Trái / Bằng / Phải · +10 / −6 · riêng vế',
    accentHex: '#0072B2',
    inputKind: 'mcq3',
    supportedLayouts: ['2p-a', '3p-b', '4p-c'],
    scoringProfile: 'compare3',
    scoringRule: ARENA_SCORING_RULES.compare3,
    disambiguateDigits: true,
    forbidSharedCompareSymbols: true,
    status: 'coming-soon',
  },
  {
    id: 'mod-sprint',
    title: 'Săn Đồng Dư (Mod)',
    shortTitle: 'Đồng dư',
    tagline: 'a mod m cực tốc · +10 / -5',
    accentHex: '#009E73',
    inputKind: 'mcq4',
    supportedLayouts: ['2p-a', '4p-c'],
    scoringProfile: 'mod',
    scoringRule: ARENA_SCORING_RULES.mod,
    disambiguateDigits: true,
    forbidSharedCompareSymbols: true,
    status: 'coming-soon',
  },
  {
    id: 'pass-relay',
    title: 'Tiếp Sức 2 Đội',
    shortTitle: 'Tiếp sức',
    tagline: 'Pass-and-Play 0° · Che màn khi giao máy',
    accentHex: '#D55E00',
    inputKind: 'pass-turn',
    supportedLayouts: ['pass-and-play'],
    scoringProfile: 'mcq',
    scoringRule: ARENA_SCORING_RULES.mcq,
    disambiguateDigits: false,
    status: 'coming-soon',
  },
];

const DEFAULT_REGISTRY = createArenaRegistry(ARENA_GAME_REGISTRY);

export const ARENA_GAME_MAP: ReadonlyMap<string, ArenaGameDefinition> = DEFAULT_REGISTRY.byId;

export function getArenaGameById(id: string): ArenaGameDefinition | undefined {
  return DEFAULT_REGISTRY.getById(id);
}

export function getGamesForLayout(layoutId: ArenaLayoutId): readonly ArenaGameDefinition[] {
  return DEFAULT_REGISTRY.forLayout(layoutId);
}
