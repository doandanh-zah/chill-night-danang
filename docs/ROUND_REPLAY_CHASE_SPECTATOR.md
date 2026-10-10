# Replay, truy đuổi và xem đồng đội — 2026-10-10

Base: origin/main 2b9764e, branch codex/round-replay-chase-spectator. Không sửa WIP checkout chung.

## Hành vi cần có

- Mỗi lượt start/ready/go có round ID riêng. Host đặt barrier trước khi tải World; không xóa ready đến sớm. Client chỉ vào đúng ván đã tải. Lobby/back/leave hủy phần tải và timer còn lại của ván cũ. Fullscreen không được chặn handshake.
- Ma phát hiện người chơi: đứng cảnh báo 1,6 giây trước khi chạy, nhạc dây trầm và nhịp dồn bật cho đúng người bị nhắm tới (kể cả nghe hơi thở trong chỗ trốn). Nhạc tắt khi mất mục tiêu, chết, kết thúc ván hoặc về phòng. Âm bối cảnh tắt vẫn nghe cảnh báo nếu âm chính bật.
- Truy đuổi tối đa 22 giây, hoặc 18 giây ở chặng cuối; mất dấu 2,6 giây thì rút lui. Nghỉ 50 giây chia theo difficultyFactor nhưng tối thiểu 32 giây; chặng cuối 24 giây/tối thiểu 18 giây. Trong lúc rút lui không tái bắt mục tiêu hay teleport director. Không thay tốc độ ma, xe, vision hay hằng số đèn pin.
- Người bị bắt xem qua mắt đồng đội còn sống, theo cả hướng nhìn/chỗ trốn/đèn pin. Có nút đổi người rõ ràng và phím Q/click/tap; khi người đang xem chết hoặc rời thì chọn người còn sống khác. Đóng journal khi bị bắt, dọn overlay sau jumpscare và khi về phòng.
- Tăng GAMEPLAY_VERSION vì handshake round ID không tương thích với client cũ. Không đổi quest graph/schema hay dữ liệu bản đồ.

## Kịch bản kiểm chứng

Repro trước sửa: host tải chậm hơn client để ép ready đến sớm; bắt client để kiểm tra view qua chuỗi jumpscare thật. Sau sửa: 3 lượt co-op liên tiếp, cùng seed nhưng round ID khác, client nhanh/host nhanh, fullscreen không resolve, old ready/go bị bỏ, hủy lúc tải và timer ván cũ không phá lobby; spectator desktop/touch và đổi người sau death/disconnect. Logic ma đo warning, chase cap, recovery và cuối ván với 1/8 người. Audio render offline đo bật/tắt nhạc, mute/ambient mute và headroom. Chạy logic, solo, coop, ghost và build.

## Đã kiểm chứng — 10/10/2026

- Trước sửa: PeerJS host tải chậm 1.300 ms, client 30 ms; sau 7 giây hai máy còn loading, `started=false`, host chỉ giữ ready của mình. Spectator cũ có flashlight intensity 0 và không có nút đổi người.
- `npm run build`: PASS.
- `node tools/verify-quest-logic.mjs`: PASS 5 seed, reducer, xe/collision, director và nội thất.
- `tools/verify-gameplay-encounters.mjs`: PASS 1/8 người × thường/cuối ván, cảnh báo, chase cap, nghỉ, chặn tiếng động/warp khi nghỉ, mất dấu và sau khi bắt người.
- `tools/verify-gameplay-round-replay.mjs`: PASS 3 ván PeerJS liên tiếp cùng seed 42, ID khác nhau; ready đến sớm, gói ready/go của ván cũ, fullscreen treo, hủy lúc loading, timer cũ, spectator PC/touch (cả hướng nhìn khi trốn và độ cao mắt khi đạp xe), đổi người một lần mỗi thao tác và fallback khi người đang xem rời.
- Toàn bộ B `verify-gameplay-solo`, `verify-gameplay-coop`, `verify-gameplay-ghost`: PASS, không có console/page error. Solo đi bộ 372 m + đạp xe 4.672 m đến dawn, không teleport; touch nhặt đồ, thuê/đạp/phanh xe và journal. Co-op 3 context kiểm unlock/chứng cứ/dây đồng thời, sync/repair, vật phẩm rơi khi chết/rời. Ghost kiểm director và apparition thật.
- `PARTY_ROUND_PLAYERS=8 PARTY_EXPECT_UNIQUE_SPAWNS=8 ... tools/verify-party-peerjs.mjs`: PASS 8 context vào trận, 8 vị trí spawn riêng, 7 spectator targets, 28 cặp voice, version gate, người thứ 9 bị từ chối, chết/rời/snapshot và live difficulty. Dùng microphone giả.
- `tools/verify-horror-audio.mjs`: PASS. Nhạc truy đuổi cùng giọng cười nữ RMS 0,040; sau khi tắt, RMS giây cuối 0. Master mute 0, ambient mute giữ cảnh báo; peak khi các hiệu ứng đồng thời 0,834 (<0,9; chạy tim đập liên tục cùng các hiệu ứng). Dedupe, teardown, replay, reset/dispose nhân vật đều pass.

Browser scripts chạy với `DANANG_URL=http://127.0.0.1:5204`, `PLAYWRIGHT_MODULE` và `DANANG_CHROMIUM` chỉ định Chromium có sẵn. Dev không có TURN env: đặt `DANANG_TEST_ICE_URL=https://chillnight.thezah.space/api/ice` để fixture lấy credential tạm qua endpoint công khai; không đọc/lưu API token nhà cung cấp. Bỏ biến này để test endpoint local. Bản replay/party bỏ continuous render/precompile trong harness, dùng render thật cho screenshot; không phải bằng chứng FPS. Solo/co-op/ghost giữ render thực.

Reports và screenshot/WAV nằm trong `raw/verification/` (ignored), gồm `round-replay-spectator.json`, `encounter-policy.json`, `B-gameplay-*-report.json`, `party-peerjs.json`, `A-audio-report.json`, `spectator-touch.png` và `spectator-desktop.png`. Lần chạy solo đầu đạt dawn trên PC nhưng timeout 30 giây khi mở context touch; tăng timeout khởi tạo harness lên 120 giây và chạy lại cả solo đã pass.

## Bổ sung giọng ma nữ

Theo phản hồi mới, tiếng khóc bên sông và tiếng cười khi ma đuổi dùng bản thu diễn viên nữ CC0, giữ cao độ tự nhiên. Lớp cười bắt đầu cùng nhạc truy đuổi và dừng theo mục tiêu; bỏ montage moan/howl cũ ở các lớp này. Bản cuối giữ tiếng phụ nữ khóc của bản đầu theo phản hồi chủ dự án; tiếng cười dùng Evil Cackle và lớp cười đáp, chu kỳ 13 giây có hơn 6 giây yên. File khóc khôi phục byte-for-byte, file cười không đổi. Nguồn, xử lý, nhịp phát và bằng chứng audio trong [GHOST_VOICES.md](GHOST_VOICES.md). Bản thu đầu đã chạy lại build, audio, replay và toàn bộ B solo/co-op/ghost, đều PASS. Đợt xử lý horror thứ hai chạy lại build/audio/replay; không đổi logic AI/quest/network.

## Chưa kiểm chứng

Điện thoại vật lý/APK, Wi-Fi↔4G/5G, mic thật, FPS và chất âm bằng loa/tai nghe thật. Các browser context ở cùng một máy; không ép TURN-only trong đợt này. Chưa thử cân bằng bằng một nhóm người chơi thật. Không tự merge/deploy production trong đợt sửa.

## Tăng tiếng tim theo phản hồi chủ dự án

- Nhịp đổi từ `70 + 90 × fear` thành `90 + 110 × fear` BPM; tối đa 160 → 200 BPM. Gain đổi từ `0,15 + 0,55 × fear` thành `0,25 + 0,75 × fear`; tại fear 1 tăng 0,7 → 1,0 (khoảng 43%). Khoảng cách giữa hai tiếng đập đổi 170 → 120 ms. Giữ ngưỡng kích hoạt fear 0,15 và main volume.
- Chỉ đổi heartbeat trong AudioEngine; giữ nguyên tiếng khóc/cười, AI, quest, network và đèn pin.
- Build và `verify-horror-audio` PASS. Harness cập nhật heartbeat mỗi frame audio-time trong clip 6 giây, thay cho một nhịp đơn: tim RMS 0,185, tim + chase RMS 0,186; peak khi đồng thời nhiều hiệu ứng 0,834 (<0,9). Master mute peak 0, teardown/replay pass. Các nguồn còn phát ở cuối clip liên tục là do clip kết thúc giữa nhịp; kiểm tra teardown riêng xác nhận dọn nguồn.
- Nghe thử: `raw/verification/A-heartbeat.wav`, `A-chase-heartbeat.wav`. Không chạy lại B/PeerJS vì không đổi gameplay/network. Chưa nghe trên loa/tai nghe/Android vật lý.

## Ghép main mới trước merge PR #11

Tích hợp `origin/main` tại `364d673` (PR #17, bao gồm các thay đổi bản đồ/Cầu Rồng/voice). Giữ start trực tiếp tại nhà 17, mở túi mới bắt đầu grace, kết bằng chữ đứng yên sau result, không cinematic; voice cả nhóm gồm người bị bắt tiếp tục nói.

Round ID thay seed-only ready/go; callback kết và phần tải chậm kiểm đúng đối tượng round, không xóa ready tới sớm. Kết quả hiện ngay theo contract mới, không phục hồi timer/fade cinematic cũ. Spectator vẫn xem từ mắt đồng đội, dùng độ cao terrain đã nội suy của main, giữ nút đổi và hướng nhìn khi trốn. Bỏ lời gọi `voice.setFlat` vì party voice mới không có phương thức đó.

GAMEPLAY_VERSION mới: `gameplay-8-dream-round-lifecycle`, giữ cả schema giấc mơ và handshake round ID. Harness ghost mở túi qua request host với fixture đặt vị trí, rồi mới ép director/apparition; không giả định đồng hồ nguy hiểm bắt đầu từ lúc load.

Build (97 modules), map 3 seed, quest logic 5 seed và encounter 1/8 người đều PASS. Browser integration chạy lần lượt trên cổng 5204: replay 3 ván, dream direct, solo, co-op, ghost và audio đều PASS, không page error. Solo đi bộ 739 m + xe 5.153 m, không teleport/crash; co-op 4 nhà/4 chứng cứ, 3 người giữ dây, drop/death/disconnect hội tụ; ghost sync lệch 0,21 m và apparition có sting. Audio peak đồng thời 0,839 (<0,9), master mute 0, chase-stop tail 0. Dev server cũ đã dừng trước lượt chạy đầu (connection refused); khởi động lại rồi chạy trọn bộ như trên.
