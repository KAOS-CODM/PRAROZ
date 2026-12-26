# FOODWAYS Phase 6Q.2.3 — Intent-Aware Recipe Search (Completion Report)

## Executive summary
Implemented intent-aware search with three explicit modes: **Recipe name**, **Ingredients**, and **General discovery**. Fixed the remaining Phase 6Q.2.2 relevance problems: rice description-leakage, butter/peanut-butter false match, and weak mixed-intent results. Legacy `/api/search` callers remain compatible (default general mode, legacy array response when no mode/paging params).

## Files changed
- `functions/services/recipeSearch.js` — added `mode/intent` support (`name|ingredients|general`), match-reason metadata (`reasons`, `matchedFields`), description-only leakage suppression in general mode, ingredient-only matching in ingredient mode, name-only matching in name mode, conservative `peanut butter` vs `butter` guard.
- `functions/services/storage.js` — passes `mode` through search options/meta; includes `_search.reasons`/`matchedFields` in results.
- `functions/routes/recipes.js` — accepts `mode`/`intent` param (validated); defaults to `general`; keeps legacy array response for legacy callers.
- `public/js/search-bar.js` — 3-mode UI (Recipe name / Ingredients / General), sends `mode`, shows concise match-reason labels and ingredient match counts (no internal scores).
- `functions/tests/recipeSearch.intent.test.js` — regression tests for 6Q.2.3 intent/relevance cases.
- `functions/data/recipe-inventory/phase-6q-2-3-completion-report.md` — this report.

## Implementation / compatibility decisions
- **Default mode:** `general` (backward-compatible, but with relevance fixes).
- **Name mode:** matches name (+slug token) only.
- **Ingredients mode:** matches ingredient-list text only; query text in this mode is also evaluated against ingredient text only; ANY/ALL preserved.
- **General mode:** all query terms must be present; requires strong evidence (name or ingredient/slug). Description-only single-term matches are suppressed (fixes “Serve with rice…” leakage). Specific multi-term description-only phrase matches remain allowed.
- **Butter guard (conservative):** `butter` token does not match `peanut butter` unless query also includes `peanut`. No broad exclusion list/synonyms.
- **API response:** legacy callers (no mode/paging/new params) still receive array. New callers receive `{recipes,pagination,meta}` including `meta.mode` and per-recipe `_search.reasons`.

## Real catalogue verification (localhost:4124 nodemon, real API)

| Query/mode | Total | Result names (reasons/counts) |
|---|---:|---|
| `rice` name | 3 | Coconut Rice, Nigerian Egg Fried Rice, Jollof Rice (name) |
| `rice` ingredients | 3 | Coconut Rice, Nigerian Egg Fried Rice, Jollof Rice (ingredient) |
| `rice` general | 3 | Coconut Rice, Nigerian Egg Fried Rice, Jollof Rice (name+ingredient+description) — no description-leakage recipes |
| `butter` ingredients | 6 | Coconut Rice, Classic Pancakes, Chin Chin, Chocolate Lava Cake, Molten Brownie Sundae, Molten Chocolate Lava Cake (**no Groundnut Stew**) |
| `peanut butter` ingredients | 1 | Ghanaian-Style Groundnut Stew (Peanut Stew) |
| `tomatoes` ingredients | 5 | Shakshuka, Groundnut Stew, Tomato and Egg Stir-Fry, Suya-Spiced Grilled Chicken, Jollof Rice |
| `chicken` name | 1 | Suya-Spiced Grilled Chicken |
| `chicken` ingredients | 3 | Groundnut Stew, Suya-Spiced Grilled Chicken, Jollof Rice |
| `plantain` name | 1 | Fried Plantain (Dodo) |
| `coconut` general | 1 | Coconut Rice |
| `tomatoes,onions,rice` ANY ingredients | 11 | Jollof 3/3; Coconut/Shakshuka/Nigerian Egg Fried Rice/Groundnut/Tomato Egg/Suya 2/3; Moi Moi/Efo Riro/Akara/Egusi 1/3 |
| `tomatoes,onions,rice` ALL ingredients | 1 | Jollof Rice 3/3 |
| `flour,butter,eggs` ANY ingredients | 12 | 5 baked goods at 3/3, then 1/3 matches |
| `flour,butter,eggs` ALL ingredients | 5 | Classic Pancakes, Chin Chin, Chocolate Lava Cake, Molten Brownie Sundae, Molten Chocolate Lava Cake |
| `xylophone` general | 0 | [] |

## Regression tests
Added `functions/tests/recipeSearch.intent.test.js` covering: name-only, ingredient-only, general ranking, description-only exclusion, rice leakage, butter vs peanut butter, coconut rice, ANY 1/3 vs 3/3 ranking, ALL, empty/unmatched, category+mode, pagination, reason metadata.

## Test results
- Syntax checks: `recipeSearch.js`, `storage.js`, `routes/recipes.js`, `search-bar.js` ✅
- `cd functions && node --test tests/*.test.js` ✅ **154 pass, 0 fail**

## Playwright (real API, no mocks, localhost:4124)
- **Name mode** `rice`: 3 results (Coconut Rice, Nigerian Egg Fried Rice, Jollof Rice), “Recipe name match” labels ✅
- **Ingredients mode** `butter`: 6 results, no Groundnut Stew ✅
- **Ingredients ANY** `tomatoes,onions,rice`: 11 results, `Matches 3/3` then `2/3` labels ✅
- **Ingredients ALL** `tomatoes,onions,rice`: 1 result (Jollof Rice, 3/3) ✅
- **General mode** `rice` mobile (390x800): 3 results only, no horizontal overflow ✅

## Remaining limitations
- Port 4128 server process is stale (not restarted); 4124 nodemon was used for real verification.
- Butter/peanut-butter guard is narrow by design (only that confirmed compound). Other compound-semantics may exist in future data.
- Ingredient matching remains text/token-based over unstructured ingredient lines (no synonym/entity normalization).
- Misspellings/fuzzy name matching not supported.
- Description-only multi-term descriptive query can still match in general mode (intentional, specific-phrase allowance).
