# S06 character load resilience

Base `fdf6399163843d863a970871d8e22137720dda85`. Only the character loader, its CPU tests and the existing verifier's expected error message change. No Game/motion/AI/model/provider/domain changes; no browser/GPU/production smoke was launched.

The public boot failure reported ERR_QUIC_PROTOCOL_ERROR; a rejected browser fetch normally reaches this loader as `TypeError: Failed to fetch`. The previous code attempted each file once and misreported any error, including a player download, as requiring pursuer replacement.

## Installed Three evidence

Three 0.186.1 `src/loaders/FileLoader.js:7-13` defines a private HttpError with the original `response`; HTTP status is `error.response.status`, not `error.status`. FileLoader passes fetch rejection unchanged to onError, and GLTFLoader forwards it through its `_onError` callback (`GLTFLoader.js:296-338`). Loader.loadAsync rejects with that same value (`Loader.js:91-101`). Parse errors also use this path, so arbitrary TypeErrors must not be classified as network failures.

A CPU test runs the installed FileLoader/GLTFLoader against an injected fetch transport: one actual HttpError with response.status 503, one fetch TypeError, successful parsing of a minimal GLB, and a real malformed-GLB SyntaxError. No network/browser is needed.

## Small bounded policy

- At most **three sequential attempts per asset**, always the same URL and selected model. Backoffs are 200 ms and 600 ms (800 ms total backoff, not a whole-load timeout).
- Retry explicit network-error names/messages: NetworkError, or TypeError with Failed to fetch / fetch failed / Load failed / Firefox network-fetch wording / terminated. Do not retry unrelated parser TypeErrors.
- Retry HTTP 408/500/502/503/504 when the server has not supplied Retry-After. Other statuses, including 404 and rate-limit 429, stop immediately; an explicit server backoff also stops the short automatic policy rather than ignoring it.
- Syntax/parse errors, bounds validation and AbortError are not retried. There is no fallback model, cache-busting URL, provider switch or timeout Promise.race.
- Progress uses a per-asset high-water mark, caps download at 99% until validation succeeds, and ignores invalid or late callbacks from settled attempts. UI callback exceptions cannot strand the bundle.

On failure, the error names the actual player/pursuer High/Low path, HTTP/network/load-decode/validation category and attempt count, with original cause and per-asset details retained. It no longer asks the user to replace a model because of a request failure.

## Ownership and validation

Every returned GLTF scene is registered **before** bounds conversion, including non-default scenes. Failure still waits for all three jobs to settle, then deduplicates and disposes returned geometries/materials/textures exactly once, including a returned model rejected by validation. Successful bundles retain the existing acquire/release and deferred, idempotent shared disposal. No request is abandoned while its successful result could arrive after a racing timeout.

This ownership covers resources exposed by returned scenes. GLTFLoader does not expose a partially parsed scene on rejection, so this wrapper does not claim to recover all of Three's private partial-parser allocations. All three current character GLBs were checked to have no external buffer/image URIs; the reported main-fetch network failure occurs before their GLB parse. No general loader framework was introduced.

Checks passed:

- `node --test tools/miquang-actors/loader.test.mjs`: five tests covering transient recovery, exhausted retries with a deliberately pending late success, permanent failures, bounds/non-default/shared cleanup, monotonic/late progress, deferred disposal and installed-Three error behavior.
- `node tools/miquang-actors/verify.mjs --report /Volumes/ChillNightDev/tmp/s06-loader-retry/existing-verification.json`: existing actor/robe/skin/capture/lifecycle checks.
- `npm run build`; `git diff --check`.

Logs remain at `/Volumes/ChillNightDev/tmp/s06-loader-retry/`. No live QUIC recovery is claimed from CPU injection tests. Root retains public smoke and release decisions; no main merge/deploy.
