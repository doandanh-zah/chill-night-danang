# Giọng ma nữ — 10/10/2026

PR #11 bổ sung bản thu giọng nữ theo yêu cầu chủ dự án. Giữ cao độ/tốc độ nói tự nhiên; tiếng khóc/cười không còn ghép từ monster moan, tiếng sói hay gỗ cót két.

## Nguồn và xử lý

| File game | Bản thu / tác giả | Giấy phép | Dung lượng |
|---|---|---|---|
| `public/assets/sfx/femalecry.mp3` | [crying woman.wav — AlucardsBride](https://freesound.org/people/AlucardsBride/sounds/172738/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 319.156 byte |
| `public/assets/sfx/femalelaugh.mp3` | [Ghostly Cackle Laugh 1 — AuraVoice / Nocturnal_Vanguard](https://opengameart.org/content/ghostly-cackle-laugh-1) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 51.140 byte |

Nguồn khóc: bản MP3 HQ công khai mà trình nghe Freesound sử dụng (627.781 byte, 26,54 giây); không đăng nhập/tải WAV gốc. Nguồn cười: OGG tác giả phát hành trên OpenGameArt (102.354 byte, 4,20 giây), đã có vang từ bản thu. Bản nguồn giữ trong `raw/female-ghost-voices/` (ignored). Script `python3 scripts/prepare-female-ghost-voices.py` kiểm SHA-256 nguồn, cắt tần thấp thừa, cân mức âm, fade mép, xuất MP3 mono 44,1 kHz/96 kbps. Không đổi cao độ, không tạo giọng AI. Credit cũng ghi trong CREDITS.md.

## Trong game

- Ma bình tĩnh: tiếng phụ nữ khóc định vị theo vị trí ma, nghe trong 32 m, có khoảng lặng trong chu kỳ 35 giây. Tắt lớp khóc gần khi ma cảnh báo/rượt/bắt người.
- Âm xa bên sông: đoạn khóc 9 giây ở phía bờ gần người chơi, giữ nhịp thưa của ambient cue; không dùng `howl`/`weird*` hay phát khi đang truy đuổi. Nếu đang nghe ma gần thì không phát thêm tiếng khóc bờ sông.
- Phát hiện người chơi: bắt đầu tiếng cười nữ ngay cùng nhạc cảnh báo, lặp sau 11 giây (hơn 6 giây khoảng lặng mỗi vòng). Cùng main volume, vẫn nghe khi tắt ambience. Khi mất mục tiêu/chết/kết thúc/về phòng, nguồn cười fade và dừng; mỗi frame không tạo thêm nguồn.
- Đồng đội gần ma nghe tiếng cười định vị của lần phát hiện. Người bị nhắm không bị chồng thêm bản cười đó lên lớp chase của mình. Growl/wake của ma cũng dùng đoạn khóc tự nhiên, không hạ giọng thành quái vật.

Không đổi AI, quest graph, độ khó, phiên bản handshake hay đèn pin. Chưa nghe bằng loa/tai nghe hoặc thử Android vật lý; file nghe thử và kết quả Web Audio nằm trong `raw/verification/`.

## Kiểm chứng

- Production build: PASS. Hai asset mới tổng cộng 370.296 byte (khoảng 362 KiB).
- `verify-horror-audio`: PASS decode bản khóc >25 giây/bản cười >4 giây; cả hai giữ playbackRate 1. Render tiếng khóc RMS 0,0153, tiếng cười 0,0239. Lớp cười chase chỉ có một nguồn, có khoảng lặng, dừng khi mất mục tiêu; RMS phần đuôi sau fade bằng 0. Master mute, ambient mute, teardown/replay và headroom đều pass (peak đồng thời 0,773 <0,9).
- `verify-gameplay-round-replay`: PASS thêm tiếng cười chỉ bật cho người bị nhắm; tiếng khóc ở bờ sông dùng giọng nữ rate 1, không phát tiếp khi đang truy đuổi. Giữ nguyên các kiểm tra 3 ván PeerJS và spectator PC/touch.
- Chạy lại toàn bộ B browser với asset mới: solo/co-op/ghost đều PASS, không có console/page error. Logic B và party 8 người đã pass ở commit sửa lifecycle trước; đợt thêm audio không đổi các logic đó.
- File nghe thử thực qua Web Audio: `raw/verification/A-female-cry.wav`, `A-female-laugh.wav`; báo cáo `A-audio-report.json` và `round-replay-spectator.json`.
