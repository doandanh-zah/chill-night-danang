# Giọng ma nữ — 10/10/2026

PR #11 dùng tiếng phụ nữ khóc của bản đầu và giữ tiếng cười horror đã được chủ dự án chấp nhận. Theo phản hồi bản khóc xử lý giống tiếng thở, đã khôi phục file khóc đầu tiên byte-for-byte; tiếng cười không đổi.

## Nguồn

| Bản thu / tác giả | Giấy phép | Nguồn dùng | Vai trò |
|---|---|---|---|
| [crying woman.wav — AlucardsBride](https://freesound.org/people/AlucardsBride/sounds/172738/) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | MP3 HQ công khai của trình nghe Freesound, 627.781 byte, 26,54 giây | Giọng khóc đã khôi phục |
| [Evil Cackle Laugh 2 — AuraVoice / Nocturnal_Vanguard](https://opengameart.org/content/evil-cackle-laugh-2) | CC0 | OGG tác giả phát hành, 71.692 byte, 2,78 giây | Cười độc ác chính |
| [Ghostly Cackle Laugh 1 — AuraVoice / Nocturnal_Vanguard](https://opengameart.org/content/ghostly-cackle-laugh-1) | CC0 | OGG tác giả phát hành, 102.354 byte, 4,20 giây | Lớp cười đáp nhỏ phía sau |

Không đăng nhập/tải WAV Freesound gốc. Bản nguồn và phiên bản đầu để đối chiếu nằm trong `raw/female-ghost-voices/` (ignored). Credit ghi trong CREDITS.md.

## Xử lý và nhịp phát

`python3 scripts/prepare-female-ghost-voices.py` kiểm SHA-256 nguồn và chạy ffmpeg với graph cố định:

- Khóc: bản phụ nữ nức nở đầu tiên, giữ nguyên cao độ/tốc độ; lọc tần thừa, cân mức -23 LUFS/true peak -3 dB và fade mép như bản đầu. Bỏ reverse echo/giọng bóng của bản khóc thứ hai.
- Cười: Evil Cackle làm giọng chính; một lớp bóng nhỏ lệch +3%, lớp Ghostly Cackle đáp sau 1,05 giây, phản xạ không đều ở 127/373/811 ms. Cân mức -18 LUFS/true peak -3,5 dB trước fade.
- Xuất mono MP3 44,1 kHz/96 kbps để spatialize trong game. Khóc 26,54 giây/319.156 byte; cười 6,3 giây/75.904 byte. Tổng 395.060 byte (khoảng 386 KiB). SHA-256 khóc: `28789e0cd33b989ee0bd86688948c04f03137c384e70304bbd9e8292c77a8bd4`; cười giữ `9650732ea8a8e9bfdd36ad4b0dd893bc9ab1913b3ce0fe8cc2fad6c87ac6b6e0`.
- Khi bình tĩnh, ma khóc định vị trong 32 m, chu kỳ 35 giây có hơn 8 giây khoảng lặng. Bên sông, đoạn khóc 9 giây ở bờ gần người chơi chỉ phát khi không có ma gần/không truy đuổi, giữ timer ambient thưa 20–55 giây.
- Khi bị phát hiện, người bị nhắm nghe tiếng cười cùng nhạc cảnh báo. Chu kỳ 13 giây có hơn 6 giây yên giữa các câu cười; frame mới không tạo nguồn chồng. Cả hai fade/dừng khi mất mục tiêu, chết, kết thúc hoặc về phòng.
- Đồng đội gần ma nghe cue cười định vị; người bị nhắm không nghe thêm cue trùng. Giọng chính trong asset đã xử lý phát ở rate 1. Main volume điều khiển cả hai; tắt ambience vẫn giữ cảnh báo.

Không đổi AI, quest graph, độ khó, phiên bản handshake hay đèn pin. Mức độ gây sợ cần chủ dự án nghe đánh giá; kiểm tra kỹ thuật không chứng minh cảm giác kinh dị. Chưa thử loa/tai nghe hoặc Android vật lý.

## Kiểm chứng

Bản đầu đã pass build, audio, replay và toàn bộ B logic/solo/co-op/ghost; party 8 người đã pass ở commit sửa lifecycle trước. Bản thứ hai chạy lại build, Web Audio và 3 ván PeerJS/spectator vì chỉ đổi asset âm thanh, nhịp phát và độ dài cue. Build và Web Audio: PASS. Bản thứ hai: khóc RMS 0,0225, cười 0,0313; peak các hiệu ứng đồng thời 0,782 (<0,9). Khi mất mục tiêu, RMS giây cuối bằng 0. Master mute, ambient mute, khoảng lặng ≥6 giây, dedupe và teardown/replay đều pass. Replay: PASS 3 ván liên tiếp, tiếng cười theo mục tiêu, khóc bờ sông, spectator PC/touch và cleanup. Lượt đầu timeout 30 giây ở thao tác click bắt đầu ván thứ ba; giữ lại báo cáo lỗi và chạy lại nguyên script, không thay product/harness, đã pass. Nguyên nhân timeout chưa xác định.

Bản render qua Web Audio: `raw/verification/A-female-cry.wav`, `A-female-laugh.wav`. Báo cáo: `A-audio-report.json`, `round-replay-spectator.json`.

Lần khôi phục tiếng khóc: kiểm hash xác nhận đúng file bản đầu, tiếng cười giữ nguyên byte-for-byte. Build và Web Audio: PASS. Khóc RMS 0,0153, cười 0,0313; peak đồng thời 0,784 (<0,9), chase-stop tail RMS 0. Mute, khoảng lặng và teardown/replay đều pass. Không đổi AI/network/spectator nên không chạy lại full B/PeerJS trong lần đổi asset này.
