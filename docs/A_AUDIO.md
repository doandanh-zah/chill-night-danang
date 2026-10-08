# Nhóm A — model/diễn xuất và hợp đồng âm sự kiện

Ngày 08/10/2026. Base `296f569`. Chỉ đổi `src/audio.js`, `src/characters.js`
và test/hồ sơ A; không đổi Game, AI, trạng thái quest hay UI.

## Đã chạy trong API cũ

- `startAmbience` / `setTension` dùng montage thở/giọng/gỗ từ `moan1–3`, `howl`,
  `creak1` đã có. Bỏ sawtooth pulse và noise screech hẹp của chase. Có khoảng
  lặng, không có tone hoặc chuông lặp. Chỉ ma đuổi thật mới kích hoạt layer này.
- `lullaby()` giữ tên API để Game cũ chạy, nhưng nay trả loop giọng thở có khoảng
  nghỉ 17 giây từ recording đã có. Không gọi đây là một bài ru/tụng có tư liệu.
  Không còn timer hay oscillator hát đi qua nhiều round.
- Giữ master/ambient slider; master mute tắt mọi bus, ambient mute vẫn giữ warning
  chase. Master gain giới hạn 0–1. Headroom SFX 0,65 và compressor trước destination;
  burst lửa giảm 2,2 → 1,5 để tránh cộng quá lớn với scream/heartbeat.
- `MonsterView.reveal(true)` tự diễn xuất tách tóc trong 180 ms, jaw mở trễ từ
  90 ms, mặt khói xám bất đối xứng với hốc mắt mờ/khe mắt nhỏ, thân nghiêng
  và recoil nhỏ. Sau review ảnh, bỏ oval trắng/hốc tròn, thu nhỏ jaw và tóc
  tách để không che miệng/tạo cánh; đưa hair cap lùi khỏi mặt. Material mặt
  phản ứng ánh sáng. Đây là cải thiện procedural, chưa model/animation scan thật. Game cũ vẫn
  giữ root lunge/attack và ma thật vẫn do host quản lý.
- `MonsterView.dispose()` và `PlayerView.dispose()` idempotent; giải phóng resource
  riêng, giữ FBX geometry/skin texture dùng chung. B/main gọi sau scene.remove.

## API B gọi sau event do host/quest quyết định

```js
// pos theo world [x, heightAt(x,z)+1, z]; id ổn định trong round.
audio.event('ritual', { id: authoritativeEventId, pos: [x, y, z] });
audio.event('clue', { id: authoritativeEventId, pos: [x, y, z] });
audio.event('jumpscare', { id: authoritativeDeathEventId });
audio.event('escape', { id: authoritativeEndEventId });
audio.event('failure', { id: authoritativeEndEventId });
// Apparition riêng theo người nhìn, không quest mutation.
audio.event('apparition', { id: localApparitionId, pos: [x, y, z] });
```

Trả `true` nếu nhận trigger, `false` nếu unknown/duplicate/cooldown. Cooldown theo
loại: ritual 6 s, clue 2 s, jumpscare/escape/failure 4 s, apparition 18 s. Dedupe
và cooldown reset khi `startAmbience()` bắt đầu round. Một event bị cooldown chặn
không bị đánh dấu đã phát. Pos dùng panner HRTF, không đổi vị trí ghost/gameplay.

`audio.ritual(opts)` và `audio.jumpscare(opts)` là primitive không cooldown;
B nên dùng `event` để tránh snapshot/event phát hai lần. Không có quest state hay
đánh dấu hoàn thành trong AudioEngine. Không dùng sự phát âm làm nguồn sự thật.

`play(name, opts)` giữ contract nguồn BufferSource/null. Có thêm `delay`,
`duration`, `attack`, `release`, `lowpass`, `maxDistance`; volume nguồn clamp 0–1,
rate clamp 0,35–2. Nguồn tự disconnect khi hết. `stopAmbience()` hủy one-shot
đang phát/đang chờ (kể cả motorbike/fire/heartbeat), rồi fade ambient/chase.
Reverb tự nhiên có tail tối đa 2,2 s; đây không phải một source/loop round cũ còn chạy.

## Patch hẹp cần chủ Game áp dụng

Hiện Game cũ **vẫn gọi bell/glitch sau fuse và triple fscream/squeal/glitch lúc chết**.
Âm nghi lễ/jumpscare mới đã có API/test nhưng chưa thay các trigger này vì Game
thuộc B. Không intercept `play('bell')` và không sửa luật quest để giả tích hợp.

1. `Game.startJumpscare`: thay ba `audio.play('fscream1'/'squeal'/'glitch3')` bằng
   `this.audio.event('jumpscare', { id: \`death:${this.seed}:${this.myId}\` });`.
   `reveal(true)`/attack/root lunge cũ giữ nguyên.
2. Handler event nghi lễ mới của B: sau host transition đã thành công, gọi
   `audio.event('ritual', { id: ev.id, pos: [...] })`; bỏ bell, pickup UI-confirmation
   và glitch trong cùng event nếu muốn chất âm hữu cơ. Không thêm vào snapshot
   rebuild nếu không có stable event id. Với placeholder fuse hiện tại có thể dùng
   `id: \`ritual:${this.seed}:${ev.id}\``; đây chỉ là adapter cho vòng cũ.
3. `Game.destroy`: sau remove mview root, gọi `this.mview.dispose()`; sau remove
   player root, gọi `p.view.dispose()`. Main A có thể làm cleanup trước/sau destroy
   trong lúc chờ B cập nhật lifecycle; dispose gọi lặp an toàn.

Không dùng pass test 6 nhang hiện tại để khẳng định quest graph mới đã chạy.

## Kiểm chứng

Chạy `tools/verify-horror-audio.mjs` với Playwright/Chromium và dev server. Harness
riêng `/tools/verify-horror-audio.html` chặn HMR để đo ổn định khi nhóm A sửa song song.
Test render AudioContext thật offline từ tất cả recording local; không fake Web Audio.

Bằng chứng cuối: `raw/verification/A-audio-report.json` (ignored):

| Render | Peak | RMS |
|---|---:|---:|
| Chase, 13 s | 0,204 | 0,0330 |
| Jumpscare, 3 s | 0,285 | 0,0381 |
| Ritual, 5 s | 0,185 | 0,0397 |
| Chase + ritual + scream + fire + heartbeat | 0,791 | 0,1272 |
| Master mute | 0 | 0 |

Peak nhỏ hơn 0,9 trong batch này, không clipping. Đây là sample peak/RMS, chưa đo
LUFS perceptual. Ambient slider có fade 100 ms; tail mute là silence. Test cũ về
ringtone bands/mute/chase/restart vẫn pass. Dedupe/cooldown/teardown/replay pass.
Model reveal/reset và dispose 30 geometry riêng pass; Player dispose một lần và
không dispose shared FBX pass.

WAV để người review nghe trực tiếp (48 kHz mono, render ở master 80%):

- `raw/verification/A-chase.wav`
- `raw/verification/A-jumpscare.wav`
- `raw/verification/A-ritual.wav`

**Giới hạn:** chưa người nghe xác nhận độ sợ/loudness bằng tai nghe/loa thật;
không tuyên bố assertion/spectrum là bằng chứng chất âm hay diễn xuất đã đáng sợ.
Ảnh preview high/low cuối tại `raw/verification/A-previews/*monster*`: đã xem
trực tiếp, không còn forehead intersection/jaw che miệng/tóc thành cánh lớn. High
đọc được hốc mắt mờ; low đèn pin OFF mặt vẫn rất tối, đường viền/miệng subtle.
Tóc vẫn là planar strips và mặt texture phẳng; chưa đạt model cinematic/realistic
hay có bằng chứng người chơi thấy đáng sợ. Integration solo/co-op thuộc lần kiểm tra chung của A.
Cần B áp dụng trigger nghi lễ/jumpscare mới; chưa có quest graph/xe mới để thử.
Không tải asset, không deploy, không đổi/push main.


Kiểm tra framing bổ sung của root A qua Game.startJumpscare/updateJumpscare thật
phát hiện lean +0.4rad đẩy mặt vượt camera ở lunge gần và head animation kéo mặt
xuống. Đã sửa revealed lean -0.08rad, anchorMinY1.78/anchorMaxZ0.025; non-reveal
vẫn giữ glide cũ. Export MONSTER_REVEAL_FRAMING cho B. Harness mới của A pass
mọi frame0.12/0.32/0.70/1.10s high/low, center mặt trong frustum; root motion
và camera Game không đổi. Kết quả trong raw/verification/A-jump/report.json,
chỉ direct-trigger hook, chưa natural capture/kill co-op/thiết bị thật.
