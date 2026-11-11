# S06 selected-ghost runtime motion follow-up

Base: `2fb660908656b07246a8d1008ce54080c6fa91ce`. Worktree: `/private/tmp/chillnight-miquang-v2-20261110/s06-ghost-motion`; branch: `codex/miquang-v2-s06-ghost-motion`. The adapter, AI and two selected-ghost GLBs at the user-played `8dfeb04` are byte-identical to this requested base. No Game/AI/config/GLB edit is included.

## Findings before polish

- `src/game.js:136` correctly passes the live pose and frame delta into the actor. `ghost.yaw + PI` cancels the AI's reverse-facing atan2 convention: the selected rig faces +Z, and its capture hands reach from Z ~0.022 m to ~0.624 m. There is no evidence that the mixer is frozen or the ghost faces backwards.
- Every update directly assigns `root.rotation.y`, without any visual turn follow-through. The host can change that yaw instantly at a navigation corner; guest PoseTrack smooths network samples but does not give the body/head separate turn timing.
- The supplied clips deliberately implement a restrained robe glide after the cloth correction: walk lasts 1.0833 s, run/chase 0.75 s, idle 2 s. Run and chase have **identical tracks**, not just similar names. Run's authored hip lift is at most 1 cm and upper-arm oscillation ~4.6 degrees. Relabelling run as chase cannot improve the actual motion.
- Restarting `.reset().fadeIn(.18)` and `.fadeOut(.18)` from their endpoints during an interrupted transition replaces the current blend/clip phase. In a small scalar-track illustration of the original adapter, idle -> run for 0.05 s -> idle at delta 0 jumps from 0.1449074 to 0.0666667. This is a synthetic continuity regression, not a measurement of an in-game vertex or frame time.
- Actual Game sends only idle/walk/run. `MonsterAI` emits `capture_requested`, then retreats; it never produces capture animation state. The authored one-second capture clip is unreachable through this binding. Capture is a separate Game-owner hook; no automatic guess from zero speed was added.

## Actor changes

Only pursuers use the new controller. Players, tourists and vehicles keep their previous animation behavior.

1. Keep the simulation root's supplied position/yaw exact, and rotate each **visual holder** with shortest-arc exponential follow-through (rate 9/s). At a sudden 90-degree corner it covers ~12.5 degrees in the first 60 Hz frame and ~95% of the turn in 0.33 s. Hidden actors and position discontinuities over 3 m reset the visual heading. No delayed root translation or corner cutting is introduced.
2. Use 0.26 s smoothstep transitions from the **current** action weights, keeping their sum at one even under interruptions. Preserve normalized gait phase on entry to a new walk/run/chase clip; stop outgoing actions after a complete transition. Ease animation cadence within 0.8–1.2 times nominal speed (walk 1.8 m/s, run/chase 4.5 m/s). These are presentation references, not changes to AI speed.
3. Let the head/neck lead the chest into turns, with bounded turn input +/-0.65 radians. Add small opposing torso roll and slower chest yaw while moving (inputs at most 0.022/0.018 radians). No leg, skirt, arm, mesh or skin-weight edit is made. Both LODs receive the same presentation state.
4. Restore the last unmodified bone pose before each mixer evaluation. Three can skip unchanged/paused tracks, so assuming it rewrites every quaternion would accumulate an additive overlay. Regression coverage includes repeated zero-delta updates and held capture pose. Capture/death have no torso overlay; the authored local capture bone rotations remain exact once fully blended.

High remains 49,777 triangles / SHA256 `252f7142189b078f48698157dc6620d8854be8ac2f8a70e5772b44fd5d6cf18a`; Low remains 12,439 triangles / SHA256 `17f296b39a021f6474cd6bedbc1294a484af05edff37c2859573bb1eea5e3817`. Materials, texture payloads, skeleton ownership, cull/LOD/shadow budgets and light resources are unchanged. No performance improvement is claimed.

## Validation

- `node --test tools/miquang-actors/pursuer-motion.test.mjs`: three tests, including interrupted blend continuity/total weight, gait phase, shortest-arc/30-vs-144-Hz turning, actual High/Low skin samples, independent actors, exact simulation roots, coherent LOD pose, no zero-delta accumulation, exact held capture bone rotations, and lifecycle.
- `node tools/miquang-actors/verify.mjs --report /tmp/s06-ghost-motion-cpu-verification.json`: existing CPU import/skin/robe/capture/lifecycle verifier passes. Copied evidence: `s06-evidence/ghost-motion-cpu-verification.json`.
- `npm run build`: passes. `git diff --check`: passes.
- **No browser, WebGL context, GPU capture or benchmark ran.** Naturalness, silhouette/cuff behavior during the new turns, and actual Game capture transition remain visually unaccepted. No merge or deploy.

## Game-owner handoff

No changes to `src/game.js` or AI. The existing adapter already accepts `animation:'capture'`. If binding it, start a one-second **presentation** window only after the centralized `loseTeamLife(...)` result for `reason:'ghost_capture'` is accepted; dedupe by the existing event ID. Pass capture through the normal actor update during that window, then return to the live idle/walk/run pose. Do not play it on tourist/convoy penalties or infer it from retreat/zero speed. A guest-visible event must use an explicitly admitted, deduplicated presentation signal; the current guest motion validator only admits idle/walk/run. Do not alter host capture rules, retreat time, lives, speed, or network authority to animate the model.

## Proposed actual-Game check when root grants GPU

On the integrated freeze, use the selected model in normal Game with AI/lives/timing unchanged. Record Low first: a patrol corner, a visible wander -> chase transition and an actually accepted ghost capture. Check continuous facing, restrained robe deformation and the clip handoff; then a short High comparison and crossing of the 24 m LOD boundary. Log supplied state/animation/speed and served actor-module/GLB hashes alongside the video so a studio-only result cannot stand in for runtime acceptance. Root owns the browser slot and final visual acceptance; this CPU-ready PR does not request or occupy the current S02 slot.
