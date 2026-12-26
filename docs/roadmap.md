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

## Đợt 2 — Mở rộng chuyên sâu & Offline chuẩn (Hoàn thành)
- [x] Chế độ **Ước lượng trực quan bằng SVG** (`estimation.ts` + `EstimationVisual.tsx`: góc, thanh tỉ lệ/phần trăm, hình tròn chia phần, diện tích tương đối).
- [x] Chế độ **Đại số & HSG Warm-up** (`algebra.ts`: Vi-ét bậc 2 gọn, hằng đẳng thức ngược, chữ số tận cùng `aⁿ mod 10`, rút gọn phân số nhanh).
- [x] **Bảng Nháp Tay (Scratchpad Canvas)** (`ScratchpadDrawer.tsx` + `scratchpadState.ts`) bật/tắt gọn trong màn chơi, gợi ý tinh tế khi `level >= 30`, hỗ trợ Hoàn tác / Xóa hết / giữ hoặc xóa khi đổi câu.
- [x] **Thống kê nhanh tốc độ & độ chính xác** theo từng mode (`modeStats` tương thích ngược `schemaVersion: 1`, backfill từ `history` cũ) hiển thị trên Trang chủ & ngăn `Thống kê`.
- [x] **`sw.js` chuẩn (Service Worker)** có `CACHE_VERSION`, `updateViaCache: 'none'`, KHÔNG tự `skipWaiting()`, banner `"Có bản mới — Cập nhật"` flush save trước khi reload đúng 1 lần.

## Đợt 3 — Cá nhân hóa, Thẩm mỹ & Tự động triển khai (Hoàn thành)
- [x] **Adaptive Workout**: bài tập thích ứng ưu tiên ~60% câu hỏi cho tối đa 2 mode yếu/chậm nhất (40% xoay vòng mode khác; trộn đều 6 mode nếu chưa có dữ liệu) kèm `ADAPTIVE_GUIDE`.
- [x] **Endurance / Zen mode**: chế độ `Zen · ∞` không áp lực đếm ngược.
- [x] **Đại tu UI/UX & Game Feel 60fps**: nền `#080E1A` dot-grid + radial glow, glass cards, `ModeIcon.tsx` với bảng màu riêng 6 mode, Hero SVG progress ring + danh hiệu Rating 0–40, phím 3D `NumericKeypad`, `+điểm` bay lên, rung nhẹ khi sai, Web Audio API + rung (`src/utils/feedback.ts`) và bật/tắt âm thanh/rung tương thích ngược.
- [x] **Offline Cache v3 (`public/sw.js`)**: `CACHE_VERSION = 'mathreflex40-v3'`, warm & runtime-cache bundle JS/CSS có hash cho chế độ máy bay.
- [x] **GitHub Pages Actions**: workflow tự động chạy `npm test`, `npm run build` và deploy khi push lên nhánh `main`.

## Đợt 4 — MathReflex v4: ELO & Chế độ bấm Tức thì (Hoàn thành)
- [x] Đổi tên hiển thị gọn thành **MathReflex** (`HomeScreen`, `index.html`, `manifest.webmanifest`); giữ nguyên tên repo, `STORAGE_KEY` (`mathreflex40_state`) và `schemaVersion: 1`.
- [x] Hiển thị **ELO kiểu cờ vua + Tên Hạng** (`Khởi động` → `Tăng tốc` → `Sắc bén` → `Phản xạ HSG` → `Đại kiện tướng`), giữ nguyên trục độ khó 0–40 bên trong generators, backfill ELO an toàn cho save cũ (`1000 + Math.round(rating * 25)`), Hero Card có thanh tiến trình hướng tới mốc kế tiếp + nhãn vùng độ khó, SummaryScreen hiển thị biến động `+/− ELO`.
- [x] Chế độ bấm **Tức thì** (`inputMode: 'standard' | 'instant'`, mặc định `'standard'`): tự chốt ĐÚNG ngay khi khớp, tự chốt SAI + nháy đỏ/rung nhẹ ~420ms khi đủ độ dài `targetLen` rồi tự chuyển câu mới; chỉ áp dụng cho câu nhập số `inputType === 'number'`.
- [x] Nâng `CACHE_VERSION` trong `public/sw.js` lên `'mathreflex-v4'`.
