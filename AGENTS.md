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
  - Đợt 2 gồm: `estimation.ts` (ước lượng trực quan SVG) và `algebra.ts` (Vi-ét, hằng đẳng thức ngược, tận cùng `a^n mod 10`, rút gọn phân số).
  - Đợt 5 gồm: 2 generator mới `fractions.ts` (phân số, %, mẹo ×11/×99/tận cùng 5/nhân đôi–chia đôi) và `numtheory.ts` (chia hết 3/4/7/8/9/11, ƯCLN/BCNN, Thập phân ↔ Nhị phân ↔ Hex), cùng 3 engine mini-game thuần `primeEngine.ts` (Chẻ Nguyên Tố), `schulteEngine.ts` (Bảng Schulte 3×3/4×4/5×5) và `flashEngine.ts` (Flash Anzan).
  - Đợt 6 gồm: 4 engine mini-game suy luận thuần `game24Engine.ts` (parser số học recursive-descent an toàn `safeEvaluateExpression`, không dùng `eval`/`new Function`, kho 34 bộ 4 số kèm nghiệm mẫu), `sumpleteEngine.ts` (lưới 3×3/4×4/5×5 đảm bảo có nghiệm), `mathlerEngine.ts` (Wordle Toán tái sử dụng `safeEvaluateExpression`, chuẩn 2-pass ký tự lặp), `balanceEngine.ts` (cân 2 đĩa SVG 1 ẩn/hệ 2 cân nghiệm nguyên dương duy nhất).
  - Đợt 7 gồm: 4 engine mini-game thuần `anglesEngine.ts` (Săn góc SVG: kề bù, tam giác, 2 đường thẳng song song + cát tuyến, tứ giác, đa giác đều, góc nội tiếp & góc ở tâm), `nbackEngine.ts` (N-Back Toán `1/2/3-Back`, kiểm soát tỉ lệ trùng ~35%), `raindropsEngine.ts` (Mưa số 60fps bằng CSS `transform: translate3d(...)` + `requestAnimationFrame`, 3 tim, hỗ trợ `Thường`/`Tức thì`), `calcudokuEngine.ts` (Calcudoku/KenKen `3×3`/`4×4` từ hình vuông Latin ngẫu nhiên + lồng liên thông 1–3 ô).
  - `MODE_IDS` gồm 8 generator tương thích `PlayScreen` & `Adaptive`; `MINI_GAME_IDS` giữ nguyên `prime`, `schulte`, `flash` (bảo toàn test v5); `ALL_MODE_IDS` gồm 11 mode; `V6_GAME_IDS` gồm `game24`, `sumplete`, `mathler`, `balance`; `HUB_MODE_IDS` giữ nguyên 15 mode (bảo toàn test v6); `V7_GAME_IDS` gồm `angles`, `nback`, `raindrops`, `calcudoku`; `ALL_HUB_MODE_IDS` gồm cả 19 mode.
  - Khi thêm mode mới: tạo generator/helper mới, đăng ký vào `GENERATOR_MAP` (nếu là generator), bổ sung hướng dẫn vào `modeGuides.ts`, thêm unit test trước (TDD).
- `sessionEngine.ts`: kiểm tra đáp án, tính điểm, combo, thời gian phản xạ TB (`ms/câu`), tăng/giảm Rating động 0–40, danh hiệu cấp bậc (`getRatingTier`), quy đổi/tính điểm ELO không kịch trần (`ratingToElo`, `getEloRankInfo`, `calculateEloDelta`, `applyEloDelta`), chấm chế độ bấm tức thì (`evaluateInstantInput`), chọn câu thích ứng (`pickWeakestModes`, `selectAdaptiveMode`: 60% vào 2 mode generator yếu/chậm nhất, 40% xoay vòng).
- `storage.ts`: lưu `localStorage` với khóa giữ nguyên `mathreflex40_state` và `schemaVersion: 1`, bọc `try/catch`, giới hạn lịch sử 20 phiên, tích lũy `modeStats` (tương thích ngược bằng backfill từ `history`), tùy chọn `elo` (tự backfill từ trung bình các mode có sẵn trong save cũ), `schulteBestTimes`, `sumpleteBestTimes` (kỷ lục giây cho 3×3/4×4/5×5) và `calcudokuBestTimes` (kỷ lục giây cho 3×3/4×4), `inputMode: 'standard' | 'instant'` (mặc định `'standard'`), `soundEnabled`/`hapticsEnabled` mặc định `true`, hỗ trợ `adaptiveBestScore` và `exportStateJson` / `importStateJson`.
- `src/utils/feedback.ts`: phản hồi âm thanh Web Audio API thuần + `navigator.vibrate` (không dùng file MP3, bọc `try/catch` an toàn).

## Quy tắc giao diện & PWA bắt buộc
1. **Bàn phím số tự dựng trong app & Tách `React.lazy`**: mọi câu hỏi `inputType: 'number'` (kể cả `FlashPlayScreen`, `BalancePlayScreen`, `AnglesPlayScreen` và `RaindropsPlayScreen`) BẮT BUỘC dùng `src/components/NumericKeypad.tsx` (kiểu phím nổi 3D, nút `>= 52px`, `touch-action: manipulation`, OK theo màu accent mode; ở chế độ `instant` khóa/ẩn `Xóa` và `OK` để tự chốt khi đủ chữ số). `Game24PlayScreen`, `MathlerPlayScreen`, `CalcudokuPlayScreen` dùng bàn phím chạm/thẻ tự dựng riêng. KHÔNG dùng `<input>` native để tránh bàn phím hệ thống Android bật lên che đề. Trong `App.tsx`, 11 màn mini-game (Prime, Schulte, Flash, Game24, Sumplete, Mathler, Balance, Angles, NBack, Raindrops, Calcudoku) được tách bằng `React.lazy()` + `<Suspense>` để `HomeScreen` và `PlayScreen` tải ngay tức thì trên Android.
2. **Cuộn dọc mượt trên Android**: dùng `overflow-x: clip` (không lồng nhiều scroll container `overflow-y: auto`), bỏ `overscroll-behavior-y: contain` và `background-attachment: fixed` (chuyển nền glow + dot-grid sang `body::before`), giữ `pb-24` ở `HomeScreen`, `SummaryScreen` và các mini-game; `touch-none` CHỈ nằm trên `<canvas>` của `ScratchpadDrawer`.
3. **Service Worker offline chuẩn (`public/sw.js` + `src/swUpdate.ts`)**:
   - Đăng ký `./sw.js` với `scope: './'` và `updateViaCache: 'none'`.
   - `CACHE_VERSION = 'mathreflex-v7.2'`: precache `./`, `./index.html`, `./manifest.webmanifest`, `./icon.svg?v=5` (icon chữ M/tia phản xạ tối giản, không còn số "40"), tự warm bundle hashed `assets/*.{js,css}` khi install và runtime-cache toàn bộ chunk `.js`/`.css` sinh ra bởi `React.lazy()` để chạy offline trọn vẹn trên GitHub Pages subpath.
   - KHÔNG tự gọi `self.skipWaiting()` trong `install` để tránh cướp phiên đang chơi.
   - Lắng nghe `updatefound` và `registration.waiting`, hiển thị banner `"Có bản mới — Cập nhật"`. Khi bấm cập nhật: flush `saveState` -> gửi `{ type: 'SKIP_WAITING' }` -> reload đúng 1 lần khi `controllerchange` (có cờ `refreshing`).
4. **Bảng Nháp Tay (`ScratchpadDrawer.tsx`)**: tách state vẽ nét riêng (`scratchpadState.ts`), dùng Pointer Events (`touch-none`), hỗ trợ Hoàn tác / Xóa hết / công tắc giữ hoặc tự xóa khi đổi câu, gợi ý tinh tế nút `Nháp` khi `question.level >= 30`. KHÔNG để thao tác vẽ re-render `Timer` hoặc đề.
5. **Hướng dẫn luyện đúng & Spotlight Tour**: giữ luồng mở `?` ở cả Trang chủ lẫn Màn chơi (kể cả chế độ Adaptive và 11 mini-game; mở `?` trong lúc chơi phải tạm dừng đồng hồ và không cộng thời gian tạm dừng vào `responseMs`). Onboarding lần đầu (`onboardingSeen`) và nút `?` trên header `HomeScreen` mở `SpotlightTour.tsx` (bọc qua `OnboardingModal.tsx`) dùng dữ liệu/hàm thuần `src/engine/tour.ts` (`TOUR_STEPS` 6 mốc `data-tour`, `computeTooltipPlacement` ép lề ngang `>= 12px`).
6. **Hub Tab & Hệ màu 60fps (`src/index.css` + `src/components/ModeIcon.tsx` + `src/components/HomeScreen.tsx`)**:
   - Trang chủ dùng thanh Tab ngang 1 dòng (`no-scrollbar`): `Tất cả` · `Phản xạ` (`arithmetic`, `fractions`, `raindrops`) · `Giải mắt` (`compare`, `estimation`, `balance`, `angles`) · `Logic` (`sequence`, `operators`, `game24`, `sumplete`, `mathler`, `calcudoku`) · `HSG & Tin` · `Trí nhớ` (`schulte`, `flash`, `nback`).
   - Nền gốc `#080E1A` + radial glow mờ 2 góc + dot-grid CSS trên `body::before`; thẻ kính mờ `.mr-glass`.
   - Chỉ animate `transform` và `opacity` (không dùng `shadowBlur` nặng trên mobile).
   - Màu accent riêng cho 19 mode + Adaptive: `arithmetic` `#22D3EE`, `compare` `#FBBF24`, `sequence` `#A78BFA`, `operators` `#34D399`, `estimation` `#FB7185`, `algebra` `#60A5FA`, `fractions` `#F472B6`, `numtheory` `#818CF8`, `prime` `#FB923C`, `schulte` `#4ADE80`, `flash` `#38BDF8`, `game24` `#F472B6`, `sumplete` `#14B8A6`, `mathler` `#F97316`, `balance` `#38BDF8`, `angles` `#0EA5E9`, `nback` `#C084FC`, `raindrops` `#EF4444`, `calcudoku` `#10B981`, `adaptive` `#2DD4BF`; luôn dùng `tabular-nums` cho đồng hồ và biểu thức số.
7. **TDD cho engine**: mọi thay đổi ở `src/engine/` phải có unit test fail trước rồi mới viết code pass. Đảm bảo đáp án nguyên sạch, `compare` không trùng vế, `operators` có nghiệm duy nhất trong 4 lựa chọn (kể cả khi chia trung gian ra phân số), `estimation` trả `visual` thuần dữ liệu (render SVG an toàn trong React), `primeEngine` chỉ dùng thừa số `{2,3,5,7,11,13}`, `schulteEngine` đủ hoán vị `1..size²`, `flashEngine` tổng chính xác kèm khoảng trống `gapMs`, `game24Engine` không dùng `eval`/`new Function` và mọi bộ số đều có nghiệm hợp lệ, `sumpleteEngine` sinh từ tập `keep` đảm bảo có nghiệm, `mathlerEngine` xử lý chuẩn ký tự lặp, `balanceEngine` nghiệm nguyên dương duy nhất, `anglesEngine` nghiệm nguyên dương đúng định lý, `nbackEngine` tỉ lệ trùng ~35%, `raindropsEngine` tăng tốc theo điểm và pop giọt thấp nhất, `calcudokuEngine` lưới Latin + lồng liên thông 1–3 ô khớp `solution`.
