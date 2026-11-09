# C1 report: researched catalog data

Source checkpoint: `a1a45c2bd471c2d0f8e0efa67c32e5afdfcd73f1`. Branch: `codex/miquang-v2-claude-c1`. PR: https://github.com/doandanh-zah/chill-night-danang/pull/36. Data commit: `5abd4687311f123121fa94f3feab053f940acd7b`; this report is the commit after it.

This stream is data only. Nothing in the game imports it yet, and it is not evidence that the game works end to end.

## Done

- Bilingual info for all 21 contract item IDs, with per-item provenance.
- S07-shaped catalog, S08-shaped recipe, five shop types with dialogue, tourist negotiation copy, bánh bao calls, kitchen and altar lines, shared-life messages.
- Source register and real-versus-game notes in `docs/miquang-v2/claude-research/`.
- Pure validator plus mutation tests.

## Exports (`src/miquang/claude/catalog/index.js`)

| Export | Shape / purpose |
|---|---|
| `CLAUDE_CATALOG` | `{items:{[id]:{label,shopKind,price,stock}}}`, VI labels. Frozen; S07 copies it |
| `buildEconomyCatalog({lang})` | Same shape, plain object, `vi` or `en` labels |
| `CLAUDE_RECIPE` | `{stockMs,assemblyMs,ritualMs,stock[],garnish[]}` for S08. Durations equal the S08 WIP defaults |
| `RECIPE_DETAIL`, `FICTION_NOTICE` | Dish description, stages, abstractions, documentation-only variants, credits text |
| `ITEM_INFO` | `{[id]:{group,label:{vi,en},description:{vi,en},provenance[]}}` |
| `TEAM_SHOPPING_LIST`, `ALTAR_ITEM_IDS` | One fixed team recipe; fuel is `{anyOf:[firewood,charcoal]}` |
| `SHOP_KIND_IDS`, `SHOP_TYPES` | `drinks,ingredients,kitchen,altar,vendor`, each with name, sign, keeper and `lines` |
| `TOURIST_LINES`, `VENDOR_CALLS`, `VENDOR_LINES`, `KITCHEN_LINES`, `ALTAR_LINES`, `SHARED_LIFE_LINES` | `{vi,en}` lines or arrays of variants |
| `formatLine(entry,{lang,vars})`, `pickLine(variants,index)` | Rendering; pass a host-derived index so peers agree |
| `BALANCE_ASSUMPTIONS`, `CATALOG_BUNDLE`, `SOURCES`, `ACCESS_DATE` | Inputs and the whole bundle |
| `validateCatalogBundle(bundle)`, `assertValidCatalogBundle(bundle)` | `{ok,errors:[{code,path,message}],summary}` |

Placeholders in copy: `{price} {counter} {item} {lives} {max} {seconds}`.

## Integration

```js
import { CLAUDE_CATALOG, CLAUDE_RECIPE, TOURIST_LINES, formatLine } from './miquang/claude/catalog/index.js';
const economy = createEconomy({ seed, playerIds, catalog: CLAUDE_CATALOG, anchors, roundId });
const ritual = createRitual({ seed, anchors, recipe: CLAUDE_RECIPE });
```

- **S07:** the catalog is optional injected data, so the module keeps working without it. Use `riskyWarning` before confirming an outrageous price and `outrageous` when the single `life_loss_requested` event fires. S07 keeps its own valuation and rules.
- **S08:** `CLAUDE_RECIPE` passes its strict order check. Kitchen and altar copy is keyed by the action kinds where they exist. `cook_stock` and `cook_assembly` distinguish the two `cook_start` stages.
- **S02 / S05:** use `SHARED_LIFE_LINES` for the HUD. Copy is plain data, ready to merge into `src/i18n.js` by its owner. `VENDOR_CALLS` is text only.

## Tests actually run

`node --test src/miquang/claude/catalog/catalog.test.mjs` on Node 22.23.2: **62 tests, 62 pass, 0 fail**. 52 are mutation cases, each asserting the specific error code for one broken rule.

Ad-hoc compatibility against **uncommitted Codex WIP** at `/private/tmp/chillnight-miquang-v2-20261109/{s07,s08}`, run from a scratchpad script and not committed:

- `normalizeCatalog` accepted VI and EN catalogs, 21 items.
- `createEconomy` built all five shop kinds with fixture anchors.
- `createRitual` accepted `CLAUDE_RECIPE`.
- Every S07 `REQUIRED_PURCHASES` item is on the shopping list.

That WIP can change. Re-run after S07 and S08 land. No browser test was run, because nothing renders this data yet.

## Balance (game units, never real prices)

| Measure | Value |
|---|---|
| Full team recipe, cheaper fuel | 115,000 |
| With charcoal | 116,000 |
| Bottled water price | 4,000 |
| Water sales needed at assumed floor 9,000 | 23 |
| Water sales needed at assumed typical 12,000 | 15 |
| Validator limit at floor | 24 |

The sale values mirror S07's WIP tourist valuation. Cash pickups are not counted, so these are upper bounds. S07's balance simulation should decide the final numbers; this is a proposal and has not been played.

## Provenance

Eight external pages were read and two project documents are cited; see [SOURCES.md](claude-research/SOURCES.md). Visit Quang Nam returned HTTP 403 and the validator rejects citing it. Sources disagree on the dish's age, so no founding date is used. The altar offering is recorded as fiction and `FICTION_NOTICE` says so.

## Still missing

- S07 balance simulation of these prices, and any playtest.
- Native Quảng review of the Vietnamese copy. The dialect touches are stylised.
- A licensed or newly recorded bánh bao call (S05).
- In-game use: no Codex stream imports this yet.

## Contract change requests

None. Item IDs and contract files were not changed.

Note for the coordinator, no change requested: the contract has no item ID for dropped cash or for a quail egg. Neither is needed here.
