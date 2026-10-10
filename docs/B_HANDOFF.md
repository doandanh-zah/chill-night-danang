# B — Nội thất và chuỗi nhiệm vụ dài hơn (09/10/2026)

Branch: **`codex/interiors-quests`**, base **`origin/main@3a77510`** lúc bắt đầu.
Worktree riêng: `../backrooms-game-interiors`.
PR: [#5 — OSM interiors + cooperative ferry quest](https://github.com/doandanh-zah/chill-night-danang/pull/5).
Implementation commit: `44be5e5`. Commit không có tên/co-author AI.

## Sửa replay, nhịp ma và spectator — 10/10/2026

Branch `codex/round-replay-chase-spectator`, base `origin/main@2b9764e`.
Schema hiện tại `gameplay-5-round-lifecycle`: start/ready/go phải có round ID.
Giữ ready đến sớm, hủy phần tải/timer ván cũ, không để fullscreen chặn loading.
Ma cảnh báo 1,6 giây; chase tối đa 22 giây (cuối ván 18), rồi nghỉ tối thiểu
32 giây (cuối ván 18). Nhạc bật/tắt theo đúng người bị nhắm. Spectator xem qua
mắt/đèn pin đồng đội, có nút chuyển người và bỏ qua người đã chết/rời.
Quest graph không đổi; không sửa hằng số đèn pin của D.
Chi tiết repro, thông số và kiểm chứng ở
[ROUND_REPLAY_CHASE_SPECTATOR.md](ROUND_REPLAY_CHASE_SPECTATOR.md).

## Cập nhật tích hợp F/E/D/C — 09/10/2026

PR #5 nay bao gồm F + patch spawn qua merge commit; schema chung là
`gameplay-4-party-interiors`, `MAX_PLAYERS=8`. Cả LocalPlayer và remote placeholder
đã dùng `partySpawnOffset`; đèn pin giữ 46 và các hằng của D để D merge sạch.
Interiors chỉ chọn OSM thật, dùng spatial index cho các vật cản infill của C.
README/DESIGN/story bible cập nhật 1–8 người. Các test schema không khóa vào tên
version cũ; map kiểm cả tủ nhà sau khi mở cửa. Chi tiết bản thử gộp và giới hạn ở
[INTEGRATION_HANDOFF.md](INTEGRATION_HANDOFF.md).

Phần kết quả dưới đây mô tả checkpoint PR E ban đầu, trước lần tích hợp này.

## Đã làm trong đợt này

- [Quest graph mới](QUEST_GRAPH.md), story bible cập nhật trước code.
- Seeded 2–4 footprint OSM thật, luân phiên bờ Đông/Tây; một tầng, ba phòng,
  cửa khóa/cửa phòng, collision chính xác, tủ trốn, góc tối. `src/interiors.js`
  xuất dữ liệu qua `level.interiors` để C chừa đúng mặt tiền và đường tới cửa.
- Sổ và chìa ở bến thay đèn. Đủ chứng cứ mỗi nhà mới mở chìa nhà sau; bàn nhà
  cuối ghép sự kiện theo thư; ghép sai rung chuông để ma nghe. Đèn chỉ nhận sau
  khi ghép đúng. Giữ dây chuông đồng thời do host xác nhận trước khi về am.
- Dẫn đường, journal VI/EN, UI ghép thứ tự bằng chuột/touch/Enter+Tab; nhật ký
  giải phóng pointer lock mà không mở menu pause. Đóng bằng J/Escape hoặc nút.
- Schema `gameplay-3-interiors`; snapshot khôi phục cửa, key, budget, chứng cứ và
  tiến độ. Tri thức chung không mất; chìa/kẹp/đèn có carrier và rơi khi chết/rời. Người đứng sẵn ở nhà kế không thể dùng chìa từ xa.
- F contract đã nhận: `difficultyFactor(n)=1+0.08*(clamp(floor(n),1,8)-1)`.
  QuestState dùng export của F khi tích hợp và có fallback cùng công thức trên
  main hiện tại. Budget đóng băng theo roster; quorum tối đa 4 dây và giảm theo
  người còn sống để không softlock. Config của PR này chỉ đổi version.
- Không đưa WIP config/net/voice/main/monsterAI của F vào commit. Không sửa hằng
  đèn pin của D hay file render/facade của C. Khi checkout chung bị chuyển sang
  branch F, phần B đã được chuyển sang worktree riêng và gỡ đúng patch B khỏi
  checkout chung, giữ nguyên WIP F.

## Kiểm chứng mới

Các bài dưới đây đều pass trên mã cuối, Chromium 1234 / Playwright,
server riêng cổng 5193. Báo cáo và ảnh ở `raw/verification/B-*` (gitignored).

| Kiểm tra | Kết quả |
|---|---|
| `npx vite build` | Pass, không warning; JS 1.120 kB / gzip 317,5 kB |
| `node tools/verify-quest-logic.mjs` | Pass 5 seeds: placement deterministic, cửa/phòng reachable, host/client replay, key carrier/drop/recover, budget, cord lease/reset/quorum, xe và director |
| `node tools/verify-gameplay-solo.mjs` | Pass seed 42, 3 nhà: 5.414 m đạp + 306 m đi bộ; 1.069,2 s simulation (~17,8 phút), dawn/escape/power, 0 teleport/error; 1 crash, 4 lần lùi xe bằng input thật |
| `node tools/verify-gameplay-coop.mjs` | Pass 3 PeerJS contexts: 3 nhà × 4 mảnh, người không mang chìa bị từ chối, đồng bộ cửa, 3 người/3 dây đồng thời, buông tay reset; repair snapshot, chết/rời rơi đồ, gate schema cũ; 0 console error |
| `node tools/verify-gameplay-ghost.mjs` | Pass host warp và client đồng bộ (sai lệch 0,1 m tại mẫu đo), apparition gọi audio/shown/fear; 0 console error |

Solo đi qua collision thật và hoàn thành journal puzzle bằng Enter/Tab. Touch
844×390 giữ E, đạp 8,1 m, phanh 0 km/h và mở journal pass. Ghost bị đóng băng
trong route test; không teleport trong solo. Co-op có teleport setup được liệt kê
trong report, không dùng nó để khẳng định thời lượng chạy thực tế. Ghost suite
riêng kiểm AI/đồng bộ/apparition, không phải một ván đầy đủ có ma hoạt động.

## Chưa xác nhận / tích hợp cần giữ rõ

- Mục tiêu 15–25 phút cần playtest có ma thật với 1/2/4 người. Route 3 nhà đóng
  băng ma đo 17,8 phút; seed 2 nhà trước đó gần 14 phút. Chưa có thống kê
  playtest người thật hoặc cam kết mọi seed nằm trong khoảng này. Không dùng delay giả để khóa thời lượng.
- F mở lobby 8 người trong PR riêng; B standalone vẫn theo giới hạn 4 của base.
  Sau merge F giữ version `gameplay-3-interiors`; xem QUEST_GRAPH.md để ghép
  factor và budget. LocalPlayer spawn 5–8 thuộc phần tích hợp của E/F, không sửa
  player.js ngoài sở hữu của B ở PR này.
- C cần bỏ dựng facade cho các OSM ID trong `level.interiors`; lớp tương thích
  hiện lọc triangles ở city chunks để cửa không bị facade cũ che. Cần kiểm lại
  sau khi C thêm ban công/chậu cây/collider. Các phòng/cửa là hư cấu, chỉ footprint
  thật; chưa có tầng lầu.
- Chưa điện thoại thật, hai máy/mạng khác nhau, voice hay FPS GPU. Kiểm tra
  browser/headless trên máy đang đồng thời chạy test F 8 contexts rất nặng;
  timeout tải trang tăng tới 120 s, các assertion gameplay giữ nguyên.

---

# Bàn giao cũ — đã được thay bằng graph ở trên

Ngày 09/10/2026. Branch **`codex/danang-gameplay-story`** (worktree riêng
`../backrooms-game-B`), tách từ mốc chung `296f569`. Không sửa file của A, không
deploy, không tải asset/dữ liệu mới. Commit xem `git log codex/danang-gameplay-story`.

Đọc kèm: [STORY_BIBLE.md](STORY_BIBLE.md) (truyện + quest graph),
[STORY_SOURCES.md](STORY_SOURCES.md) (nguồn, phân loại lời đồn/tín ngưỡng/hư cấu),
[DESIGN.md](../DESIGN.md) (vòng chơi mới).

## 1. File đã đổi

| File | Nội dung |
|---|---|
| `src/quest.js` (mới) | `QuestState`: stage, ví nhóm, kẹp tóc/đèn (người giữ/rơi/châm), xe (khóa/người lái/slot), journal; `validate()` cho host, `apply()` event-sourced, `snapshot()/restore()`, `targets()` cho dẫn đường |
| `src/quest-sites.js` (mới) | Đặt seeded: túi, máy bán nước, rack 4 xe, bến đò bờ Đông + 3 chỗ lục, am của má Thu bờ Tây, 1–3 điểm thả đèn ở mép sông |
| `src/bike.js` (mới) | Vật lý xe: đạp/đạp mạnh/phanh/lùi, lái theo tốc độ, va chạm hai bánh, dốc theo `heightAt`, đâm mạnh dừng hẳn; chỗ xuống xe an toàn; collider xe đỗ |
| `src/quest-props.js` (mới) | Model procedural: xe đạp thuê, rack + biển + hộp tiền, máy bán nước, túi ướt, nhà chờ đò + thùng gỗ/thuyền thúng/tủ, kẹp tóc, đèn hoa đăng (cầm/rơi/trôi) |
| `src/game.js` | Request/event quest, snapshot sửa trạng thái, lái xe local, hold-action, journal/inventory/objective HUD, rơi đồ khi chết/rời, heartbeat 10 s, hook âm |
| `src/level.js` | Bỏ đặt 6 bàn thờ; gọi `placeQuestSites`; `L.fuses` còn 1 am (`role: 'mother-shrine'`); tiền rơi; collider đồ quest; `L.dynamic` (xe đỗ); `los()` an toàn trước khi có collider |
| `src/monsterAI.js`, `src/config.js` | `MONSTER.chaseBike = 6.3`; `GAMEPLAY_VERSION = 'gameplay-1'`; bỏ `FUSE_COUNT` |
| `src/net.js` | Gate `gameplay` trên hello/lobby/start; peer khác schema bị từ chối như lệch map |
| `src/input.js`, `src/navigation.js`, `src/drops.js` | Giữ E (`interactHeld`), J nhật ký; dẫn đường theo mục tiêu đã biết, minimap xe/chỗ trốn; drop tiền |
| `index.html`, `src/style.css`, `src/i18n.js` | Ví/đồ, nút + bảng Nhật ký, thanh giữ, HUD xe, layout điện thoại; toàn bộ chuỗi VI/EN mới, How-to mới |
| `DESIGN.md`, `README.md` | Vòng chơi/truyện/điều khiển/tiền-xe mới, lệnh test B |
| `docs/STORY_*.md`, `docs/B_HANDOFF.md` | Nguồn, story bible, bàn giao |
| `tools/verify-quest-logic.mjs`, `tools/verify-gameplay-{solo,coop,perf,driver}.*` | Test riêng prefix B |

## 2. Contract cho A (không cần sửa file B để chạy)

### Trạng thái đọc được (B là nguồn sự thật)

```js
game.quest.stage      // 'arrive'|'bike'|'search'|'shrine'|'call'|'release'|'dawn'
game.quest.threat     // 0..6 (arrive 0, bike 1, search 2, shrine 3, call 4, release 6)
game.quest.hunting    // true ở 'release' (ma săn cả nhóm)
game.quest.items      // { hairpin:{holder,ground,x,z}, lantern:{holder,ground,x,z,lit} }
game.quest.bikes      // [{id,x,z,yaw,locked,rider,slot}]
game.quest.sites      // { bag, machine, station, ferry:{x,z,nx,nz,containers[]}, shrine, release[] }
game.riding           // null hoặc {id, pose:{x,z,yaw,speed}} của người chơi local
```

main.js WIP của A đã truyền `questStage: game.quest?.stage` vào `world.updateHorror` —
tương thích. Gợi ý nhịp apparition/âm theo stage ở STORY_BIBLE mục 8; có thể dùng
`sites.ferry`/`sites.shrine` để đặt bóng ở bến hoặc gần am.

### Điểm nghi lễ (A dựng model)

- `level.fuses = [{ id: 0, role: 'mother-shrine', style: 'shrine', cell, x, z, nx, nz, rot }]`.
  World của A dựng model từ mảng này như trước (`buildAltars`/`shrines.js` dùng `style`, `id`).
- B gọi `world.collectFuse(0)` khi nghi lễ gọi tên xong (nhang cháy) và `world.setPower(true)`
  khi thả đèn (có điện, Rồng phun lửa). Không còn 6 lần `collectFuse`.
- Footprint hiện tại: `SITE_SIZE.shrine = 1.3 × 1.15` qua `wallSite` (mặt quay ra phố),
  collider 0,7 × 0,7, tiếp cận phía trước 0,8 m. **Yêu cầu A:** đây là *am thờ nhỏ ven
  sông của một gia đình* (không phải đình/chùa): bát nhang, khung ảnh cô gái áo dài
  trắng đã mờ, chỗ đặt vật kỷ niệm, khói. Nếu model cần lớn hơn, gửi kích thước
  clearance/collider/approach mới; B đổi `SITE_SIZE.shrine` trong `src/quest-sites.js`.
- Hook tùy chọn: `world.questAnchors = { shrineOffering: {x, y, z} }` → kẹp tóc đặt đúng
  lên bàn thờ (mặc định y = mặt đất + 1,1 m trước am).

### Model xe/trạm/máy/bến (B sở hữu)

`new QuestProps(world, quest)` trong `Game` gắn mọi thứ dưới `world.group` bằng
`world.add()` và material `world.mat()` (dùng lightmap của A) ⇒ `World.dispose()` đã
giải phóng; **không cần sửa `world.js`**. A chỉ cân ánh sáng/material nếu muốn. Không
tạo đèn thật; máy bán nước/bến đò dùng `level.light` (ON/FLICKER) để lightmap sáng nhẹ.
Mesh tĩnh được gộp theo material (184 → khoảng 120 mesh cho toàn bộ đồ quest).

### Âm (A cung cấp, B kích hoạt)

B đang dùng mẫu âm sẵn có qua `audio.play`. Nếu A thêm
`audio.questCue(name, info) → true` thì âm của A thay mẫu cũ, không cần sửa game.js:

| `name` | Khi nào | `info` |
|---|---|---|
| `bag`, `machine`, `rent`, `mount`, `park`, `dock`, `ferry`, `search`, `take`, `drop`, `place`, `call`, `release` | Mỗi event quest (một lần mỗi peer) | `{ ev, mine, stage, sites }` (`ev.holds` khi search) |
| `call-hold` | Mỗi 0,8 s khi đang giữ E gọi tên | `{ t, need }` |
| `bike-chain` | Mỗi ~3,2 m đạp | `{ sprint, speed }` |
| `bike-crash`, `bike-bump` | Va chạm mạnh/nhẹ | `{ speed }` |

Đề xuất âm: tiếng gõ/nhang/gió hữu cơ cho `call`, nước vỗ gỗ cho `ferry`, xích xe nhỏ
không lặp gây ồn. Âm chase/jumpscare giữ nguyên của A.

### Version

`GAMEPLAY_VERSION` (`src/config.js`) được `net.js` đóng dấu vào `lobby`/`start` và kiểm
trong `hello`. Peer cũ/khác schema nhận `{t:'reject', reason:'map'}` → main.js hiện
lỗi phiên bản như cũ. `MAP_VERSION` của A **không cần đổi**. Khi đổi schema quest/xe,
tăng chuỗi này.

### Test dùng chung (đã cập nhật trên `main` theo yêu cầu chủ dự án)

| Test | Thay đổi |
|---|---|
| `tools/verify-map.mjs` | 1 am (`role: 'mother-shrine'`); túi ≤ 30 m, am ≤ 420 m; mọi điểm quest reachable; fingerprint gồm `L.quest` |
| `tools/browser-gameplay-checks.js` | Dẫn đường ban đầu chỉ biết túi; đi bộ thật tới prompt `bag`; bản đồ giấy hết hạn |
| `tools/verify-browser.mjs` | Luồng solo = `playFullRound` (đi bộ/đạp xe thật, 0 teleport, ma đóng băng); replay kiểm 1 am, stage `arrive`, ví 0 |
| `tools/verify-multiplayer.mjs` | Client mở túi thay cho thắp nhang; hai peer cùng `L.quest`, cùng người giữ kẹp tóc |
| `tools/browser-audio-checks.js`, `tools/verify-built.mjs`, test `verify-visual-*`/`verify-horror-*` của A | Không phụ thuộc 6 bàn thờ, không đổi |

## 3. Kết quả kiểm tra (09/10/2026, máy chủ dự án, Chromium headless Playwright)

| Lệnh | Kết quả |
|---|---|
| `npx vite build` | Pass; JS 1,07 MB / gzip 299 KB (trước 1,01 MB / 280 KB) |
| `node tools/verify-quest-logic.mjs` | Pass. 5 seed deterministic; túi 12 m, máy 36 m, rack 40–48 m, bến 756–764 m, am 228–232 m theo đường đi; footprint sạch; reducer: bag/máy/search 1 lần, 3 người tranh 1 lượt thuê, chết/rời làm rơi kẹp tóc/đèn (đèn vẫn cháy), replay event = snapshot host. Ma đuổi người đi xe 6,3 m/s vs đi bộ 4,4 m/s. Xe đạt 6,4 m/s sau 2,0 s, phanh 0,7 s, 20 s đâm tường không bánh nào lọt vào nhà/nước, xuống dốc giữ tốc hơn lên dốc |
| `tools/verify-gameplay-solo.mjs` (desktop 1280×800, high) | Pass. **Một ván trọn vẹn bằng đi bộ + đạp xe thật qua collision**: mở túi (giữ E) → 3 tờ tiền → lắc máy → thuê → đạp 742 m qua mặt Cầu Rồng tới bến (117 s) → xuống xe → lục 3 chỗ → lên lại xe → đạp về am → đặt kẹp tóc → gọi tên (giữ 4 s) → đi bộ ra sông thả đèn → thắng, màn kết “THU ĐÃ VỀ BẾN”. Tổng đạp ~1,6 km / ~260 s, đi bộ 90–170 m, 0 crash, **0 teleport**, 0 lỗi console. **Ma bị đóng băng** trong lượt này |
| cùng script, điện thoại 844×390 touch/low | Pass. Giữ nút E bằng touch thật (CDP) mở túi; nút E thuê xe; joystick đẩy lên đạp xe đi ≥ 8 m (29 km/h), kéo xuống phanh dừng; chạm E xuống xe; nút Nhật ký. Không chồng lấn MIC/II/Bản đồ/Nhật ký/mục tiêu/nút hành động; nhật ký mở không che nút. Đi bộ tới túi/tiền/rack bằng driver (không teleport) |
| `tools/verify-gameplay-coop.mjs` (3 context PeerJS thật) | Pass. Peer `gameplay-0` bị từ chối; 3 peer cùng quest sites; client mở túi, bag lặp không đổi seq; hai client nhặt cùng tờ tiền → 1 lần cộng, ví giống nhau; 3 người cùng trả tiền với 20.000đ → đúng 2 xe; client đạp 26–37 m qua collision, host và client kia thấy xe đúng vị trí; client bị “rơi” 1 event `park` → snapshot sửa lại khớp host; client chết khi đang lái + giữ kẹp tóc → xe đỗ lại, kẹp tóc rơi tại chỗ, client khác nhặt; client đóng tab khi đang lái + giữ kẹp tóc → host phát hiện sau 12,7 s (heartbeat), xe đỗ, kẹp tóc rơi, host nhặt. 0 lỗi console. Một lượt chạy trước đó hỏng vì server tín hiệu PeerJS công cộng mất kết nối; chạy lại pass |
| `tools/verify-gameplay-perf.mjs` | Chạy được nhưng **số không dùng được**: Chromium headless trên máy này chỉ ~3–7 FPS (render phần mềm). Chưa có số FPS thực |

**Thử merge với A (`898513a`):** `git merge-tree` không xung đột; bản merge tạm build pass và
`verify-quest-logic` pass; `shrines.js` của A giữ footprint 1,3 × 1,15 khớp `SITE_SIZE.shrine`.
Chưa chạy test browser trên bản merge (đó là bước tích hợp của A).

**Phần dùng teleport:** chỉ trong test co-op để xếp nhiều người vào vị trí (`a@bag`,
`a@note`, `host@station`, `a@bike`, …, liệt kê trong `raw/verification/B-gameplay-coop-report.json`).
Đi bộ/đạp qua collision được chứng minh ở test solo. Cái chết trong test co-op là event
`kill` của host (giống khi ma bắt), không phải ma thật đuổi. Ảnh/JSON ở `raw/verification/B-*` (gitignored).

## 4. Giới hạn còn lại — nói rõ

- **Chưa thử thiết bị thật:** chưa điện thoại thật, chưa hai máy/mạng khác nhau, chưa voice,
  chưa đo FPS GPU. Headless chạy chậm nên game-time chậm hơn thời gian thật (dt bị kẹp 0,05 s trong main.js).
- **Chưa playtest có ma:** route test đóng băng ma. Cân bằng ma vs xe (6,3 vs 6,4/8,2 m/s),
  độ khó lúc săn và độ dài ván (~5 phút chỉ di chuyển, ước 10–15 phút khi phải trốn) cần chơi thật.
- **Hình:** am là placeholder cũ của A; người chơi khác khi đi xe là model đứng idle trên yên
  (chưa có pose đạp); không có hoạt ảnh lên/xuống xe; tay lái góc nhìn thứ nhất tối.
- **Âm:** dùng mẫu cũ (creak, metalhit, bell, moan…) — chưa phải bộ âm nghi lễ/xe mới của A.
- **Địa hình:** hai bên ramp Cầu Rồng có bậc độ cao đột ngột (người đi bộ vốn “bước” lên
  vài mét); xe bỏ qua dốc ở chỗ gián đoạn này để không kẹt. Nên có lan can/collider dọc mép ramp (phần A).
- **Co-op:** heartbeat 10 s im lặng ⇒ host coi client đã rời (tránh kẹt khi PeerJS không báo
  `close` kịp; trước khi có heartbeat, lượt thử mất khoảng 60 s); mạng chập chờn > 10 s sẽ bị loại khỏi ván. Xe đang chạy đi
  xuyên qua người khác/xe khác đang chạy (chỉ xe đỗ là vật cản). Không có phím thả đồ thủ công
  (đồ chỉ rơi khi chết/rời). Ai cũng lấy được xe đã mở khóa, không “giữ chỗ” cho người trả tiền.
- **Truyện:** một kết thúc; journal tĩnh; nguồn lời đồn đô thị Đà Nẵng còn mỏng (xem STORY_SOURCES mục 2).
- Hold-action được host kiểm vị trí khi hoàn tất, không kiểm thời gian giữ (client sửa đổi có thể giữ ngắn hơn).

## 5. Cập nhật sau playtest của chủ dự án (09/10/2026)

Phản hồi: quá dễ, gặp ma quá ít, bóng trắng cần tiếng đáng sợ hơn.

- **Đạo diễn chạm trán** (`src/monsterAI.js` `direct()`, hằng `DIRECTOR` trong `src/config.js`):
  không ai trong 32 m quanh ma và ma không đuổi ⇒ sau `gap[threat]` giây (48 → 16; săn: 12)
  ma hiện lại cách một người chơi 28–50 m, ưu tiên khuất tầm nhìn và phía trước hướng đi,
  chỗ trống thì sau lưng/chỗ tối, rồi lần tới vị trí đó. Snapshot thêm `m.w` (số lần hiện
  lại) để client nhảy thẳng tới chỗ mới thay vì lướt xuyên nhà.
- **Khó hơn:** grace 45 → 30 s; wander 1,5 → 1,8, investigate 2,6 → 3,0, chase 4,3 → 4,5
  (+0,15/threat), hunt 5,3 → 5,5 m/s; tầm nhìn 16 → 18 m; bám dấu 2,0 → 2,6 s; thính hơn theo threat.
- **Tiếng bóng trắng:** `Game` phát `audio.event('apparition', {pos})` khi apparition của A
  hiện (trước đây không ai gọi nên bóng im lặng); `audio.event('apparition')` trong
  `src/audio.js` (file A) đổi thành `apparition()` nhiều lớp từ bản ghi sẵn có: hơi thở sát tai,
  tiếng thịch trầm, tiếng rú chậm và tiếng rít tại chỗ bóng đứng. Sửa file A theo yêu cầu trực
  tiếp của chủ dự án; A có thể thay bộ âm khác qua cùng tên event.
- Kiểm tra: `verify-quest-logic` (ma hiện lại 48 s/20 s/34 s khi đứng yên giữa công viên, đúng
  tầm, khuất hoặc sau lưng), `tools/verify-gameplay-ghost.mjs` (host + client: ma hiện cách
  41 m, client lệch 0,26 m; bóng trắng phát tiếng tại vị trí nó), cộng `verify-map`,
  `verify-multiplayer`, `verify-browser`, `verify-gameplay-solo` pass. **Chưa nghe bằng tai**
  và chưa playtest lại độ khó; số liệu là điểm xuất phát để chỉnh tiếp.
