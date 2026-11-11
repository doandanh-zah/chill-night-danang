# Bounded CPU/source warmup audit

Requested read-only combined source: **ac127a0121015343fdd8607c1d44b9cb0f50de44**. Root later confirmed the game entered and reached three AI captures/lost after91.5simulated seconds without JS errors. Slow progress is an observation, not a confirmed hang. No browser, WebGLRenderer or GPU launched for this audit; S02 retains GPU ownership. No root/S02/world/actor source edits.

## Findings supported by local source and CPU reproduction

1. main.js:619 calls renderer.compileAsync(scene,camera) while the current target is the screen. In installed Three r186, WebGLPrograms.getParameters chooses toneMapping/outputColorSpace from getRenderTarget(), and both affect its cache key. A no-GPU invocation using the actual world.patchLightmap Standard material and8spot slots produced screen **ACES(4)/srgb**, HDR **NoToneMapping(0)/srgb-linear**, and two distinct program keys. Thus screen warmup does not warm the same world shader variant used by PostFX's HDR RenderPass. This does not measure how much startup time it costs.
2. main.js:797-800 still calls post.render while game exists but game.started is false. While compileAsync waits, rAF can request HDR world variants. Native r186 compileAsync first synchronously calls compile(), then polls each material's currentProgram; it has no built-in bounded warmup progress or cancellation. S02 owns a loading render guard and generation/round teardown checks. A Promise timeout alone cannot cancel synchronous shader dispatch and must not be labelled a fixed driver stall.
3. Native r186 compile() uses scene.traverse, not traverseVisible/frustum filtering (WebGLRenderer.js:1460), and calls prepareMaterial per renderable before collecting its distinct-material Set. Hidden pursuer LODs/off-camera city surfaces are therefore included. This is finite scene work; no observed unbounded program loop was established.
4. Pool preparation installs a stable r186 suffix once per shared material. Three repeated program-key queries after two overlapping prepare calls yielded **one unique key**, material version **1**, with no per-query version increments. No UUID, frame/time or continuously changing defines enter the S04 key. Game constructor prepares once; per-prop preparation is guarded by WeakSet at game.js:128; street actor creation prepares once per newly created actor.

Frozen GLB JSON metadata (not runtime program counts): pursuer High2materials/4primitives, Low2/4; player6/6. C2 packs have street2materials/6primitives, food1/18, kitchen1/14, altar2/12: **6shared pack materials across50primitives**.22 loaded item templates are not22 independent shaders. The initial ritual view is empty; merely loading C2 packs does not add them to Game's initial scene compile. Driver compile timings, actual combined scene program count and startup improvement were not measured in this CPU audit.

Pool retains material leases until round disposal, including newly registered transient roots. It does not re-patch a shared material on every prepare. Existing Game.destroy calls pool.dispose before street/prop/world disposal. No initial-compile explanation or new fix is claimed from potential long-session transient-root retention.

## Small owned fix and exact S02 hook

PostFX now exposes `compileSceneAsync(scene,camera)`. It binds **composer.renderTarget1**, dispatches native compileAsync/compile synchronously and restores the prior render target/cube face/mipmap immediately in finally, before awaiting readiness. RenderPass uses readBuffer; PostFX.render explicitly sets readBuffer=renderTarget1 and writeBuffer=renderTarget2, so RT1 is the correct world target. Do not use RT2 or the final screen ShaderPass target for scene warmup.

```js
// S02 replaces the renderer.compileAsync/compile call, after final pool.prepare.
// Keep loading rendering guarded until readiness; preserve existing generation
// checks, cancelled-round cleanup, and round teardown. No forced early begin.
const ready = await post.compileSceneAsync(scene, camera);
if (!ready || generation !== roundGeneration || !game || !net) return;
```

The helper returns false when already disposed or disposed while readiness waits; compile failures propagate after target restoration. It neither changes pool preparation/cache keys nor disposes rounds, renders a frame, sets a timeout, removes hidden geometry, or claims to solve every cold compile cost. S02 owns UI progress, loading guard and actual browser validation.

Actual check: `node --test tools/s04-render/miquang-warmup.test.mjs` **4/4 passed**. It uses local native getParameters/cache-key code without GPU, verifies correct HDR variant and immediate target restore while promise pending; sync throw, async reject and sync fallback; disposed skip/pending disposal; stable nested material key/version. No repeat GPU benchmark was run.
