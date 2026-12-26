# MathReflex 40 — Lộ trình phát triển

## Đợt 1 — Lõi phản xạ & Plugin Engine (Hoàn thành)
- [x] Khởi tạo React + TypeScript + Vite (`base: './'`) + Tailwind v4 + Vitest (không cài thư viện thừa).
- [x] Kiến trúc Plugin Engine tách khỏi UI trong `src/engine/` (`types.ts`, `rng.ts`, `modeGuides.ts`, `generators/`, `sessionEngine.ts`, `storage.ts`).
- [x] 4 generator thuần độc lập:
  - [x] `arithmetic`: mức 0–10 cộng/trừ/nhân gọn; 11–25 nhân mẹo, chia hết, bình phương/căn; 26–40 chuỗi 2–3 phép tính, đồng dư (`a mod m`), hiệu hai bình phương.
  - [x] `compare`: so sánh ước lượng/cấu trúc `A / = / B`, không bao giờ sinh hai vế giống hệt nhau.
  - [x] `sequence`: cấp số cộng/nhân, hiệu bậc 2, xen kẽ, kiểu Fibonacci, lũy thừa kèm giải thích 1 dòng.
  - [x] `operators`: điền dấu `+, −, ×, ÷` khớp kết quả đích với nghiệm duy nhất trong 4 lựa chọn.
- [x] Quy tắc hướng dẫn luyện đúng (`modeGuides.ts`), thẻ intro lần đầu + tùy chọn không hiện lại (`dismissedGuides`) + nút `?` tạm dừng đồng hồ.
- [x] `sessionEngine.ts`: điểm, combo, thời gian TB (`ms/câu`), tăng/giảm Rating động 0–40 theo độ chính xác & tốc độ.
- [x] `storage.ts`: `localStorage` (`schemaVersion: 1`, `try/catch`), kỷ lục từng mode, lịch sử 20 phiên, export/import JSON tương thích ngược.
- [x] Giao diện mobile-first dark mode gọn sạch (`#0B1120`, `#131C31`, `#2DD4BF`, `#FBBF24`, `#FB7185`, `tabular-nums`) gồm 3 màn hình: Trang chủ, Màn chơi (`Timer` tách riêng + `NumericKeypad` trong app >= 48px), Tổng kết.
- [x] PWA Đợt 1: `public/manifest.webmanifest` + `public/icon.svg` (chưa tạo `sw.js`).
- [x] Unit test TDD cho generators, `sessionEngine`, `modeGuides`, `storage` và tài liệu `AGENTS.md`.

## Đợt 2 — Mở rộng chuyên sâu & Offline chuẩn
- [ ] Chế độ **Ước lượng trực quan bằng SVG** (góc, tỉ lệ thanh/hình tròn, tọa độ nhanh trên trục số).
- [ ] Chế độ **Đại số / Vi-ét / Đồng dư nâng cao** (tổng-tích nghiệm, chia dư lũy thừa nhỏ, rút gọn biểu thức).
- [ ] **Bảng Nháp Tay (Scratchpad Canvas)** bật/tắt gọn trong màn chơi cho mức 30–40.
- [ ] **Heatmap tốc độ & thống kê lỗi** theo từng dạng câu/vùng độ khó từ lịch sử phiên.
- [ ] **`sw.js` chuẩn (Service Worker)** có cache versioning và nút cập nhật phiên bản mới an toàn, không kẹt cache.

## Đợt 3 — Cá nhân hóa & Tự động triển khai
- [ ] **Adaptive Workout**: bài tập hỗn hợp 5–10 phút tự động xen kẽ điểm yếu theo Rating từng mode.
- [ ] **Endurance / Zen mode**: luyện bền hoặc không áp lực điểm số/combo.
- [x] **GitHub Pages Actions**: workflow tự động chạy `npm test`, `npm run build` và deploy khi push lên nhánh `main`.
