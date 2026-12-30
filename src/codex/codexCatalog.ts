import {
  createInitialEconomyState,
  mulberry32,
  rotateWeeklyShop,
} from './economyEngine';
import type {
  CodexCard,
  CodexDomainId,
  EconomyState,
} from './economyTypes';

export const CODEX_STORAGE_KEY = 'mathreflex_codex_v1';
export const CODEX_SCHEMA_VERSION = 1;
export const CODEX_STARTER_LUX = 500;
export const CODEX_STARTER_AXIOM = 80;

export interface CodexCatalogCard extends CodexCard {
  /** Công thức Unicode gọn hiển thị ở mặt sau / thẻ Hero */
  formula: string;
}

export interface SynthesisShard {
  id: string;
  label: string;
  formula: string;
  quadrant: 'nw' | 'ne' | 'sw' | 'se';
  accent: string;
}

export interface SynthesisSet {
  id: string;
  title: string;
  subtitle: string;
  domain: CodexDomainId;
  shardUnlockCostAxiom: number;
  shards: readonly [SynthesisShard, SynthesisShard, SynthesisShard, SynthesisShard];
  resultCard: CodexCatalogCard;
}

export interface CodexPersistedState {
  schemaVersion: typeof CODEX_SCHEMA_VERSION;
  economy: EconomyState;
  ownedShards: string[];
  synthesizedSetIds: string[];
  musicEnabled: boolean;
  ecoMode: boolean;
}

/**
 * Bộ dữ liệu khởi động sạch phủ đủ 7 lĩnh vực × 8 thẻ = 56 thẻ tinh tuyển
 * (mỗi lĩnh vực đủ 4 Common / 2 Rare / 1 Epic / 1 Mythic).
 * 100% Unicode toán học sạch, frontHook <= 22 ký tự, không LaTeX thô.
 */
export const CODEX_STARTER_CATALOG: readonly CodexCatalogCard[] = [
  // ─── 1. Số học (arithmetic) ───
  {
    id: 'arithmetic_01',
    domain: 'arithmetic',
    number: 1,
    rarity: 'common',
    title: 'Mẹo nhân 11',
    frontHook: '35 × 11 = 385',
    formula: 'ab × 11 = a (a+b) b',
    backDetail: 'Tách hai chữ số a và b, chèn tổng a+b vào giữa; nếu tổng ≥ 10 thì nhớ 1 sang chữ số đầu.',
    source: 'Hệ thập phân · Tính nhẩm cổ điển',
  },
  {
    id: 'arithmetic_02',
    domain: 'arithmetic',
    number: 2,
    rarity: 'common',
    title: 'Bình phương tận cùng 5',
    frontHook: '45² = 2025',
    formula: '(10a + 5)² = 100a(a+1) + 25',
    backDetail: 'Nhân chữ số hàng chục với số liền sau nó rồi ghép đuôi 25. Nhẩm tức thì cho mọi số 15..95.',
    source: 'Toán Ấn Độ · Ekadhikena Purvena',
  },
  {
    id: 'arithmetic_03',
    domain: 'arithmetic',
    number: 3,
    rarity: 'common',
    title: 'Nhân đôi – Chia đôi',
    frontHook: '25 × 48 = 100 × 12',
    formula: 'a · b = (2a) · (b ÷ 2)',
    backDetail: 'Đẩy thừa số 2 từ số chẵn sang 5 hoặc 25 để biến phép nhân thành bội của 10, 100 hay 1000.',
    source: 'Thuật toán nhân Ai Cập cổ',
  },
  {
    id: 'arithmetic_04',
    domain: 'arithmetic',
    number: 4,
    rarity: 'common',
    title: 'Bù trừ với 99',
    frontHook: '73 × 99 = 7227',
    formula: 'a × 99 = 100a − a',
    backDetail: 'Nhân 100 rồi trừ lại chính nó. Với 999 hay 998 ta áp dụng tương tự để giảm số bước nhớ.',
    source: 'Số học phân phối',
  },
  {
    id: 'arithmetic_05',
    domain: 'arithmetic',
    number: 5,
    rarity: 'rare',
    title: 'Tổng Gauss',
    frontHook: '1 + 2 + … + 100 = 5050',
    formula: 'Sₙ = n(n + 1) ÷ 2',
    backDetail: 'Ghép cặp đầu–cuối luôn cho tổng (n+1). Có n/2 cặp đối xứng nên tính xong chỉ trong 1 nhịp.',
    source: 'Carl Friedrich Gauss (1786)',
  },
  {
    id: 'arithmetic_06',
    domain: 'arithmetic',
    number: 6,
    rarity: 'rare',
    title: 'Hiệu hai bình phương',
    frontHook: '48 × 52 = 2500 − 4',
    formula: '(a − b)(a + b) = a² − b²',
    backDetail: 'Khi hai số đối xứng quanh mốc tròn m (như 50), tích bằng m² trừ bình phương khoảng cách.',
    source: 'Cơ sở Euclid · Quyển II',
  },
  {
    id: 'arithmetic_07',
    domain: 'arithmetic',
    number: 7,
    rarity: 'epic',
    title: 'Tổng lập phương',
    frontHook: '∑ k³ = (∑ k)²',
    formula: '1³ + 2³ + … + n³ = [n(n+1)/2]²',
    backDetail: 'Tổng các lập phương liên tiếp đúng bằng bình phương của tổng số tự nhiên — đồng nhất thức Nicomachus.',
    source: 'Nicomachus xứ Gerasa (~100 CN)',
  },
  {
    id: 'arithmetic_08',
    domain: 'arithmetic',
    number: 8,
    rarity: 'mythic',
    title: 'Số 6174 Kaprekar',
    frontHook: 'Đen hố 4 chữ số: 6174',
    formula: '7641 − 1467 = 6174',
    backDetail: 'Lấy bất kỳ số 4 chữ số không đồng nhất, trừ số ngược chiều lặp lại tối đa 7 bước sẽ luôn tụ về 6174.',
    source: 'D. R. Kaprekar (1949)',
  },

  // ─── 2. Đại số (algebra) ───
  {
    id: 'algebra_01',
    domain: 'algebra',
    number: 1,
    rarity: 'common',
    title: 'Bình phương của tổng',
    frontHook: '(a + b)² = a²+2ab+b²',
    formula: '(a ± b)² = a² ± 2ab + b²',
    backDetail: 'Công cụ nền tảng để tách hằng đẳng thức ngược, hoàn thành bình phương và ước lượng số gần mốc.',
    source: 'Al-Khwarizmi · Al-Jabr (820)',
  },
  {
    id: 'algebra_02',
    domain: 'algebra',
    number: 2,
    rarity: 'common',
    title: 'Nhân đa thức Vi-ét',
    frontHook: 'Tổng −b/a · Tích c/a',
    formula: 'x₁ + x₂ = −b/a · x₁x₂ = c/a',
    backDetail: 'Đọc ngay tổng và tích hai nghiệm phương trình bậc hai mà không cần giải biệt thức Δ.',
    source: 'François Viète (1591)',
  },
  {
    id: 'algebra_03',
    domain: 'algebra',
    number: 3,
    rarity: 'common',
    title: 'Tỷ lệ thức cơ bản',
    frontHook: 'a/b = c/d ⇒ ad = bc',
    formula: 'a/b = c/d = (a+c)/(b+d)',
    backDetail: 'Tính chất dãy tỉ số bằng nhau giúp rút gọn nhiều bài toán cân bằng và phần trăm trong 1 dòng.',
    source: 'Euclid · Quyển V',
  },
  {
    id: 'algebra_04',
    domain: 'algebra',
    number: 4,
    rarity: 'common',
    title: 'Lập phương đối xứng',
    frontHook: 'x³ + y³ = (x+y)(…)',
    formula: 'x³ + y³ = (x + y)(x² − xy + y²)',
    backDetail: 'Tách nhân tử bậc ba nhanh chóng bằng cách giữ nguyên dấu ở ngoặc đầu và đổi dấu tích xy.',
    source: 'Đại số sơ cấp',
  },
  {
    id: 'algebra_05',
    domain: 'algebra',
    number: 5,
    rarity: 'rare',
    title: 'Bất đẳng thức AM–GM',
    frontHook: 'a + b ≥ 2√(ab)',
    formula: '(a + b) ÷ 2 ≥ √(ab), a,b ≥ 0',
    backDetail: 'Trung bình cộng không nhỏ hơn trung bình nhân; dấu bằng xảy ra khi và chỉ khi các biến bằng nhau.',
    source: 'Augustin-Louis Cauchy (1821)',
  },
  {
    id: 'algebra_06',
    domain: 'algebra',
    number: 6,
    rarity: 'rare',
    title: 'Nhị thức Newton',
    frontHook: '(a+b)ⁿ · hệ số Pascal',
    formula: '(a + b)ⁿ = ∑ C(n,k) aⁿ⁻ᵏ bᵏ',
    backDetail: 'Mọi hệ số khai triển lũy thừa bậc n đều nằm trên hàng n của tam giác Pascal.',
    source: 'Isaac Newton (1665)',
  },
  {
    id: 'algebra_07',
    domain: 'algebra',
    number: 7,
    rarity: 'epic',
    title: 'Bất đẳng thức Cauchy–Schwarz',
    frontHook: '(∑aᵢbᵢ)² ≤ ∑aᵢ² ∑bᵢ²',
    formula: '(a₁b₁ + a₂b₂)² ≤ (a₁²+a₂²)(b₁²+b₂²)',
    backDetail: 'Tích vô hướng không vượt quá tích độ dài hai vectơ — chìa khóa vàng của toán cực trị HSG.',
    source: 'Cauchy (1821) · Schwarz (1888)',
  },
  {
    id: 'algebra_08',
    domain: 'algebra',
    number: 8,
    rarity: 'mythic',
    title: 'Định lý cơ bản Đại số',
    frontHook: 'Bậc n có đủ n nghiệm ℂ',
    formula: 'P(z) = aₙ ∏ (z − rₖ)',
    backDetail: 'Mọi đa thức khác hằng có hệ số phức đều phân tích trọn vẹn thành tích các nhân tử bậc nhất trên ℂ.',
    source: 'Gauss (1799)',
  },

  // ─── 3. Hình học (geometry) ───
  {
    id: 'geometry_01',
    domain: 'geometry',
    number: 1,
    rarity: 'common',
    title: 'Định lý Pythagoras',
    frontHook: 'a² + b² = c²',
    formula: 'a² + b² = c²',
    backDetail: 'Trong tam giác vuông, tổng diện tích hai hình vuông dựng trên cạnh góc vuông bằng hình vuông cạnh huyền.',
    source: 'Pythagoras (~530 TCN)',
  },
  {
    id: 'geometry_02',
    domain: 'geometry',
    number: 2,
    rarity: 'common',
    title: 'Tổng góc đa giác',
    frontHook: 'n-giác: (n−2)×180°',
    formula: '∑ ∠ᵢ = (n − 2) · 180°',
    backDetail: 'Mọi đa giác lồi n cạnh đều chia được thành n−2 tam giác không chồng lấp từ một đỉnh.',
    source: 'Euclid · Quyển I',
  },
  {
    id: 'geometry_03',
    domain: 'geometry',
    number: 3,
    rarity: 'common',
    title: 'Góc nội tiếp đường tròn',
    frontHook: 'Góc nội tiếp = ½ cung',
    formula: '∠ACB = ½ · ∠AOB',
    backDetail: 'Mọi góc nội tiếp cùng chắn một cung tròn đều bằng nhau và bằng nửa góc ở tâm chắn cung đó.',
    source: 'Euclid · Quyển III',
  },
  {
    id: 'geometry_04',
    domain: 'geometry',
    number: 4,
    rarity: 'common',
    title: 'Công thức diện tích tròn',
    frontHook: 'S = πr² · C = 2πr',
    formula: 'S = π · r² · C = 2π · r',
    backDetail: 'Cắt hình tròn thành vô số nan quạt xen kẽ ta xếp được hình chữ nhật cao r, đáy πr.',
    source: 'Archimedes (~250 TCN)',
  },
  {
    id: 'geometry_05',
    domain: 'geometry',
    number: 5,
    rarity: 'rare',
    title: 'Công thức Heron',
    frontHook: 'S từ 3 cạnh tam giác',
    formula: 'S = √[p(p−a)(p−b)(p−c)]',
    backDetail: 'Với p = (a+b+c)/2 là nửa chu vi, ta tính được diện tích tam giác mà không cần đường cao.',
    source: 'Heron xứ Alexandria (~60 CN)',
  },
  {
    id: 'geometry_06',
    domain: 'geometry',
    number: 6,
    rarity: 'rare',
    title: 'Định lý Thales',
    frontHook: 'Song song chia tỉ lệ',
    formula: 'DE ∥ BC ⇒ AD/DB = AE/EC',
    backDetail: 'Một đường thẳng song song với một cạnh tam giác định ra trên hai cạnh kia các đoạn tương ứng tỉ lệ.',
    source: 'Thales xứ Milet (~600 TCN)',
  },
  {
    id: 'geometry_07',
    domain: 'geometry',
    number: 7,
    rarity: 'epic',
    title: 'Công thức đa diện Euler',
    frontHook: 'V − E + F = 2',
    formula: 'V − E + F = 2',
    backDetail: 'Với mọi khối đa diện lồi (tứ diện, lập phương, hai mươi mặt), số đỉnh trừ cạnh cộng mặt luôn bằng 2.',
    source: 'Leonhard Euler (1752)',
  },
  {
    id: 'geometry_08',
    domain: 'geometry',
    number: 8,
    rarity: 'mythic',
    title: 'Tỷ lệ Vàng φ',
    frontHook: 'φ = (1 + √5) ÷ 2',
    formula: 'φ² = φ + 1 ≈ 1,618034',
    backDetail: 'Tỷ lệ duy nhất mà phần toàn thể trên phần lớn bằng phần lớn trên phần nhỏ, hiện diện trong xoắn ốc Fibonacci.',
    source: 'Euclid · Chia cực và trung bình',
  },

  // ─── 4. Số lý (number_theory) ───
  {
    id: 'number_theory_01',
    domain: 'number_theory',
    number: 1,
    rarity: 'common',
    title: 'Chia hết cho 9',
    frontHook: 'Tổng chữ số ⋮ 9',
    formula: '10ᵏ ≡ 1 (mod 9)',
    backDetail: 'Vì 10 đồng dư 1 theo mod 9 nên mọi lũy thừa của 10 đều dư 1; chỉ cần cộng toàn bộ chữ số.',
    source: 'Số học đồng dư',
  },
  {
    id: 'number_theory_02',
    domain: 'number_theory',
    number: 2,
    rarity: 'common',
    title: 'Chia hết cho 11',
    frontHook: 'Tổng xen kẽ ⋮ 11',
    formula: '10ᵏ ≡ (−1)ᵏ (mod 11)',
    backDetail: 'Lấy tổng chữ số vị trí chẵn trừ tổng chữ số vị trí lẻ; kết quả chia hết cho 11 là đạt.',
    source: 'Số học đồng dư',
  },
  {
    id: 'number_theory_03',
    domain: 'number_theory',
    number: 3,
    rarity: 'common',
    title: 'ƯCLN × BCNN',
    frontHook: 'gcd · lcm = a · b',
    formula: 'gcd(a,b) · lcm(a,b) = a · b',
    backDetail: 'Mỗi thừa số nguyên tố đóng góp min cho ƯCLN và max cho BCNN; cộng hai số mũ trả lại a·b.',
    source: 'Số học sơ cấp',
  },
  {
    id: 'number_theory_04',
    domain: 'number_theory',
    number: 4,
    rarity: 'common',
    title: 'Tận cùng lũy thừa',
    frontHook: 'Chu kỳ đuôi là 4',
    formula: 'aⁿ⁺⁴ ≡ aⁿ (mod 10), n ≥ 1',
    backDetail: 'Chữ số tận cùng của aⁿ lặp lại theo chu kỳ ước của 4, giúp tính nhanh 7²⁰²⁷ mod 10.',
    source: 'Đồng dư modulo 10',
  },
  {
    id: 'number_theory_05',
    domain: 'number_theory',
    number: 5,
    rarity: 'rare',
    title: 'Thuật toán Euclid',
    frontHook: 'gcd(a,b) = gcd(b,a%b)',
    formula: 'gcd(a, b) = gcd(b, a mod b)',
    backDetail: 'Thay cặp lớn bằng số dư lặp lại cho tới khi dư 0. Thuật toán cổ xưa nhưng vẫn nhanh cấp log n.',
    source: 'Euclid · Quyển VII (~300 TCN)',
  },
  {
    id: 'number_theory_06',
    domain: 'number_theory',
    number: 6,
    rarity: 'rare',
    title: 'Định lý nhỏ Fermat',
    frontHook: 'aᵖ⁻¹ ≡ 1 (mod p)',
    formula: 'aᵖ⁻¹ ≡ 1 (mod p), gcd(a,p)=1',
    backDetail: 'Với p nguyên tố và a không chia hết cho p, lũy thừa bậc p−1 luôn đồng dư 1 modulo p.',
    source: 'Pierre de Fermat (1640)',
  },
  {
    id: 'number_theory_07',
    domain: 'number_theory',
    number: 7,
    rarity: 'epic',
    title: 'Định lý Thặng dư Trung Hoa',
    frontHook: 'Hệ mod đôi một nt cùng',
    formula: 'x ≡ aᵢ (mod mᵢ) ⇒ duy nhất mod M',
    backDetail: 'Hệ đồng dư với các mô-đun nguyên tố cùng nhau từng đôi luôn có nghiệm duy nhất theo tích M = ∏ mᵢ.',
    source: 'Tôn Tử Toán Kinh (~300 CN)',
  },
  {
    id: 'number_theory_08',
    domain: 'number_theory',
    number: 8,
    rarity: 'mythic',
    title: 'Vô hạn số nguyên tố',
    frontHook: 'N = p₁p₂…pₙ + 1',
    formula: '∀ hữu hạn {pᵢ}, ∃ p mới ∉ {pᵢ}',
    backDetail: 'Phép phản chứng đẹp nhất mọi thời đại: tích mọi số nguyên tố giả định cộng 1 luôn sinh ước nguyên tố mới.',
    source: 'Euclid · Mệnh đề IX.20',
  },

  // ─── 5. Tổ hợp (combinatorics) ───
  {
    id: 'combinatorics_01',
    domain: 'combinatorics',
    number: 1,
    rarity: 'common',
    title: 'Hoán vị n phần tử',
    frontHook: 'n! cách xếp thẳng',
    formula: 'Pₙ = n! = 1·2·…·n',
    backDetail: 'Vị trí đầu có n lựa chọn, tiếp theo n−1… tới 1. Tăng siêu nhanh: 10! đã vượt 3,6 triệu.',
    source: 'Tổ hợp đếm cơ bản',
  },
  {
    id: 'combinatorics_02',
    domain: 'combinatorics',
    number: 2,
    rarity: 'common',
    title: 'Tổ hợp C(n, k)',
    frontHook: 'Chọn không xét thứ tự',
    formula: 'C(n, k) = n! ÷ [k!(n−k)!]',
    backDetail: 'Chia bớt k! cách đảo thứ tự nội bộ của nhóm đã chọn; luôn đối xứng C(n,k) = C(n,n−k).',
    source: 'Tam giác Pascal',
  },
  {
    id: 'combinatorics_03',
    domain: 'combinatorics',
    number: 3,
    rarity: 'common',
    title: 'Tổng một hàng Pascal',
    frontHook: '∑ C(n,k) = 2ⁿ',
    formula: 'C(n,0) + C(n,1) + … + C(n,n) = 2ⁿ',
    backDetail: 'Mỗi phần tử trong tập n phần tử có đúng 2 trạng thái: được chọn hoặc không — tổng là 2ⁿ tập con.',
    source: 'Song ánh đếm hai cách',
  },
  {
    id: 'combinatorics_04',
    domain: 'combinatorics',
    number: 4,
    rarity: 'common',
    title: 'Nguyên lý bù trừ 2 tập',
    frontHook: '|A∪B| = |A|+|B|−|A∩B|',
    formula: '|A ∪ B| = |A| + |B| − |A ∩ B|',
    backDetail: 'Tránh đếm hai lần phần giao chung khi tính hợp của hai tập hợp hữu hạn.',
    source: 'Abraham de Moivre (1718)',
  },
  {
    id: 'combinatorics_05',
    domain: 'combinatorics',
    number: 5,
    rarity: 'rare',
    title: 'Nguyên lý Chuồng bồ câu',
    frontHook: 'n+1 chim, n chuồng',
    formula: '⌈N ÷ k⌉ ≥ 2 khi N > k',
    backDetail: 'Nhốt hơn k vật vào k ngăn thì chắc chắn có ít nhất một ngăn chứa từ 2 vật trở lên.',
    source: 'Dirichlet (1834)',
  },
  {
    id: 'combinatorics_06',
    domain: 'combinatorics',
    number: 6,
    rarity: 'rare',
    title: 'Đếm bắt tay',
    frontHook: 'n người: n(n−1) ÷ 2',
    formula: '∑ deg(v) = 2|E|',
    backDetail: 'Tổng bậc các đỉnh trong mọi đồ thị luôn chẵn vì mỗi cạnh có đúng hai đầu mút.',
    source: 'Leonhard Euler (1736)',
  },
  {
    id: 'combinatorics_07',
    domain: 'combinatorics',
    number: 7,
    rarity: 'epic',
    title: 'Số Catalan',
    frontHook: 'C₃=5 · C₄=14 · C₅=42',
    formula: 'Cₙ = C(2n, n) ÷ (n + 1)',
    backDetail: 'Đếm số cách ghép ngoặc hợp lệ, số cây nhị phân đầy đủ và số cách chia đa giác thành tam giác.',
    source: 'Eugène Charles Catalan (1838)',
  },
  {
    id: 'combinatorics_08',
    domain: 'combinatorics',
    number: 8,
    rarity: 'mythic',
    title: 'Xác suất derangement',
    frontHook: 'Dₙ / n! → 1/e ≈ 36,8%',
    formula: 'lim (Dₙ ÷ n!) = e⁻¹',
    backDetail: 'Khi tráo ngẫu nhiên n lá thư vào n phong bì, xác suất không lá nào đúng chỗ tiến nhanh về 1/e.',
    source: 'Pierre Rémond de Montmort (1708)',
  },

  // ─── 6. Giải tích (analysis) ───
  {
    id: 'analysis_01',
    domain: 'analysis',
    number: 1,
    rarity: 'common',
    title: 'Đạo hàm lũy thừa',
    frontHook: '(xⁿ)′ = n · xⁿ⁻¹',
    formula: 'd/dx (xⁿ) = n · xⁿ⁻¹',
    backDetail: 'Quy tắc tốc độ thay đổi tức thời đầu tiên: hạ số mũ xuống làm hệ số rồi giảm bậc đi 1.',
    source: 'Newton & Leibniz',
  },
  {
    id: 'analysis_02',
    domain: 'analysis',
    number: 2,
    rarity: 'common',
    title: 'Chuỗi cấp số nhân lùi',
    frontHook: '1 + ½ + ¼ + … = 2',
    formula: '∑ rᵏ = 1 ÷ (1 − r), |r| < 1',
    backDetail: 'Vô hạn số hạng cộng lại vẫn hữu hạn khi công bội nhỏ hơn 1; giải tỏa nghịch lý Zeno.',
    source: 'Archimedes · Zeno',
  },
  {
    id: 'analysis_03',
    domain: 'analysis',
    number: 3,
    rarity: 'common',
    title: 'Định nghĩa số e',
    frontHook: '(1 + 1/n)ⁿ → 2,71828…',
    formula: 'e = lim (1 + 1/n)ⁿ ≈ 2,71828',
    backDetail: 'Hằng số tăng trưởng liên tục tự nhiên: hàm eˣ là hàm duy nhất có đạo hàm đúng bằng chính nó.',
    source: 'Jacob Bernoulli (1683)',
  },
  {
    id: 'analysis_04',
    domain: 'analysis',
    number: 4,
    rarity: 'common',
    title: 'Giới hạn sin(x)/x',
    frontHook: 'x→0: sin(x)/x → 1',
    formula: 'lim (x→0) sin(x) ÷ x = 1',
    backDetail: 'Gần 0 radian, cung tròn và dây cung gần như trùng khít, nền tảng của đạo hàm lượng giác.',
    source: 'Định lý kẹp Giải tích',
  },
  {
    id: 'analysis_05',
    domain: 'analysis',
    number: 5,
    rarity: 'rare',
    title: 'Định lý giá trị trung bình',
    frontHook: 'Tiếp tuyến ∥ dây cung',
    formula: 'f′(c) = [f(b) − f(a)] ÷ (b − a)',
    backDetail: 'Trên một hành trình trơn tru, chắc chắn có khoảnh khắc tốc độ tức thời đúng bằng tốc độ trung bình.',
    source: 'Joseph-Louis Lagrange (1797)',
  },
  {
    id: 'analysis_06',
    domain: 'analysis',
    number: 6,
    rarity: 'rare',
    title: 'Khai triển Taylor của eˣ',
    frontHook: 'eˣ = ∑ xⁿ / n!',
    formula: 'eˣ = 1 + x + x²/2! + x³/3! + …',
    backDetail: 'Xấp xỉ hàm mũ siêu việt bằng đa thức vô hạn; thay x = 1 cho chuỗi hội tụ cực nhanh về e.',
    source: 'Brook Taylor (1715)',
  },
  {
    id: 'analysis_07',
    domain: 'analysis',
    number: 7,
    rarity: 'epic',
    title: 'Định lý cơ bản Giải tích',
    frontHook: '∫ₐᵇ f(x)dx = F(b)−F(a)',
    formula: '∫ₐᵇ f(t) dt = F(b) − F(a)',
    backDetail: 'Cầu nối vĩ đại ghép hai nhánh vi phân (tiếp tuyến) và tích phân (diện tích) thành phép nghịch đảo.',
    source: 'Newton & Leibniz (1670s)',
  },
  {
    id: 'analysis_08',
    domain: 'analysis',
    number: 8,
    rarity: 'mythic',
    title: 'Bài toán Basel π²/6',
    frontHook: '∑ 1/n² = π² ÷ 6',
    formula: '1 + 1/4 + 1/9 + 1/16 + … = π² ÷ 6',
    backDetail: 'Tổng nghịch đảo bình phương mọi số tự nhiên bất ngờ xuất hiện hằng số hình tròn π².',
    source: 'Leonhard Euler (1734)',
  },

  // ─── 7. Lịch sử Toán (history) ───
  {
    id: 'history_01',
    domain: 'history',
    number: 1,
    rarity: 'common',
    title: 'Bàn tính Soroban',
    frontHook: 'Mốc 5 + 4 hạt đơn vị',
    formula: '1 hạt trời (5) + 4 hạt đất (1)',
    backDetail: 'Nền tảng tư duy hình ảnh Flash Anzan: biến phép tính thập phân thành chuyển động hạt gọn trên cột.',
    source: 'Truyền thống tính nhẩm Á Đông',
  },
  {
    id: 'history_02',
    domain: 'history',
    number: 2,
    rarity: 'common',
    title: 'Số 0 của Brahmagupta',
    frontHook: 'Biến “trống” thành số',
    formula: 'a + 0 = a · a − a = 0 · a · 0 = 0',
    backDetail: 'Lần đầu tiên số 0 được định nghĩa quy tắc tính toán như một con số thực thụ cùng với số âm.',
    source: 'Brahmagupta (628 CN)',
  },
  {
    id: 'history_03',
    domain: 'history',
    number: 3,
    rarity: 'common',
    title: 'Tác phẩm Cơ Sở',
    frontHook: '13 quyển · 5 tiên đề',
    formula: 'Tiên đề → Mệnh đề → Q.E.D.',
    backDetail: 'Bản thiết kế của phương pháp chứng minh suy diễn được giảng dạy liên tục hơn 2300 năm.',
    source: 'Euclid (~300 TCN)',
  },
  {
    id: 'history_04',
    domain: 'history',
    number: 4,
    rarity: 'common',
    title: 'Tọa độ Descartes',
    frontHook: 'Hợp nhất Hình & Đại',
    formula: 'Điểm P(x, y) ↔ Phương trình',
    backDetail: 'Đặt hai trục vuông góc lên mặt phẳng, mọi đường cong hình học trở thành phương trình đại số.',
    source: 'René Descartes (1637)',
  },
  {
    id: 'history_05',
    domain: 'history',
    number: 5,
    rarity: 'rare',
    title: 'Sàng Eratosthenes',
    frontHook: 'Gạch bội lọc nguyên tố',
    formula: 'Xét p ≤ √n · xóa k·p (k ≥ p)',
    backDetail: 'Cách lọc số nguyên tố gọn sạch nhất lịch sử: gạch lần lượt các bội của số chưa bị gạch.',
    source: 'Eratosthenes (~240 TCN)',
  },
  {
    id: 'history_06',
    domain: 'history',
    number: 6,
    rarity: 'rare',
    title: '7 cây cầu Königsberg',
    frontHook: 'Gốc lý thuyết đồ thị',
    formula: 'Đỉnh bậc lẻ ∈ {0, 2}',
    backDetail: 'Euler chứng minh không thể đi qua cả 7 cây cầu đúng 1 lần vì có tới 4 vùng đất bậc lẻ.',
    source: 'Leonhard Euler (1736)',
  },
  {
    id: 'history_07',
    domain: 'history',
    number: 7,
    rarity: 'epic',
    title: 'Vô hạn Cantor',
    frontHook: '|ℝ| > |ℕ| (đường chéo)',
    formula: '2^ℵ₀ > ℵ₀',
    backDetail: 'Phương pháp đường chéo chỉ ra có nhiều cấp độ vô hạn khác nhau — số thực đông hơn hẳn số tự nhiên.',
    source: 'Georg Cantor (1891)',
  },
  {
    id: 'history_08',
    domain: 'history',
    number: 8,
    rarity: 'mythic',
    title: 'Đồng nhất thức Euler',
    frontHook: 'e^(iπ) + 1 = 0',
    formula: 'e^(iπ) + 1 = 0',
    backDetail: 'Gói gọn 5 hằng số nền tảng của toán học (e, i, π, 1, 0) trong đúng một phương trình cân đối tuyệt mỹ.',
    source: 'Leonhard Euler (1748)',
  },
];

export const CODEX_CARD_FORMULA_MAP: ReadonlyMap<string, string> = new Map(
  CODEX_STARTER_CATALOG.map((card) => [card.id, card.formula])
);

/**
 * 2 bộ Synthesis Codex (4 mảnh/bộ) để trải nghiệm nghi thức kết tinh 2,2 s.
 */
export const SYNTHESIS_SETS: readonly SynthesisSet[] = [
  {
    id: 'synth_euler',
    title: 'Đồng Nhất Thức Euler',
    subtitle: 'Hợp nhất 5 hằng số nền tảng e, i, π, 1, 0',
    domain: 'history',
    shardUnlockCostAxiom: 40,
    shards: [
      { id: 'euler_nw', label: 'Mảnh I · Giải tích', formula: 'eˣ = ∑ xⁿ/n!', quadrant: 'nw', accent: '#8FC4A8' },
      { id: 'euler_ne', label: 'Mảnh II · Phức', formula: 'i² = −1', quadrant: 'ne', accent: '#D8BF8E' },
      { id: 'euler_sw', label: 'Mảnh III · Hình học', formula: 'C ÷ d = π', quadrant: 'sw', accent: '#9CC2DC' },
      { id: 'euler_se', label: 'Mảnh IV · Lượng giác', formula: 'e^(iθ) = cosθ + i·sinθ', quadrant: 'se', accent: '#E8BC7A' },
    ],
    resultCard: {
      id: 'history_08',
      domain: 'history',
      number: 8,
      rarity: 'mythic',
      title: 'Đồng nhất thức Euler',
      frontHook: 'e^(iπ) + 1 = 0',
      formula: 'e^(iπ) + 1 = 0',
      backDetail: 'Thay θ = π vào công thức Euler e^(iθ) = cosθ + i·sinθ được −1 + 0i, suy ra e^(iπ) + 1 = 0.',
      source: 'Synthesis Codex · Leonhard Euler (1748)',
    },
  },
  {
    id: 'synth_golden',
    title: 'Tỷ Lệ Vàng Fibonacci',
    subtitle: 'Xoắn ốc tăng trưởng tự nhiên & dãy đệ quy',
    domain: 'geometry',
    shardUnlockCostAxiom: 50,
    shards: [
      { id: 'golden_nw', label: 'Mảnh I · Đệ quy', formula: 'Fₙ = Fₙ₋₁ + Fₙ₋₂', quadrant: 'nw', accent: '#9CC2DC' },
      { id: 'golden_ne', label: 'Mảnh II · Giới hạn', formula: 'Fₙ₊₁ ÷ Fₙ → φ', quadrant: 'ne', accent: '#8FC4A8' },
      { id: 'golden_sw', label: 'Mảnh III · Phương trình', formula: 'φ² − φ − 1 = 0', quadrant: 'sw', accent: '#D8BF8E' },
      { id: 'golden_se', label: 'Mảnh IV · Góc vàng', formula: '360° ÷ φ² ≈ 137,5°', quadrant: 'se', accent: '#E8BC7A' },
    ],
    resultCard: {
      id: 'geometry_08',
      domain: 'geometry',
      number: 8,
      rarity: 'mythic',
      title: 'Tỷ lệ Vàng φ',
      frontHook: 'φ = (1 + √5) ÷ 2',
      formula: 'φ = (1 + √5) ÷ 2 ≈ 1,618034',
      backDetail: 'Tỉ số giữa hai số Fibonacci liên tiếp hội tụ về nghiệm dương của φ² = φ + 1, tạo nên góc vàng 137,5°.',
      source: 'Synthesis Codex · Fibonacci (1202)',
    },
  },
];

export function isSynthesisSetReady(set: SynthesisSet, ownedShards: readonly string[]): boolean {
  const shardSet = new Set(ownedShards);
  return set.shards.every((s) => shardSet.has(s.id));
}

export function getCurrentDayKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentWeekKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const diffWeeks = 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
  return `${target.getUTCFullYear()}-W${String(diffWeeks).padStart(2, '0')}`;
}

export function getMsUntilNextMondayUtc(nowMs = Date.now()): number {
  const d = new Date(nowMs);
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon
  const daysUntilMon = day === 0 ? 1 : 8 - day;
  const nextMon = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate() + daysUntilMon,
    0,
    0,
    0,
    0
  );
  return Math.max(0, nextMon - nowMs);
}

export function formatCountdownMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return days > 0 ? `${days}n ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}

export function createInitialCodexState(nowMs = Date.now()): CodexPersistedState {
  const dayKey = getCurrentDayKey(nowMs);
  const weekKey = getCurrentWeekKey(nowMs);
  const baseEconomy = createInitialEconomyState(
    {
      lux: CODEX_STARTER_LUX,
      axiom: CODEX_STARTER_AXIOM,
      ownedHistory: {
        arithmetic_01: true,
        algebra_01: true,
        geometry_01: true,
        history_01: true,
      },
      streak: {
        currentStreak: 1,
        longestStreak: 1,
        lastActiveDay: dayKey,
        freezes: 1,
        daysSinceFreeFreeze: 1,
        weeklyFreezePurchased: false,
        freezePurchaseWeekKey: null,
      },
    },
    { seed: 20261230, dayKey, weekKey }
  );

  const economy = rotateWeeklyShop(
    baseEconomy,
    weekKey,
    CODEX_STARTER_CATALOG,
    mulberry32(20261230 ^ weekKey.length)
  );

  // Tặng sẵn 4/4 mảnh bộ Euler để trải nghiệm nghi thức 2,2 s ngay,
  // và 3/4 mảnh bộ Tỷ Lệ Vàng để thấy tiến trình ghép mảnh.
  const starterShards = [
    'euler_nw',
    'euler_ne',
    'euler_sw',
    'euler_se',
    'golden_nw',
    'golden_ne',
    'golden_sw',
  ];

  return {
    schemaVersion: CODEX_SCHEMA_VERSION,
    economy,
    ownedShards: starterShards,
    synthesizedSetIds: [],
    musicEnabled: true,
    ecoMode: false,
  };
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadCodexState(storage?: StorageLike): CodexPersistedState {
  const store = storage ?? getBrowserStorage();
  if (!store) return createInitialCodexState();

  try {
    const raw = store.getItem(CODEX_STORAGE_KEY);
    if (!raw) {
      const fresh = createInitialCodexState();
      saveCodexState(fresh, store);
      return fresh;
    }

    const parsed = JSON.parse(raw) as Partial<CodexPersistedState>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.schemaVersion !== CODEX_SCHEMA_VERSION ||
      !parsed.economy ||
      typeof parsed.economy !== 'object'
    ) {
      return createInitialCodexState();
    }

    const fallback = createInitialCodexState();
    const weekKey = getCurrentWeekKey();
    const rawEco = parsed.economy;
    const lux =
      typeof rawEco.lux === 'number' && Number.isFinite(rawEco.lux) && rawEco.lux >= 0
        ? Math.floor(rawEco.lux)
        : fallback.economy.lux;
    const axiom =
      typeof rawEco.axiom === 'number' && Number.isFinite(rawEco.axiom) && rawEco.axiom >= 0
        ? Math.floor(rawEco.axiom)
        : fallback.economy.axiom;

    let economy: EconomyState = {
      ...fallback.economy,
      ...rawEco,
      lux,
      axiom,
      ownedHistory:
        rawEco.ownedHistory && typeof rawEco.ownedHistory === 'object'
          ? { ...rawEco.ownedHistory }
          : fallback.economy.ownedHistory,
      foilCards:
        rawEco.foilCards && typeof rawEco.foilCards === 'object'
          ? { ...rawEco.foilCards }
          : {},
      shop:
        rawEco.shop && Array.isArray(rawEco.shop.offers) && rawEco.shop.offers.length > 0
          ? rawEco.shop
          : fallback.economy.shop,
    };

    if (economy.shop.weekKey !== weekKey) {
      economy = rotateWeeklyShop(
        economy,
        weekKey,
        CODEX_STARTER_CATALOG,
        mulberry32(Date.now() >>> 0)
      );
    }

    return {
      schemaVersion: CODEX_SCHEMA_VERSION,
      economy,
      ownedShards: Array.isArray(parsed.ownedShards)
        ? parsed.ownedShards.filter((s): s is string => typeof s === 'string')
        : fallback.ownedShards,
      synthesizedSetIds: Array.isArray(parsed.synthesizedSetIds)
        ? parsed.synthesizedSetIds.filter((s): s is string => typeof s === 'string')
        : [],
      musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : true,
      ecoMode: typeof parsed.ecoMode === 'boolean' ? parsed.ecoMode : false,
    };
  } catch {
    return createInitialCodexState();
  }
}

export function saveCodexState(state: CodexPersistedState, storage?: StorageLike): boolean {
  const store = storage ?? getBrowserStorage();
  if (!store) return false;
  try {
    store.setItem(CODEX_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
