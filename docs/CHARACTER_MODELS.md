# Đề xuất model người — chờ chủ dự án duyệt

Ngày 09/10/2026. **Chưa tải file nào.** Trang được đọc để so sánh; số liệu ghi
“chưa xác minh” là thứ phải kiểm tra trong file zip sau khi được duyệt.

Model hiện tại: Quaternius *Animated Human Low Poly* (CC0, OpenGameArt),
`public/assets/models/human.fbx` 2,3 MB, một mesh, clip idle/walk/run/punch/death.
Tỉ lệ đầu to kiểu hoạt hình (≈5,5 đầu), mọi người chơi là cùng một khuôn mặt.

## Cảnh báo licence Quaternius

Trang [quaternius.com/license.html](https://quaternius.com/license.html)
(“Last updated: 8/28/2026”) công bố **Quaternius Asset License (QAL) v1.0**:
dùng trong game miễn phí, không cần ghi công, **nhưng cấm phân phối lại asset**
dù đã sửa, kể cả miễn phí. Phiên bản licence có hiệu lực lúc tải là phiên bản
áp dụng. Trong khi đó các trang pack riêng vẫn ghi CC0. Repo này public trên
GitHub và chứa `public/assets/models/`, nên file tải theo QAL có thể bị xem là
phân phối lại. Bản đăng lên OpenGameArt **dưới CC0** trước đó là CC0 không thu
hồi được. Vì vậy với Quaternius: chỉ tải bản CC0 trên OpenGameArt, hoặc chủ dự
án đọc file licence trong zip và chấp nhận QAL trước khi đưa vào repo.

## Bốn lựa chọn

| # | Gói | Nguồn | Licence | Rig / clip | Dung lượng | Biến thể cho 8 người |
|---|---|---|---|---|---|---|
| 1 | **Ultimate Animated Character Pack** — Quaternius | [quaternius.com](https://quaternius.com/packs/ultimatedanimatedcharacter.html) | Trang pack ghi CC0; **xung đột với QAL v1.0** ở trên | 52 nhân vật có sẵn animation (trang ghi “many animations”, chưa liệt kê; cùng họ rig/tên clip Quaternius với model hiện tại) | Zip chưa ghi; ước tính 8 FBX × 1–3 MB, chưa xác minh | 8 người khác nhau thật (quần áo thường/công nhân/vest…), không chỉ đổi màu |
| 2 | **Universal Base Characters** + **Universal Animation Library** — Quaternius | [itch.io](https://quaternius.itch.io/universal-base-characters), [OGA UAL (CC0, 16/04/2025)](https://opengameart.org/content/universal-animation-library) | Base: trang itch ghi CC0 (cùng xung đột QAL); UAL trên OGA: **CC0** | Humanoid rig chung, ~13k tris/nhân vật; UAL Standard 45 clip locomotion (chưa liệt kê tên idle/walk/run) | Base Standard zip 122 MB (miễn phí); UAL Standard 14,5 MB; tối ưu xuống ước tính 3–5 MB GLB | Tỉ lệ người thật (regular/teen, nam/nữ), 20 kiểu tóc, màu da/mắt; **quần áo gần như không có** — phải vẽ texture áo/quần trong code |
| 3 | **Animated Characters 1–3** — Kenney | [OGA pack 2](https://opengameart.org/content/animated-characters-2), [itch pack 3](https://kenney-assets.itch.io/animated-characters-3) | **CC0** | 1 model rig/pack, clip **idle, jump, run — không có walk** (cần lấy walk từ [KayKit Character Animations, CC0](https://kaylousberg.itch.io/kaykit-character-animations) và retarget) | Zip 0,58–0,72 MB mỗi pack | 4 skin/pack × 3 = 12 skin (có zombie). Phong cách khối, đồ chơi — ít hợp kinh dị |
| 4 | **Mixamo** — Adobe | [mixamo.com](https://www.mixamo.com) | **Không phải CC**: điều khoản Adobe (theo hiểu biết: dùng trong game miễn phí, không phân phối lại riêng model; chưa đọc lại trong phiên này); cần tài khoản Adobe | Rig Mixamo chuẩn, idle/walk/run/crouch đầy đủ | 5–15 MB/FBX có skin, chưa nén; chưa xác minh | Nhiều nhân vật thực tế; chỉ dùng nếu chủ dự án chấp nhận licence ngoài CC |

**Đề xuất:** (2) nếu muốn tỉ lệ người thật và an toàn licence nhất cho phần
animation (UAL trên OGA là CC0), chấp nhận tự làm quần áo bằng texture; (1) nếu
muốn nhanh nhất và đa dạng trang phục, **với điều kiện** chủ dự án xác nhận licence
trong zip. Không chọn (3) cho nhân vật chính vì thiếu walk và phong cách khối.

## Hợp đồng giữ nguyên khi đổi model

`game.js` không phải đổi. Chỉ `src/characters.js` và file model thay đổi:

- `loadHuman(onProgress)` vẫn trả `{ fbx, clips, skins, height, clipNames }`;
  `clips` có khóa `idle/walk/run/attack/death` (regex `CLIP_PATTERNS`). Với gói
  nhiều nhân vật, thêm `looks[]` (mỗi look một scene + clip chung) và để
  `skins.length === looks.length`.
- `new PlayerView(human, index, name, color, lmUniforms)`, `pose(s)` trả
  `true` khi đèn sáng và cập nhật `lightOrigin/lightDir`, `bodyMaterial`, `look`,
  `root`, `dispose()`.
- `new MonsterView(human)` dùng model riêng của ma; không bắt buộc đổi cùng lúc.
- Bone phải map được sang tên hiện dùng cho IK (`RightArm/RightForeArm/RightHand`,
  `Hips/Spine/Neck/Head`, chân) — UAL/Mixamo cần bảng đổi tên trong
  `characters.js`.
- `index % SURVIVOR_LOOKS` chọn ngoại hình; hiện có 8 look (xem dưới).

## Đã làm trong PR này (không tải asset mới)

Model cũ hỗ trợ 8 ngoại hình: 4 bộ `PLAYER_OUTFITS` của config + 4 bộ thêm trong
`characters.js` (áo trắng/quần xanh đen, áo nâu, áo gió xanh rêu, áo mù tạt),
chiều cao 1,64–1,79 m và độ đậm người 0,94–1,05. Nếu bên F mở rộng
`PLAYER_OUTFITS` lên 8 thì config được ưu tiên. `PLAYER_COLORS`/`MAX_PLAYERS`
vẫn là 4 — việc của bên F.
