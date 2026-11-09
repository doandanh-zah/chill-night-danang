# S02/S03 handoff — blank host-lost and neutral shell labels

P1 trace: current main receives `hostlost`, then calls `leaveAll(t('hostLost'))`. S05's V2 shell allowlist omitted hostLost, causing t() to return an empty string and clear the title message. The same omission affected joining/hosting/full/started errors, progress, mic labels, lobby labels and volume/quality settings. This fix restores neutral keys in the allowlist; it does not change main/Game, transport, admission, reconnect policy, voice permission/autoplay/mute/deafen or device access.

S02: keep the existing `leaveAll(t('hostLost'))` path. With this source it returns `Mất kết nối với chủ phòng.` / `Lost connection to the host.` after enableMiquangCopy. Other neutral shell labels remain available in both languages. No fallback to arbitrary legacy keys was added.

S03: V2 also provides bilingual t(errorCode) values for the actual eleven current voice error codes: secure-context-required, permission-denied, device-not-found, device-busy, capture-aborted, microphone-unavailable, track-replacement-retrying, microphone-disconnected, output-selection-unsupported, output-selection-failed, ice-refresh-failed. Ready/retry/cancel/reconnect/deafen/audio-device labels are available. Current renderVoiceStatus and the optional network controls still contain inline/raw text; this fix does not rewrite those owner-controlled paths or claim all voice UI is now translated. Use these neutral translations where your owned UI chooses to render them; keep raw error codes available for diagnostics.

Audit baseline: committed root f18d8bb9b30b7e4b76b570a157e47f57a3f26fcd (including the c576350 warmup ancestor). `src/miquang/street/S05-shell-callsites.json` pins source hashes and literal t/nt/data-i18n keys from src/main.js, src/voice.js, src/web-demo/network/controls.js and index.html. The fixture covers53 unique active shell keys. Both frozen-source and read-only current integration audits passed198 checks across Vietnamese/English, including exact hostLost strings, errJoin/errHost/errFull/errStarted,11 voice error keys, all neutral allowlist entries and retired story keys remaining empty. Literal nt extraction is checked; the active baseline uses no nt call in these shell files. Hardcoded/dynamic text is not claimed as automated coverage.

Commands:

```sh
node src/miquang/street/S05-copy-test.mjs
node src/miquang/street/S05-copy-test.mjs /absolute/current-integrated-source
```

Evidence: S05-evidence/shell-copy-pinned.json and shell-copy-live.json include read source hashes. CPU only; no browser mic request, network run or GPU use. This is a translation regression fix, not evidence that the original host disconnect was caused or repaired by i18n.
