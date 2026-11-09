# Mở đầu “Đêm chưa qua” — Phase 0 / Phase 1

Ngày: 10/10/2026. **Phase 0 và Phase 1 đã hoàn tất; Phase 2 cũng đã triển khai**,
chi tiết trong [DREAM_GAMEPLAY_PHASE_2.md](DREAM_GAMEPLAY_PHASE_2.md).

## Phase 0 — đọc code và xác định ranh giới

Đã đọc `HANDOFF.md`, `DESIGN.md`, `README.md`, `docs/WORK_SPLIT.md`,
`docs/STORY_BIBLE.md` và luồng thực thi liên quan trong main/game/net/input/audio,
quest/sites/props/drops/level, world/dragon/characters, các bài verify solo/co-op.

- Vite + Three.js, PeerJS dữ liệu hình sao; host giữ quest/AI/tiền/item/xe.
- `startRound` dựng Game; `ready → go → Game.begin` là cổng mô phỏng.
  `begin` bật HUD/ambience và bắt đầu đồng hồ; trước đó không được nhận hành động quest.
- Render loop có worker dự phòng khi tab ẩn. Opening phải có đồng hồ riêng và
  dừng khi ẩn; không tăng `game.elapsed`/grace hoặc cập nhật AI.
- Gameplay trước thay đổi: `arrive → bike → search → shrine → call → release → dawn`.
  Túi được đặt 6–22 m trong LOS spawn, máy nước 22–80 m, trạm xe 26–120 m;
  tiền khởi đầu quanh máy nước. Đây là các điểm cần thay ở Phase 2.
- Kết trước thay đổi là bảng kết quả/thoát của người còn sống. Hai cảnh thức dậy,
  nguyên nhân vòng lặp và việc cả nhóm được cứu thuộc Phase 2.
- Checkout có WIP map/ánh sáng/đầu rồng/interpolation và gameplay từ phiên khác.
  Không reset, stash, stage, commit, push hoặc deploy các thay đổi đó.

## Phase 1 — opening đã triển khai

Hoạt cảnh **3D chạy trực tiếp bằng Three.js**, 54 giây, 7 shot. Không tải asset mới,
không thêm thư viện, không cần phát video mạng. Tái sử dụng GLB Cầu Rồng đã có và
đã ghi credit; geometry/material/texture mới có quyền sở hữu và cleanup riêng.

| Giây | Cảnh | Chức năng truyện |
|---|---|---|
| 0–9 | Phòng khách, chăn nệm theo số người, bàn trà, hành lý, quạt, cửa sổ nhìn ra sông | Có lý do cả nhóm đang ở đây: thuê nhà trong một chuyến đi |
| 9–17 | Tấm ảnh cũ, năm 1998 và chiếc kẹp tóc | Gieo chi tiết để nhận ra Thu ở các phase sau |
| 17–24 | Điện thoại 02:17, tiếng động phía sông, quạt dừng | Sự kiện đánh thức và thúc đẩy đi kiểm tra |
| 24–33 | Bóng áo trắng dưới cửa sổ, thoáng hiện rồi biến mất | Dẫn sự chú ý về bờ sông |
| 33–40 | Cửa mở, camera đi ra, tiếng bước chân | Chuyển từ căn nhà ra ngoài |
| 40–48 | Túi bên ghế, vệt nước dẫn về nhà; cửa đóng sau lưng | Vật phẩm có ngữ cảnh, chưa tự nhặt/hoàn thành quest |
| 48–54 | Nhìn ra sông rồi chuyển cảnh | Dẫn vào gameplay kiểm tra túi; thành phố chỉ mất điện khi người chơi mở túi |

Bối cảnh ngoài cửa sổ là **film set thu nhỏ**, không phải bản dựng địa lý OSM 1:1.
Không thay map/va chạm ngoài gameplay. Ảnh Thu là hình vẽ canvas nguyên bản;
hiệu ứng âm dùng SFX có sẵn và tiếng gió tổng hợp. Lời gọi được truyền qua phụ đề
và âm gợi ý, chưa có diễn viên đọc thoại.

## Vòng đời, điều khiển và co-op

- Solo: loading → opening → gameplay. Có thể xem hết, bấm Bỏ qua hoặc Escape.
- Co-op: từng người xem/bỏ qua riêng, sau đó chờ tất cả người trong phòng hoàn tất.
  Host chỉ gửi `go` sau khi bản thân và toàn bộ roster đã ready.
- `ready`/`go` gắn seed vòng hiện tại; ready từ người ngoài roster hoặc vòng cũ bị bỏ.
  `GAMEPLAY_VERSION = gameplay-5-dream` chặn peer chưa có opening/quest mới.
- Quest/request/state không được xử lý trước `Game.begin`.
- Nút về menu vẫn dùng được khi xem hoặc chờ; hostlost đi qua cleanup hiện có.
  Người rời phòng không chặn người còn lại đã xem xong.
- Phụ đề VI/EN, nút cảm ứng tối thiểu 44 px, focus hiển thị, Tab giữ trong opening.
- `prefers-reduced-motion` khóa camera mỗi shot và dừng quạt; có nút đổi thủ công.
  Không có flash trắng/strobe. Tab ẩn dừng timeline và tắt tiếng opening.
- Audio theo Volume/Ambience hiện có, không đổi voice chat. Menu/replay/hoàn tất
  dừng source, ngắt node âm, hủy listener, dispose tài nguyên riêng.
- Film set gom hàng trăm hộp tĩnh thành InstancedMesh theo material. Không chạy
  renderer thứ hai và không dispose geometry GLB dùng chung với game.

## File thay đổi trong phạm vi opening

Mới: `src/opening-timeline.js`, `src/opening-scene.js`, `src/opening.js`,
`src/opening.css`, `tools/verify-opening.mjs`, tài liệu này.

Tích hợp hẹp: `src/main.js` (cổng lifecycle/render), `index.html` (overlay),
`src/i18n.js` (phụ đề và feed chuyển cảnh), `src/config.js` (version handshake).
Các diff khác trong working tree không phải toàn bộ do checkpoint này tạo.

## Kiểm chứng

- `npm run build`: pass.
- `node tools/verify-quest-logic.mjs`: pass, 5 seed, reducer/xe/ghost.
- `npm run verify:map`: pass, 3 seed, deterministic/route/collision contracts.
- `tools/verify-opening.mjs`: xem báo cáo browser tại
  `raw/verification/opening/report.json` và ảnh các shot cùng thư mục.

Dev server checkout chung bị reload khi phiên khác sửa map. Browser verification
opening dùng bản sao cố định ở `raw/verification/opening/snapshot` (ignored),
asset và dependency dùng symlink đến bản local đã có. Đây là Chromium trên một
máy; không thay cho nghe audio, FPS/nhiệt hoặc voice trên điện thoại/2 máy thật.

Chạy lại (có Playwright local):

```sh
DANANG_URL=http://127.0.0.1:5181 \
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs \
DANANG_CHROMIUM=/absolute/path/to/chromium \
node tools/verify-opening.mjs
```

## Nối sang Phase 2

Gameplay bắt đầu trước cửa căn nhà vừa rời khỏi; túi ở mép sông cách đó khoảng
100–116 m theo 5 seed đã kiểm. Opening không tự nhặt túi hoặc bật AI. Cả hai kết
dùng lại căn nhà để người chơi nhận ra mình đã quay về đâu. Xem tài liệu Phase 2
cho graph, luật giấc mơ, kinh tế, phương tiện và bằng chứng browser riêng.
