# Party scaling — bàn giao E

## Cập nhật tích hợp 09/10/2026

Đã áp dụng `partySpawnOffset` vào cả `game.js` và `player.js` trong PR F,
để merge F trước E vẫn có vị trí riêng cho người 5–8. Không còn dependency spawn.
Test PeerJS mặc định yêu cầu 6 vị trí riêng; có thể chạy thêm
`PARTY_ROUND_PLAYERS=8 PARTY_EXPECT_UNIQUE_SPAWNS=8` để kiểm round đủ 8.
Phần bàn giao ban đầu dưới đây mô tả checkpoint trước cập nhật này.

Ngày 09/10/2026. Base mới nhất lúc bắt đầu: `origin/main` = `3a77510`.
Branch giao PR: `codex/party-scaling`. Các thay đổi gameplay khác trong checkout
chung được giữ nguyên và không đưa vào PR này. Code/test được tách sang worktree.

## Đã làm trong phạm vi sở hữu

- `MAX_PLAYERS = 8`; 8 màu/8 outfit riêng. Characters tự tạo đủ 8 texture.
- Lobby hiển thị `n/8`, roster cuộn trên màn hình thấp, voice nối ngay trong lobby.
- Net giữ slot từ lúc nhận handshake để nhiều người vào đồng thời không vượt 8;
  từ chối khi đầy/đã bắt đầu, thu hồi slot lỗi/không gửi hello, đóng peer khi timeout.
  Listener lỗi khởi tạo được gỡ khi Peer mở: lỗi `peer-unavailable` từ một call
  không còn hủy cả room. Test dùng phản hồi thật PeerServer cho ID không tồn tại.
  Heartbeat data 2 giây/lần dọn slot lobby sau 12 giây không phản hồi kể cả khi
  PeerJS không báo close; không áp timeout này trong loading/round (Game giữ authority).
- Voice full mesh, một MediaConnection hai chiều cho mỗi cặp; caller là ID nhỏ
  hơn, không nhân đôi khi render lobby; tái sử dụng một silent track, thay track
  khi bật mic muộn, mute và cleanup/listener khi thoát, thử kết nối lại khi call lỗi;
  call chờ stream quá 15 giây cũng bị thu hồi và thử lại.
- Bitrate mục tiêu `VOICE.bitrate = 24000` bit/s mỗi sender audio, dùng
  `RTCRtpSender.setParameters()`. Hỗ trợ tùy browser: diagnostics đo thực tế,
  không coi cấu hình cap là bằng chứng băng thông tối đa của toàn đường mạng.
- Một ma, host giữ authority như cũ. Không thêm ma thứ hai cho nhóm >=6: tránh
  đổi snapshot, rendering, audio, kill/jumpscare khi E đang sửa game/quest. Cân nhắc
  lại sau playtest thực tế; tốc độ cao cuối ván hiện đã đòi hỏi trốn/xe/phối hợp.
- `GAMEPLAY_VERSION = gameplay-2`: bump vì đổi capacity/luật phiên và từ chối
  client cũ có cap 4 (cấu trúc snapshot ma vẫn giữ nguyên). E thay schema tiếp
  phải thống nhất version mới cho cả hai PR khi tích hợp.
- `game.js` không đổi: `aiCtx()` đã đếm sống/chưa thoát, nên không cần hook mới.
  Ma giảm độ khó khi có người chết/thoát/rời phòng; snapshot vẫn chỉ có `m`.

## Contract cho E

```js
import { difficultyFactor, partySpawnOffset } from './config.js';
const factor = difficultyFactor(livingConnectedUnescapedCount);
```

Hàm trả số `1 + 0.08 × (clamp(floor(count), 1, 8) - 1)`; số không hữu hạn/thiếu
và count <=1 đều trả 1. E nên chọn rõ count lúc bắt đầu hay count còn sống cho
quest/quorum; contract ma dùng số còn sống. Không dùng factor để tăng yêu cầu solo.

Ma: speed multiplier `1 + 0.5 × (factor - 1)` cho mọi trạng thái di chuyển,
bao gồm final hunt và sàn tốc độ đuổi xe. Vision/hearing nhân factor;
director chia gap cho factor. Giữ FOV, crouch/darkness/LOS, khoảng spawn director
28–50 m, killRange, thời gian bám, thời gian ăn và 30 giây ân hạn như cũ.
Gap là thời gian **không tiếp xúc** trước warp, không hứa chạm trán mỗi N giây:
chase/grab/feed hoặc người sống ở trong 32 m đều reset đồng hồ như baseline.

| Người sống | Factor | Chase đầu (m/s) | Chase threat 6 | Final hunt | Đuổi xe | Nhìn không đèn (m) | Nghe bước chạy threat 0 (m) | Gap đầu / threat 6 / hunt (s) |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| 1 | 1.00 | 4.50 | 5.40 | 5.50 | 6.30 | 18.00 | 13.00 | 48.00 / 16.00 / 12.00 |
| 2 | 1.08 | 4.68 | 5.62 | 5.72 | 6.55 | 19.44 | 14.04 | 44.44 / 14.81 / 11.11 |
| 3 | 1.16 | 4.86 | 5.83 | 5.94 | 6.80 | 20.88 | 15.08 | 41.38 / 13.79 / 10.34 |
| 4 | 1.24 | 5.04 | 6.05 | 6.16 | 7.06 | 22.32 | 16.12 | 38.71 / 12.90 / 9.68 |
| 5 | 1.32 | 5.22 | 6.26 | 6.38 | 7.31 | 23.76 | 17.16 | 36.36 / 12.12 / 9.09 |
| 6 | 1.40 | 5.40 | 6.48 | 6.60 | 7.56 | 25.20 | 18.20 | 34.29 / 11.43 / 8.57 |
| 7 | 1.48 | 5.58 | 6.70 | 6.82 | 7.81 | 26.64 | 19.24 | 32.43 / 10.81 / 8.11 |
| 8 | 1.56 | 5.76 | 6.91 | 7.04 | 8.06 | 28.08 | 20.28 | 30.77 / 10.26 / 7.69 |

Flashlight range = 28 × factor, 43.68 m ở 8 người. Nghe threat 6 còn nhân 1.72
như cũ. Người chạy 5.8 m/s; xe cruise 6.4, đạp mạnh 8.2. Nhóm đông cuối ván
không thể chỉ chạy thẳng mãi; đây là thông số khởi điểm, chưa cân bằng bằng người thật.
Solo được so với code gốc tại `3a77510`: 98 trường hợp tốc độ khớp tuyệt đối;
thêm 100 tình huống nhìn/nghe cũng khớp bản gốc. Director/bike giữ baseline tại factor 1.

## Còn lại cho E — bắt buộc trước khi gọi 8 người hoàn chỉnh

1. Áp dụng [PARTY_E_SPAWN.patch](PARTY_E_SPAWN.patch) vào `src/player.js` và
   đoạn spawn trong `src/game.js` (patch nhỏ, đã `git apply --check` trên base).
   Trong PR này hai file ấy chưa sửa theo ranh giới sở hữu; browser round hiện vẫn thấy
   4 vị trí cho 6 người; lobby/voice được thử đến 8 người. Helper đã kiểm tra 5 seed: khoảng cách nhỏ nhất 0.8501 m,
   body diameter 0.6 m, không bị collision đẩy; giữ nguyên bốn vị trí cũ và solo.
   LocalPlayer và remote placeholder phải dùng cùng helper để tránh lệch lúc spawn.
2. Roster/HUD người xem hiện dùng list động và modulo list length, không giới hạn
   4 trong logic. Khi E bổ sung HUD, giữ đủ 7 target cho một spectator trong nhóm 8,
   bỏ người chết/thoát, wrap đúng và escape tên. Đừng thêm fixed 4 slot.
3. E sở hữu quest/bike/resource/quorum: rà giới hạn bike rack, tiền/drop/hide,
   các bước cần nhiều người. PR này không tự tăng tiền/xe/đồ nhiệm vụ theo factor.
4. Cập nhật mô tả 1–4 trong README/DESIGN/tài liệu do E đang sửa; game/lobby dùng 8.
5. Sau khi áp dụng patch, chạy test PeerJS với `PARTY_EXPECT_UNIQUE_SPAWNS=6`.
   Mặc định test ghi rõ 4 vị trí baseline; không thay test thành pass giả.

## Voice mesh và giới hạn băng thông

| Người | Cặp voice toàn phòng | MediaConnection / người | DataConnection toàn phòng | PeerConnection toàn phòng | PC host / client | Audio payload mục tiêu upload / download mỗi người |
|---|---:|---:|---:|---:|---|---|
| 5 | 10 | 4 | 4 | 14 | 8 / 5 | 96 / 96 kb/s |
| 6 | 15 | 5 | 5 | 20 | 10 / 6 | 120 / 120 kb/s |
| 8 | 28 | 7 | 7 | 35 | 14 / 8 | 168 / 168 kb/s |

Mỗi cặp voice là một PC hai chiều. Host data star thêm N-1 PC;
client thêm một. Tổng audio payload mục tiêu cả phòng 8 là 1,344 kb/s một chiều
cộng tất cả sender. Đây là ngân sách codec, không phải throughput thực đo hoặc
wire limit. ICE/DTLS/SRTP/RTP headers/UDP/IP, retransmission, signalling và game
snapshots là phần cộng thêm. Silent/mute không đảm bảo không dùng băng thông.
Browser không hỗ trợ cap có thể vượt mục tiêu. Proximity chỉ đổi gain/filter,
không ngừng gửi xa: mọi người vẫn gửi tới cả bảy peer.

API nguồn: [PeerJS media calls](https://peerjs.com/client/getting-started),
[RTCRtpSender.setParameters](https://developer.mozilla.org/en-US/docs/Web/API/RTCRtpSender/setParameters).

## Chạy lại và bằng chứng

```sh
node tools/verify-party-scaling.mjs
node tools/verify-quest-logic.mjs
npm run build
# Với dev server, Playwright và Chromium sẵn có:
DANANG_URL=http://127.0.0.1:5187 node tools/verify-party-peerjs.mjs
# Có thể set PLAYWRIGHT_MODULE, DANANG_CHROMIUM, PARTY_AUDIO_FILE (fake wav).
```

Kết quả chi tiết ghi ở `raw/verification/party-balance.json`,
`party-peerjs.json`, `party-lobby-8.png`, `party-spectator-6.png` (raw được ignore).
Bản tóm tắt kiểm chứng được lưu cùng PR trong `PARTY_VERIFICATION.md`.

**Chưa thử thiết bị thật**: chưa phone thật, nhiều máy, NAT/TURN/mobile network,
chất lượng nói/nghe người thật, FPS trên thiết bị yếu, hoặc ván chơi tự nhiên
5–8 người từ đầu đến cuối. Browser test dùng Chromium fake mic, không giả PeerJS/
WebRTC. Harness giải phóng attract backdrop sau title, tắt render 3D liên tục và shader precompile để 8 context không quá tải máy; logic/HUD/network vẫn chạy. Không dùng vòng này làm bằng chứng FPS hoặc visual 3D. Bitrate tính từ chênh lệch byte và timestamp RTCStats của từng link, không từ thời điểm trả Promise chung. Chỉ freeze AI cho các bước kiểm tra host death/snapshot/spectator;
perception/director/scaling được kiểm bằng logic thật trong test Node.
