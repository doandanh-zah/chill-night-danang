# Actual Game induced data-link resume — preparation only

This separate S03 case closes the guest's actual admitted PeerJS data connection
with `conn.close()` exactly once. Net's close handler invokes `recoverHost()`;
real membership admission emits host `reconnected`, and unchanged Main sends a
directed same-round `start`/projection/`go`. The guest's unchanged Main returns
`ready` for the existing round. This exercises the directed-start path previously
rejected on a missing network version. It does not simulate natural ICE expiry.

Two fresh contexts use normal Host/Join/Start UI, Low/30 fps, native Metal and
normal Game rAF, AI and authority. No prototypes, packets, credentials, clocks,
poses, Game or presentation methods are patched. The only transport intervention
is the single guest `close()`; all subsequent reconnect actions belong to Net.

The observer keeps the original Game/round/player/Net identities in closures.
Acceptance requires a new admitted link on both sides, a valid directed start
and ready reply, preserved live Game instances, advancing accepted Game revisions
and clocks both immediately after admission and again at least five seconds
later, preserved/equal life ledgers, and no reject/host loss/remote bye. Capture
audio counts and observed face starts cannot exceed newly appended local ghost
events. Existing capture history is checked only if naturally present; otherwise
the report says `oldCaptureHistory: not-exercised`. No damage is induced to fill
this gap. When old local capture history exists, acceptance additionally requires
no new local capture in this observation window: counts cannot attribute old/new
cues occurring together. Such an overlap reports `inconclusive-or-replay` and
fails acceptance. This is transport/presentation telemetry, not human audio proof.

`node tools/s03-induced-resume.mjs --prepare` is CPU-only. No Vite/Playwright import,
HTTP, listener, output directory or browser launch occurs. `--run` fails before
those operations unless a **new root GPU grant** equals the exact frozen source
SHA. S02 currently owns GPU and the fixture; do not run until released/granted.

After that separate grant, run from a clean frozen SSD worktree containing this
tool, with these environment values (source/grant/output must be supplied then):

```sh
S03_RESUME_SOURCE_ROOT=<frozen-SSD-worktree>
S03_RESUME_SOURCE_REF=<exact-40-character-HEAD>
S03_RESUME_GPU_GRANT=<same-newly-granted-HEAD>
S03_RESUME_FIXTURE_PLAN=/Volumes/ChillNightDev/tmp/s03-capture-baseline/fixture.json
S03_RESUME_FIXTURE_SHA256=08487b54c21acf735aba752a452ab361b6b9d41bebd9b494c7576625cbae5555
S03_RESUME_OUT=<new-directory-outside-source>
# export these values, then:
node tools/s03-induced-resume.mjs --run
```

One attempt only: **120 seconds scenario, 30 seconds cleanup**. The existing
S03 real-broker backend stays on `127.0.0.1:60441`; the frontend binds exclusively
to the reviewed origin `http://127.0.0.1:60440`. Strict port binding prevents
sharing a running S02 frontend. The reviewed fixture hash is checked again at
launch. No adapter or TTL override is accepted. The output path must be new.

Cleanup uses normal Quit/Leave UI, deletes only this attempt's host lease using
an in-memory token, closes both contexts/browser process and its Vite server.
The shared backend is never stopped or reconfigured. JSON contains fingerprints,
role aliases and sanitized Net traces; no room code, peer ID, token, SDP or ICE
credential is persisted. Failures preserve a report and never trigger a retry.

CPU verification: `node --check tools/s03-induced-resume.mjs` and
`npm run verify:s03`. The assessment tests use synthetic rows and verify rejection
of missing admission/start/ready, replaced Game, frozen clocks, rewritten history
and capture replay. They do not establish actual browser resume success.

The accepted public smoke tool at `ea02bbf` remains unchanged. No GPU execution,
room allocation, service change or public deployment is part of this preparation.

Prepared from integration `9e913139de948cb826d50bf53ab8b96c2db0e916` on SSD.
Syntax check and all **72/72 S03 CPU tests** passed, including four new assessment/
launch-gate tests. The future actual Game browser case has **not** been run.
