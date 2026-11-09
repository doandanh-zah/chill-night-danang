# Vendor call replacement auditions — 10 November 2026

Current audition: `src/miquang/audio/audition/vendor-maenavarro-new-10s.mp3`, exactly 0.00–10.00s of the different 42.515351s publisher file. [Original page](https://tiengdong.com/tieng-rao-banh-bao) credits **maenavarro0929.Tt**, via TiếngĐộng.com. Publisher describes a hot-bun street call. Actual words/quality await user listening; no agent-heard or ASR transcript is claimed.

## Immediate paths and source

- MP3: `src/miquang/audio/audition/vendor-maenavarro-new-10s.mp3`.
- WAV: `/private/tmp/chillnight-miquang-v2-20261109/s05-evidence/vendor-replacement/vendor-maenavarro-new-10s.wav`.
- One-clip page: `src/miquang/audio/audition/review-maenavarro.html`, no autoplay/WebGL.
- Current pointer: audition/CURRENT-SOURCE.json → MAENAVARRO-SOURCE.json; backup → MINHTRUONG-SOURCE.json.

The current original file is 597,729 bytes, SHA256 `8194c7a06ebc5bb589ba19f5cbe4d754242282e16cbd6e8227ec4bb89ab3954e`. It came from the observed direct MP3 on that page, not from either rejected input or the 44s backup. Metadata records exact download/page/permission/derived hashes, credited uploader and trim. Processing only: mono24kHz, -20LUFS/true-peak target-6dB, edge fades, 64kbps MP3; no EQ, TTS, added words or recycled cuts. Full inputs/HTML stay in local staging, not Git.

[Publisher's usage statement](https://tiengdong.com/copyright) offers free project use with requested source credit and disclaims third-party ownership guarantees. This is custom permission, not CC0/CC BY; original performer/date/ownership is not independently established. Shared proof: PUBLISHER-PERMISSION.json. Attribution: **maenavarro0929.Tt via TiếngĐộng.com**, with source link. This is an audition under the stated grant; no automatic runtime activation or invented legal approval process.

## Actual user decisions, preserved separately

| Source | Actual decision | State |
|---|---|---|
| Freesound642289; 7.2s/12s cuts | “Không rõ hoặc không đúng — tìm bản khác” | Rejected source family; no recuts. |
| TiếngĐộng own-credited 94s; 0–8s audition | “Chưa đúng, tìm mẫu khác” | Rejected source family; no recuts. |
| MinhTruong.Ty 44s; 0–10s audition | “Cũng hơi hơi thôi, giữ làm phương án phụ, tìm cái khác nữa” | **Backup, not rejected, not enabled.** |
| maenavarro0929.Tt 42.515s; 0–10s audition | Awaiting user listening/selection | Current new audition; runtime off. |

Old source/audio/page hashes are retained. SOURCE.json/CONTEXT-SOURCE.json/REJECTIONS.json and old review pages show the two rejections. The historical36s after-candidate mix contains rejected642289, so it is not a current approved demo. MINHTRUONG-SOURCE.json/review-minhtruong.html show the explicit backup decision. REPLACEMENT-SOURCE.json/review-replacement.html retain the rejected94s record. Current source does not reuse any of those audio inputs.

Root separately prepared a northern-style option; S05 did not duplicate or select it. This delivery remains the43s-page option requested, with one current short audition and the prior44s backup preserved.

## Actual checks and remaining boundary

`node src/miquang/audio/verification/verify-vendor-replacement.mjs` verifies current clip hash, distinct input from rejected sources/backup, attribution/permission metadata, both rejection decisions, backup preservation and runtime-off state. Optional `--probe source.mp3 publisher.html permission.html` checks three actual primary-file hashes, fully decodes current audio and checks10s duration. Strict actual run passed: S05-evidence/vendor-maenavarro-audit.json. Earlier MinhTruong/94s audits are historical states before user feedback, not their current selection status. Portable mode explicitly reports primaryFilesVerified:false/decodeRequested:false.

Legacy642289 check now distinguishes agent-not-heard from actual user rejection: vendor-rejected-audit.json. No GPU, mic/RTC, long ASR, paid resource or unrelated game/mix suite was used. No engine/main/Game/runtime configuration changed. User hearing/choice remains the product acceptance boundary; neither current nor backup voice is enabled automatically.
