# Night 1 production release — 09 Nov 2026

User authorized production after review and verification. This branch merges main 6bdc78df with the five reviewed web-demo streams; the original shared WIP checkout is preserved.

- The Unity map is selected intentionally as one coherent dataset. Compared with the previous production data this changes roads from 2430 to 2021 and buildings from 4629 to 4173. It is not a claim to preserve the old expanded map.
- Main-only TURN issuer, RTC legacy source, APK binaries/download route, Android source, icons/share assets, Vercel headers and Vite middleware are preserved. Story descriptions now match Night 1.
- Gameplay/map/character/render modules use the integration unit, not automatic hybrids of old quest or character disposal APIs. Both GLB models and licences are included.
- Earlier sparse exploration music/chase score and recorded female-voice hooks are deferred; current Night 1 ambience/events remain as tested.
- Exact reported production black panel remains unconfirmed. Candidate removes screen warp/black UV fill and bloom; camera sweeps pass, but this does not prove the original device-specific cause.
- Public relay tests use eight browser contexts on one machine and fake microphones. Eight physical devices on separate Wi-Fi and human listening have not been tested.

Release URL, commit, deployment, checks and remaining limits will be recorded after the final frontend/backend verification.
