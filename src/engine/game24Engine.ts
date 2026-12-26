import { clampLevel, pick, type Rng } from './rng';

export type Game24Difficulty = 'easy' | 'medium' | 'hard';

export interface Game24Puzzle {
  id: string;
  numbers: [number, number, number, number];
  target: number;
  difficulty: Game24Difficulty;
  solution: string;
  hint: string;
}

export type EvalResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

export interface Game24Validation {
  valid: boolean;
  value: number | null;
  reason?: string;
}

const EPSILON = 1e-9;

export function normalizeArithmeticSymbols(expr: string): string {
  return expr
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '');
}

/**
 * Pure recursive-descent arithmetic parser. Never uses eval() or new Function().
 * Grammar:
 *   expr    := term (('+' | '-') term)*
 *   term    := unary (('*' | '/') unary)*
 *   unary   := ('+' | '-') unary | primary
 *   primary := NUMBER | '(' expr ')'
 */
export function safeEvaluateExpression(rawExpr: string): EvalResult {
  const src = normalizeArithmeticSymbols(rawExpr);
  if (src.length === 0) {
    return { ok: false, error: 'Biểu thức rỗng.' };
  }

  let pos = 0;

  const parseNumber = (): number => {
    const start = pos;
    let sawDot = false;
    while (pos < src.length) {
      const ch = src[pos];
      if (ch >= '0' && ch <= '9') {
        pos += 1;
      } else if (ch === '.' && !sawDot) {
        sawDot = true;
        pos += 1;
      } else {
        break;
      }
    }
    if (pos === start || src.slice(start, pos) === '.') {
      throw new Error('Thiếu số trong biểu thức.');
    }
    const num = Number(src.slice(start, pos));
    if (!Number.isFinite(num)) {
      throw new Error('Số không hợp lệ.');
    }
    return num;
  };

  const parsePrimary = (): number => {
    if (pos >= src.length) {
      throw new Error('Biểu thức chưa hoàn chỉnh.');
    }
    const ch = src[pos];
    if (ch === '(') {
      pos += 1;
      const val = parseExpr();
      if (src[pos] !== ')') {
        throw new Error('Thiếu dấu ngoặc đóng ).');
      }
      pos += 1;
      return val;
    }
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      return parseNumber();
    }
    throw new Error(`Ký tự không hợp lệ: "${ch}".`);
  };

  const parseUnary = (): number => {
    const ch = src[pos];
    if (ch === '+') {
      pos += 1;
      return parseUnary();
    }
    if (ch === '-') {
      pos += 1;
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parseTerm = (): number => {
    let left = parseUnary();
    while (pos < src.length) {
      const op = src[pos];
      if (op !== '*' && op !== '/') break;
      pos += 1;
      const right = parseUnary();
      if (op === '*') {
        left *= right;
      } else {
        if (Math.abs(right) < 1e-12) {
          throw new Error('Không thể chia cho 0.');
        }
        left /= right;
      }
      if (!Number.isFinite(left)) {
        throw new Error('Kết quả vượt giới hạn.');
      }
    }
    return left;
  };

  const parseExpr = (): number => {
    let left = parseTerm();
    while (pos < src.length) {
      const op = src[pos];
      if (op !== '+' && op !== '-') break;
      pos += 1;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
      if (!Number.isFinite(left)) {
        throw new Error('Kết quả vượt giới hạn.');
      }
    }
    return left;
  };

  try {
    const value = parseExpr();
    if (pos !== src.length) {
      return { ok: false, error: 'Cú pháp biểu thức không hợp lệ.' };
    }
    if (!Number.isFinite(value)) {
      return { ok: false, error: 'Kết quả không xác định.' };
    }
    return { ok: true, value };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Biểu thức không hợp lệ.',
    };
  }
}

function extractIntegerTokens(rawExpr: string): number[] | null {
  const src = normalizeArithmeticSymbols(rawExpr);
  const tokens: number[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch >= '0' && ch <= '9') {
      const start = i;
      while (i < src.length && src[i] >= '0' && src[i] <= '9') i += 1;
      if (src[i] === '.') return null;
      tokens.push(Number(src.slice(start, i)));
    } else if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '(' || ch === ')') {
      i += 1;
    } else {
      return null;
    }
  }
  return tokens;
}

export function validateGame24Attempt(
  numbers: readonly number[],
  expr: string,
  target = 24
): Game24Validation {
  const used = extractIntegerTokens(expr);
  if (!used) {
    return { valid: false, value: null, reason: 'Chỉ dùng số, + − × ÷ và ngoặc.' };
  }
  if (used.length !== numbers.length) {
    return {
      valid: false,
      value: null,
      reason: `Cần dùng đủ cả ${numbers.length} số (đang dùng ${used.length}).`,
    };
  }

  const expectedSorted = numbers.slice().sort((a, b) => a - b);
  const usedSorted = used.slice().sort((a, b) => a - b);
  for (let i = 0; i < expectedSorted.length; i++) {
    if (expectedSorted[i] !== usedSorted[i]) {
      return {
        valid: false,
        value: null,
        reason: 'Mỗi thẻ số phải được dùng đúng 1 lần.',
      };
    }
  }

  const evalRes = safeEvaluateExpression(expr);
  if (!evalRes.ok) {
    return { valid: false, value: null, reason: evalRes.error };
  }

  if (Math.abs(evalRes.value - target) < EPSILON) {
    return { valid: true, value: evalRes.value };
  }

  return {
    valid: false,
    value: evalRes.value,
    reason: `Kết quả hiện tại là ${formatGame24Value(evalRes.value)}, chưa bằng ${target}.`,
  };
}

export function formatGame24Value(value: number): string {
  const roundedInt = Math.round(value);
  if (Math.abs(value - roundedInt) < EPSILON) {
    return String(roundedInt);
  }
  return Number(value.toFixed(3)).toString();
}

export const GAME24_PUZZLES: readonly Game24Puzzle[] = [
  // Easy (12): straightforward +, -, *, small parens
  { id: 'e1', numbers: [1, 2, 3, 4], target: 24, difficulty: 'easy', solution: '1*2*3*4', hint: 'Nhân cả 4 số lại với nhau.' },
  { id: 'e2', numbers: [2, 3, 4, 6], target: 24, difficulty: 'easy', solution: '4*6*(3-2)', hint: 'Dùng cặp 4×6 và tạo số 1 từ hai số còn lại.' },
  { id: 'e3', numbers: [3, 4, 5, 6], target: 24, difficulty: 'easy', solution: '(5+3-4)*6', hint: 'Gom ba số đầu thành 4 rồi nhân 6.' },
  { id: 'e4', numbers: [2, 2, 6, 8], target: 24, difficulty: 'easy', solution: '(8-2-2)*6', hint: 'Tạo số 4 để nhân với 6.' },
  { id: 'e5', numbers: [4, 4, 4, 8], target: 24, difficulty: 'easy', solution: '(4+4)*4-8', hint: 'Tạo 8×4 = 32 rồi trừ 8.' },
  { id: 'e6', numbers: [1, 2, 4, 6], target: 24, difficulty: 'easy', solution: '(2-1)*4*6', hint: 'Giữ cặp 4×6, gom hai số còn lại thành 1.' },
  { id: 'e7', numbers: [2, 4, 4, 6], target: 24, difficulty: 'easy', solution: '(4+4)*6/2', hint: 'Cộng hai số 4 thành 8 rồi nhân 6, chia 2.' },
  { id: 'e8', numbers: [1, 3, 6, 8], target: 24, difficulty: 'easy', solution: '(6-3)*8*1', hint: 'Giữ lại số 8, tạo số 3.' },
  { id: 'e9', numbers: [2, 5, 6, 8], target: 24, difficulty: 'easy', solution: '(8-2)*5-6', hint: 'Tạo 6×5 = 30 rồi trừ 6.' },
  { id: 'e10', numbers: [3, 3, 6, 6], target: 24, difficulty: 'easy', solution: '(6/3+6)*3', hint: 'Thử 6÷3 = 2 trước.' },
  { id: 'e11', numbers: [2, 3, 5, 7], target: 24, difficulty: 'easy', solution: '3*7+5-2', hint: 'Bắt đầu bằng 3×7 = 21.' },
  { id: 'e12', numbers: [1, 5, 7, 9], target: 24, difficulty: 'easy', solution: '(9-5)*(7-1)', hint: 'Tạo cặp nhân 4×6.' },
  // Medium (12): classic multi-step integer ops & factor pairs (3×8, 4×6, 2×12)
  { id: 'm1', numbers: [4, 7, 8, 9], target: 24, difficulty: 'medium', solution: '4*(7+8-9)', hint: 'Giữ số 4, tạo số 6 từ ba số còn lại.' },
  { id: 'm2', numbers: [2, 6, 7, 9], target: 24, difficulty: 'medium', solution: '6*(9-7+2)', hint: 'Giữ số 6, tạo số 4 từ 2, 7, 9.' },
  { id: 'm3', numbers: [2, 7, 8, 9], target: 24, difficulty: 'medium', solution: '2*(9+7)-8', hint: 'Thử 2×(9+7) rồi trừ 8.' },
  { id: 'm4', numbers: [3, 4, 5, 8], target: 24, difficulty: 'medium', solution: '(5-4)*3*8', hint: 'Tạo 3×8 = 24.' },
  { id: 'm5', numbers: [2, 3, 8, 9], target: 24, difficulty: 'medium', solution: '(9-3)*(8/2)', hint: 'Tạo cặp 6×4.' },
  { id: 'm6', numbers: [4, 5, 6, 8], target: 24, difficulty: 'medium', solution: '8*(5-6+4)', hint: 'Giữ số 8, tạo số 3 từ ba số còn lại.' },
  { id: 'm7', numbers: [3, 6, 7, 9], target: 24, difficulty: 'medium', solution: '3*(9+6-7)', hint: 'Tạo 3×8 = 24.' },
  { id: 'm8', numbers: [2, 5, 7, 8], target: 24, difficulty: 'medium', solution: '(2*5-7)*8', hint: 'Tính 2×5−7 trước rồi nhân 8.' },
  { id: 'm9', numbers: [1, 7, 8, 9], target: 24, difficulty: 'medium', solution: '8*(9-7+1)', hint: 'Giữ 8, tạo 3 từ 1, 7, 9.' },
  { id: 'm10', numbers: [3, 4, 7, 9], target: 24, difficulty: 'medium', solution: '3*9-7+4', hint: 'Bắt đầu bằng 3×9 = 27.' },
  { id: 'm11', numbers: [5, 6, 7, 8], target: 24, difficulty: 'medium', solution: '(7+5)*(8-6)', hint: 'Tạo cặp 12×2.' },
  { id: 'm12', numbers: [4, 6, 7, 8], target: 24, difficulty: 'medium', solution: '4*6*(8-7)', hint: 'Giữ cặp 4×6, tạo số 1.' },
  // Hard (10): classic fractional intermediate & tricky puzzles
  { id: 'h1', numbers: [3, 3, 8, 8], target: 24, difficulty: 'hard', solution: '8/(3-8/3)', hint: 'Dùng phân số 8/3 ở mẫu số!' },
  { id: 'h2', numbers: [1, 5, 5, 5], target: 24, difficulty: 'hard', solution: '5*(5-1/5)', hint: 'Đưa 1/5 vào trong ngoặc.' },
  { id: 'h3', numbers: [3, 3, 7, 7], target: 24, difficulty: 'hard', solution: '7*(3+3/7)', hint: 'Tạo 24/7 bên trong ngoặc.' },
  { id: 'h4', numbers: [4, 4, 7, 7], target: 24, difficulty: 'hard', solution: '7*(4-4/7)', hint: 'Tạo 24/7 bằng phép trừ 4 − 4/7.' },
  { id: 'h5', numbers: [1, 3, 4, 6], target: 24, difficulty: 'hard', solution: '6/(1-3/4)', hint: 'Tạo 1/4 ở mẫu rồi lấy 6 chia.' },
  { id: 'h6', numbers: [1, 4, 5, 6], target: 24, difficulty: 'hard', solution: '4/(1-5/6)', hint: 'Mẫu số là 1 − 5/6 = 1/6.' },
  { id: 'h7', numbers: [2, 4, 10, 10], target: 24, difficulty: 'hard', solution: '10*(2+4/10)', hint: 'Tạo 2,4 trong ngoặc rồi nhân 10.' },
  { id: 'h8', numbers: [2, 2, 11, 11], target: 24, difficulty: 'hard', solution: '11*(2+2/11)', hint: '11 × (2 + 2/11) = 24.' },
  { id: 'h9', numbers: [1, 6, 6, 8], target: 24, difficulty: 'hard', solution: '6/(1-6/8)', hint: '6 ÷ (1/4) = 24.' },
  { id: 'h10', numbers: [1, 2, 7, 7], target: 24, difficulty: 'hard', solution: '(7*7-1)/2', hint: 'Lấy 7×7 = 49, trừ 1 rồi chia 2.' },
];

export function pickGame24Puzzle(
  level: number,
  rng: Rng = Math.random,
  excludeIds?: ReadonlySet<string>
): Game24Puzzle {
  const lv = clampLevel(level);
  const diff: Game24Difficulty = lv <= 12 ? 'easy' : lv <= 25 ? 'medium' : 'hard';
  const tierPool = GAME24_PUZZLES.filter((p) => p.difficulty === diff);
  const filtered = excludeIds ? tierPool.filter((p) => !excludeIds.has(p.id)) : tierPool;
  return pick(filtered.length > 0 ? filtered : tierPool, rng);
}
