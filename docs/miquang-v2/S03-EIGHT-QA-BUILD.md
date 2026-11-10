# Bundled QA preparation after attempt1 HTTP stop

Attempt1 remains FAIL/partial: six DEV title contexts, zero started Games/mic
enables/faults; no asset-specific cause attribution. Its source/artifacts are
unchanged. This follow-up changes S03 verification tools only and requires a new
exact-source grant; it does not run a second native case or change any budget.

## Small change: Vite build + preview

Build a bundled/minified QA artifact outside the clean exact-source worktree,
then serve it with existing Vite preview (no new static-server framework).
Preview's normal HTTP gzip is used; all responses use `Cache-Control: no-store`.
Eight fresh isolated contexts remain required. No Playwright response routing,
asset stubs, cross-context cache, guard disable or hidden transfer exclusion.
All decoded assets stay byte-hashed, including copied public assets.

The artifact is explicitly **QA-instrumented, not public production bytes**.
Compile-time env values preserve the original DEV app branches: DEV=true,
PROD=false, MODE=development, BASE_URL=/, SSR=false, managed backend60441 and
FORCE_RELAY=false (the separate native RTC config override still handles an
explicit required-relay scope). All three client NODE_ENV aliases are explicitly
development. This defines client bundle values, not provider/runtime secrets.
Vite config/env files and provider middleware are not loaded.

The CPU audit reviews all `src` import.meta.env reads: Main's existing __cnd and
solo/manual benchmark guard, Game's debug-only rejection/snapshot logs, map and
props BASE_URL, Net's whole-env alias and its three network keys. The benchmark
flag remains false and requires solo; the runner never calls benchmark methods.
Unknown env branches/aliases fail closed. The two Node-only legacy S05 tool files
are recorded and forbidden from entering the browser module graph. An actual
Vite transform probe verifies direct, optional and whole-object env values plus
all NODE_ENV aliases; no browser/app module is executed by that probe.

## Provenance and diagnostics

`qa-build.json` records exact source SHA, every source/public hash, source digest,
builder hash, compiler version, env audit/probe, build-file/class byte lengths,
every decoded file hash and the exact generated entry path/length/SHA256. Build
files/directories and metadata are made read-only after sealing. Native launch
requires both the metadata path and its reviewed SHA256, matching the granted
source, source-content digest, builder bytes and backend URL. All build files are
rehashed before serving and after cleanup; metadata/entry are rechecked during
the run. Every context must observe the expected DOM module reference and hash
the **actual decoded entry response**; no extra download or replacement response.

The native CDP meter keeps the same HTTP cap/early stop and now partitions each
encoded byte delta by public static pathname and class (JS/CSS/JSON/GLB/texture/
audio/font/HTML), with aggregate network/external/unknown buckets. Auth, room and
signaling URLs never become asset keys; query/hash/userinfo are omitted. Missing
same-origin `/assets/` paths remain diagnosable. Response status/encoding and
cache flags are recorded. The sum still includes all eight contexts' transfers.

Offline byte totals include **unused** public files and text-gzip estimates;
they are not a promise that the native request subset fits. Actual requested
files, HTTP compression and encoded bytes are evidenced only in the new run.
The same6GiB/20% RAM guards, HTTP256/early224MiB, RTC64/early48MiB,240+30s/hard270s,
one guest fault and owned-process/lease/media/source cleanup stay enforced.

## CPU build / prepare / tests

From the reviewed clean SSD source containing this helper:

```sh
export S03_QA_SOURCE_ROOT="$PWD"
export S03_QA_SOURCE_REF="$(git rev-parse HEAD)"
export S03_QA_OUT=/Volumes/ChillNightDev/artifacts/s03-eight-qa-NEW_SOURCE
node tools/s03-eight-qa-build.mjs --build  # CPU only; no HTTP/listener/browser
```

The output leaf must be new. The command prints metadata path/hash and generated
entry pin. After a later integration merge, rebuild from that exact new freeze;
a build with merely similar source or public-production bytes is rejected.

```sh
export S03_EIGHT_SOURCE_REF="$S03_QA_SOURCE_REF"
export S03_EIGHT_QA_BUILD="$S03_QA_OUT/qa-build.json"
export S03_EIGHT_QA_SHA256=REPLACE_WITH_PRINTED_METADATA_SHA256
node tools/s03-eight-actual.mjs --prepare  # verifies build; prints byte estimate
node --test server/s03-eight-qa-build.test.mjs server/s03-eight-actual.test.mjs
npm run verify:s03
```

CPU tests cover actual Vite env replacement, unknown-source env refusal,
source/build/entry/asset integrity, safe transfer classes and a synthetic static
preview's real gzip/no-store/404/close on port0. They do not start the real app,
fixture, provider, browser or microphone. Port60440 remains free for native jobs.

The future native command remains the S03-EIGHT-ACTUAL-PLAN recipe plus
`S03_EIGHT_QA_BUILD` and `S03_EIGHT_QA_SHA256` above, using a new output directory
and a fresh root GPU grant equal to the exact final source SHA. Scope remains
resume/observe; no history or two-relay scope is implicitly granted.
