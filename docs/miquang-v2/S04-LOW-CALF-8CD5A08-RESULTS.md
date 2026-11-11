# Low calf candidate — CPU repair, visual cadence still open

**The frontal comparison shows a very small difference; it does not resolve the stiff-looking gait.** Root reviewed the same3m calf/knee sheet and agrees. S06/root's bounded CPU repair evidence establishes the scoped rig-weight correction; this native asset comparison does not establish natural cadence or whole-sequence clipping acceptance. No further capture was performed.

![Calf/knee comparison](S04-evidence/low-calf-8cd5a08/compare-new90-vs-calf-knees-3m.png)

Top:retained new90. Bottom:candidate8cd5a08. Columns:0.5,1.0,1.5,2.0 synthetic seconds. Identical frontal calf/knee crops are shown at2× nearest-neighbor with original headers; no detail was generated. No large new mesh failure is visible in the reviewed crops, but frontal foreshortening, Low resolution, selected phases and uniform floor limit knee/depth/stride/contact judgments. This is not a complete clipping audit or gait acceptance.

## One candidate run, retained baseline

- Exact candidate `8cd5a08ae856c7c4cfe15147c075c1e7568bbdc5` (S06 PR76); clean frozen source stayed unchanged. Root/S06's CPU scope is45 vertices/749 Low-weight bytes, High/geometry/clips unchanged.
- Retained baseline `90d0e250ea66acb9aa785bdd64e9c2437e2c2c20` was **not recaptured**. Both use identical tool/pose input, Low, FOV72,3m/6m and studio lighting; all188 paired root/camera/dt/FOV records match.
- Candidate completed188 PNGs (94 per distance) in9.322s on native Apple M2/ANGLE Metal.212 runtime/asset/lock guards matched; no recorded errors/failure; browser closed and sourceStillMatched=true.
- Browser Low SHA256 `6e4f4dc444677c4dd13d74f0cb6e570b2d35b86aac099aae10a1a8b9e7e9a023` matched the candidate. Retained baseline Low is `17f296b39a021f6474cd6bedbc1294a484af05edff37c2859573bb1eea5e3817`; High hashes match. The candidate also contains actor loader/UI changes versus the older retained baseline, recorded in review.json; this is not an assertion that every visible pixel difference isolates those749 weight bytes.

Original188 frames/report/GPU-DONE and the already-created CPU comparison videos remain at `/Volumes/ChillNightDev/artifacts/s04-low-calf-8cd5a08-attempt1/`. `compare-new90-vs-calf-3m.mp4` and `compare-new90-vs-calf-6m.mp4` show retained baseline left/candidate right; each is94 frames at24fps,3.916667s, no audio. [review.json](S04-evidence/low-calf-8cd5a08/review.json) retains hashes/probes and explicit open visual status.

This is **synthetic fixed-step asset review**, using translated observed-path input and a tool-follow camera on a flat studio floor; not Game/AI/lives/round, human, public-pointer-lock, physical-device or FPS proof. The runtime freeze was not edited. One candidate native attempt only, no retry/broadening. Browser and Vite5268 were closed, the port has no listener, GPU-DONE reports released. No merge/deploy or extra task/capture is requested.
