# Phân công hai bên — Chill Night Danang

Ngày: 08/10/2026. Runtime đã kiểm chứng: `e2bc7f1`; handoff: `1886936`;
phân công đã commit: `4c22c8d`.
**Mốc bắt đầu cho hai nhóm:** commit cập nhật bộ prompt A/B do chủ dự án gửi.
Commit đó gồm runtime và toàn bộ tài liệu; không checkout riêng `e2bc7f1` vì thiếu
handoff/phân công mới. Hai nhóm cùng dùng một commit làm base, rồi làm trên branch
riêng nếu ở checkout/worktree riêng.
Chủ dự án tự gửi việc sang người/agent ở chat khác; **không tạo agent phụ ở chat này**.
Đây là phân công công việc tiếp theo, không phải báo cáo đã hoàn thành các tính năng mới.

## Nửa A — agent trong chat hiện tại: map và trải nghiệm kinh dị

1. **Ánh sáng:** sáng hơn một chút nhưng vẫn là đêm mờ, tối, bất an; đọc được đường,
   vật cản và item khi không bật đèn pin. Cân ambient/bounce, fog, exposure và VHS;
   không làm cháy LED cầu. So sánh cùng seed/camera high/low trước–sau.
2. **Không gian Đà Nẵng:** mặt tiền/landmark/cảnh phố phong phú và chi tiết hơn;
   rà soát LOD/culling/mật độ trước khi mở rộng dữ liệu. Giữ tọa độ và tỷ lệ 1:1.
3. **Nơi thờ tự:** nghiên cứu kiến trúc đình/miếu địa phương, dựng model có loại và
   công năng rõ, mái/cột/kèo/đồ thờ/vật liệu/khói tốt hơn; cung cấp geometry và
   footprint cho bên B đặt nhiệm vụ. Không gọi am nhỏ là cả đình/chùa.
4. **Kinh dị:** bóng ma xa/ngoại vi thoáng hiện rồi khuất, có nhịp và cooldown;
   model/animation jumpscare đáng sợ hơn; chase/tiếng gào/âm tâm linh hữu cơ,
   giảm cảm giác công nghệ và không khôi phục tone/chuông lặp gây ồn.
5. **Tích hợp cuối:** nối module visual/audio của A với quest/vehicle của B,
   kiểm tra toàn vòng chơi, cập nhật trạng thái handoff và review hình ảnh.

A sở hữu các file hiện có:

- `src/main.js`, `src/world.js`, `src/city.js`, `src/frontages.js`, `src/textures.js`.
- `src/landmark-data.js`, `src/landmarks.js`, `src/sky.js`, `src/dragon.js`.
- `src/object-placement.js`, `src/scooter.js`, `src/characters.js`, `src/audio.js`, `src/postfx.js`.
- Pipeline địa lý `tools/fetch-danang.mjs`, `src/map-data.js`, database trong
  `public/assets/data/`; asset/model tối ưu mới nếu được phép tải.
- `HANDOFF.md`, `CREDITS.md`, `docs/DANANG_MAP.md`, hồ sơ kiến trúc/visual/audio
  và test mới tên `tools/verify-visual-*` / `tools/verify-horror-*`.

**A không sửa** `src/game.js`, `src/level.js`, `src/player.js` hoặc UI thuộc B trong
lúc hai bên làm song song. Hook cần thiết gửi dưới dạng yêu cầu/patch hẹp cho B.

## Nửa B — người/agent ở chat kia: truyện và hệ gameplay

1. **Tư liệu và truyện:** catalogue lời đồn đô thị VN, ưu tiên Đà Nẵng/Quảng Nam;
   đối chiếu nguồn/dị bản, phân biệt lịch sử, tín ngưỡng, lời đồn và hư cấu.
   Viết nhân vật, nguyên nhân ma xuất hiện, luật ma, manh mối, diễn biến và kết thúc.
2. **Nhiệm vụ:** thay vòng lặp 6 lần thắp nhang bằng quest graph có prerequisite,
   nhiều hành động và hệ quả; journal/mục tiêu/map chỉ dẫn điều đã biết.
   Một nghi lễ có thể nằm trong truyện, nhưng không đổi tên 6 bàn thờ thành 6 quest giống nhau.
3. **Item và tiền:** inventory/đồ nhiệm vụ/tiền rơi, điều kiện nhặt/dùng/chuyển hoặc
   khôi phục khi chết; tránh thiếu item bắt buộc và softlock. Giữ nước/bản đồ hiện có
   hoặc điều chỉnh có lý do theo truyện mới.
4. **Thuê xe đạp:** máy/quầy nước có manh mối và tiền rơi → trạm thuê → thanh toán
   mở xe → lái/phanh/lên/xuống/trả hoặc bỏ xe; model xe và trạm đủ dùng. Nhiệm vụ xa
   có lý do để dùng xe, không dời landmark thật về sai tọa độ cho tiện chơi.
5. **Host/co-op và UI:** host quản lý quest, tiền, item, quyền xe/người lái;
   xử lý nhặt/thanh toán trùng, death/disconnect, snapshot repair và version mismatch.
   Điều khiển PC/touch, prompt/journal/feed VI/EN rõ ràng.

B sở hữu các file hiện có:

- `src/game.js`, `src/level.js`, `src/player.js`, `src/monsterAI.js`, `src/config.js`.
- `src/input.js`, `src/navigation.js`, `src/drops.js`, `src/net.js`, `src/voice.js`.
- `index.html`, `src/style.css`, `src/i18n.js`, `DESIGN.md`, `README.md`.
- Module mới quest/inventory/vehicle/vending/rental; B tự tổ chức dưới `src/`.
- Hồ sơ nguồn truyện, story bible, quest graph; test mới `tools/verify-quest-*`,
  `tools/verify-vehicle-*` và `tools/verify-gameplay-*`.

**B không sửa** `src/world.js`, `src/main.js`, `src/audio.js`, `src/characters.js`
hoặc file A sở hữu. B tạo module dựng xe/trạm/máy bán nước và hướng dẫn A gắn vào
World; đề nghị hook âm/visual qua giao diện bên dưới. Không tự triển khai lại các
model nơi thờ tự/âm chase thuộc A.

## Giao diện giữa hai bên

- **Điểm nghi lễ:** A cung cấp geometry và dữ liệu kích thước/footprint/lối tiếp cận;
  B chọn vị trí seeded, kiểm tra clearance và quản lý quest. Hai bên thống nhất
  kiểu site, kích thước và vị trí interaction trước khi nhân rộng. Model mở rộng
  không được dùng lại collider 1,3 × 1,15 m của am cũ nếu không vừa.
- **Trạng thái nhiệm vụ:** B là nguồn sự thật. A đọc quest stage/event để đổi
  khói/ánh sáng/âm/bóng ma; không tự đánh dấu quest hoàn thành từ hiệu ứng hình.
- **Apparition:** A làm hiệu ứng riêng theo người nhìn, không sát thương, không
  collider và không thay vị trí ma thật. B cung cấp alive/chasing/quest stage;
  A trả module update/dispose để B gọi trong vòng đời Game. Nếu đổi thành sự kiện
  chung cho nhóm, B chịu trách nhiệm host event/snapshot.
- **Âm:** A cung cấp phương thức âm nghi lễ/chase/jumpscare; B phát trigger theo
  quest/ma thật. Trước khi API mới sẵn sàng, giữ API audio cũ để game vẫn chạy.
- **Xe/trạm:** B xuất hàm dựng và hàm cập nhật visual xe từ trạng thái gameplay;
  A gắn vào World và dispose đúng vòng đời. B chịu collision, ownership, thao tác,
  network và model xe/trạm; A chỉ cân ánh sáng/material lúc tích hợp.
- **Version:** `src/geography.js` hiện chứa `MAP_VERSION`; giữ file này làm điểm
  tích hợp do A quản lý. B nêu version/schema cần đổi, A áp dụng cùng thay đổi lobby
  của B. Không để peer cũ vào quest/vehicle schema mới.
- **Test dùng chung:** A quản lý lần tích hợp cuối của `tools/verify-map.mjs`,
  `tools/verify-browser.mjs`, `tools/browser-gameplay-checks.js`,
  `tools/verify-multiplayer.mjs`, `tools/verify-built.mjs`. Trong lúc làm song song,
  hai bên tạo test riêng theo prefix thay vì cùng sửa các script đó.

Khi cần sửa file bên kia: gửi file, hook cần thêm, input/output và đoạn patch hẹp;
chủ file áp dụng. Báo sớm nếu contract cần đổi; không âm thầm sửa cả hai phía.

## Cách làm song song và bàn giao

- Nếu dùng **cùng checkout**, chỉ sửa/stage/commit file được phân; không broad-stage,
  reset, clean, stash hoặc đổi branch khi bên kia đang làm. Chạy build/test có thể
  thấy WIP bên kia; ghi rõ nếu kết quả chưa phải checkpoint tích hợp.
- Nếu dùng **checkout/worktree riêng**, B bắt đầu từ mốc chung trên branch gợi ý
  `codex/danang-gameplay-story`. Giữ commit theo phạm vi; giao commit hash/diff để
  A tích hợp sau khi kiểm tra working tree. Không sửa/push main hoặc deploy.
- B chốt story/quest graph và contract trước, sau đó build một chuỗi hoàn chỉnh
  gần spawn → tiền → thuê xe → nhiệm vụ xa → nghi lễ/giải quyết → thoát. Dùng
  placeholder nơi thờ tự và audio cũ để không phải đợi A; đổi sang model/âm A khi tích hợp.
- A có thể làm ánh sáng, geometry và âm song song; chỉ cần B chốt quest stage để
  nối nhịp apparition và âm sự kiện, không phải đợi toàn bộ hệ xe hoàn thành.
- B bàn giao: file đã đổi, schema/API/hook, commit, truyện/quest graph, kết quả
  solo/co-op/xe/touch, giới hạn còn lại và việc A phải gắn vào World/main.
- A bàn giao: ảnh trước–sau, geometry/footprint, API visual/audio, kiểm tra replay/
  dispose/hiệu năng, giới hạn độ giống thực tế và kết quả tích hợp chung.

## Điều kiện hoàn thành chung

- Vòng chơi mới có thể đi từ đầu tới kết thúc, giải thích rõ mục tiêu/cốt truyện,
  nhiều hành động khác nhau và không cần teleport để chứng minh nhiệm vụ/xe hoạt động.
- Có đường lấy tiền và thuê xe, xe chạy/đỗ/xuống an toàn trên phố và ramp;
  death/disconnect/item hoặc xe bị bỏ lại không khiến nhóm kẹt vĩnh viễn.
- Solo và hai browser context thật cùng trạng thái quest/item/tiền/xe;
  payment/pickup trùng không nhân đôi hiệu ứng. Ghi riêng giới hạn hai máy/voice/phone thật.
- Cảnh tối dễ đọc hơn, model nghi lễ có chi tiết; bóng ma xa và bộ âm mới tạo nhịp
  sợ mà không spam/ồn; có ảnh và nghe trực tiếp, không chỉ assertion.
- Build pass, map/collision đúng, high/low touch dùng được, World dispose/replay ổn;
  kiểm tra hiệu năng với nhiệm vụ/xe mới và giữ credit/licence.
- Asset/dữ liệu mới ngoài phạm vi đã cho phép cần tuân thủ quy tắc download trong
  HANDOFF. Research trang được; không tự tải model/âm/ảnh có bản quyền hay deploy.

Prompt có thể gửi nguyên văn:

- Nhóm A: [TASK_A_MAP_HORROR.md](TASK_A_MAP_HORROR.md).
- Nhóm B: [TASK_B_GAMEPLAY.md](TASK_B_GAMEPLAY.md).
