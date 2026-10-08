# Checkpoint A — ánh sáng, phố và hiệu ứng kinh dị

Ngày 08/10/2026. Bắt đầu từ `296f569` trên checkout chung
`codex/danang-real-map`; runtime gốc đã nằm trong checkpoint này. Working tree
ban đầu sạch, không có AGENTS.md trong repo/các thư mục cha đã kiểm tra. Không
checkout runtime cũ, không đổi branch, tải asset/dữ liệu mới, deploy hay push.

## Chạy được hiện tại

- Ánh ambient/hemisphere nâng vừa phải, fog lạnh mờ; exposure 1,15 → 1,12,
  bloom 0,35 → 0,23 và grain giảm. Giữ ánh đèn/cầu và gameplay thị giác ma cũ.
- Giữ toàn bộ 4.173 footprint OSM, tọa độ/scale/database/version; 399 footprint
  chạm khu chơi. 356 mặt tiền có portal/seam/chân tường hao mòn, 3.892 thanh
  grille và 57 hộp kỹ thuật mái bên trong footprint. Không thêm nhà giả vào đất
  trống. Batching 200 m giữ nguyên; fine details cull ở 210 m low / 380 m high,
  chi tiết lớn ở 350/650 m và shell ở 1.800/3.300 m (đo từ tâm chunk).
- Am đường nhỏ và bàn thờ Thần Tài–Ông Địa có model riêng, đồ gốm/đồ lễ,
  cột/kèo, mái ngói và khói time-based. Model body thu lại vừa collider cũ.
- Apparition cục bộ đã gắn qua World/main: xuất hiện xa 26–52 m ở cạnh góc nhìn,
  1,4–2,3 s, cooldown 65–110 s sau lần hiện, grace 50–70 s; nhìn thẳng >240 ms
  hoặc mất LOS thì khuất. Chase/dead/hidden/pause/hidden-tab ngừng hiệu ứng.
  Không collider, damage, network, AI movement hoặc quest mutation.
- Chase và giọng thở dùng recording hiện có, có khoảng nghỉ; model reveal mở
  tóc/jaw theo nhịp. Âm end-round dùng event hữu cơ. Các trigger nghi lễ và scream
  mới trong Game vẫn cần B áp dụng hook bên dưới.
- World/Apparitions/PostFX/MonsterView/PlayerView dispose tài nguyên riêng;
  main gọi cleanup trên các đường replay/quit/lobby. Giữ FBX/model cầu/texture
  dùng chung. Không timer hoặc listener mới trong visual model.

## Contract gửi B

### Site/model

Xem [A_SHRINES.md](A_SHRINES.md) và `src/shrines.js`:

- `buildShrine(world, site)` / `SHRINE_FOOTPRINT`: body collider 0,7 × 0,7 m,
  clearance 1,3 × 1,15 m, hướng mặt local +Z; approach `(0,0.8)`, radius 0,3 m.
  Rotation world `atan2(nx,nz)`. `id` chấp nhận số hoặc string, `style:'shrine'`
  chọn am; style còn lại chọn bàn thờ gia đình. Không gọi am là đình/chùa.
- `buildShrineHall(world, site)` / `SHRINE_HALL_FOOTPRINT`: model **miếu một gian
  hư cấu, chưa đặt live**, clearance 5,6 × 5,4 m, approach `(0,3.1)`, radius
  0,45 m, interaction `(0,0.65)` và 7 local collision boxes. B phải xoay các
  boxes, kiểm tra clearance/navigation và sinh điểm interaction trước khi đặt.
  Đây không phải landmark đình thật hoặc bản đo kiến trúc.
- Trả `{group,id,siteType,footprint,lit,setLit(on),update(t,dt),sticks,smoke,...}`.
  World sở hữu tài nguyên sau `world.add(group)`. B là nguồn sự thật;
  `setLit` chỉ bật/tắt visual, không hoàn thành nhiệm vụ. Snapshot rebuild gọi
  `setLit`; âm chỉ gọi từ event mới đã được host chấp nhận.

### Apparition

Main hiện đọc trạng thái Game sau `game.update`; B không cần tạo effect thứ hai.
Nếu B đổi vòng lặp thì duy trì một lời gọi:

```js
world.updateHorror(dt, camera, {
  viewerId: myId, alive, chasing, hidden, enabled,
  realMonster: mon, questStage: stage,
});
```

`alive/chasing/hidden/enabled` là boolean; `realMonster` là `{x,z}` hoặc null;
`questStage` chỉ lưu metadata để B nối sau, hiện không suy diễn quest gate.
B có thể đặt `enabled:false` trong stage không muốn xuất hiện. Mỗi World có
một instance, `World.dispose()` hủy nó. Standalone class `Apparitions` cũng có
`update(dt,camera,state)` / `dispose()`. RNG riêng theo seed+viewer, không tiêu
thụ RNG của Game/Level. Đây là hiệu ứng riêng mỗi người, không cần host snapshot.

### Âm và hook Game

Xem [A_AUDIO.md](A_AUDIO.md): `audio.event(kind,{id,pos})` trả boolean;
kind `ritual`, `clue`, `apparition`, `jumpscare`, `escape`, `failure`.
API cũ vẫn chạy. Hồ sơ chứa patch hẹp để B thay bell/glitch nghi lễ và triple
scream bằng event mới, cùng cleanup lifecycle idempotent.

Không có module quest/xe/trạm/máy nước mới từ B trong checkpoint này. Khi B
bàn giao exports/schema/commit, A mới mount visual vào World, update từ state
host, dispose theo vòng đời, cập nhật MAP_VERSION cùng schema lobby của B và
quản lý lần sửa test chung cuối. Chưa tự tạo hệ xe hoặc quest thay B.

## Bằng chứng và giới hạn

[A_VISUAL_EVIDENCE.md](A_VISUAL_EVIDENCE.md) ghi seed/camera, 16 ảnh trước và
16 ảnh sau high/low, đèn pin bật/tắt; thêm apparition/model preview riêng.
`raw/verification/` ignored, vẫn có trong checkout cho chủ dự án review.
Tỷ lệ pixel luma<8 ở góc phố đèn tắt: high 77,8 → 65,6%, low 83,7 → 67,3%;
không ảnh nào trong 16 ảnh sau có pixel luma>245. Pixel metrics toàn khung
không thay cho review bằng mắt, cũng không riêng đo mọi màu LED.

Build production local: 85 modules, JS 1.029,17 kB / gzip 285,68 kB;
JSON map giữ nguyên, tải riêng. Test model/site ba seed high/low kiểm tra bounds,
approach/path, geometry deterministic, smoke, string ID, không quest mutation và
dispose. Test apparition có candidate trên OSM thật, gaze/cooldown/chase/dead,
không mutation gameplay và dispose/replay. Test AudioContext thật offline kiểm
tra peak/RMS, nguồn recording decode, mute, cooldown/dedupe, stop/replay và
preserve shared geometry. Hồ sơ âm có WAV chase/jumpscare/ritual nghe thử.

Các test solo/co-op dùng vòng **sáu nhang cũ** chỉ là regression tương thích;
không chứng minh quest/tiền/xe mới. Kết quả chi tiết ở hồ sơ visual. Chưa có ván
quest mới đi tự nhiên từ spawn→tiền→thuê xe→nhiệm vụ xa→thoát, chưa thử hai máy,
điện thoại/GPU thật, voice/NAT, hoặc nghe/chốt chất âm trên tai nghe/loa thật.
Không coi OfflineAudioContext/ảnh/teleport hook là bằng chứng cho các mục đó.


Test A bổ sung `tools/verify-visual-lifecycle.mjs` dùng đường replay thật của
main qua nút chơi lại, low/touch emulation, seed48271: ba round đều giữ
514 GPU geometry / 52 texture trong renderer.info.memory; World/character/
apparition cũ đã dispose/detach, instance mới mount apparition đúng, 0 lỗi.
Đây là resource counter Chromium, không chứng minh RAM/GPU điện thoại thật.
Bản preview production local tải map200, solo/HUD/map pass, không dev hook,
JSON503 có thông báo lỗi đúng, console0.


`tools/verify-horror-jumpscare.mjs` kiểm tra trực tiếp hàm Game.startJumpscare/
updateJumpscare hiện có, seed48271, high/low: frame0.12/0.32/0.70/1.10s đều có
mặt trước camera và center trong frustum, reveal chạy, không browser error.
Harness ban đầu phát hiện model lean khiến mặt xuyên qua camera; A đã sửa
reveal lean/anchor trong characters.js và giảm hit-only VHS để giữ diễn xuất.
Export MONSTER_REVEAL_FRAMING ghi thông số để B giữ tương thích camera lunge.
Ảnh/report cuối ở raw/verification/A-jump. Đây là trigger death hook trực tiếp,
không phải chứng minh bị ma bắt tự nhiên/kill co-op hoặc quest mới; audio muted.
