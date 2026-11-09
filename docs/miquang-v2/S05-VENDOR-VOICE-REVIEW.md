> Superseded by actual user rejection on10 November: source642289 was heard and rejected. Findings below are historical; do not offer recuts. Current replacement status: S05-VENDOR-REPLACEMENT.md.

# Vendor voice follow-up —10 November2026

Scope: narrowly review the already shipped candidate, creator provenance and speech evidence; one alternative offline CPU recognizer. No WebGL/GPU, microphone/RTC changes, paid API, runtime voice enablement or new production/provider change.

## Verified files and primary-source evidence

Source: [Bánh Bao Đây, SieuAmThanh, Freesound642289](https://freesound.org/people/SieuAmThanh/sounds/642289/). The primary HTML preserved on9 November identifies that title/artist, explicitly links CC0 and describes a bun-seller recording made with an iPhone5s on18 July2022 at17:22. The exact creator-supplied Vietnamese phrase is preserved once as authorDescribedPhrase in audition/SOURCE.json. This is creator-supplied description, not a human transcript verified by this agent. A live recheck on10 November returned HTTP403; the saved page is the evidence, and no current live page verification is claimed.

Preserved page SHA256 `8fc744a17c034f72119643e2835b40df3821a706fa0d69fd855ca9bd7b021c4f`; original72.305s audio SHA256 `50732d9fb8482d6208735d6448fd07ff35443f1f4639547101d56744338fc0e6`. Current7.2s candidate SHA256 `0ceefd1608fa24add81d00db02e3b2803f0b4e9ef8e959b802205637d8deeb85`. Re-encoding that original with the documented start1.2s/7.2s trim, EQ/normalization/fades reproduced the committed candidate **byte-for-byte**. The edit sidecar now uses canonical leading-zero fade durations accepted by ffmpeg. This proves its relationship to the preserved source; it does not establish audible words.

New standalone context: `src/miquang/audio/audition/vendor-source-context-12s.mp3` (96,621 bytes), first12s with onset retained, mono24kHz, loudness normalized to-22LUFS/true-peak target-6dB and short edge fades; no new EQ. `CONTEXT-SOURCE.json` records author/source/license/original/derived hash and edit command. It is a review artifact, not imported by the runtime audio manifest. Both MP3 files fully decode and match their provenance hashes/durations. See S05-evidence/vendor-file-review.json.

Listen locally using `src/miquang/audio/audition/review.html` (plain audio controls, preload none, no autoplay or WebGL), or either standalone MP3. User-facing WAV: `/private/tmp/chillnight-miquang-v2-20261109/s05-evidence/vendor-review/vendor-source-context-12s.wav`. The original source and full machine evidence remain in local staging; no large model/raw download is shipped in Git.

## One bounded alternative ASR attempt

Earlier Whisper tiny/base attempts were unreliable. This follow-up used **Vosk0.3.44**, official `vosk-model-small-vn-0.4`, an alternative Kaldi-based recognizer. [Official model list](https://alphacephei.com/vosk/models) lists the small Vietnamese model as32MB/Apache2.0; [installation documentation](https://alphacephei.com/vosk/install) supports macOS/M1. Actual model archive33,656,337 bytes, SHA256 `efe5c8494212110471a79befc48c79da679e5b1fc52a4ffb500222ff86d622e5`; macOS universal SDK wheel about4.7MB plus small dependencies. An isolated Python3.11 venv was used; game packages were unchanged. Model downloads were capped45MiB and extraction150MiB. No second model/engine was fetched.

One run decoded the original72.305s and candidate7.2s after ordinary mono16-bit16kHz PCM conversion: total79.505s input,38.854s wall time, CPU only, no grammar restriction/prompt/hint words. The candidate machine text was “hãy hỏi họ đánh thức it thủ thuật it có áp lực lãnh đạo”; neither input produced the literal target phrase. This result is unreliable for approving the advertised words, and absence in ASR is not proof the words are absent in the audio. **Human listening has not been performed.** No additional ASR trials or automatic approval followed.

Reproducible optional tool: `src/miquang/audio/verification/vendor-asr.py`; it requires the separate Vosk environment/model, accepts at most two WAVs/90s total and a120s wall-clock budget. No microphone/network recognition/GPU API is used. Summary and hashes: S05-evidence/vendor-asr-review.json. Complete unverified machine output: `/private/tmp/chillnight-miquang-v2-20261109/s05-evidence/vendor-review/vosk-result-with-provenance.json`.

## Decision and integration boundary

Retain the existing creator-labelled CC0 candidate for review; provide the longer onset/context excerpt for a human comparison. A narrow public-source search did not establish a clearer correctly licensed steamed-bun replacement; no viral/reposted recording, wrong-food call or TTS was adopted. Do not describe the author text as an independently verified transcript. **An intelligible approved vendor call remains pending human review.**

`vendorSpeechReady` stays false under the unchanged default runtime configuration. No unknown words are automatically enabled. Root/S02 can present the standalone audition for the user; only after an explicit human approval should the existing `vendorSpeech:{approved:true,url,sourceURL,license}` configuration be supplied. That existing API is unchanged by this metadata/audition follow-up. Mic/RTC and current source budgets/lifecycle are untouched. This is source/file/decoder evidence, not final game sound or8-player voice acceptance.

Portable file check (no source cache/model required):

```sh
node src/miquang/audio/verification/verify-vendor.mjs
```

Strict local source/decode check:

```sh
node src/miquang/audio/verification/verify-vendor.mjs --probe /absolute/banh-bao-source-hq.mp3 /absolute/642289-source.html
```

The portable check explicitly reports sourceVerified:false/decodeRequested:false. The strict actual run reports sourceVerified:true and both decoded durations, while still intelligibilityApproved:false. No unrelated physics/render/audio mix suites were rerun for these non-runtime assets and provenance.
