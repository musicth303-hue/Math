import type {
  GeneratorModeId,
  MiniGameModeId,
  ModeGuide,
  ModeId,
  SessionModeId,
  V6GameModeId,
  V7GameModeId,
} from './types';

export const MODE_IDS: readonly GeneratorModeId[] = [
  'arithmetic',
  'compare',
  'sequence',
  'operators',
  'estimation',
  'algebra',
  'fractions',
  'numtheory',
];

export const MINI_GAME_IDS: readonly MiniGameModeId[] = [
  'prime',
  'schulte',
  'flash',
];

export const ALL_MODE_IDS: readonly ModeId[] = [...MODE_IDS, ...MINI_GAME_IDS];

export const V6_GAME_IDS: readonly V6GameModeId[] = [
  'game24',
  'sumplete',
  'mathler',
  'balance',
];

export const HUB_MODE_IDS: readonly ModeId[] = [...ALL_MODE_IDS, ...V6_GAME_IDS];

export const V7_GAME_IDS: readonly V7GameModeId[] = [
  'angles',
  'nback',
  'raindrops',
  'calcudoku',
];

export const ALL_HUB_MODE_IDS: readonly ModeId[] = [...HUB_MODE_IDS, ...V7_GAME_IDS];

export const MODE_GUIDES: Record<ModeId, ModeGuide> = {
  arithmetic: {
    mode: 'arithmetic',
    title: 'Tính nhẩm tốc độ',
    shortDesc: 'Phản xạ cộng, trừ, nhân mẹo, bình phương, đồng dư',
    goal: 'Tăng phản xạ tính nhẩm chính xác và rèn thói quen tách số theo nhóm (vd: 19×6 = 20×6 − 6).',
    doList: [
      'Giữ nhịp đều tay, đọc nhẩm theo khối chục/trăm để giảm tải trí nhớ.',
      'Ưu tiên tách số tròn (×25, ×11, gần bội của 10) thay vì nhân từng chữ số.',
    ],
    avoidList: [
      'Vội bấm bừa làm gãy combo và mất độ chính xác.',
      'Cố ép tràn bộ nhớ ở mức 30–40: hãy dùng giấy nháp hoặc bảng Nháp hỗ trợ khi chuỗi phép tính quá dài.',
    ],
    quickTip: '19 × 6 = 20 × 6 − 6 = 114; a mod m chỉ cần tìm bội của m gần nhất dưới a.',
  },
  compare: {
    mode: 'compare',
    title: 'Giải bằng mắt – So sánh',
    shortDesc: 'Ước lượng & soi cấu trúc hai vế A / = / B',
    goal: 'CHỈ ƯỚC LƯỢNG & SOI CẤU TRÚC để quyết định nhanh trong 2–4 giây (biên độ, làm tròn, hiệu chung, tách nhân tử).',
    doList: [
      'Khoanh vùng độ lớn thô của A và B rồi chọn ngay A / = / B.',
      'Soi bất đẳng thức cấu trúc như (n−1)(n+1) = n² − 1 < n².',
    ],
    avoidList: [
      'KHÔNG tính ra giá trị chính xác hai vế — nếu ngồi nhân chia trọn vẹn là đang luyện sai mục tiêu.',
      'Đừng sa đà quy đồng phức tạp khi chỉ cần so với mốc 1/2 hoặc 2/3.',
    ],
    quickTip: '198 × 202 = 200² − 4 < 200². Thấy cấu trúc là bấm luôn!',
  },
  sequence: {
    mode: 'sequence',
    title: 'Săn quy luật dãy số',
    shortDesc: 'Hiệu bậc 1–2, tỉ số, xen kẽ, Fibonacci, lũy thừa',
    goal: 'Nhận diện nhanh hiệu bậc 1, hiệu bậc 2, tỉ số, dãy xen kẽ (chẵn/lẻ) hoặc quy luật kiểu Fibonacci.',
    doList: [
      'Nhìn nhanh chênh lệch giữa 2–3 số liên tiếp đầu tiên trước.',
      'Nếu hiệu không đều, kiểm tra hiệu của hiệu hoặc tách vị trí chẵn/lẻ.',
    ],
    avoidList: [
      'Đoán mò theo cảm giác mà không kiểm chứng tối thiểu 2 bước.',
      'Bỏ qua giải thích sau khi sai — luôn đọc dòng giải thích 1 dòng để nhớ mẫu.',
    ],
    quickTip: 'Dãy tăng nhanh bất thường: thử tỉ số ×k hoặc cộng dồn 2 số liền trước.',
  },
  operators: {
    mode: 'operators',
    title: 'Điền dấu phép toán',
    shortDesc: 'Chọn tổ hợp dấu (+, −, ×, ÷) khớp kết quả',
    goal: 'Ước lượng bậc độ lớn để loại nhanh tổ hợp dấu sai (số đích lớn ưu tiên ×, số đích nhỏ/gần 0 ưu tiên − hoặc ÷).',
    doList: [
      'Thử ngược từ kết quả đích về trước và chú ý thứ tự ưu tiên × ÷ trước + −.',
      'Loại ngay phương án chứa phép chia không hết hoặc lệch bậc độ lớn.',
    ],
    avoidList: [
      'Thay lần lượt từng bộ dấu một cách máy móc từ trái sang phải.',
      'Quên quy tắc nhân/chia làm trước cộng/trừ.',
    ],
    quickTip: 'Ước nhanh số lớn nhất tạo ra bởi ×: nếu vượt xa đích thì loại ngay.',
  },
  estimation: {
    mode: 'estimation',
    title: 'Ước lượng trực quan SVG',
    shortDesc: 'Nhìn góc, thanh %, hình tròn, diện tích theo mốc chuẩn',
    goal: 'Nhìn bằng mắt theo các mốc chuẩn (90°, 45°, 50%, 1/3, 1/4) để chọn nhanh đáp án gần đúng nhất trong 2–3 giây.',
    doList: [
      'So góc với góc vuông 90° hoặc góc bẹt 180° rồi chia đôi (45°, 135°).',
      'So phần tô màu với mốc 1/2 (50%), 1/4 (25%) hoặc 1/3 (33%) để khoanh vùng ngay.',
    ],
    avoidList: [
      'KHÔNG đo bằng thước hay ngồi tính chia lẻ chính xác trên màn hình.',
      'Đừng nhìn chằm chằm một cạnh — hãy liếc toàn bộ hình để cảm nhận tỉ lệ.',
    ],
    quickTip: 'Thấy góc hơi hẹp hơn nửa vuông thì quanh 35°–40°; nhỉnh hơn nửa thanh là 55%–65%.',
  },
  algebra: {
    mode: 'algebra',
    title: 'Đại số & HSG Warm-up',
    shortDesc: 'Vi-ét, hằng đẳng thức ngược, tận cùng aⁿ, rút gọn phân số',
    goal: 'Nhận dạng khuôn quen (Vi-ét, hằng đẳng thức, chu kỳ chữ số tận cùng, ước chung) trước khi bung công thức.',
    doList: [
      'Với x² − Sx + P = 0: đọc thẳng tổng S = x₁+x₂ và tích P = x₁x₂, không giải nghiệm rời.',
      'Với tận cùng aⁿ mod 10: chỉ giữ chữ số cuối của a và dùng chu kỳ 4 (hoặc 2 cho 4, 9).',
    ],
    avoidList: [
      'KHÔNG bung công thức Δ hay nhân lũy thừa lớn khi có thể dùng cấu trúc gọn.',
      'Đừng quên dấu âm ở hệ số b trong Vi-ét (tổng = −b/a).',
    ],
    quickTip: 'x₁² + x₂² = S² − 2P; tận cùng của aⁿ chỉ phụ thuộc vào n mod 4.',
  },
  fractions: {
    mode: 'fractions',
    title: 'Phân số, % & Mẹo nhẩm',
    shortDesc: 'Phân số gọn, tính nhanh %, ×11, ×99, bình phương tận cùng 5',
    goal: 'Tối ưu tốc độ tính phân số, phần trăm theo mốc chuẩn và áp dụng thành thạo các mẹo nhân nhanh kinh điển.',
    doList: [
      'Tách % thành các mốc dễ: 15% = 10% + 5%; 75% = 3/4; 25% = chia 4.',
      'Dùng mẹo nhân đôi–chia đôi (16×35 = 8×70), ×99 = ×100 − chính nó, (10k+5)² = k(k+1) ghép 25.',
    ],
    avoidList: [
      'KHÔNG đặt tính nhân dài cho các bài ×11, ×99 hay tận cùng 5.',
      'Đừng quên rút gọn phân số về tối giản hoặc kiểm tra bằng nhân chéo khi so sánh.',
    ],
    quickTip: '47 × 11: 4+7=11 (viết 1 nhớ 1) → 517; 75²: 7×8 = 56 ghép 25 → 5625.',
  },
  numtheory: {
    mode: 'numtheory',
    title: 'Số học & Hệ cơ số',
    shortDesc: 'Chia hết 3/4/7/8/9/11, ƯCLN/BCNN, Thập phân ↔ Nhị phân ↔ Hex',
    goal: 'Rèn nền tảng số học chuyên Toán & Tin học: nhận diện chia hết, tìm ƯCLN/BCNN và chuyển cơ số 2/10/16 trong vài giây.',
    doList: [
      'Nhớ nhanh trọng số nhị phân 64–32–16–8–4–2–1 và bảng Hex A=10..F=15.',
      'Với BCNN(a,b), luôn rút ƯCLN trước rồi nhân chéo để số nhỏ gọn.',
    ],
    avoidList: [
      'KHÔNG chia thử dài dòng khi có dấu hiệu tổng chữ số (3, 9), 2–3 số cuối (4, 8) hoặc xen kẽ (11).',
      'Đừng nhân a×b rồi mới chia ƯCLN — hãy chia trước để tránh tràn nhẩm.',
    ],
    quickTip: '2F₁₆ = 2×16 + 15 = 47; 10110₂ = 16 + 4 + 2 = 22.',
  },
  prime: {
    mode: 'prime',
    title: 'Chẻ Nguyên Tố',
    shortDesc: 'Phân tích nhanh hợp số ra các thừa số 2, 3, 5, 7, 11, 13',
    goal: 'Tăng phản xạ nhận diện tính chia hết và phân rã hợp số xuống 1 nhanh nhất bằng các nút nguyên tố 2, 3, 5, 7, 11, 13.',
    doList: [
      'Quét theo thứ tự dễ trước: số chẵn bấm 2, tận cùng 0/5 bấm 5, tổng chữ số chia hết 3 bấm 3.',
      'Khi đã gọt sạch 2, 3, 5 thì mới kiểm tra 7, 11, 13 để giữ nhịp combo.',
    ],
    avoidList: [
      'Đừng bấm thử bừa liên tục làm đứt combo và tụt độ chính xác.',
      'Đừng cố tìm thừa số lớn trước khi loại bỏ hết thừa số nhỏ 2, 3, 5.',
    ],
    quickTip: 'Tận cùng 0 → chẻ ngay 2 và 5; hiệu chữ số chẵn/lẻ bằng 0 hoặc ±11 → chẻ 11.',
  },
  schulte: {
    mode: 'schulte',
    title: 'Bảng Schulte',
    shortDesc: 'Mở rộng tầm nhìn ngoại vi bằng lưới 3×3 / 4×4 / 5×5',
    goal: 'Chạm tăng dần từ 1 → N càng nhanh càng tốt để luyện tầm nhìn ngoại vi, tốc độ quét mắt và sự tập trung.',
    doList: [
      'Giữ ánh nhìn gần tâm bảng và dùng tầm nhìn ngoại vi bắt số kế tiếp.',
      'Giữ nhịp đều tay thay vì vội vàng chạm nhầm gây mất thời gian.',
    ],
    avoidList: [
      'Đừng dí sát mắt dò từng hàng một cách máy móc.',
      'Đừng vội chọn lưới 5×5 trước khi quét mượt 3×3 và 4×4.',
    ],
    quickTip: 'Bắt đầu với điểm nhìn ngay ô giữa bảng — não sẽ tự bắt sáng con số kế tiếp ở vùng rìa.',
  },
  flash: {
    mode: 'flash',
    title: 'Flash Anzan',
    shortDesc: 'Cộng dồn chuỗi số nháy tốc độ cao kiểu Soroban',
    goal: 'Ghi nhớ và cộng dồn từng số vừa nháy rồi nhập chính xác tổng cuối cùng (hỗ trợ cả bấm Thường & Tức thì).',
    doList: [
      'Cộng dồn ngay khi mỗi số xuất hiện thay vì cố nhớ cả dãy rồi mới cộng.',
      'Tập trung vào nhịp trống giữa 2 số liên tiếp (nhất là khi 2 số giống hệt nhau).',
    ],
    avoidList: [
      'Đừng đọc nhẩm cả câu dài — chỉ giữ duy nhất MỘT biến tổng trong đầu.',
      'Đừng liếc sang đồng hồ khi chuỗi số đang nháy.',
    ],
    quickTip: 'Chỉ lưu 1 con số running sum: số mới hiện ra là cộng gộp và quên ngay số cũ.',
  },
  game24: {
    mode: 'game24',
    title: 'Game 24',
    shortDesc: 'Tạo số 24 từ đúng 4 số bằng + − × ÷ và ngoặc',
    goal: 'Kết hợp đủ 4 thẻ số (mỗi số đúng 1 lần) với các phép tính + − × ÷ và ngoặc để thu được kết quả bằng đúng 24.',
    doList: [
      'Nhắm tới các cặp nhân quen thuộc của 24: 3×8, 4×6, 2×12 hoặc cộng/trừ quanh 24.',
      'Ở mức khó, mạnh dạn tạo phân số trung gian như 8/(3 − 8/3) hoặc 5×(5 − 1/5).',
    ],
    avoidList: [
      'Đừng ghép 2 thẻ thành số có 2 chữ số (vd: ghép 2 và 4 thành 24).',
      'Đừng bấm Gợi ý quá sớm trước khi thử đủ 3 cách ghép cặp.',
    ],
    quickTip: 'Giữ 1 số lớn (6 hoặc 8) làm nhân tử ngoài, dùng 3 số còn lại tạo 4 hoặc 3!',
  },
  sumplete: {
    mode: 'sumplete',
    title: 'Sumplete',
    shortDesc: 'Gạch số dư trên lưới 3×3 / 4×4 / 5×5 để khớp tổng hàng & cột',
    goal: 'Chạm gạch bỏ các số thừa sao cho tổng những số còn lại trên MỌI hàng và MỌI cột khớp đúng số đích ở viền.',
    doList: [
      'Tìm hàng/cột dễ trước: đích bằng tổng cả hàng (giữ hết) hoặc nhỏ (gạch ngay số lớn hơn đích).',
      'Đánh dấu Giữ (xanh ngọc) cho số chắc chắn cần dùng để thu hẹp nhanh các ô còn lại.',
    ],
    avoidList: [
      'Đừng đoán mò ngẫu nhiên — mỗi lượt gạch/giữ ở hàng sẽ tạo manh mối cho cột giao nhau.',
      'Đừng bỏ qua tính chênh lệch: (tổng hiện tại − đích) chính là tổng các số cần gạch!',
    ],
    quickTip: 'Tính nhanh số "dư" = (tổng hàng − đích hàng): chỉ cần tìm 1–2 số có tổng đúng bằng phần dư.',
  },
  mathler: {
    mode: 'mathler',
    title: 'Mathler',
    shortDesc: 'Wordle Toán: đoán biểu thức ẩn khớp kết quả mục tiêu trong 6 lượt',
    goal: 'Tìm ra đúng biểu thức ẩn có độ dài cố định (5 hoặc 6 ký tự) sao cho giá trị bằng số đích trong tối đa 6 lượt đoán.',
    doList: [
      'Mọi lượt đoán phải là biểu thức hợp lệ bằng ĐÚNG số đích (vd: đích 47 có thể thử 12+35).',
      'Dùng màu xanh lá (đúng chỗ), vàng (có mặt sai chỗ), xám (không có) để khoanh vùng cả chữ số lẫn phép toán.',
    ],
    avoidList: [
      'Đừng quên thứ tự ưu tiên × ÷ trước + − khi nhẩm kiểm tra biểu thức.',
      'Đừng dùng lại ký tự đã bị tô xám hoàn toàn ở lượt sau.',
    ],
    quickTip: 'Lượt 1 nên chọn biểu thức có nhiều chữ số khác nhau và thử ngay phép + hoặc ×.',
  },
  balance: {
    mode: 'balance',
    title: 'Cân thăng bằng',
    shortDesc: 'Suy luận giá trị ● và ▲ từ cân 2 đĩa SVG',
    goal: 'Quan sát trực quan các vật trên cân 2 đĩa để tìm nhanh giá trị nguyên dương của hình tròn ● hoặc tam giác ▲.',
    doList: [
      'Với 1 cân: bớt cùng một nhóm vật hoặc quả cân ở hai đĩa để cô lập ●.',
      'Với 2 cân: thay thế quan hệ (vd: ● = ▲ + 3) hoặc trừ hai cân cho nhau để khử nhanh 1 ẩn.',
    ],
    avoidList: [
      'Đừng nhầm giữa số lượng hình (2●) và trọng lượng ghi trên quả cân.',
      'Đừng quên đọc kỹ câu hỏi đang hỏi ● hay ▲ ở bài 2 cân!',
    ],
    quickTip: 'Nhìn hai đĩa giống nhau ở điểm nào thì gạch bỏ phần trùng đó trước khi chia.',
  },
  angles: {
    mode: 'angles',
    title: 'Săn góc SVG',
    shortDesc: 'Tìm góc thiếu ?° qua hình kề bù, tam giác, song song, đường tròn',
    goal: 'Nhận diện nhanh định lý hình học từ hình vẽ SVG trực quan để tính chính xác góc còn thiếu ?°.',
    doList: [
      'Ghi nhớ mốc vàng: kề bù = 180°, tam giác = 180°, tứ giác = 360°, trong cùng phía = 180°.',
      'Với đường tròn: góc nội tiếp luôn bằng đúng một nửa góc ở tâm cùng chắn một cung.',
    ],
    avoidList: [
      'Đừng ước lượng bằng mắt tỉ lệ hình vẽ thay vì áp dụng đúng định lý góc.',
      'Đừng nhầm giữa góc sole trong/đồng vị (bằng nhau) và góc trong cùng phía (bù nhau 180°).',
    ],
    quickTip: 'a ∥ b: nhìn vị trí góc nhọn–nhọn bằng nhau, tù–nhọn cộng lại luôn ra 180°.',
  },
  nback: {
    mode: 'nback',
    title: 'N-Back Toán',
    shortDesc: 'So khớp kết quả biểu thức hiện tại với bước cách đây N lượt',
    goal: 'Rèn trí nhớ làm việc (working memory) bằng cách tính nhanh và nhớ trượt N kết quả gần nhất rồi chọn GIỐNG / KHÁC.',
    doList: [
      'Chỉ giữ đúng hàng đợi N con số mới nhất trong đầu (vd: 2-Back nhớ [trước 2, trước 1]).',
      'Khi có số mới, so ngay với số đầu hàng rồi đẩy số cũ ra ngoài theo nhịp.',
    ],
    avoidList: [
      'Đừng cố nhớ nguyên biểu thức chữ (vd "6 + 5") — chỉ lưu duy nhất giá trị số (11).',
      'Đừng hoảng khi mất 1 nhịp: lấy lại hàng đợi từ N số kế tiếp để giữ bình tĩnh.',
    ],
    quickTip: 'Nhắc thầm chuỗi N số sau mỗi phép tính như một cửa sổ trượt gọn nhẹ.',
  },
  raindrops: {
    mode: 'raindrops',
    title: 'Mưa số',
    shortDesc: 'Giải nhanh giọt phép tính đang rơi trước khi chạm đáy',
    goal: 'Tăng tốc độ phản xạ dưới áp lực thời gian: quét giọt thấp nhất sắp chạm đáy và bấm đúng đáp án để làm vỡ giọt.',
    doList: [
      'Ưu tiên giải giọt ở thấp nhất trước để bảo toàn cả 3 tim.',
      'Bật chế độ Tức thì nếu muốn tự động chốt vỡ giọt ngay khi gõ đủ chữ số.',
    ],
    avoidList: [
      'Đừng đuổi theo giọt mới vừa xuất hiện ở đỉnh màn hình trong khi giọt dưới sắp rơi.',
      'Đừng bấm vội sai liên tiếp ở chế độ Thường làm tốn nhịp xóa.',
    ],
    quickTip: 'Mắt khóa vào nửa dưới khung rơi, ưu tiên phép tính ngắn để giữ combo cao.',
  },
  calcudoku: {
    mode: 'calcudoku',
    title: 'Calcudoku / KenKen',
    shortDesc: 'Lưới Latin 3×3 / 4×4 kết hợp các lồng phép toán + − × ÷',
    goal: 'Điền số 1..N sao cho không trùng hàng/cột và mọi lồng đều khớp đúng kết quả phép toán ghi ở góc.',
    doList: [
      'Bắt đầu từ lồng 1 ô (cho sẵn đáp án) và các lồng 2 ô có phép ÷ hoặc × ít cách phân tích.',
      'Dùng quy tắc không trùng hàng/cột để loại nhanh các cặp số khả thi.',
    ],
    avoidList: [
      'Đừng quên rằng trong lồng − và ÷, thứ tự hai số KHÔNG cố định (vd: 1− có thể là 4−3 hoặc 3−4).',
      'Đừng điền bừa khi thấy cảnh báo đỏ trùng hàng/cột.',
    ],
    quickTip: 'Trên lưới 4×4, tổng mỗi hàng luôn là 1+2+3+4 = 10 — cực mạnh để suy ô cuối!',
  },
};

export const MODE_GUIDE_MAP: ReadonlyMap<ModeId, ModeGuide> = new Map(
  ALL_HUB_MODE_IDS.map((mode) => [mode, MODE_GUIDES[mode]])
);

export const ADAPTIVE_GUIDE: ModeGuide = {
  mode: 'adaptive',
  title: 'Luyện Thích Ứng',
  shortDesc: 'Tự ghép bài ưu tiên 2 dạng toán bạn đang yếu hoặc chậm nhất',
  goal: 'Dồn ~60% câu hỏi vào tối đa 2 mode generator có độ chính xác thấp nhất hoặc tốc độ chậm hơn mục tiêu, 40% còn lại xoay vòng các mode khác để giữ phản xạ cân bằng.',
  doList: [
    'Đổi nhanh nhịp tư duy theo nhãn dạng toán hiển thị ở đầu mỗi câu.',
    'Ưu tiên chính xác trước ở 2 mode yếu, sau đó mới đẩy tốc độ.',
  ],
  avoidList: [
    'Bỏ cuộc khi gặp liên tiếp câu thuộc dạng bạn còn ngại.',
    'Dùng cùng một cách tính cho mọi mode — nhớ quy tắc ước lượng của So sánh và Ước lượng SVG.',
  ],
  quickTip: 'Tự xoay vòng cả 8 bộ sinh câu hỏi (kể cả Phân số & Số học/Cơ số). Sau vài phiên sẽ bám sát điểm yếu của riêng bạn.',
};

export function getSessionGuide(mode: SessionModeId): ModeGuide {
  if (mode === 'adaptive') return ADAPTIVE_GUIDE;
  return MODE_GUIDE_MAP.get(mode)!;
}
