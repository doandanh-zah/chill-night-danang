# S04 V2 checkpoint

Base: e153ad058f0a7024e8dfb075e19fff33a0e41e71 (contract revision 1, shared team lives=3). Branch codex/miquang-v2-s04 in /private/tmp/chillnight-miquang-v2-20261109/s04. Initial implementation c979d71b2435c67a1ba13acb2b3879f1fb3a10a5; current source head 3a2a249b4557daca04b2cb12eb2415ce11f9f0e5. Prior Night1 worktrees/WIP preserved; no original checkout changes, no merge or production deployment.

Implemented exported native spotlight pool (local+7 remotes, all qualities), stable slots and constant light program count, on/off/disconnect/replay cleanup, camera or actor world-space poses. Profile intensity36/range44/decay0.9 vs released local24/range26/decay1.4; deliberately artistic attenuation, not a physical photometry claim. Uses unchanged native PBR/lightmap path and unchanged no-bloom/no-warp PostFX. No claim of brighter active gameplay until S02 replaces old pool and visual measurements pass.

Conservative detail culling exempts transparent, alpha-tested, transmissive props and preserves existing per-mesh keepVisible opt-out. New preserveFacadeVisibility annotates all renderable shell/LOD children once. Native frustum and application visibility/layer ownership remain intact. City geometry/collision repair belongs to S01 and is not claimed by this patch.

Actual checks so far:

- Four Node tests passed: 8 stable remote/local slots across reorder/toggle/join/disconnect and three replay teardowns; invalid/duplicate input does not retain stale light; current camera ancestry and PBR callback preservation; 72 headings retain marked facade/transparent props and application-owned layers/visibility.
- Existing tools/s04-render/verify.mjs passed culling ownership/bounds/instances/chunks/tiling/quality/cadence regressions.
- node --check tools/s04-render/miquang-light-probe.mjs and git diff --check passed.
- Vite production build passed (118 modules), with the existing >1200 kB bundle warning. The new adapter is not yet imported by main/Game on this branch, so this only verifies unchanged active application packaging, not integration.
- GPU not run yet: S01 owns GPU. Probe is prepared and guarded against early launch. No physical-phone test, V2 AI/gameplay path, cross-network co-op or end-to-end acceptance yet.

Exact hooks and remaining integrator actions: S04-INTEGRATION.md. PR and subsequent measured results will be added here after review/run. Native unshadowed torches retain the existing no-shadow limitation; no shadow maps or bloom cost was added. More retained transparent props may cost draws; quantify on the combined S01 scene after GPU release.

S01's live integration note (read 2026-11-09) tags solid massing `cityShell=true` and `keepVisible=true`, names `city-walls`/`city-roof`, keeps native frustum, fixes winding and same-side shared-boundary trimming. S04 honors the existing keepVisible flag, so no additional S01 code patch is needed to opt those shells out. Geometry repair remains S01's evidence and ownership.

## Requested analog follow-up

Adopted coordinator ATMOSPHERE.md (baba01c): fine signed grain, light scanline, subtle color bleed and <=1.5pixel smooth tracking burst, existing two-pass PostFX retained. Default light; intensity/trigger/reset API and S02 settings/pause/resume/replay hooks documented. Low/reduced-motion use mild static texture only. No additional world/game/UI/audio edits, bloom, opaque tracking mask or barrel warp. All reads clamp to half-texel edges; GPU camera evidence still required before claiming safe active gameplay.

Additional actual validation:8/8 Node tests (4new analog +4torch/cull) passed; envelope/cooldown independent of20/30/60/144fps; high-stress hold cannot spam, reset/resume does not replay a stale edge, invalid numbers/backward clocks finite, Low/reduced/off behave as specified. Existing render verify still passed. Production build now119modules passes with the prior bundle-size warning. Guard rejected attempted GPU launch before S01 marker without creating a browser; this is expected reservation enforcement, not a visual pass.

Prepared GPU tests: labelled synthetic PBR receiver brightness 1/8torches at Low/High; real World geometry six-camera reversed-order costs comparing released PostFX+light counts vs new pool with Off/Light/Burst;48 maximum-effect full-frame/resize/reduced/settings cases. No new GPU measurements yet. Draft PR: https://github.com/doandanh-zah/chill-night-danang/pull/32 (base main), source head to be recorded after this follow-up commit.
