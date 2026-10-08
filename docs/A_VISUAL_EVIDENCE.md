# A — bằng chứng hình ảnh và vòng đời World

Ngày 08/10/2026. Base chung `296f569`; runtime trong base `e2bc7f1`.
Script A: `tools/verify-visual-A.mjs`. Không sửa Game/Level/AI/quest hoặc test chung.

## Phương pháp tái lập

Chạy Vite dev ở `127.0.0.1:5179`, sau đó:

```sh
node tools/verify-visual-A.mjs
A_PHASE=after node tools/verify-visual-A.mjs
```

Có thể đặt `DANANG_URL`, `DANANG_CHROMIUM`, `PLAYWRIGHT_MODULE`, `SHARP_MODULE`.
Mặc định script dùng Playwright/Sharp trong bundled runtime của Codex trên máy này.
Ảnh/JSON nằm dưới `raw/verification/A-before` và `raw/verification/A-after` (ignored).
Không tải asset mới; toàn bộ model/dữ liệu lấy từ repo.

- Seed `48271`, viewport `1280 × 720`, DPR 1, thời gian World/VHS `12 s`.
- Route test thay `randomSeed()` và elapsed **chỉ trong response dev của browser**;
  không sửa production source. Sau khi bắt đầu solo, tạm `started=false`, khóa
  input/camera, ẩn ma thật và HUD để so hình. Không tiến quest, không teleport để
  chứng minh vòng chơi.
- Hai quality `high`/`low`; mỗi cảnh chụp đèn pin tắt/bật (intensity cố định 24).
  Camera và thời gian giữ nguyên giữa trước/sau; low giữ viewport bằng high để
  cô lập thay đổi lighting/quality. Đây không phải test touch/điện thoại.
- Phố: `[1085,1.7,340]` → `[1160,5,340]`.
- Bờ sông: `[1062,1.7,445]` → `[730,20,584]`.
- Ngõ thật OSM Kiệt 21 Lê Hồng Phong: `[200.9,1.7,290.4]` → `[188,1.5,365.4]`.
- Am đầu tiên seeded tại `[446,650]`: camera `[446,1.7,653.4]` → `[446,1.1,650]`.
- Mép ảnh VHS, bầu trời và credit OSM vẫn nằm trong số liệu pixel. Mean luma/black
  percentage là mô tả toàn ảnh, không tự chứng minh người chơi đọc được vật cản.
  Cần xem ảnh để đánh giá kerb, mặt đường, facade, lối vào và độ tối ban đêm.

## Baseline

16 ảnh trước đã lưu; console/page errors: **0** ở high và low.

| Cảnh, đèn tắt | High mean luma / pixel dưới 8 | Low mean luma / pixel dưới 8 |
| --- | --- | --- |
| Phố | 6.8 / 77.8% | 5.9 / 83.7% |
| Bờ sông | 21.5 / 23.3% | 21.6 / 24.1% |
| Ngõ | 11.6 / 60.6% | 10.0 / 67.0% |
| Am | 16.7 / 36.1% | 10.6 / 61.4% |

Ở cả high và low, replay kiểm tra World cũ detach, World mới là instance khác,
seed mới vẫn `48271`, chỉ một `Cầu Sông Hàn` trong scene. Thống kê baseline:
193 city chunks; 136 crossing/23 signal. Thời gian CPU submit render median
high 1.7 ms, low 1.6 ms; **không phải thời gian GPU hoặc FPS thiết bị thật**.

## Sau thay đổi

16 ảnh sau và hai ảnh apparition đã lưu; console/page errors **0** ở high/low.
Đã mở ảnh high/low phố, ngõ và am để đối chiếu trực tiếp: đường viền kerb,
facade/cửa sổ, lát vỉa hè và đồ thờ dễ phân biệt hơn, trời/đường xa vẫn tối.
Bờ sông tăng sáng nhẹ; đèn/LED không cháy trong các camera này. Pixel có luma
trên 245 là **0%** ở cả 16 ảnh sau. Đây là metric toàn ảnh, không phải phép đo
riêng từng LED.

| Cảnh, đèn tắt | High luma trước → sau | High đen trước → sau | Low luma trước → sau | Low đen trước → sau |
| --- | --- | --- | --- | --- |
| Phố | 6.8 → 7.8 | 77.8% → 65.6% | 5.9 → 7.2 | 83.7% → 67.3% |
| Bờ sông | 21.5 → 22.7 | 23.3% → 23.0% | 21.6 → 22.8 | 24.1% → 23.0% |
| Ngõ | 11.6 → 13.3 | 60.6% → 53.8% | 10.0 → 11.5 | 67.0% → 56.3% |
| Am | 16.7 → 18.6 | 36.1% → 27.6% | 10.6 → 13.1 | 61.4% → 43.3% |

Ảnh ghép chỉ resize/đặt cạnh nhau, không chỉnh màu/exposure. Toàn bộ ảnh gốc
đèn bật/tắt nằm cạnh report JSON.

![High trước/sau cùng camera, đèn tắt](../raw/verification/A-after/comparison-high-off.png)

![Low trước/sau cùng camera, đèn tắt](../raw/verification/A-after/comparison-low-off.png)

Replay sau thay đổi vẫn detach World cũ/tạo World mới, cùng seed, chỉ một cầu Hàn
ở cả hai quality. Sau thay đổi: 356 facade có chi tiết, 3892 grille, 57 roof utility.
193 shell chunks high và 127–158 shell chunks low visible trong các cảnh; detail
chunks 17–27 high và 5–7 low. Geometry detail xa được cull theo quality.

Đo 50 frame headless ở camera am, simulation dừng: CPU submit median/p95 high
1.6/2.2 ms, low 1.8/1.9 ms; rAF interval median/p95 high 16.5/17.4 ms,
low 16.7/17.1 ms. Không quy đổi thành FPS GPU/điện thoại. Tổng render sau gồm
các pass EffectComposer: high 361–483 calls / 0.87–1.03 triệu triangles;
low 320–406 calls / 0.85–1.00 triệu triangles (model cầu hiện có là phần lớn).
Baseline renderer.info auto-reset tại mỗi pass nên chỉ ghi pass cuối, không dùng
con số đó để so tổng draw trước/sau.

Apparition thử bằng module riêng trên map thật, không sửa trạng thái ma thật:
nhìn từ `[10,1.62,10]` tới hiệu ứng tại `[31.91,0.02,40.31]`, cách khoảng 37.4 m,
opacity 0.46, hiện ở ngoại vi trái. Cả high/low kiểm tra visible, không đổi
fuses/props/hides/quest-completed/AI pose, nhìn thẳng làm mất hiệu ứng,
cooldown 93.9 s, dispose hai lần vẫn detach an toàn. Ảnh apparition riêng không
tham gia so độ sáng. Module-level test của A kiểm tra thêm chase suppression,
LOS, navigation clearance và reset replay; root quản lý kết quả test riêng đó.

![Apparition riêng — ngoại vi trái, cách 37.4 m](../raw/verification/A-after/high-apparition.png)

Một lần chụp after bị HMR reload trong lúc agent khác sửa runtime; kết quả dở
không được dùng. Full after pass phía trên được chạy lại từ đầu khi code ổn định.

## Test dùng chung — tương thích runtime cũ

Không sửa các script chung. Đã chạy trên checkpoint A:

| Test | Kết quả |
| --- | --- |
| `tools/verify-browser.mjs`, high | PASS sau rerun khi source freeze; 0 lỗi |
| `tools/verify-browser.mjs`, low | PASS; 0 lỗi |
| `tools/verify-multiplayer.mjs` | PASS hai browser contexts PeerJS; 0 lỗi |

High/low: đi bộ tới am đầu khoảng 59 m bằng helper hiện có; nước hồi stamina,
bản đồ hiện/expire, pickup xa/trùng bị từ chối; legacy solo lit=6, power=true,
escaped=true; quay menu/replay đúng. Ambience slider lưu độc lập/qua reload;
offline muted ambience RMS=0, chase layer vẫn độc lập; mô phỏng 240 s không có
chuông nghi lễ lặp. Test âm dạng offline spectrum không chứng minh đã nghe trực tiếp.

PeerJS hai contexts: map/seed/objective đồng nhất, client altar/drop requests sync,
map reveal cho nhóm, water chỉ hồi cho người nhặt, peer sai map version bị từ chối.
Không dùng kết quả này để khẳng định quest/item/tiền/xe mới của B đã sync.
B chưa bàn giao module mới ở thời điểm kiểm tra.

Lần high đầu tiên timeout ở màn end sau khi state đã escaped; script chạy trong
cửa sổ có source thay đổi. Rerun high khi toàn bộ runtime freeze PASS cả end/replay.
Không quy nguyên nhân chắc chắn cho HMR; chỉ sử dụng kết quả full rerun hoàn chỉnh.

## Preview model chưa đặt trong gameplay

Tái lập riêng, không ghi đè ảnh A-before/A-after:

```sh
A_PREVIEW_ONLY=1 node tools/verify-visual-A.mjs
```

`raw/verification/A-previews` có high/low cho miếu một gian xuất bằng
`buildShrineHall` và MonsterView hair/reveal. Preview hall tại spawn chỉ tồn tại
trong browser test; assert fuses/props/hides không đổi. Đây là model hư cấu, chưa
được B chọn tọa độ/collider/quest, không có bằng chứng địa điểm thật hay placement
sẵn sàng. Đèn pin bật để kiểm tra vật liệu/geometry trong preview hall.

![Miếu một gian — model-preview, chưa đặt live](../raw/verification/A-previews/high-hall-model-preview.png)

MonsterView preview gọi reveal/attack animation rồi hướng camera vào vị trí mặt
skinned thực tế; không gọi death/host kill hoặc Game.startJumpscare, không thay AI.
Assert face/jaw visible, reveal amount=1 và không tạo Game.jumpscare. Đây là kiểm tra
model/pose; không chứng minh timing/framing jumpscare trong trận. Preview reveal
tắt đèn pin để thấy chất liệu mặc định. Sau vòng review cuối, đã mở lại high/low:
không còn mảng cap đen cắt trán, miệng không bị chin sphere che, màn tóc thu hẹp.
High đọc rõ mắt/miệng hơn; low không có pool light nên mặt còn tối, mắt/miệng
chỉ là silhouette mờ. Cần đánh giá trực tiếp jumpscare trên low/thiết bị thật.

Preview đã chụp lại lần cuối sau sửa reveal lean và anchor giới hạn của
`MONSTER_REVEAL_FRAMING` (minY 1.78 m / maxZ 0.025 m), cùng bản VHS giảm
nhiễu/độ lệch chỉ khi hit. High/low đều PASS face/jaw visible, reveal amount=1,
Game.jumpscare vẫn null, browser errors=0. Đã mở lại hai ảnh: mặt/miệng không
bị cap/jaw che; low vẫn tối khi tắt đèn pin. Bộ A-before/A-after không ghi đè.

Root kiểm tra riêng `tools/verify-horror-jumpscare.mjs` bằng
Game.startJumpscare/updateJumpscare thực tế, bốn mốc 0.12/0.32/0.70/1.10 s,
high/low và hit postfx thật. Kết quả của test đó do root bổ sung sau khi hoàn
thành; không lấy camera preview tự hướng vào mặt để chứng minh Game lunge,
không coi trigger trực tiếp là bằng chứng host/network death hoặc quest mới.

![MonsterView reveal — model-preview riêng](../raw/verification/A-previews/high-monster-reveal-preview.png)

## Giới hạn bằng chứng

- Browser headless local Chromium 1234; chưa chứng minh GPU/phone thật, điều khiển
  touch, voice hoặc mạng hai thiết bị. CPU submit và rAF headless chỉ là proxy.
- Chụp cảnh/replay không chứng minh co-op hoặc toàn quest mới của B. Vòng sáu nhang
  cũ không được dùng làm bằng chứng cho vòng truyện/xe mới.
- Mute toàn bộ audio khi chụp; script này không khẳng định đã nghe âm trực tiếp.
  Kiểm chứng âm có hồ sơ riêng của A.
- Footprint/collision được kiểm tra bằng test riêng của A và dữ liệu site B;
  ảnh chỉ cho thấy hình học/lối tiếp cận từ camera, không thay cho test collision.


## Kiểm tra root bổ sung ở bản character cuối

`tools/verify-horror-jumpscare.mjs`: PASS seed48271 high/low, direct-trigger
Game.startJumpscare/updateJumpscare. Mọi frame0.12/0.32/0.70/1.10s có mặt trước
camera, center trong frustum, reveal hữu hạn,0browsererror. Freeze simulation
rồi gọi hook gốc; route test cho post dùng hit/fear của Game khi render frozen.
Không đổi camera/root lunge runtime. Bản đầu test phát hiện mặt xuyên camera và
rơi xuống khỏi khung; characters đã sửa reveal lean/anchor, post giảm hit-only
chroma/displacement/grain. Ảnh/report cuối raw/verification/A-jump; audio muted,
không chứng minh host kill tự nhiên hoặc quest mới. Captures thường hit0 không
đổi nên bộ matched trước/sau giữ nguyên giá trị.

`tools/verify-visual-lifecycle.mjs`: PASS đường replay main thật,3round cùngseed,
low/touch emulation. Resource counters luôn514geometries/52textures; oldWorld/
oldMonster/apparition dispose và instance mới mount đúng,0errors. Report riêng
A-lifecycle-report.json. Test production local `verify-built.mjs` PASS bản build
cuối, tải JSON200,solo/HUD/map, không dev hook và JSON503 hiển thị lỗi đúng.
