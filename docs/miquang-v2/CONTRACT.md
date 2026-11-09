# Shared implementation contract — revision1

Coordinator owns this file and src/miquang/contract.js. Modules below are plain ESM JavaScript. Freeze these interfaces before implementation; document a change request instead of independently changing IDs/API. Base main at kickoff36100423; start branches from the published coordination checkpoint.

## Canonical state and authority

`Game` (S02) owns run `{version,roundId,revision,phase,teamLives,economy,ritual,street,players}`. `roundId` is a new opaque round identifier, not solely a reusable seed. Host applies all gameplay actions using the sender's authenticated peer identity and host-observed pose/proximity/cooldowns. Never trust client balance, lives, time, price ceilings, position in action payload, availability or completed objective. Tick/gameplay actions carry `{roundId,actionId,kind,...payload}`; actionId deduped within bounded round cache. Reject malformed, replayed/stale/version-incompatible/out-of-range actions with reason and without side effects.

Snapshots are compact versioned primitive data, no Three objects/functions/assets/SDP. Game serializes host state, guests render it. Bump GAMEPLAY_VERSION to MIQUANG_VERSION once at integration; S01 owns MAP_VERSION update. Preserve network transport cnd-internet-1 unless S03 proves a transport incompatibility. New gameplay envelopes/schema changes are written by S03, hooked by S02. No save from old naming/egg quest may complete V2.

Exactly one centralized `loseTeamLife({eventId,reason,actorId,at})` in Game. S07/S08/S05/AI emit requests/events to that authority; none independently decrements counters. Reasons: ghost_capture, tourist_overprice, convoy_hit. A single interaction/contact cannot spend multiple lives across retransmits/snapshots. Team loss sets phase lost once; nonfinal damage has anti-chain grace. Hitting final win and damage same tick resolves deterministically by host event ordering, with no repeated end card.

## S07 economy module

Files `src/miquang/economy/**`. Export `createEconomy({seed,playerIds,catalog})`, `reduceEconomy(state,actorId,action,context)`, `applyInventoryTransaction(state,{take,give})`, `economySnapshot(state)`.

Reducers do not mutate input and return `{accepted,state,events,reason?}`. Context comes only from host: `{now,roundId,playerPos,nearShopIds,nearTouristIds,nearDropIds,alivePlayers}`. Positional checks may be delegated to host but reducer explicitly rejects absent required authority context. Inventory transaction takes/gives arrays `{ownerId,itemId,qty}` and validates all before any change; it is host internal, not an accepted client action.

State owns wallets (integer VND game units), per-player inventories (six distinct item slots, bounded stacks), recoverable item drops, cash pickup state, seeded stock/valuations, offer/counteroffer lifecycle and completed trade receipts. Root contract.js freezes item/action IDs. Claude catalog is optional injected data, never an import that breaks standalone modules. Ship a balanced non-placeholder default catalog so work continues without Claude.

Buy and sale commit cash, stock and goods atomically exactly once. User-entered offer is positive finite safe integer with a documented UI bound. Seeded valuation remains stable for a tourist/trade window; normal high offers may be rejected/countered, truly outrageous price emits one `life_loss_requested` event, clearly explained before confirming. Tourists cannot sell negative-price goods or produce infinite no-cost profit via action replay. Provide recoverable cash spawn/restock so required purchases remain possible after deaths/disconnects; bounded timings and balance simulation. No hidden implementation labels in UI.

## S08 kitchen/shrine module

Files `src/miquang/ritual/**`. Export `createRitual({seed,anchors,recipe})`, `reduceRitual(state,actorId,action,context)`, `ritualSnapshot(state)`, `getObjectives(state,economy)`. Reducer returns `{accepted,state,events,consume:[],grant:[],reason?}` without mutating. It plans consumption/grants; Game commits ritual next state ONLY when economy.applyInventoryTransaction succeeds for the whole transaction. Consumption is never applied twice on retries; Game's actionId/revision authority covers both.

Parallel kitchen and altar progression are independent branches. Altar must be at chosen reachable public apron in front of Cầu Rồng, not middle of traffic/river or an unmarked random alley. Kitchen can be built at approved reachable setup points. Cook requires stove frame, pot, lighter, firewood OR charcoal; ingredients frozen IDs per recipe. Do not require both wood and charcoal unless user changes design. Timers use host monotonic elapsed, no wall-clock client shortcuts. Consume fuel/ingredients correctly, show progress and allow leaving a teammate to guard while others shop. Finished shared meal/altar props persist and cannot be stolen/duplicated by late snapshots.

Render adapter `createRitualView({scene,assets,quality,...})` exposes `update(snapshot,dt)`, `dispose()` and consumes the supplied finished prop adapter, with no hard dependency on uncommitted Claude files.

Final conditions: completed altar + served mì Quảng + purchased bánh bao offering + host-observed sustained ritual interaction. Emit won request once; main ghost remains active until final success. If an item carrier disconnects, required objects remain reachable; multiplayer scenario validates concurrent placement/consumption and solo completion.

## S05 street module and world anchors

Files `src/miquang/street/**`. Export `createStreetSimulation({seed,routes,anchors})`, `stepStreet(state,dt,context)`, `streetSnapshot(state)`, `reduceStreet(state,actorId,action,context)`; data-only logic independent of Three. Render adapter `createStreetView({scene,assets,audio,quality,...})` with `update(snapshot,dt,camera)`, `dispose()`.

Vendor states driving→braking→stopped→departing, deterministic host motion, road collision/navigation and visible crossing/braking window. Stop validates actor intercept in front, speed/distance/cooldown, not client click from across the map. Offer purchase when stopped and actor close; S07 does atomic sale. Convoy route/telegraph/collision are host authoritative and shared; detailed props never become real player weapons. Capture/collision penalty requests route to centralized team life authority.

S01 exports `buildMiquangAnchors(level)` from `src/miquang/city/anchors.js` → `{shops:[{id,kind,x,z,approach}],cashSites:[],tourists:[],kitchenSites:[],altar:{x,z,heading,approach},vendorRoute:[],convoyRoutes:[],safeRespawns:[]}`. Arrays contain finite coordinates and stable IDs. S01 validates walk/bike reachability, road/sidewalk clearance and no anchors in buildings/river. S05/S07/S08 must accept injected anchors rather than hardcoding guessed coordinates.

## Art/model and UI adapters

S06 exports `loadMiquangCharacterAssets({onProgress})` and `createMiquangActor({kind,id,appearance,assets,...})` from `src/miquang/actors/index.js`. Actor `.root` is Three Group with `.update(pose,dt)` and `.dispose()`; kinds player, pursuer, tourist, vendor_rider, rowdy_rider. Reuse skeletal rigs/animations appropriately and decouple silhouette/material budgets; missing selected model is a visible integration blocker, not silently replaced final art.

Claude C2 exports `loadPropAssets({baseUrl,onProgress})` and `createItemVisual({itemId,assets,quality})` from `src/miquang/claude/props/index.js`; visual exposes `{root,dispose}`. Imported GLB URLs under public/assets/miquang/claude/. Recognition, normals/materials, reasonable scale, light response, collisions and licence matter, not just polygon count. Central consumers import through adapters; no hard dependency on Claude until artifact exists.

S02 owns core UI/main/game/AI/input and consumes modules. Clear HUD shows shared3lives, current actionable next steps, wallets/inventory and separate kitchen/altar progress; avoid a long simultaneous wall of instructions. Buy/deal/confirm/cancel/invalid price, stock error, pickup/drop, teammate progress, holding input, ghost warning, defeat/win and replay all work on keyboard/touch. No legacy egg/namebook/soul stories in active HUD/modes.
