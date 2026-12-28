import type { ArenaGameDefinition } from '../gameRegistry';
import { CountdownTugGame } from './CountdownTugGame';
import { COUNTDOWN_SCORING, generateCountdownRound } from './countdownTug';
import { NimXorGame } from './NimXorGame';
import { NIM_XOR_SCORING, generateNimHeaps } from './nimXor';

/**
 * Branch B arena mini-game plugins (v9b-2):
 * - nim-xor: Pháo Đài Nhị Phân & Nim-XOR (Nim chuẩn Bo3, Misère Nim, Bitwise Parity Raid 4P-C)
 * - countdown-tug: Kéo Co Biểu Thức Countdown (bộ 24 thẻ chuẩn, solver lọc nghiệm, 2P-A)
 */
export const BRANCH_B_GAMES: ArenaGameDefinition[] = [
  {
    id: 'nim-xor',
    title: 'Pháo Đài Nhị Phân & Nim-XOR',
    shortTitle: 'Nim-XOR',
    tagline: 'Bo3 · Misère · Bit 8-4-2-1 · Parity Raid',
    accentHex: '#38BDF8',
    inputKind: 'buzzer',
    supportedLayouts: ['2p-a', '3p-b', '4p-b', '4p-c'],
    scoringProfile: 'mcq',
    scoringRule: NIM_XOR_SCORING,
    disambiguateDigits: true,
    forbidSharedCompareSymbols: false,
    status: 'ready',
    createPrompt: (ctx) => {
      const heaps = generateNimHeaps({ rng: ctx.rng });
      return {
        text: `Nim (${heaps.join(', ')}) · S = h₁ ⊕ ... ⊕ hₖ`,
        hint: 'Đổi bên đi trước Bo3 · Công tắc Misère · Gợi ý cột bit 8-4-2-1',
        disambiguateDigits: true,
        visualType: 'svg',
      };
    },
    renderComponent: NimXorGame,
  },
  {
    id: 'countdown-tug',
    title: 'Kéo Co Biểu Thức Countdown',
    shortTitle: 'Countdown',
    tagline: '24 thẻ chuẩn · Solver 100% · +10 / +7 / +5',
    accentHex: '#FBBF24',
    inputKind: 'mcq2',
    supportedLayouts: ['2p-a'],
    scoringProfile: 'custom',
    scoringRule: COUNTDOWN_SCORING,
    disambiguateDigits: true,
    forbidSharedCompareSymbols: true,
    status: 'ready',
    createPrompt: (ctx) => {
      const round = generateCountdownRound({ largeCount: 2, rng: ctx.rng });
      return {
        text: `Mục tiêu ${round.target} từ [${round.cards.join(', ')}]`,
        hint: 'Đúng +10 · lệch 1–5 +7 · lệch 6–10 +5 · hòa xét U(P), L(P)',
        disambiguateDigits: true,
        visualType: 'svg',
      };
    },
    renderComponent: CountdownTugGame,
  },
];
