# Eight-context runner diagnostics

This diagnostics-only change follows the failed507c84b attempt2 audit (PR89).
Base: `14a3fce71bf5eeeb9f7d53cd5a6f7e62cdf97162`. It changes the S03 runner and
scoped CPU tests only, with no Game/runtime, shared S01 ownership-helper, source
freeze, budget, timeout, provider or deployment changes. It does not diagnose the
old attempt retrospectively or authorize a third native attempt. The historical
local fixture is closed; no broker is started by these CPU checks.

## Resource observations

`report.diagnostics.firstResourceFailure` retains the **first recorded** failure
with elapsed scenario `atMs` and phase:

| Phase | Operation |
|---|---|
| `source` | Existing frozen Git/source check |
| `qa-pin` | Existing QA metadata/entry pin check |
| `ps-rss` | Async RSS process-table command |
| `memory-pressure` | Async pressure command, or unavailable percentage |
| `ownership` | Resource ownership snapshot |
| `rss-parse` | Existing browser/owned-process RSS parsing and runner RSS |
| `numeric-policy` | Existing numeric resource validation |

Each parallel command attaches its phase before `Promise.all`. A later sibling
failure or pre-kill/cleanup failure cannot replace the first recorded cause.
This is observation order, not proof of the earliest OS-level fault or a causal
relationship. A malformed percentage follows the original ownership/RSS/policy
order; the existing numeric policy still performs the fail-closed rejection.

Command metadata contains only exact allowlisted code (or integer exit code0–255),
signal, boolean `killed`, configured timeout1000ms where applicable, stdout/stderr
**byte counts**, and an output-count-capped flag. Unknown codes become
`unrecognized`; unknown signals/booleans or unavailable counts become null.
Each output-byte count saturates at8MiB; the flag discloses saturation. No raw
message, command/arguments, stdout/stderr content, URL or token is serialized.
Null timeout means this diagnostic phase does not claim a configured command
timeout; no Git/source timeout has been added.

`lastSuccessfulResource` is a separate single scalar observation with its own
time, HTTP/RTC/RSS bytes, memory-free percent and numeric-policy `stop` result.
It updates only after numeric validation succeeds. A valid observation that
crosses an existing early threshold includes that stop code; it does not claim
remaining below the threshold. A failed observation never replaces the last
successful one, and the last successful one is never substituted to admit a
failed observation. Existing `resourceStop`, rejection code and numeric caps
retain their meanings.

## Ownership and request events

The existing sticky ownership error remains independent of diagnostics. Up to16
sanitized ownership-error events include time, known reason and caller site
(`launch`, `resource`, `pre-kill`, `hard-wall`, cleanup-related sites); a bounded
dropped-event count records overflow. A successful later snapshot never clears
the sticky error. The unchanged release policy therefore still returns false
after an ownership failure, including with an empty final snapshot. A different
resource-command failure with subsequently known-empty ownership can establish
process release while **run acceptance remains false**.

The existing100-row failed-request limit is retained. Each row now includes
elapsed `atMs`, an exact allowlisted `net::ERR_*` code (otherwise `unrecognized`)
and `guardAlreadyRecorded`. Public static paths are limited to known QA build
files, at most256 characters; unknown paths are omitted. Query strings, origins,
credentials and raw error text are never included. The guard flag means only
that `resourceStop` existed when the event callback ran. It does not attribute
the request failure to guard termination. Routine telemetry no longer overwrites
the application-stage label; application waits set their stage before polling.

## CPU verification boundary

The scoped tests exercise the production resource-check/ownership functions
with injected dependencies: all seven phases plus pressure parse failure,
both parallel rejection orders, late sibling errors, pre-kill ownership errors,
sticky failure with empty survivors, unchanged threshold codes, last-success
isolation, bounded/redacted metadata and request ordering. The actual task
expression is also exercised with successful/failed fake telemetry probes to
verify application-stage preservation. These are synthetic CPU observations,
not native process/RTC or cleanup evidence.

Focused command:
`node --test server/s03-eight-diagnostics.test.mjs server/s03-eight-actual.test.mjs server/s03-eight-qa-build.test.mjs`

Full S03 regression command: `npm run verify:s03`. Its existing force-exit option
is retained for the documented PeerServer timer behavior. Tests that use local
ephemeral HTTP fixtures close them; no public provider or60440/60441 baseline is
used. No full-round, native browser/GPU run or deployment is part of this change.

Validation: **27/27 focused tests and106/106 full S03 tests passed**, including15
new CPU diagnostics tests. Full log:
`/Volumes/ChillNightDev/artifacts/s03-eight-diagnostics-14a3fce/verify-s03.log`.
