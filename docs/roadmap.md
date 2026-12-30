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

## Đợt 5 — MathReflex v5: Vá cuộn Android, Icon mới, Hub Tab & 5 Mode mới (Hoàn thành)
- [x] Vá dứt điểm lỗi khóa cuộn dọc trên Android (`overflow-x: clip`, bỏ `overscroll-behavior-y: contain` và `background-attachment: fixed`, tách nền glow/dot-grid sang `body::before`, thêm `pb-24` thoáng ở HomeScreen/SummaryScreen/mini-games).
- [x] Thiết kế lại `public/icon.svg` tối giản chữ M/tia phản xạ trên nền `#080E1A` gradient cyan–teal (bỏ hẳn số "40"), gắn `?v=5` trong `manifest.webmanifest`, `index.html` và `sw.js`.
- [x] Tổ chức lại `HomeScreen` thành Hub có thanh Tab ngang (`Tất cả` · `Phản xạ` · `Giải mắt` · `Logic` · `HSG & Tin` · `Trí nhớ`), giữ Hero ELO + Adaptive (tự xoay vòng 8 generator tương thích).
- [x] Bổ sung 2 generator plugin mới: `fractions` (phân số, %, mẹo ×11/×99/tận cùng 5/nhân đôi–chia đôi) và `numtheory` (chia hết 3/4/7/8/9/11, ƯCLN/BCNN, Thập phân ↔ Nhị phân ↔ Hex).
- [x] Bổ sung 3 mini-game tương tác: `prime` (Chẻ Nguyên Tố), `schulte` (Bảng Schulte 3×3/4×4/5×5 kèm lưu kỷ lục giây), `flash` (Flash Anzan dùng lại `NumericKeypad` Thường/Tức thì).
- [x] Nâng `CACHE_VERSION` trong `public/sw.js` lên `'mathreflex-v5'` và bổ sung unit test TDD (`v5.test.ts`).

## Đợt 6 — MathReflex v6: Mini-game Suy luận nâng cao (Hoàn thành)
- [x] Mathler / Wordle Toán (`mathlerEngine.ts` + `MathlerPlayScreen.tsx`: đoán biểu thức cố định 5/6 ký tự khớp số đích trong 6 lượt, chuẩn 2-pass ký tự lặp, tái sử dụng `safeEvaluateExpression`).
- [x] Game 24 (`game24Engine.ts` + `Game24PlayScreen.tsx`: parser số học recursive-descent an toàn không dùng `eval`/`new Function`, kho 34 bộ 4 số kèm nghiệm mẫu từ dễ tới phân số khó kiểu `8/(3-8/3)`).
- [x] Sumplete (`sumpleteEngine.ts` + `SumpletePlayScreen.tsx`: lưới 3×3/4×4/5×5 đảm bảo có nghiệm, chạm xoay vòng Trống → Gạch → Giữ, Hoàn tác/Đặt lại/Bàn mới, lưu `sumpleteBestTimes`).
- [x] Balance Scale / Cân thăng bằng (`balanceEngine.ts` + `BalancePlayScreen.tsx`: cân 2 đĩa SVG 1 ẩn/hệ 2 cân nghiệm nguyên dương duy nhất, dùng lại `NumericKeypad` Thường/Tức thì).
- [x] Tích hợp Hub (`Logic` & `Giải mắt`), `ModeIcon`, `modeGuides`, ELO/`SummaryScreen`, `CACHE_VERSION = 'mathreflex-v6'` và bộ unit test TDD (`v6.test.ts`).

## Đợt 7 — MathReflex v7: 4 Mode mới & Tối ưu `React.lazy` (Hoàn thành)
- [x] Tách tải lười bằng `React.lazy()` + `<Suspense>` trong `App.tsx` cho 11 màn mini-game nặng (giữ `HomeScreen`, `PlayScreen`, `SummaryScreen` tải tức thì trên Android).
- [x] Săn góc SVG (`anglesEngine.ts` + `AnglesPlayScreen.tsx`: kề bù, tam giác, song song + cát tuyến, tứ giác, đa giác đều, góc nội tiếp & góc ở tâm; `NumericKeypad` Thường/Tức thì + giải thích định lý).
- [x] N-Back Toán (`nbackEngine.ts` + `NBackPlayScreen.tsx`: `1/2/3-Back`, kiểm soát tỉ lệ trùng ~35%, 2 nút to `GIỐNG` / `KHÁC`, theo dõi combo và điểm trí nhớ làm việc).
- [x] Mưa số Raindrops (`raindropsEngine.ts` + `RaindropsPlayScreen.tsx`: giọt rơi 60fps bằng CSS `transform: translate3d(...)` + `requestAnimationFrame`, 3 tim, tốc độ tăng dần theo điểm, dùng lại `NumericKeypad` Thường/Tức thì).
- [x] Calcudoku / KenKen (`calcudokuEngine.ts` + `CalcudokuPlayScreen.tsx`: lưới Latin `3×3`/`4×4` + lồng liên thông 1–3 ô khớp `solution`, cảnh báo đỏ trùng hàng/cột, Hoàn tác/Đặt lại/Kiểm tra/Bàn mới, lưu `calcudokuBestTimes`).
- [x] Tích hợp Hub (19 chế độ), `ModeIcon`, `modeGuides`, `CACHE_VERSION = 'mathreflex-v7'` (runtime-cache toàn bộ lazy chunk `.js`/`.css`), và bộ unit test TDD (`v7.test.ts`).

## Đợt 7.2 — Interactive Spotlight Guided Tour (Hoàn thành)
- [x] Tách hàm thuần `computeTooltipPlacement` và 6 mốc `TOUR_STEPS` vào `src/engine/tour.ts`, kèm unit test TDD (`tour.test.ts`).
- [x] Gắn 6 mốc `data-tour` trên `HomeScreen.tsx` (`hero-elo`, `adaptive-cta`, `duration-picker`, `input-mode`, `category-tabs`, `mode-guide-btn`).
- [x] Thay thế bảng tĩnh trong `OnboardingModal.tsx` bằng `SpotlightTour.tsx`: khoét sáng `box-shadow` + viền `#22D3EE`, tự cuộn `scrollIntoView`, tự bỏ qua bước thiếu phần tử, hỗ trợ `Quay lại` / `Tiếp` / `Bỏ qua` / `Escape`, và xem lại từ bước 1 qua nút `?` trên header.
- [x] Nâng `CACHE_VERSION` trong `public/sw.js` lên `'mathreflex-v7.2'`.

## Đợt 7.4 — Adaptive Web Audio Engine & Vá Timer/Header Android (Hoàn thành)
- [x] Vá `Timer.tsx`: tách `useEffect([durationSec, remainingSec, paused])` riêng với `hasExpiredRef` và `shouldTriggerTimerExpire` (`src/utils/timerGuard.ts`) để cleanup interval không nuốt `onExpire` ở `0s`; bổ sung `onTickRemaining?(remainingSec)` không gây re-render cha.
- [x] Vá header `PlayScreen.tsx` trên màn `< 420px`: thu gọn nút thoát thành icon `←` (`aria-label="Thoát"`), giảm padding/gap để nút `Xong` luôn hiển thị trọn vẹn không bị cắt mép phải.
- [x] Xây dựng `src/utils/ambientAudio.ts` (100% Web Audio API thuần, offline, không MP3, không thư viện ngoài): hàm thuần `resolveAmbientTrack(pref, screen, category, isZen)`, 4 chất âm `lofi` (`Fmaj7 → Em7 → Dm7 → Cmaj7`), `rain` (pink noise lọc dịu), `pulse` (108→122 BPM), `focus` (arpeggio thủy tinh quãng 5/9); chuyển mượt bằng `setTargetAtTime`/linear ramp; shimmer khi `combo >= 3`, wood tick `<= 15s`/`<= 5s`, muffle `~380Hz` khi tạm dừng/`?`, tự tạm ngưng theo `visibilitychange`.
- [x] Lưu `ambientMode` (mặc định `'off'`) & `ambientVolume` (mặc định `0.35`, clamp `0..1`) tương thích ngược trong `storage.ts`, gắn popover `AmbientControl.tsx` lên header `HomeScreen.tsx`.
- [x] Nâng `CACHE_VERSION` trong `public/sw.js` lên `'mathreflex-v7.4'`, bổ sung unit test TDD (`ambient.test.ts`).

## Đợt 7.5 — Musical Groove Engine & Mastering loa nhỏ Android (Hoàn thành)
- [x] Thiết kế lại toàn diện `src/utils/ambientAudio.ts` thành **Musical Groove Engine** 100% Web Audio API thuần (loại bỏ hoàn toàn pink noise/hiss, sóng `sawtooth`/`square`, drone trầm tĩnh và oscillator chạy ngầm):
  - 4 track giọng trưởng tươi sáng, vòng lặp 4 ô nhịp: `breeze` (*Nắng Nhẹ* · 96 BPM swing chill-hop), `marimba` (*Marimba Tươi* · 106 BPM gỗ bật), `groove` (*Đà Phản Xạ* · 118 BPM arcade/nu-disco), `dew` (*Giọt Sương* · 84 BPM celesta trí nhớ).
  - Bộ lập lịch lookahead theo `AudioContext.currentTime` (25ms / 120ms horizon) chuẩn nhịp trên Android.
  - Chuỗi mastering chống rè cho loa nhỏ: `highpass 115Hz` + `peaking +1.5dB @320Hz` + `peaking -3.5dB @2.9kHz` + `lowpass` động + `DynamicsCompressor` + slap delay lọc ấm + bass thiếu âm cơ bản (`fundamental + 2×`).
  - Thích ứng trực tiếp: tầng giai điệu combo (`>= 3`/`>= 6`), chime đúng thang âm, tăng BPM + woodblock `<= 15s`/`<= 10s`/`<= 5s`, muffle `520Hz` khi tạm dừng/`?` ở toàn bộ 19 chế độ, dừng hẳn khi ẩn tab/`pagehide`.
- [x] Chuyển mặc định `ambientMode` sang `'auto'` trong `storage.ts` (giữ nguyên `'off'` cho save cũ đã chủ động tắt, migrate an toàn ID cũ `lofi→breeze`, `rain→dew`, `pulse→groove`, `focus→marimba`), mở khóa autoplay đa sự kiện trên Android/iOS.
- [x] Nâng cấp `AmbientControl.tsx` với icon equalizer 3 thanh (`transform: scaleY`), badge trạng thái trực tiếp (`Tự động · đang phát: ... · BPM`), lưới chọn 2×3 rõ nghĩa; nâng `CACHE_VERSION = 'mathreflex-v7.5'` và mở rộng unit test TDD (`ambient.test.ts`).

## Đợt 8 — MathReflex v8: Kiến trúc thị giác 2.5D (Hoàn thành)
- [x] **Tokens 2.5D & Nền `MathBackdrop` (`v8a-1`)**: bổ sung hệ design tokens 2.5D trong `src/index.css` và lớp nền toán học `src/components/MathBackdrop.tsx` giữ mượt 60fps trên Android.
- [x] **Hybrid `HomeScreen` & 2.5D Icons (`v8a-2`)**: tổ chức lại `HomeScreen.tsx` theo bố cục Hybrid (`src/utils/homeLayout.ts` + `homeLayout.test.ts`), nâng cấp huy hiệu `ModeIcon.tsx` 2.5D và thêm `ModeCardArtwork.tsx` minh họa nghiêng theo từng chế độ.
- [x] **`PlayScreen`, `NumericKeypad` 2.5D, 11 mini-game shells & `SummaryScreen` (`v8b`)**: đồng bộ giao diện 2.5D cho `PlayScreen.tsx`, `NumericKeypad.tsx`, `EstimationVisual.tsx`, `ScratchpadDrawer.tsx`, toàn bộ 11 màn mini-game (Prime, Schulte, Flash, Game24, Sumplete, Mathler, Balance, Angles, NBack, Raindrops, Calcudoku) và `SummaryScreen.tsx`, kèm unit test (`v8b.test.ts`).
- [x] Gộp hoàn tất `feat/v8-home` và `feat/v8-play` vào `main`, nâng `CACHE_VERSION = 'mathreflex-v8'` trong `public/sw.js` và cập nhật `audit.test.ts`.

## Đợt 9a — Local Party Arena: Nền tảng Đấu Trường 1 Máy (Hoàn thành)
- [x] Phân khu riêng `src/arena/` tải lười qua `React.lazy()` (giữ nguyên `STORAGE_KEY`, `schemaVersion: 1`, `ALL_HUB_MODE_IDS.length === 19`).
- [x] Lõi màu Okabe–Ito mã hóa kép + kiểm chứng tương phản WCAG ≥ 4.5:1 (`arenaTypes.ts`), 5 công tắc handicap minh bạch, helper gạch chân `6̲`/`9̲` không dùng font 7 đoạn.
- [x] State machine thuần `buzzerEngine.ts`: phân định theo `event.timeStamp` + `pointerId`, chênh `≤ 5 ms` tính **CHẠM ĐỒNG THỜI**, Resetting Lockout `500–800 ms`, Rebound `3.5–5 s`, Negative EV (`+10/-5`, `+10/-6`), lọc 1 ngón/vùng, bỏ drag-in, nuốt vùng chết, reset ở `pointercancel`.
- [x] 5 khung layout hình học (`ArenaLayout.tsx`: `2P-A`, `3P-B`, `4P-B`, `4P-C`, `pass-and-play` có màn che `tap-to-reveal`) + sảnh `ArenaHub.tsx` tích hợp sân thử buzzer trực tiếp và nhắc 1 dòng (`Đặt phẳng máy · tắt chụp màn hình 3 ngón`).
- [x] Hợp đồng plugin `ArenaGameDefinition` + `createArenaRegistry` trong `gameRegistry.ts` cho các nhánh game Bước 2 song song; nâng `CACHE_VERSION = 'mathreflex-v9a'`, bổ sung unit test TDD (`buzzerEngine.test.ts`, `arenaCore.test.ts`).

## Đợt 9b — Mini-game Đấu Trường 1 Máy (Hoàn thành mốc v9)
- [x] **v9a & v9b-1**: hoàn tất lõi Đấu Trường (`ArenaLayout`, `buzzerEngine`, Okabe–Ito) và merge `mod-clash` (`Đồng Dư Tốc Chiến`) + `affine-z3` (`Không Gian Affine Z₃⁴`) chơi thật trong `ArenaHub`.
- [x] **v9b-2**: merge `nim-xor` (`Pháo Đài Nhị Phân & Nim-XOR`) + `countdown-tug` (`Kéo Co Biểu Thức Countdown`), nối đủ 4 mini-game chơi thật trong `ArenaHub` và chốt `CACHE_VERSION = 'mathreflex-v9'`.

## Đợt 10 — MathReflex v10: The Codex, Axiom Shop & Nhạc Endel (Hoàn thành)
- [x] **v10a & v10b**: lõi kinh tế `economyEngine.ts` (Lux/Axiom, 7 lĩnh vực, bảo hiểm chung), nhạc sinh trưởng `codexMusic.ts` kiểu Endel, cùng lớp thị giác Quiet Luxury Scientific (`codexTheme.css`, `CodexBackdrop.tsx`, `CodexCardView.tsx`, `CodexGallery.tsx`).
- [x] **v10c**: `codexCatalog.ts` (56 thẻ Unicode sạch đủ 7 lĩnh vực, 2 bộ `Synthesis Codex` 4 mảnh, khóa riêng `mathreflex_codex_v1`, tặng `500 Lux` khởi đầu), `GachaRevealModal.tsx` (biên đạo 5 nhịp `C 970 / R 1350 / E 1960 / M 2860 ms`, `Mở nhanh` 180 ms/thẻ, `Bỏ qua` từ `t = 0`), `SynthesisRitualModal.tsx` (nghi thức `2,2 s` hàn bạch kim `160 ms` → `Hero Inspect`), `AxiomShopView.tsx` (đếm ngược tuần `tabular-nums`, `Sealed Specimen Folio` với thanh xé `48 px` `pan-x` + nút mở 1 chạm, bảng `Tỷ lệ rơi (p)`, Nhiệm vụ/Streak Freeze), `CodexHub.tsx` (tải lười `React.lazy()`, dùng chung singleton `AudioContext` từ `ambientAudio.ts`), nâng `CACHE_VERSION = 'mathreflex-v10'`.
