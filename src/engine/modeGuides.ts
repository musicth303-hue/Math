import type { ModeGuide, ModeId } from './types';

export const MODE_IDS: readonly ModeId[] = [
  'arithmetic',
  'compare',
  'sequence',
  'operators',
  'estimation',
  'algebra',
];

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
};

export const MODE_GUIDE_MAP: ReadonlyMap<ModeId, ModeGuide> = new Map(
  MODE_IDS.map((mode) => [mode, MODE_GUIDES[mode]])
);

export const ADAPTIVE_GUIDE: ModeGuide = {
  mode: 'adaptive',
  title: 'Luyện Thích Ứng',
  shortDesc: 'Tự ghép bài ưu tiên 2 dạng toán bạn đang yếu hoặc chậm nhất',
  goal: 'Dồn ~60% câu hỏi vào tối đa 2 mode có độ chính xác thấp nhất hoặc tốc độ chậm hơn mục tiêu, 40% còn lại xoay vòng các mode khác để giữ phản xạ cân bằng.',
  doList: [
    'Đổi nhanh nhịp tư duy theo nhãn dạng toán hiển thị ở đầu mỗi câu.',
    'Ưu tiên chính xác trước ở 2 mode yếu, sau đó mới đẩy tốc độ.',
  ],
  avoidList: [
    'Bỏ cuộc khi gặp liên tiếp câu thuộc dạng bạn còn ngại.',
    'Dùng cùng một cách tính cho mọi mode — nhớ quy tắc ước lượng của So sánh và Ước lượng SVG.',
  ],
  quickTip: 'Chưa có lịch sử sẽ tự trộn đều cả 6 mode. Sau vài phiên, bài tập sẽ bám sát điểm yếu của riêng bạn.',
};

export function getSessionGuide(mode: ModeId | 'adaptive'): ModeGuide {
  if (mode === 'adaptive') return ADAPTIVE_GUIDE;
  return MODE_GUIDE_MAP.get(mode)!;
}
