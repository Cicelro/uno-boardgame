# HANDOFF — UNO Boardgame (Solo AI · Pass & Play · Online)

## Bàn giao v5 · Giao diện trời đêm

- **Chơi ngay** tại [uno-boardgame.vercel.app](https://uno-boardgame.vercel.app). Mã nguồn phát hành nằm trên nhánh [main](https://github.com/Cicelro/uno-boardgame/tree/main). Xem thay đổi và mã commit gộp tại [PR #1](https://github.com/Cicelro/uno-boardgame/pull/1).
- **Phạm vi** gồm sảnh chính, cài đặt ván, phòng chờ, bàn chơi, bố cục điện thoại và bộ nhớ đệm ngoại tuyến. Bản này giữ nguyên luật chơi, cấu trúc ván đã lưu và cấu hình Firebase.
- **Đã thử trên Chromium** ở chiều rộng 320–1440 px, gồm điện thoại dọc và ngang, Solo AI, Pass & Play sáu người, màn che bài, đánh bài, tiếp tục ván và tải lại ngoại tuyến sau khi mở trang bộ bài.
- **Cần thử thêm** một ván Online giữa hai thiết bị thật. Phần nhập mã và sảnh chờ đã được kiểm tra với dữ liệu mô phỏng. Dùng hai phiên trình duyệt độc lập, tạo phòng ở phiên thứ nhất, nhập mã ở phiên thứ hai, bắt đầu ván rồi kiểm tra đồng bộ lượt, bài riêng và kết nối lại.

## 1. Thông tin hạ tầng
- **Live Production URL:** https://uno-boardgame.vercel.app
  - **Trang bộ 108 thẻ bài:** https://uno-boardgame.vercel.app/cards.html
  - **Trang VFX Studio:** https://uno-boardgame.vercel.app/vfx.html
- **GitHub Repository:** https://github.com/Cicelro/uno-boardgame
- **Vercel Project:** `uno-boardgame`
  - **Project ID:** `prj_V9aWpugGBTuuWZ45HiFC5ihoruub`
  - **Team / Org ID:** `team_91ONucc1fnTDCUtcrddJ2uNe` (`kien-be08`)
- **Firebase Project (dùng chung 5 game):** `iron-cycle-341904`
  - **Web App:** `uno-boardgame-web` (`1:518653031218:web:55045a49a786b947815d2b`)
  - **Firestore Database:** `(default)` — `STANDARD` (`FIRESTORE_NATIVE`), Region `asia-southeast1`
  - **Auth:** Firebase Anonymous Authentication (miễn phí gói Spark, không Cloud Functions)

---

## 2. Nhật ký tính năng đã hoàn thiện

### `v5` — Giao diện trời đêm
- `sky.css` và `assets/sky/` chứa giao diện, minh họa ba chế độ và phông Nunito hỗ trợ tiếng Việt (giấy phép OFL đi kèm).
- Sảnh chính cho phép nhập mã rồi nhấn Enter. Màn hình thiết lập, phòng chờ và bàn chơi dùng chung bảng màu. Trên điện thoại xoay ngang, bài trên tay nằm bên phải và người chơi kéo bài sang trái để đánh.
- Service worker lưu tài nguyên của game, avatar và sticker vào `uno-pwa-v5`. Bộ bài và VFX Studio có mục riêng trong bộ nhớ đệm. Khi thay tài nguyên, cập nhật phiên bản trong các trang HTML, manifest và `sw.js` cùng lúc.
- Kiểm tra bằng cách chạy `python3 -m http.server 3000` tại thư mục gốc, mở `http://localhost:3000`, thử Solo AI và Pass & Play với 2–6 người, sau đó tải lại để kiểm tra tiếp tục ván. Để kiểm tra ngoại tuyến, chờ service worker kích hoạt trước khi ngắt mạng. Cần hai phiên trình duyệt độc lập để thử ván Online qua Firebase.

### `v4` — Sảnh Chờ Gọn Sáng Kiểu Nối Từ, Bắt UNO Nổi Bật, Số Lá Trên Tay, Mũi Tên Chiều Đánh & Khoá Scroll Mobile (2026-12-26)
- **Sảnh chờ Online gọn gàng tươi sáng kiểu Nối Từ (`index.html`, `app-ui.js`, `app-cloud.js`):**
  - Banner mã phòng nền vàng nắng gọn 1 hàng (`#FEF9C3`) kèm nút copy Mã / Mời / QR, lưới người chơi 2 cột nằm ngang (avatar comic 44px nhún nhảy), 3 nút thêm Bot mascot (`+ Mèo Ngơ`, `+ Cáo Ranh`, `+ Cú Tốc`), nút **Bắt đầu** màu vàng nắng đưa lên ngay khung nhìn đầu tiên.
- **Nâng cấp chức năng Bắt UNO! (`uno-engine.js`, `app-ui.js`, `app-cloud.js`):**
  - Trạng thái quên hô UNO (`unoVulnerable`) được duy trì qua các lượt cho tới khi nạn nhân kịp hô `⚠️ HÔ UNO!`, bị bắt `+2`, hoặc tới lại lượt kế tiếp của chính họ.
  - Thêm banner toàn cục **`🚨 [Tên] quên hô UNO! — BẮT UNO! (+2)`** ngay trên bàn chơi song song với nút bắt trên ghế đối thủ; Bot dễ quên hơn để người chơi dễ trải nghiệm bắt bài.
- **Thể hiện số lá người chơi đang cầm (`index.html`, `app-ui.js`):**
  - Hiển thị huy hiệu số lá ngay góc avatar của bạn (`my-count-pill`) và nhãn inline cạnh trạng thái lượt (`7 lá`, đổi sang đỏ nhấp nháy khi còn `1 lá`).
- **Mũi tên chỉ chiều xoay bàn chơi (`index.html`):**
  - 3 mũi tên động chạy sóng quanh viền bàn bầu dục (Trái → Trên → Phải) khớp với chiều đánh và tự xoay ngược `180°` + đảo sóng ngay khi đánh lá `Reverse`.
- **Triệt tiêu dính scroll khi kéo ném bài trên điện thoại (`uno-cards.css`, `app-ui.js`):**
  - Tính khoảng xếp bài động để 1–8 lá vừa gọn màn hình Mobile (`is-no-scroll` + `touch-action: none`) và tách riêng sự kiện cảm ứng native `touchstart`/`touchmove` (`passive: false`) + `is-dragging-lock` để kéo ném bài mượt mà không bao giờ bị Safari cuộn ngang.
- **Lược bớt hướng dẫn / chú thích rườm rà** tại Home, Sảnh chờ, Cài đặt ván và Bàn chơi (giữ luật chi tiết trong nút Luật chơi).
- **Đồng bộ Cache PWA `v4`** (`uno-pwa-v4` và `?v=4`) và đẩy mã nguồn lên GitHub `Cicelro/uno-boardgame`.

### `v3` — Tự Đánh Đôi Cướp Nhanh, Sảnh Chờ Tiệc Vui Nhộn & Micro Nói Chat (2026-12-26)
- **Tự đánh đôi trùng nhau (`⚡ ĐÔI ×2` → tự động cướp nhanh — `uno-engine.js`, `app-ui.js`, `app-cloud.js`):**
  - Khi trên tay có 2 lá màu **trùng y hệt nhau** (cùng màu & cùng số/ký hiệu, kể cả đôi `+2` khi bật Cộng dồn), lá hợp lệ gắn nhãn **`⚡ ĐÔI ×2`**.
  - Ngay khi đánh lá đầu tiên (hoặc cướp lượt lá đầu), hệ thống tự động xả cướp nhanh luôn lá thứ hai sau `~390ms` kèm VFX **`⚡ COMBO ĐÔI ×2!`** (hỗ trợ cả Solo AI, Pass & Play, Online Host-authoritative và tự thắng ngay nếu đó là 2 lá cuối).
- **Sảnh Chờ Tiệc UNO vui nhộn sống động (`index.html`, `app-ui.js`, `app-cloud.js`):**
  - Thiết kế lại phòng chờ Online với dải màu UNO rực rỡ + xòe bài mini + lưới thẻ nhân vật comic Mèo Nổ / Dog Ngáo nhún nhảy, vương miện Chủ phòng, đổi tên & avatar trực tiếp ngay trong phòng chờ (đồng bộ realtime qua action `'profile'`).
  - Tích hợp thanh **10 sticker biểu cảm** (bung ngay trên avatar trong phòng chờ 3.5s) và **Chat realtime** (hiện bong bóng nhỏ ngay dưới avatar 4.8s) cùng các chip bật/tắt nhanh luật phòng (`⚡ Cướp lượt`, `Cộng dồn`, `Đồng hồ lượt`).
- **Chat bằng Micro nói giọng Việt (`uno-voice.js`):**
  - Kế thừa cơ chế Web Speech API (`vi-VN`) từ dự án **Nối Từ**: hỗ trợ bấm nút **Micro (`🎙️`)** cả trong **Phòng chờ Online** lẫn **ngay trên Bàn chơi** (1 chạm nói -> hiện bản nháp trực tiếp -> tự gửi thành bong bóng chat dưới avatar khi dứt câu hoặc bấm lần 2).
- **Đồng bộ Cache PWA v3 & Firestore Rules:**
  - Tăng đồng bộ `uno-pwa-v3` và `?v=3` trên toàn bộ file (`sw.js`, `index.html`, `cards.html`, `vfx.html`, `manifest.webmanifest`).
  - Deploy `firestore.rules` bổ sung `'profile'` vào `actions` của `/uno_rooms`, bảo toàn 100% luật của Catan, BANG!, Mèo Nổ và Nối Từ.

### `v2` — Bàn Tròn Xoay Vòng, Lá Bài Lớn, Kéo Ném Bài, Cướp Lượt 1 Chạm, Avatar Nối Từ & Chat (2026-12-26)
- Bàn chơi bầu dục tròn 2–6 nhân vật xoay vòng theo chiều đánh, lá bài phóng lớn `94px` (Mobile) / `114–118px` (Desktop).
- Kéo thả bài ném thẳng lên bàn (Drag-and-Throw), 1 chạm `⚡ CƯỚP LƯỢT` (Jump-In) khi bài giống y nhau.
- Bộ 11 avatar Mèo Nổ / Dog Ngáo + 3 mascot Bot + 10 sticker biểu cảm từ Nối Từ, bong bóng chat dưới avatar.

### `v1` — Phát hành nền tảng (2026-12-25)
- Bộ 108 thẻ bài UNO vector SVG màu mè sặc sỡ (`uno-cards.js`, `uno-cards.css`, `cards.html`).
- 12 hiệu ứng VFX + Web Audio SFX tổng hợp (`uno-vfx.js`, `uno-vfx.css`, `vfx.html`).
- Đủ 3 chế độ Solo AI (2 cấp độ Dễ/Khó), Pass & Play (màn che bảo mật), Online tạo phòng (mã 6 ký tự, link mời, QR offline, chống nhìn trộm bài, Host Migration, AFK Auto-Bot), luật riêng **Cấm `+4` đánh cuối**, lưu trữ 2 lớp `localStorage` + `IndexedDB`, PWA.

---

## 3. Bản đồ cấu trúc file & Schema dữ liệu

### Cấu trúc file
- `index.html` — Shell ứng dụng chính (Sảnh chính, Sảnh Chờ Tiệc UNO, Bàn Tròn, Chat/Voice, Modals, SVG sprite).
- `uno-avatars.js` + `assets/{avatars,dogs,mascots,stickers}/*.webp` — Bộ 11 avatar, 3 mascot Bot, 10 sticker biểu cảm từ Nối Từ.
- `uno-cards.js` / `uno-cards.css` — Engine bộ 108 lá, style kéo thả, `⚡ CƯỚP LƯỢT` & `⚡ ĐÔI ×2`.
- `uno-vfx.js` / `uno-vfx.css` — Particle Canvas 2D, 15 hiệu ứng VFX (`jumpIn` / `COMBO ĐÔI ×2`, `avatarEmotion`, `avatarChatBubble`) & Web Audio SFX.
- `uno-voice.js` — Nhận diện giọng nói tiếng Việt (`vi-VN`) cho chat bằng Micro.
- `uno-engine.js` — State machine luật UNO thuần (bao gồm `canJumpIn`, `jumpInCard`, `findIdenticalDuplicate`, `autoChainIdenticalCard`, cấm `+4` đánh cuối) & AI Bot.
- `uno-storage.js` — Lưu trữ 2 lớp `localStorage` + `IndexedDB`.
- `app-qr.js` — Bộ sinh mã QR SVG offline.
- `app-ui.js` — Điều phối giao diện sảnh tiệc chờ, bàn tròn, kéo thả bài, tự xả đôi, biểu cảm & voice chat.
- `app-cloud.js` — ES Module Firebase v11 đồng bộ Online realtime (`play`, `jump_in`, `chat`, `emote`, `profile`, tự xả đôi phía Host, Host Migration, AFK takeover).
- `cards.html` / `vfx.html` — Trang bộ 108 lá & VFX Studio.
- `firestore.rules` / `firebase.json` / `.firebaserc` — Luật bảo mật hợp nhất 5 game trên `iron-cycle-341904`.
- `manifest.webmanifest` / `sw.js` / `icon-192.svg` / `icon-512.svg` / `vercel.json` — PWA v5 & Vercel headers.

### Firestore Schema (`/uno_rooms/{roomId}` — Mã 6 ký tự `^[A-Z0-9]{6}$`)
1. **`/uno_rooms/{roomId}`** (12 trường bắt buộc — dữ liệu công khai): `roomId`, `hostUid`, `participantUids` (1..6 UID), `status`, `maxPlayers` (2..6), `botCount` (0..5), `version`, `createdAt`, `updatedAt`, `hostHeartbeatAt`, `lastActorUid`, `publicStateJson`.
2. **`/uno_rooms/{roomId}/hands/{playerUid}`** (4 trường — chống xem trộm bài): `uid`, `version`, `updatedAt`, `handJson`.
3. **`/uno_rooms/{roomId}/private/deck`** (4 trường — chỉ Host đọc/ghi): `version`, `updatedAt`, `drawPileJson`, `secretStateJson`.
4. **`/uno_rooms/{roomId}/actions/{actionId}`** (5 trường — hàng đợi hành động bất biến, Host xoá sau xử lý):
   - `uid`, `kind` (`play|jump_in|draw|keep_drawn|first_wild|call_uno|catch_uno|emote|chat|profile|reclaim|heartbeat|leave`), `payloadJson` (`<= 1000`), `createdAt`, `clientSeq`.

---

## 4. Phát hành và khôi phục

1. Dự án dùng HTML, CSS và JavaScript tĩnh. Khi đổi tài nguyên đã lưu đệm, tăng phiên bản kế tiếp đồng bộ trong `sw.js`, `index.html`, `cards.html`, `vfx.html` và `manifest.webmanifest`. Bản v5 dùng `uno-pwa-v5` và `?v=5`.
2. Kiểm tra `node --check app-ui.js`, `node --check sw.js` và `git diff --check`. Sau khi gộp vào `main`, mở [Deployments](https://vercel.com/kien-be08/uno-boardgame/deployments) để đối chiếu commit, môi trường Production, trạng thái Ready và tên miền `uno-boardgame.vercel.app`.
3. Mở trang chính, `/cards.html` và `/vfx.html`. Xác nhận sảnh có ba hình minh họa, vào được ván và tải được `/sky.css?v=5`. Nếu còn thấy bản cũ, đóng các tab game rồi mở lại khi có mạng. Xóa dữ liệu trang có thể làm mất ván đang chơi.
4. Nếu cần quay lại bản trước v5, chọn deployment `dpl_BrfJvfnfKeqfayXnWtpAntSvmpAL` trong Vercel và dùng **Instant Rollback**. Kiểm tra lại tên miền và dùng **Promote** với bản đã sửa để tiếp tục phát hành tự động.

### Dữ liệu dùng chung
- **Cảnh báo Database dùng chung (`iron-cycle-341904`):** Luôn giữ nguyên toàn bộ block luật của `catan_rooms`, `bang_rooms`, `bang_profiles`, `meo_no_*`, `noitu_*` và `uno_rooms` khi cập nhật `firestore.rules`.
