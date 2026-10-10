# Giọng ma nữ — 10/10/2026

PR #11 bổ sung bản thu giọng nữ. Sau phản hồi “chưa đủ ghê”, bản thứ hai thay tiếng nức nở mềm bằng diễn xuất Female Ghost Crying và dùng Evil Cackle Laugh 2 làm tiếng cười chính, thêm sound design kinh dị. Không dùng moan quái vật, tiếng sói hay giọng AI.

## Nguồn

| Bản thu / tác giả | Giấy phép | Nguồn dùng | Vai trò |
|---|---|---|---|
| [Female Ghost Crying — mvVoiceActing](https://freesound.org/people/mvVoiceActing/sounds/238501/) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | MP3 HQ công khai của trình nghe Freesound, 194.816 byte, 8,28 giây | Giọng khóc chính |
| [Evil Cackle Laugh 2 — AuraVoice / Nocturnal_Vanguard](https://opengameart.org/content/evil-cackle-laugh-2) | CC0 | OGG tác giả phát hành, 71.692 byte, 2,78 giây | Cười độc ác chính |
| [Ghostly Cackle Laugh 1 — AuraVoice / Nocturnal_Vanguard](https://opengameart.org/content/ghostly-cackle-laugh-1) | CC0 | OGG tác giả phát hành, 102.354 byte, 4,20 giây | Lớp cười đáp nhỏ phía sau |

Không đăng nhập/tải WAV Freesound gốc. Bản nguồn và phiên bản đầu để đối chiếu nằm trong `raw/female-ghost-voices/` (ignored). Credit ghi trong CREDITS.md.

## Xử lý và nhịp phát

`python3 scripts/prepare-female-ghost-voices.py` kiểm SHA-256 nguồn và chạy ffmpeg với graph cố định:

- Khóc: giọng chính giữ cao độ nguồn; reverse echo kéo vào tiếng khóc, phản xạ rời ở 173/461/971 ms. Lớp bóng nhỏ lệch cao độ +2,5%, rung nhẹ, không hạ thành giọng quái vật. EQ làm rõ giọng, cân mức -19 LUFS/true peak -3,5 dB trước fade.
- Cười: Evil Cackle làm giọng chính; một lớp bóng nhỏ lệch +3%, lớp Ghostly Cackle đáp sau 1,05 giây, phản xạ không đều ở 127/373/811 ms. Cân mức -18 LUFS/true peak -3,5 dB trước fade.
- Xuất mono MP3 44,1 kHz/96 kbps để spatialize trong game. Khóc 10,6 giây/127.313 byte; cười 6,3 giây/75.904 byte. Tổng 203.217 byte (khoảng 198 KiB).
- Khi bình tĩnh, ma khóc định vị trong 32 m, chu kỳ 35 giây có hơn 24 giây khoảng lặng. Bên sông, đoạn khóc ở bờ gần người chơi chỉ phát khi không có ma gần/không truy đuổi, giữ timer ambient thưa 20–55 giây.
- Khi bị phát hiện, người bị nhắm nghe tiếng cười cùng nhạc cảnh báo. Chu kỳ 13 giây có hơn 6 giây yên giữa các câu cười; frame mới không tạo nguồn chồng. Cả hai fade/dừng khi mất mục tiêu, chết, kết thúc hoặc về phòng.
- Đồng đội gần ma nghe cue cười định vị; người bị nhắm không nghe thêm cue trùng. Giọng chính trong asset đã xử lý phát ở rate 1. Main volume điều khiển cả hai; tắt ambience vẫn giữ cảnh báo.

Không đổi AI, quest graph, độ khó, phiên bản handshake hay đèn pin. Mức độ gây sợ cần chủ dự án nghe đánh giá; kiểm tra kỹ thuật không chứng minh cảm giác kinh dị. Chưa thử loa/tai nghe hoặc Android vật lý.

## Kiểm chứng

Bản đầu đã pass build, audio, replay và toàn bộ B logic/solo/co-op/ghost; party 8 người đã pass ở commit sửa lifecycle trước. Bản thứ hai chạy lại build, Web Audio và 3 ván PeerJS/spectator vì chỉ đổi asset âm thanh, nhịp phát và độ dài cue. Build và Web Audio: PASS. Khóc RMS 0,0225, cười 0,0313; peak các hiệu ứng đồng thời 0,782 (<0,9). Khi mất mục tiêu, RMS giây cuối bằng 0. Master mute, ambient mute, khoảng lặng ≥6 giây, dedupe và teardown/replay đều pass. Replay: PASS 3 ván liên tiếp, tiếng cười theo mục tiêu, khóc bờ sông, spectator PC/touch và cleanup. Lượt đầu timeout 30 giây ở thao tác click bắt đầu ván thứ ba; giữ lại báo cáo lỗi và chạy lại nguyên script, không thay product/harness, đã pass. Nguyên nhân timeout chưa xác định.

Bản render qua Web Audio: `raw/verification/A-female-cry.wav`, `A-female-laugh.wav`. Báo cáo: `A-audio-report.json`, `round-replay-spectator.json`.
