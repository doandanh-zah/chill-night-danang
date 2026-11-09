# Combined V2 checkpoint — 9 November 2026

This is a review checkpoint, not a production-release claim. Combined source `4112533` contains S01 city/bridge/fuel anchors, S02 central gameplay and reconnect fixes, S03 semantic network/fuel validation, S04 analog/torch optimization, S05 streets/recorded sound, S06 corrected ghost weights, S07 scoped economy, S08 ritual and Claude C1/C2/C3 namespaces. Original checkout WIP is not part of this assembly.

## Independently checked by the coordinator

- Production build passes. Integration CI runs committed modules, not sibling owner worktrees.
- 48 gameplay/economy tests pass, including shared lives, atomic ritual commit, terminal delivery, replay, concurrency and pooled recovery cash. Ported lifecycle/warm-up HTTP checks pass.
- 41 network tests pass, including optional finite fuel sites and valid recovery projections.
- Actual-city CPU vendor sweep passes: 790.16m, 21 route points, 158.6 simulated seconds for a round trip, max12m/s, 3,182 envelope samples. Street test also verifies the real bridge height callback and both endpoint stops. These are not player interception or rendered-motion proofs.
- Four fuel-site footprint/approach/reachability checks pass. Actual gather interaction still needs Game/view wiring.
- Portable ghost verification passes, including complete capture-edge checks on both LODs and rejection of the recorded broken-before fixture. Corrected worst max/p99 edge ratios: High3.8577/1.3137; Low2.0747/1.2741. Visual recapture remains required.
- Real C2 adapter Chromium verifier passes mesh/material/winding/budget/disposal checks. Coordinator inspected the item closeup sheet. This is separate from final Game placement/readability.
- GPU-disabled OfflineAudioContext checks pass: mix peak0.10394, mute/teardown RMS0, ambient duck ratio0.38, unchanged voice-chain samples, peak6 sources. Human listening is not established by these tests. Vendor voice is an audition candidate disabled by default.
- C3 CPU rerun initially produced74PASS/2FAIL/4NOTE/11BLOCKED. A18 was an outdated harness call; it now uses the exact production S01 world-query API and passes independently. E18 remains an actual missing integration path until gather wiring lands. Browser/device entries in that runner are explicitly unexecuted; they do not mean current modules are absent.

## Owner browser evidence and active work

S02 reports an actual solo browser scene at frozen `ac127a0`: live pursuit, three distinct captures and a lost round, with no JavaScript error. That scene uses the earlier ghost asset. This is a scripted lose-path, not a complete shopping/cooking/offering playthrough. HUD overlap and shader warm-up work were observed and assigned to S02/S04. Final combined browser, two-context Net and readable item/torch/retro checks remain open.

S01/S03/S07 provide the data/API for finite fuel gathering; S02 must connect startup seeding, proximity, targets and finished GLB visuals. S06 awaits a bounded recapture slot after S02 releases GPU. No new player model has been selected. Familiar vendor-call intelligibility and human mix review remain open. Eight physical devices on different networks, physical phone performance and human mic clarity cannot be claimed from local CPU/one-machine fixtures.

Draft integration PR33 is the assembly review. Production continues to use the prior release until the playable combined loop and its remaining acceptance checks are resolved.
