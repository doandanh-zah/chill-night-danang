# Default Low for first-time demo settings

Base:513fb255c4fca95b45b5d89f37bc8590b6cb12aa. Approved scope is one runtime setting in main.js: new desktop profiles start at Low while retaining60FPS. Touch stays Low/30FPS. The existing localStorage merge still takes precedence, so a saved High preference is preserved. No migration or forced downgrade.

Evidence: [actual Game matrix](S04-ACTUAL-GAME-RESULTS.md), source80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6, Apple M2/Metal,8avatar/torch render fixture with Light. Total p50/p95 was11.5/14.2ms Low versus14.8/17.8ms High. These are controlled frame costs, not phone/8network FPS guarantees, and are not a new measurement of this commit.

Visual tradeoff: lower world resolution, no scene MSAA, Lambert world shading instead of High PBR highlights, lower pursuer detail, and mild static analog texture without chroma/tracking. HUD DOM resolution and the useful8torch pool remain available. Users can select higher quality explicitly.

Validation: CPU Vite production build passed (159modules,1.76s), and git diff --check passed. Manual diff confirms the FPS expression and saved-settings merge are untouched; no test mirroring the literal was added.

No other runtime file changes. No GPU/browser launch, new benchmark, preview update, production deployment or merge. Root owns review and any later deployment.
