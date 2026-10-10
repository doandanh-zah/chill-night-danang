# Nhận diện lấy từ game

Bộ ảnh này được chụp từ game Three.js hiện tại, không dùng hình sinh bằng AI.

- `share-master.png`: cảnh Cầu Rồng với nhân vật ma thật, seed 48271, chất lượng high, post-processing của game, cường độ đèn pin 46. Camera và vị trí nhân vật được dàn để chụp, không phải ảnh một ván chơi tự nhiên. Chữ dùng logo, font VT323 và màu REC từ menu game.
- `icon-master.png`: render vật thể hoa đăng đúng từ `QuestProps.buildLantern()` ở trạng thái đã thắp, giữ geometry/material/texture gốc. Dùng ánh sáng studio để đọc rõ ở kích thước launcher/favicon; đây là hình vật phẩm, không phải screenshot HUD.
- `capture.json`: camera, seed và hash source tại lúc chụp. Capture harness chỉ inject vào dev server, không thêm hook production.
- Monochrome Android: silhouette đơn giản của cùng hoa đăng dạng hoa sen.

## Tạo lại

Chạy Vite ở cổng 5201, đặt PLAYWRIGHT_MODULE và DANANG_CHROMIUM theo runtime Chromium cục bộ rồi chạy `node tools/capture-game-brand.mjs`. Sau đó chạy `npm run brand:generate`. Capture cần WebGL và asset gameplay tải đầy đủ.

Ảnh share mới: `/brand/share-gameplay-v2.jpg` (1200×630). URL share cũ cũng xuất cùng ảnh game để link cũ vẫn hoạt động. URL favicon/icon dùng `?v=2` để tránh ảnh cũ trong cache. Manifest dùng cùng bộ icon mới. Ảnh master và manifest capture được lưu để có thể kiểm tra nguồn gốc.
