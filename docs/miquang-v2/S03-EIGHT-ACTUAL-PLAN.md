# Eight actual Games / fake voice / one induced data-link resume

Preparation only. Initial common checkpoint `ee47be9b77dd9d3891c4194468f2b05df3921045`.
Current integration base `99ddc814c1c8f6ba24c37202d93d9eb38ddd180f`, including
reviewed authored glide `6b32648a1a809cf64eff11ed9a9f7c532c9b932f`.
Read C4 `CLAUDE-V2-HANDOFF.md`; F2/F3/F5 are already fixed. No app/runtime, C4 QA,
C5 economy/recovery/economy-view/authority or C6 touch-HUD code changes here.
Source freeze must include this runner and S01's reviewed owned-process helper.
This branch consumes S01's helper through integration ancestry. Game/Net/voice
are unchanged from ee47be9; the new actor clip/binding is included in the freeze.

## Proposed first native grant

**Eight isolated contexts, eight actual local DEV Games, eight fake microphones.**
Low, 480x300, pixel ratio1, 30fps, native Metal. No continuous video. Three stills
(host, faulted guest, another guest) plus Game identity/round/accepted revision,
clock, real renderer-frame counter, native data/media stats and mic-track state.
`protocolOnlyParticipants=0`; `eightActualGames` is explicit in the report.
Two actual Games plus six protocol fixtures can never satisfy its predicates.

One attempt: **240s scenario +30s cleanup**, hard270s wall. Recommended
`S03_EIGHT_SCOPE=resume`, `S03_EIGHT_RELAY_MODE=observe` on this16GiB/8CPU Mac.
Sequential title boot and room admission limit concurrent asset/shader work.
Enable eight fake mics, observe seven native connected audio endpoints per context
in lobby, then normal Start UI. After all actual Games begin, require the exact
host-star topology (7+7 data endpoints), full audio mesh (28 pairs/56 endpoints)
with exact roster peer membership, live fake tracks, unblocked playback, all
clocks/revisions/frames advancing. Close guest1's actual admitted `hostConn`
exactly once. Let unchanged Net/PeerJS/Main recover. Check new admitted link,
directed canonical start, host ready, same eight Game/round/identities and another
five seconds of clock/frame/all56 RTP endpoint advancement. Ledgers must converge
and preserve history. No Game, pose, AI, authority, timer or packet modifications.

`observe` leaves RTC configuration unchanged and reports actual selected paths;
host-host is **not** reported as TURN. A later explicitly granted
`required-relay` mode changes only native RTC constructor configuration to force
relay and requires every live data/audio path to be relay/relay. It does not turn
a local test into eight physical clients or Wi-Fi networks. Root may instead
grant a separate two-Game forced-relay smoke on the same new runtime. Results
remain separately labeled; they do not establish eight WAN users or human voice.

## Resource and source guards

- Chromium process-tree RSS **plus runner/Vite RSS**: early stop5.5GiB, sampled
  cap6GiB. Each second, bounded `ps` plus `memory_pressure -Q`; stop below20%
  reported system memory-free. At least16GiB host RAM. This conservative RSS sum
  can double-count shared pages and does not measure all unified GPU memory;
  the OS pressure guard is separate. No claim of measured peak before native run.
- HTTP CDP encoded bytes across eight contexts, including loopback assets:
  early stop224MiB, cap256MiB. RTC candidate-pair sent+received on both endpoints,
  retaining closed-pair maxima: early48MiB, cap64MiB. Counters are conservative
  observations, not unique provider egress or invoices. Node readiness/lease
  control requests are separate tiny transfers. No eight public-site downloads.
- Early resource limits abort and kill only owned Chromium processes; final caps
  are rechecked. In-flight traffic/RSS between observations can overshoot a
  threshold; any observed cap breach fails, never becomes partial-eight PASS.
- Single-flight native observations reuse `createProbeSupervisor` (15s gap bound,
  two pages at a time). There are no queued overlapping getStats probe runs.
- Exact40hex source/grant match, runner executing from that source tree, clean
  tracked source and no untracked served files; initial streamed source hashes,
  helper/harness hashes, Git guard every5s and final frozen check. Fixture JSON
  hash, source/output/TMPDIR on SSD, unique new output directory, strict frontend
  port60440. No fixture/provider starts, env changes, costs or HTTP before grant.

The reviewed S03 local broker fixture is currently **stopped**. Root must
authorize its deliberate restart/readiness separately; runner only consumes the
reviewed service60441 and fixture hash. It never starts/stops the shared backend,
changes ICE TTL, bypasses admission or retries create/join POSTs.

## Cleanup and failure evidence

Normal Quit/Leave UI, own in-memory host-token DELETE fallback, confirmation of
lease revocation, all captured tracks ended/all native PCs closed, all eight
contexts closed, Vite closed. No token, room/peer ID, SDP or ICE credential is
persisted; identity/event IDs are SHA256 fingerprints. Failed public asset paths
keep only same-origin `/assets/` pathname with no query/hash.

Reuse `tools/s01-rotation/owned-processes.mjs`: root PID start time, unique browser
user-data namespace and captured descendants, including reparented children.
Capture ownership immediately on launch and throughout monitoring/before close.
Fallback kills exact owned processes, then verifies all survivors. Parent exit
alone never releases GPU. Missing ownership or remaining children produces
`GPU-DONE.json: cleanup-required`, not PASS/released. A270s wall watchdog preserves
failure and performs the same owned-only kill. Late launch settlement is tracked;
unknown launch ownership remains cleanup-required. Output directories are never
reused; failures are preserved and do not trigger retries.

If a cap is hit while building4/6 contexts, report actual contexts/Games achieved
and incomplete eight-Game coverage. No fallback pass. A separately reviewed4-Game
run plus separately labeled protocol-eight/relay-two evidence is an honest future
alternative; this runner intentionally remains fixed at eight.

## Capture history: separate two-context scope

The first eight-context run does not wait for history; report
`assessment.history=not-exercised` when absent. This is not a native silent-prime,
capture-audio or healthy make-before-break rotation proof.

Existing `tools/s03-induced-resume.mjs` now accepts explicit
`S03_RESUME_SCOPE=resume-history`: two actual Games, original120s+30s budget,
wait for a naturally observed **guest-local** ghost capture, face inactive, then
exactly one guest close and quiet five-second continuation. Prior local capture
count/face starts must not replay; overlapping new captures remain inconclusive.
Both the eight-context and two-context runners use S01's same ownership helper
and require zero owned child survivors before reporting GPU release.
No synthetic damage or manual AI/pose/clock stepping is added. If natural history
does not occur before deadline, no fault/history PASS is claimed. This scope
needs a new exact-source grant and is not part of the first eight-context grant.

## CPU and exact launch recipe (do not execute before root grant)

```sh
node tools/s03-eight-actual.mjs --prepare
node --test server/s03-eight-actual.test.mjs server/s03-induced-resume.test.mjs
npm run verify:s03
```

Preparation validation: all **85/85 S03 CPU tests** pass, including six new
eight-participant/mesh/RTP/frame/source/resource/ownership policy tests. The
combined focused eight/induced tests are10/10. Syntax/prepare/missing-grant checks
pass without browser, microphone, fixture or provider execution. These policy
rows are synthetic and do not establish eight actual Games or native cleanup.

After review, root supplies the exact frozen source SHA and grants that SHA.
Run from the freeze containing this runner/helper, with a new output leaf:

```sh
export S03_EIGHT_SOURCE_ROOT=/Volumes/ChillNightDev/workspaces/chillnight-miquang-v2-20261110/s03-eight-actual
export S03_EIGHT_SOURCE_REF=REPLACE_WITH_REVIEWED_40_HEX_HEAD
export S03_EIGHT_GPU_GRANT=REPLACE_WITH_ROOT_GRANTED_SAME_HEAD
export S03_EIGHT_SCOPE=resume
export S03_EIGHT_RELAY_MODE=observe
export S03_EIGHT_FIXTURE_PLAN=/Volumes/ChillNightDev/tmp/s03-capture-baseline/fixture.json
export S03_EIGHT_FIXTURE_SHA256=08487b54c21acf735aba752a452ab361b6b9d41bebd9b494c7576625cbae5555
export S03_EIGHT_OUT=/Volumes/ChillNightDev/artifacts/s03-eight-REVIEWED_HEAD-attempt1
export TMPDIR=/Volumes/ChillNightDev/tmp/s03-eight-native
# Root must first authorize/create this TMPDIR, restart the fixture and grant GPU.
# Do not pre-create S03_EIGHT_OUT; the runner requires a new directory.
node tools/s03-eight-actual.mjs --run
```

After a separate two-context history grant, use the existing `S03_RESUME_*`
source/grant/fixture/output recipe in S03-INDUCED-RESUME.md, adding
`S03_RESUME_SCOPE=resume-history`. No default source pins or provider settings
are changed. No browser/GPU/mic/fixture/provider execution occurred in preparation.
