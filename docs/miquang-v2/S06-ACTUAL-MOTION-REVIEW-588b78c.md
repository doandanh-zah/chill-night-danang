# S06 actual-Game motion review — 588b78c

**Movement acceptance remains open.** The observed Low pursuer turns through intermediate orientations, but its approach still reads as a rigid glide: arms hang almost unchanged and the legs show little stride. This recording does not justify closing the user's “di chuyển rất đơ” feedback. No runtime/model change was made in this review.

## Source and review boundary

Reviewed the guest recording at `/Volumes/ChillNightDev/artifacts/s04-capture-588b78c-attempt1/guest-continuous.webm`, focusing on video ~74–86 s. SHA256 `3586a4e14a3dd2536fd4e2a2ae3736cfceaa4a47287a8d749f732ff0b91b5749` matches report.json. The source is `588b78cc08a78957963b4d8145e6898cd7dbc1b1`; actor adapter/helper bytes match that commit and the previously delivered motion branch. The selected Low GLB is unchanged (`17f296b39a021f6474cd6bedbc1294a484af05edff37c2859573bb1eea5e3817`).

This is **sequential extracted-frame review**, not a claim that I watched continuous playback in real time. CPU ffmpeg decoded VP8 with `-hwaccel none -threads 2`; no browser, renderer, GPU context or test was launched. The container is 1000×700 at 25 fps, 88.08 s; Game was configured Low/30 fps/pixel ratio 0.75. These recording settings do not prove game frame rate. No audio is present.

Derived sheets are in `/Volumes/ChillNightDev/artifacts/s06-motion-review-588b78c/`; rows read left-to-right, then downward:

- `guest-74-86-2fps.png`: contextual window.
- `guest-80-84-4fps.png`: small silhouette walking along the wall, with substantial camera motion/occlusion.
- `guest-84.5-86.5-8fps.png` and `guest-84.8-86-crop-10fps.png`: transition and approach.
- `guest-turn-84.96-85.28-25fps.png`, `guest-turn-85.28-85.60-25fps.png`: eight sequential native-rate frame samples per sheet, cropped to the actor area; no generated/interpolated frames.

Reproduce a native-rate sheet with `ffmpeg -hwaccel none -threads 2 -ss 84.96 -i guest-continuous.webm -t 0.32 -vf "fps=25,crop=400:500:300:150,tile=4x2" -frames:v 1 output.png`. Downsampled sheets are screening aids, not proof that every video frame is defect-free.

## Trace mapping and observations

`perfMs/1000` approximately aligns with video seconds by HUD and face onset. The report does not provide a calibrated video-PTS anchor, so event times below are **trace times**, and media windows are approximate. Trace samples include ghost x/z/state and faceActive, but omit yaw, rendered holder rotation, animation action/time/weights and foot contacts. Do not infer those values from the ledger.

| Approx. media window | Trace context | What the images support |
|---|---|---|
| 74–75.5 s | Guest capture #2 at perf 74.3104 s / game 66.8079 s; face ends at perf 75.4299 s | Approach is immediately replaced by the close-up on black. This primarily checks face presentation, not locomotion or an observable world capture reach. |
| 80–84.8 s | Samples remain `wander`; e.g. perf 84.777 s / game 77.274 s | Actor moves along the wall, often only tens of pixels high or partly occluded. Silhouette remains coherent in reviewed samples. Too small/dark for a persuasive assessment of head/chest secondary motion or foot placement. |
| ~84.96–85.28 s | `wander` at perf 84.777 s, `chase` by perf 84.997 s | Body rotates from back/three-quarter through side to front over successive frames. No clear single-frame facing snap or full spin is visible in this turn. There is also a strong camera pan; do not call the camera reframing a ghost teleport. This is one local observation, not proof of every turn/LOD/network case or measured improvement versus preview 8df. |
| ~85.28–85.85 s | `chase`; raw guest distance closes from ~6.22 m at perf 85.208 s to ~1.19 m at 85.843 s, including player motion | Arms remain near the same downward pose, feet stay nearly parallel, and little articulated stride reads while the whole silhouette advances quickly. The result still looks like a static-ish figure sliding forward. This is a visual readability/animation issue, not evidence of a frozen mixer. Head/chest turn follow-through is subtler than the strong root translation. |
| ~85.88 s onward | Capture #3 at perf 85.877 s / game 78.3746 s; final face ends at 86.9771 s | Close-up again occludes the world actor immediately. The one-second world capture window is wired in this source, but this view does not demonstrate its arms reaching. Do not label the world clip broken or visually accepted from the face crop. |

No obvious exploding skin or detached cuff island appeared in the selected turn/approach samples. That is a bounded regression observation, not all-frame/full-animation appearance acceptance. The nearest useful frontal approach spans roughly one gait cycle before capture; it is insufficient for a broad gait-quality pass. There is no matched before/after camera path, no reviewed High/LOD crossing, and no physical-device or human-control evidence.

## Recommendation to root

Retain the scoped positive finding that the observed turn has intermediate body orientations. Keep **gait/naturalness acceptance open**: the visible advance still communicates rigidity despite that turn behavior. Do not count the three successful life events or clear face screenshots as proof of locomotion quality. This review recommends no blind runtime edit or model replacement. Any further motion direction should address the demonstrated rigid silhouette/stride readability and be checked on a comparable actual-Game segment; S06 waits for specific owner feedback before changing it.

Compact provenance and selected trace samples: `s06-evidence/actual-motion-review-588b78c.json`. Review-only documentation; no merge/deploy.
