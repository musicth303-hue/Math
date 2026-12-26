import type { ModeGuide, ModeId } from './types';

export const MODE_IDS: readonly ModeId[] = [
  'arithmetic',
  'compare',
  'sequence',
  'operators',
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
      'Cố ép tràn bộ nhớ ở mức 30–40: hãy dùng giấy nháp hỗ trợ khi chuỗi phép tính quá dài.',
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
};

export const MODE_GUIDE_MAP: ReadonlyMap<ModeId, ModeGuide> = new Map(
  MODE_IDS.map((mode) => [mode, MODE_GUIDES[mode]])
);
