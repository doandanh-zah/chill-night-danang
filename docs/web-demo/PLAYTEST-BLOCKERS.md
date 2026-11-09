# Release-blocking owner playtest feedback

Received 2026-11-09 in the coordinating chat. Owner played the deployed web build, not localhost.

## Reported symptoms

1. Turning left/right causes a black region/panel to cover the view.
2. Severe lag and poor visual quality.
3. Excessive glow.

Treat these as release blockers. Do not claim performance or visual completion from fixed-camera isolated tests.

## Production identity verified this turn

- Public domain: `https://chillnight.thezah.space/`.
- Vercel project `prj_Avb75ETOcsgzHHUUb6MbvHNDrFv3`, team `team_9E6AAwzWXtFfvsZLYOqOdraL`.
- Current production deployment: `dpl_8TuUdampKy7CbJeM9bzfvJYNtt2F`, READY.
- Deployment Git metadata: main, `6bdc78df2ceb2def44f31bbf1cdf24f50355cb74`.
- Observed bundle: `/assets/index-ChVQah6Q.js`.
- Browser shows old wet-bag/house-17 gameplay and title Chill Night Danang, not the ongoing local Night 1 migration.
- Current shared checkout base remains `3aa8be7274339bcdc73161251b81d9a9ed1dc9d7` plus multi-stream WIP. Production/source differences are substantial. Do not represent this playtest as testing the new S01–S05 combined build.

## Evidence and limits

Root entered production solo and inspected its initial frame: old scene, low-poly trees, strong flashlight wash and bright pickup. Rotation through the embedded browser did not acquire pointer lock (`document.pointerLockElement` false), so root has NOT independently reproduced the moving black panel. No made-up root cause, GPU timing or fixed-state screenshots should be substituted for reproduction.

Production PostFX at the deployed Git revision uses UnrealBloomPass strength .3 / radius .5 / threshold .88. Its shader had already removed always-on VHS grain/scanlines/tracking outside fear/hit. The local WIP PostFX has a different implementation and includes always-on tape effects. Preserve the distinction when designing the fix; the local aesthetic should not regress into permanent visual noise.

S04's existing isolated timing report explicitly did not demonstrate FPS improvement and recorded worse High p95. Combined Night 1 and real rotation must be measured before sign-off.

## Follow-up ownership

- S04 was directly updated with the owner report and deployed revision: reproduce continuous yaw across High/Medium/Low; distinguish near-camera geometry, culling, post effects, dark overlays and flashlight/transparent geometry; fix rendering scope and record before/after evidence.
- S02 was directly updated: integrate S04 fixes and verify gameplay camera sweeps at spawn, riverside, bridge, flashlight, bicycle, cutscene transitions and replay; check local avatar/held props/overlays. Do not edit S04 files concurrently.
- Root keeps deployment inspection and owner coordination. No deployment, rollback, Git publishing or production changes were performed by root.

## Required acceptance

- Full continuous horizontal camera rotation, including repeated rapid direction changes, without an opaque black panel covering the scene.
- No clipped camera-attached/local-avatar mesh, oversized transparent primitive, or unintended screen-space blackout in normal play.
- Restrained bloom with readable street/bridge/light/prop detail; verify direct scene output vs post-processed output at the same state.
- Real-time frame-time p50/p95 and draw/triangle counts on a deterministic walking/rotation path, same resolution, quality, seed and machine load; no isolated speedup claim from incomparable runs.
- Preserve normal world/authority/voice progression; reduce render work without freezing gameplay.
- State remaining production and physical-device verification limits explicitly.
