# Mì Quảng: real dish versus game rules

Citation IDs refer to [SOURCES.md](SOURCES.md).

## Real, supported by read sources

| Fact | Sources |
|---|---|
| A rice-noodle dish associated with Quảng Nam and Đà Nẵng, claimed by both | `michelin_2024` |
| Wide rice-flour noodles, turmeric-tinted in some recipes | `michelin_2024`, `danang_tourism_2019`, `vns_ong_tao_2025` |
| Shrimp and pork are common proteins, and many others exist | `michelin_2024`, `laodong_2024` |
| Little, concentrated broth compared with phở, ladled to about the top of the noodles | `vns_ong_tao_2025` |
| Herbs and vegetables on the side, banana flower prominent | `danang_tourism_2019`, `michelin_2024` |
| Roasted peanuts and toasted sesame rice crackers | `michelin_2024`, `danang_tourism_2019`, `vneconomy_heritage_2024` |
| Quail eggs are a common optional addition | `michelin_2024`, `vns_ong_tao_2025`, `laodong_2024` |
| Reported added to the national intangible heritage list in August 2024 | `vneconomy_heritage_2024`, `sggp_heritage_2024` |
| The dish is served at family gatherings, death anniversaries and Tết | `michelin_2024` |

The last row is a general statement about when families eat this dish. It does **not** make the game's altar an authentic practice.

## Invented for this game

Source: `project_brief`, `project_contract`. None of this describes a real practice.

- Shops of the dead, ghost tourists, buying and reselling water to ghosts.
- Exactly three lives shared by the whole team. Outrageous pricing, capture and convoy hits draw on that one pool.
- The altar in front of Cầu Rồng, its five pieces, the order of play.
- Offering mì Quảng and bánh bao to release the pursuer. It is a fictional win condition and should never be presented as a real ritual that must be performed this way. `FICTION_NOTICE` carries this statement in VI and EN for credits or a how-to screen.
- Stopping a fast motorbike to buy bánh bao. Bánh bao is not part of mì Quảng; it is a separate required offering.
- All prices, stock counts, timers and quantities. These are game balance, never real-world prices or cooking guidance.

## Simplifications of the real dish

| Game | Real dish |
|---|---|
| One bottle of water plus one seasoning pack | A stock stewed from bones or shrimp and pork, seasoned by the cook |
| Fixed list of 8 ingredients | Toppings and proteins vary by cook and place |
| 45 s then 8 s | Far longer in a real kitchen |
| One portable bowl for the team | Individual bowls |

## Default recipe in the data

Pork-and-shrimp mì Quảng, shallow broth. `stock`: `bottled_water`, `pork`, `shrimp`, `seasoning`. `garnish`: `rice_noodles`, `herbs`, `peanuts`, `sesame_cracker`. Fuel is `firewood` or `charcoal`, never both.

**Quail egg** appears only in `RECIPE_DETAIL.optionalVariants` with `itemId: null` and `gameplay: 'none'`. It has no contract item ID, no stock, no objective. The validator and tests fail if that changes, so the old egg quest cannot return through this data. C2 may include a halved egg as bowl dressing only if it is not mistaken for a collectible.

## Vietnamese copy notes

Shopkeepers use light central speech (mô, chi, rứa, hông, nghe) so all Vietnamese players can follow it. Treat this as stylised and get a native Quảng reader to review before release. The word "nhưn" for the topping follows the local usage reported by `vneconomy_heritage_2024`.

The vendor call lines are short generic street-cry text. Do not reuse any specific seller's recording or the viral clip referred to in `znews_banh_bao_2026`.
