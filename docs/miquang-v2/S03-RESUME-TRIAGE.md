# F1/F2/F5 CPU triage on source972

Baseline: `972ed1f8ae17b115bbae21f7db154b171e9a604b`.
Independent findings: Claude PR69, head `ef350a1010e211636ff890afcfaefe8ee2be08db`.
The original three finding assertions reproduce on source972 (3/3 CPU tests).

## F1 — preserve fail-closed session expiry

A service restart discards the authoritative in-memory room/member/token store.
The next successful heartbeat receives HTTP401; NetworkSession reports `expired`,
Net emits `session-expired`/`hostlost`, and Main leaves the round. This remains
intentional even if the old data channel is healthy. A healthy channel cannot
reestablish the server's missing admission or validate an old token.

No persistence, token recreation, heartbeat bypass or automatic replacement room
was added. Availability after a restart remains an operational limitation: the
party must create a fresh authorized room. Transient request failures continue
to report `service-interrupted` and preserve the old healthy link; they are not
equivalent to an authoritative HTTP401. The regression restarts a real loopback
service and verifies both Net/Main exits and zero replacement rooms/members.

## F2 — resume after missing host Again

After the host returns to lobby, `activeRoundId` is null. The old reconnect guard
returned without sending anything, leaving an admitted guest in its stale round.
The host now sends targeted `lobbyback` followed by the current stamped `lobby`
roster. Existing guest Main disposes its old round and enters lobby. The admission
guard and current-session guard run before either packet. Active-round reconnect
retains the existing `start`/projection/`go` path. No new protocol/schema is needed.

The full-Main CPU test reproduces the lost final state/Again while resume is
blocked, then observes the admitted guest return to lobby, disposal of its original
Game, and a subsequent fresh shared round through the normal Start handler.

## F5 — distinguish transient member-check failure

An unknown membership result still refuses the new data link. A thrown network
error or HTTP408/429/5xx now reports `network-service-unavailable`; HTTP401/403,
other definitive HTTP failures and an explicit/malformed non-true `allowed` value
report `unauthorized`. Admission requires a fresh response with `allowed === true`.

The existing three-attempt/ten-second guest recovery bound remains unchanged.
Transient failures still consume attempts: repeated service failure can end a
dead-link round. This change corrects diagnostics and preserves the security and
time budget; it does not promise availability through a prolonged auth-service
outage. No retries were added to room allocation or member-check POSTs. A healthy
old channel is not replaced until the new admission succeeds.

## Validation and limits

- `npm run verify:s03`: 79/79 CPU tests, including the persistent callback/restart
  regressions. Corrupted start headers, explicit/malformed membership denial,
  401/403, temporary 503 followed by success and exhausted service failure covered.
- `npm run build -- --configLoader native`: passed.
- Independent PR69 harness, unchanged at `ef350a1`: six additional acceptance
  tests pass against this worktree's **complete Main**, actual Net/NetworkSession,
  loopback server, Game handlers and authority. The server files are byte-identical
  between PR69 and source972. The supplementary suite and logs are preserved in
  `/Volumes/ChillNightDev/artifacts/s03-resume-triage-972/` (`full-main.test.mjs`,
  `full-main-after.log`, `before-findings.log`). Set `C4_SOURCE_ROOT` to the tested
  source and `S03_C4_HARNESS_ROOT` to the pristine PR69 worktree; run with that
  worktree's `tools/claude-v2-qa/lib/register.mjs` Node import hook.

The callback fixture uses paired emitter links, a stub member-check service and
stub ICE retrieval; the independent full-Main suite uses real NetworkSession and
the real loopback service. PeerJS links and view/audio output remain substitutes.
There is no new browser/WebRTC, audible sound, public smoke or GPU acceptance.
No capture/presentation logic (F3), provider, fixture service or deployment changed.

### Real-server fixture process lifetime

Run the standalone restart regression with
`node --test --test-force-exit server/s03-session-restart.test.mjs`, matching
`verify:s03`. Installed `peer@1.0.2` leaves two private recursive timeouts alive
after HTTP-server close: broken-connection checks every300ms and queued-message
expiry every1000ms (`peer/dist/module.mjs:113,178`). Its initialization starts both
loops without exposing their owners or attaching an HTTP-close stop hook. Two
server instances in the restart test therefore retain four dependency timers.

A read-only async-hooks audit reproduces two timers with just one server's
create/listen/close, with no Net/session/test. Importing Net alone exits normally.
At six seconds after the restart subtest passed, only the four PeerServer timers
remain; no heartbeat15000ms, sweep5000ms or TCP/server handle remains. This is an
existing dependency teardown limitation, not a new F2/F5 application timer.
Forced test-process exit is not proof of complete PeerServer timer disposal.

Audit script/logs: `/Volumes/ChillNightDev/artifacts/s03-test-handle-audit-32eb4b0/`.
Only owned diagnostic children were stopped. No runtime/dependency/global-timer
patch was made. The separately owned broker fixture exited via SIGTERM after
zero-room/zero-member verification; its `CLOSED.json`, configuration and logs are
preserved under `/Volumes/ChillNightDev/tmp/s03-capture-baseline/`.
