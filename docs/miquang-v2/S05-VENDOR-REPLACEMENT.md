# Approved vendor A — 10 November 2026

User selected **A**: “A ok đấy”. `createMiquangAudio({engine:audio})` now defaults to the exact user-heard `src/miquang/audio/audition/vendor-maenavarro-new-10s.mp3`. It is80,950bytes, SHA256 `dd911fd3131451cd732f272de9529322a131d13850898e12b60ad657ed36ac5c`; no re-encode/replacement after selection. `vendorSpeech:null` remains an explicit opt-out. Root's existing prepare/install/start wiring needs no main/Game/RTC edit.

The original input is42.515351s/597,729bytes, SHA256 `8194c7a06ebc5bb589ba19f5cbe4d754242282e16cbd6e8227ec4bb89ab3954e`. [Source page](https://tiengdong.com/tieng-rao-banh-bao) credits **maenavarro0929.Tt via TiếngĐộng.com**. Processing:0–10s, mono24kHz/64kbps, -20LUFS/true-peak target-6dB and short edge fades. Original last~2.1s is quiet. Runtime now preserves10s rather than truncating at7.2s.

[Publisher usage statement](https://tiengdong.com/copyright) offers free project use, requests source credit and disclaims third-party ownership guarantees. Custom publisher permission, not CC0/CC BY; original performer/date/ownership not independently established. Exact page/input/derived/permission hashes and actual user quote are in MAENAVARRO-SOURCE.json, CURRENT-SOURCE.json and PUBLISHER-PERMISSION.json. Full original inputs/HTML remain local staging. No new recuts of rejected/backup sources, TTS, ASR, contact or paid resource.

## Runtime and credits handoff

- One-shot10s, never a loop. Adapter minimum18s cooldown; host calls every20s (10s nominal quiet after each full clip). Caption/cue TTL10s.
- Native panner follows rendered rider position/height. Stopped state fades an existing call over120ms and suppresses fresh call/caption. Range26m/suppression/reset/dispose also stop handles.
- Separate vendor gain on engine.sfx ducks to40% during speaking/dialog; ambient/kitchen to38%. RTC voice graph is unchanged. Master mute remains effective.
- `.vendorCredit` returns `{text,sourceURL,permissionURL,license}`. `APPROVED_VENDOR_SPEECH` also exported from audio/index.js. **Root/S02 must render this in the actual game's credits UI**, outside S05 ownership. Text and links: audio/CREDITS.md. No claim that shell credits are already wired.

## Preserved user decisions

| Source | Actual decision | Runtime |
|---|---|---|
| Freesound642289 | “Không rõ hoặc không đúng — tìm bản khác” | Rejected, off |
| TiếngĐộng94s cô bác ơi | “Chưa đúng, tìm mẫu khác” | Rejected, off |
| MinhTruong.Ty44s | “Cũng hơi hơi thôi, giữ làm phương án phụ, tìm cái khác nữa” | Backup, off |
| maenavarro0929.Tt42.515s, A0–10s | “A ok đấy” | Approved, default |

Historical `after-candidate.mp3`/old36s mix contain rejected642289 and remain historical only. Current pointer explicitly selects approvedA; backup and rejection records remain separate.

## Verification

- Actual Chromium OfflineAudioContext, GPU disabled: exact HTTP file hash and only-A fetch; decoded10s/non-looping source; audible PCM beyond7.2s; natural end;18s cooldown; native left/right panner; actual vendor duck ratio0.400000007; unchanged voice bus sample difference0; stop/master/teardown RMS0; replay and stale-ID rejection; actual StreetView stopped/reset/heightAt/dispose bridge. Intentional callback failure drains rendering and propagates; runner watchdog55s with cleanup. Evidence: S05-evidence/approved-A-offline.json.
-36s actual approved-A mix peak~0.104 (pre-limiter), source peak6/8; no clipping. Caption host timing3 calls at~1/21/41.05s,10s TTL and no stopped calls: approved-vendor-cadence.json. Existing view and899 interpolation checks pass.
- Exact original/page/permission hash checks and full ffmpeg decode10s: approved-vendor-file.json. Portable check reports primaryFilesVerified:false unless those three input paths are supplied with --probe.
- Standalone Vite build includes approvedA80,950bytes and the five ambient sources, with no backup/rejected asset in its output.

Local audio outputs: `/private/tmp/chillnight-miquang-v2-20261109/s05-evidence/audio-approved-A/S05-approved-A-mix.wav` and `S05-approved-A-vendor-lifecycle.wav`. User heard/approved standaloneA; agent/hardware/game-mix listening was not performed. Fake scene/actor fixtures do not prove combined city/model/browser performance, actual mic/RTC, physical devices or multiplayer acceptance. No merge or production deploy.
