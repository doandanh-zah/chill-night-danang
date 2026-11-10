# Eight-Game attempt 3: observer install failed; acceptance incomplete

One bounded native attempt on frozen source `0a8acba644d8291efe4fc9d164be5a8699b7c138`, scope `resume`, ICE `observe`, run by Claude as lead on 10/11/2026. Raw evidence stays on SSD: `/Volumes/ChillNightDev/artifacts/s03-eight-0a8acba-attempt3` and `-supervision.json`. QA build metadata SHA256 `783ae966968505af2c75bded493f4abe65fe9173dae9e5753401ec459bf7f1f2`.

The runner returned `passed=false`, `eightActualGames=false`, `failure={stage:observe-actual-game, code:stage-failed}` at about 31 s. This is not an eight-Game result, a resume result or a resource limit.

## Reached before the failure

Eight contexts loaded the pinned QA entry. All eight renderers report Metal with `lost=false`. The lobby audio mesh wait passed, routes were host/host on one machine. Start was clicked. `actualGamesStarted=0` counts observer installs, so it does not say Games failed to start.

## Cause

`installEightGameObserver` ran `await import('/src/web-demo/network/protocol.js')`. Since the QA build change the runner serves a bundled build, and that path does not exist there: `dist/src` is absent and the module ships as `/assets/protocol-DQmKSbrw.js`.

Evidence: the report's `frontend-other:404` count is exactly 1, the run stopped on the first page, and the thrown message is not a slug, which is what `stage-failed` records. The exception text itself was not saved, so this is a strong inference plus a CPU reproduction of the import failure, not a captured message.

Attempt 2 stopped earlier in the same stage on a resource guard. Its underlying exception was not saved, so it is not reclassified here.

## Process observation

`firstResourceFailure=null`: no resource observation failed before the stage failure. The last valid sample at 32.774 s was 3.40 GiB RSS, 27% memory free, HTTP 198.8 MiB, RTC 5.90 MiB. Maximum sampled RSS was 4.02 GiB.

One ownership snapshot timed out during cleanup at 32.194 s: `ETIMEDOUT`, 1000 ms, 131,072 stdout bytes read. The external supervisor, polling every 2 s instead of the 250 ms of attempt 2, recorded two more `ps` timeouts. The sticky error makes `gpuReleased=false` for this run, and that value stands.

Separately observed: runner final owned survivors empty, supervisor survivors empty, eight contexts closed, media closed on the contexts sampled, Vite closed, lease revoked, broker closed with 0 rooms and 0 members, no browser namespace process left.

## Change in this PR

- The observer takes `NETWORK_VERSION` from the runner instead of importing a dev-only path.
- The S03 ownership snapshot allows 3000 ms. The shared helper default stays 1000 ms. A snapshot that fails after that is still sticky.

CPU tests only. No native attempt was run on this change.
