# Party scaling — kiểm chứng 09/10/2026

Base `3a77510`, Chromium 151 / Playwright, PeerJS thật qua public PeerServer,
WebRTC thật giữa browser context tách biệt trên **một máy**. Không mock Peer,
DataConnection hoặc MediaConnection. Số liệu machine-readable:
[PARTY_VERIFICATION.json](PARTY_VERIFICATION.json).

## Pass

- `npm run build`.
- `node tools/verify-quest-logic.mjs`: baseline quest/bike/director, 5 seed.
- `node tools/verify-party-scaling.mjs`: 98 so sánh tốc độ solo với code gốc,
  100 tình huống nhìn/nghe solo, perception/cyclist/director cho 1–8 người;
  spawn helper 5 seed không va chạm, min separation 0.8501 m.
- `node tools/verify-party-peerjs.mjs`: 6 context → 15 cặp voice; 8 context →
  28 cặp, 7 media call/người, 7 data connection ở host. Ba handshake tranh
  hai slot: đúng hai vào, một bị từ chối đầy. Roster/index 0–7 đồng nhất.
- Phản hồi `peer-unavailable` thật từ PeerServer không hủy host Peer.
  Client gameplay cũ bị chặn. Rerender không tạo call trùng; đóng call nối lại;
  rời/vào lại lobby tái sử dụng slot; heartbeat dọn slot tab đã mất.
- Lobby 844×390: roster cuộn tới hàng 8; mic/start truy cập được qua panel cuộn.
- Bật fake mic muộn sau khi mesh silent đã nối; track được thay, mute hoạt động.
- **Round 6 context**: cùng seed, cùng 6 player, đủ 8 texture outfit, chỉ host có
  MonsterAI. Host 5 data + 5 media PC; client 1 data + 5 media PC.
  Snapshot chase/movement và host kill đồng bộ. Một spectator qua **5 mục tiêu**
  rồi wrap; disconnect sync; người sống 6 → 5 → 4, chase đầu 5.40 → 5.22 → 5.04 m/s.
- Không có page error trong vòng pass cuối.

## Băng thông 8 người

Cửa sổ đo danh nghĩa 8.020 s, dùng timestamp RTCStats từng link.
Chromium fake microphone / Opus, 56 sender đều báo cap **24,000 bit/s**.

| Số đo mỗi người | Nhỏ nhất | Lớn nhất |
|---|---:|---:|
| Upload RTP audio payload | 121.36 kb/s | 124.22 kb/s |
| Download RTP audio payload | 122.56 kb/s | 123.00 kb/s |

Tổng delta packetsLost trong cửa sổ: **0**. Đây không phải chứng nhận chất
lượng giọng nói người thật. RTP counters loại trừ signalling, ICE/DTLS/SRTP/UDP/IP
và game data. Mục tiêu codec 8 người là 168 kb/s upload + 168 kb/s download/người;
cap có thể khác theo browser. Full mesh 28 voice PC + 7 data PC = **35 PC**
toàn phòng; host **14**, mỗi client **8**. Không dừng gửi peer ở xa chỉ vì gain = 0.

Một snapshot mẫu ở round 6 là **463 byte** (chỉ mẫu stage đầu, kích
thước đổi theo quest/đồ/drop). Với 15 Hz, riêng mẫu ấy tương đương khoảng
277.8 kb/s host gửi 5 client, chưa overhead hay snapshot
quest bổ sung. Không dùng số round 6 này làm số băng thông game data 8 người.

## Giới hạn và việc còn lại

- **Chưa thử bằng thiết bị thật**, chưa nhiều máy/NAT/TURN, mobile network,
  mic/loa người thật hoặc một ván tự nhiên 5–8 người từ đầu tới kết thúc.
- Harness giải phóng attract backdrop, bỏ render 3D liên tục và shader precompile
  để giảm tải nhiều scene trên máy test. Logic/HUD/PeerJS/WebRTC vẫn chạy.
  Nút Start được gọi qua DOM click vào handler thật. AI được freeze sau begin;
  kill/teleport dùng để thiết lập snapshot/spectator, không phải một cuộc săn tự nhiên.
  Không có kết luận FPS/visual 3D hay độ khó chủ quan từ vòng này.
- Các lượt thử 8 scene render đồng thời bị quá tải/timeouts; không ghi thành pass.
  Vòng cuối đo lobby/voice 8 người, gameplay 6 người. Sau mở rộng, còn cần một
  vòng round 8 người trên máy đủ tài nguyên hoặc nhiều thiết bị.
- **Spawn chưa tích hợp trong game.js/player.js theo ownership E**: round 6 vẫn
  chỉ có 4 vị trí khác nhau, đã assert rõ. Helper 8 slot và
  [patch E](PARTY_E_SPAWN.patch) đã kiểm tra riêng; PR để draft chờ phần này.
  Sau áp dụng patch, chạy với `PARTY_EXPECT_UNIQUE_SPAWNS=6` (round test có 6 người).
- [Bàn giao và bảng cân bằng đầy đủ](PARTY_SCALING_HANDOFF.md) liệt kê quest/bike/
  resource/HUD/docs cần E rà lại. Không chứng nhận phiên bản tích hợp E chưa merge.

Ảnh và báo cáo raw local (không commit): `raw/verification/party-lobby-8.png`,
`party-spectator-6.png`, `party-peerjs.json`, `party-balance.json`.
