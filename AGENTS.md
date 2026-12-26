# MathReflex 40 — AGENTS.md

Ứng dụng web di động (mobile-first, dark mode) luyện phản xạ tính nhẩm, ước lượng so sánh và săn quy luật toán học theo thang độ khó 0–40 cho học sinh chuyên Toán trên Android.

## Lệnh kiểm tra bắt buộc
- Cài đặt: `npm install`
- Chạy unit test (Vitest): `npm test`
- Kiểm tra kiểu + build sản phẩm: `npm run build` (`base: './'` để deploy subpath / GitHub Pages)

Luôn chạy cả `npm test` và `npm run build` (xác nhận exit 0) trước khi commit/push.

## Stack tối giản
- React 19 + TypeScript (strict) + Vite + Tailwind v4 + Vitest.
- Không cài thêm thư viện ngoài stack khi chưa thật sự cần thiết.
- Tối ưu React: dùng `Map`/`Set` khi tra cứu (`GENERATOR_MAP`, `MODE_GUIDE_MAP`, `dismissedSet`), tách riêng `src/components/Timer.tsx` để đồng hồ đếm giây không re-render toàn màn chơi.

## Kiến trúc Plugin Engine (`src/engine/`)
Logic sinh câu hỏi, chấm điểm và lưu trữ được tách hoàn toàn khỏi UI:
- `types.ts`: chuẩn `MathQuestion`, `ModeGuide`, `QuestionGenerator`, `LEVEL_RANGES`, `DURATION_OPTIONS`.
- `rng.ts`: helper sinh số nguyên an toàn (`randInt`, `pick`, `shuffle`, `clampLevel`, `createSeededRng`).
- `modeGuides.ts`: dữ liệu "Cách rèn đúng" (`title`, `goal`, `doList`, `avoidList`, `quickTip`) cho từng mode.
- `generators/`: mỗi mode là 1 module thuần độc lập và đăng ký vào `GENERATOR_MAP` trong `generators/index.ts`.
  - Đợt 1 gồm: `arithmetic.ts`, `compare.ts`, `sequence.ts`, `operators.ts`.
  - Khi thêm mode mới (Đợt 2/3): tạo generator mới, đăng ký vào `GENERATOR_MAP`, bổ sung hướng dẫn vào `modeGuides.ts`, thêm unit test trước (TDD).
- `sessionEngine.ts`: kiểm tra đáp án, tính điểm, combo, thời gian phản xạ TB (`ms/câu`), tăng/giảm Rating động 0–40.
- `storage.ts`: lưu `localStorage` với `schemaVersion: 1`, bọc `try/catch`, giới hạn lịch sử 20 phiên, hỗ trợ `exportStateJson` / `importStateJson` tương thích ngược.

## Quy tắc giao diện & PWA bắt buộc
1. **Bàn phím số tự dựng trong app**: mọi câu hỏi `inputType: 'number'` BẮT BUỘC dùng `src/components/NumericKeypad.tsx` (nút `>= 48px`, `touch-action: manipulation`). KHÔNG dùng `<input>` native để tránh bàn phím hệ thống Android bật lên che đề.
2. **Không tạo `sw.js` ở Đợt 1**: Đợt 1 chỉ có `public/manifest.webmanifest` và `public/icon.svg` để tránh kẹt cache khi còn phát triển nhanh. Chỉ thêm Service Worker chuẩn (có version cache + chiến lược cập nhật rõ) từ Đợt 2.
3. **Hướng dẫn luyện đúng**: giữ luồng mở `?` ở cả Trang chủ lẫn Màn chơi (mở `?` trong lúc chơi phải tạm dừng đồng hồ và không cộng thời gian tạm dừng vào `responseMs`).
4. **Màu sắc & số học**: nền `#0B1120`, card `#131C31`, chữ `#E2E8F0`, nhấn xanh ngọc `#2DD4BF`, combo/cảnh báo `#FBBF24`, sai `#FB7185`; luôn dùng `tabular-nums` cho đồng hồ và biểu thức số.
5. **TDD cho engine**: mọi thay đổi ở `src/engine/` phải có unit test fail trước rồi mới viết code pass. Đảm bảo đáp án nguyên sạch, `compare` không trùng vế, `operators` có nghiệm duy nhất trong 4 lựa chọn (kể cả khi chia trung gian ra phân số).
