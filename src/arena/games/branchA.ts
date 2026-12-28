import type { ArenaGameDefinition } from '../gameRegistry';
import { ModClashGame } from './ModClashGame';
import { MOD_CLASH_SCORING, generateModClashRound } from './modClash';
import { AffineZ3Game } from './AffineZ3Game';
import { AFFINE_SCORING } from './affineZ3';

/**
 * Branch A arena mini-game plugins (v9b-1):
 * - mod-clash: Đồng Dư Tốc Chiến (Fermat / Euler / Wilson + Khóa CRT)
 * - affine-z3: Không Gian Affine Z₃⁴ (Bộ Ba Đồng Tuyến trên 𝔽₃⁴)
 *
 * Note: ArenaLayoutId defines '2p-a', '3p-b', '4p-b', '4p-c', 'pass-and-play'.
 */
export const BRANCH_A_GAMES: ArenaGameDefinition[] = [
  {
    id: 'mod-clash',
    title: 'Đồng Dư Tốc Chiến',
    shortTitle: 'Đồng dư',
    tagline: 'Fermat/Euler/Wilson · Khóa CRT · +10 / −5',
    accentHex: '#009E73',
    inputKind: 'mcq4',
    supportedLayouts: ['2p-a', '4p-c'],
    scoringProfile: 'mod',
    scoringRule: MOD_CLASH_SCORING,
    disambiguateDigits: true,
    forbidSharedCompareSymbols: true,
    status: 'ready',
    createPrompt: (ctx) => {
      const q = generateModClashRound({
        roundIndex: ctx.roundIndex,
        tier: 'standard',
        rng: ctx.rng,
      });
      return {
        text: q.prompt,
        hint: q.theoremLabel,
        options: q.options.map(String),
        disambiguateDigits: true,
        visualType: 'svg',
      };
    },
    renderComponent: ModClashGame,
  },
  {
    id: 'affine-z3',
    title: 'Không Gian Affine Z₃⁴',
    shortTitle: 'Affine Z₃⁴',
    tagline: 'Bộ ba đồng tuyến 𝔽₃⁴ · Khóa 3.5s · Cap Set ×3',
    accentHex: '#0072B2',
    inputKind: 'buzzer',
    supportedLayouts: ['2p-a', '3p-b', '4p-b', '4p-c'],
    scoringProfile: 'custom',
    scoringRule: {
      correct: AFFINE_SCORING.correct,
      wrong: AFFINE_SCORING.wrong,
      timeout: AFFINE_SCORING.timeout,
    },
    disambiguateDigits: false,
    forbidSharedCompareSymbols: false,
    status: 'ready',
    createPrompt: () => ({
      text: 'Tìm 3 thẻ đồng tuyến x + y + z ≡ 0 (mod 3)',
      hint: 'Đúng +10 · Sai/hết giờ −4 · Vô nghiệm Cap Set ×3 (sai −6)',
      disambiguateDigits: false,
      visualType: 'svg',
    }),
    renderComponent: AffineZ3Game,
  },
];
