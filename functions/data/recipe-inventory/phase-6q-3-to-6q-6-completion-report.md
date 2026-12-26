# FOODWAYS Phase 6Q.3–6Q.6 Completion Report

## 1. Executive summary
Implemented a coordinated local recipe-discovery/reader pass across 6Q.3–6Q.6:
- **6Q.3**: Added discovery filters/sorting (category, max total time, min servings; newest/A–Z/shortest total time) to the existing recipe search/browse paths, with defensive parsing and pagination after filtering.
- **6Q.4**: Added transparent deterministic related-recipe ranking (category + ingredient-token overlap + total-time proximity + recency) with public-only/self/dedupe guards; client uses existing `/api/recipes` contract.
- **6Q.5**: Extended collections to support `recipe_ids` (additive, backward-compatible with `article_ids`), including admin serialization/service/storage passthrough, public collection payload rendering, and admin collection recipe-selection modal.
- **6Q.6**: Improved recipe detail readability/mobile/print with scoped styles (touch-friendly ingredient checklist, step spacing, mobile image ratio, print hiding of nav/footer/controls) while preserving existing recipe content/features.

No deploy/commit/push/DB migration/direct DB writes/dependency changes.

## 2. Files changed (this phase)
- `functions/services/recipeSearch.js` — added time/servings parsing, browse filter/sort helper, search filters/sort metadata, related-recipe ranking helper exports.
- `functions/services/storage.js` — `searchRecipes()` passes sort/time/servings; `getRecipes()` supports sort/time/servings (JS path when needed) for Mongo+JSON fallback.
- `functions/routes/recipes.js` — `/api/search` accepts/validates `sort`, `max_time`, `min_servings`, `max_servings`; `/api/recipes` accepts same sort/filter params; preserved legacy response behavior.
- `public/js/search-bar.js` — compact filter/sort controls (category/sort/max total time/min servings) wired to existing search flow; preserved 6Q.2.4 result layout.
- `public/js/recipe-details.js` — transparent deterministic related-recipe selection using existing API; scoped recipe-detail readability/mobile/print styles; touch-friendly ingredient checklist; preserved existing sections/print button/canonical links.
- `functions/models/Collection.js` — added additive `recipe_ids: [String]` (default []).
- `functions/services/editorial/collectionService.js` — allows/normalizes `recipe_ids` in editable payload.
- `functions/services/editorial/serializers.js` — collection public payload now includes `recipes` and `recipe_ids` (additive).
- `functions/services/editorial/adminSerializers.js` — admin collection payload includes `recipe_ids`.
- `functions/services/editorial/contentQueries.js` — collection detail fetch resolves public recipe refs by slug/id, filters non-public/missing, preserves article behavior.
- `public/js/admin/collections.js` — additive Recipes button/modal for selecting collection recipes (uses existing admin modal styles/API pattern); loads recipe options.
- `public/js/collection.js` — renders collection recipes section (clear “Stories” vs “Recipes” distinction) while preserving article rendering/order.
- Tests added:
  - `functions/tests/recipeSearch.filters.test.js`
  - `functions/tests/recipeRecommendations.test.js`
- `functions/data/recipe-inventory/phase-6q-3-to-6q-6-completion-report.md` (this report)

## 3. Implementation details by workstream

### 6Q.3 Discovery filters and sorting
- Added defensive parsing: `parseMinutes`, `parseTotalMinutes` (prep+cook, handles minutes/hours/ranges/unknown), `parseServingsValue` (max numeric value, supports ranges).
- `searchAndRankRecipes()` now accepts `sort`, `maxTime`, `minServings`, `maxServings`; applies category/time/servings filters before scoring/ranking/pagination.
- Sorts: `newest` (default for browse), `az`/`name`, `shortest_time` (unknown total time sorted last), `relevance` (default search ranking when query present).
- `/api/search` validates sort/filter params; keeps backward-compatible default mode/legacy array response for legacy callers.
- `/api/recipes` accepts the same sort/filter params; when sort/filter requires JS evaluation it loads filtered set then sorts/paginates (Mongo path) and uses same JS helper in JSON fallback.
- Search UI adds compact selects for Category/Sort/Max total time/Min servings; filters apply with existing search state and trigger search when a search is active.
- Preserved three intents (Recipe name/Ingredients/General), ANY/ALL, match counts/reasons, debouncing/stale-request handling.

### 6Q.4 Related recipes and recommendations
- Added `rankRelatedRecipes()` service helper (testable) using: same category (+), ingredient-token overlap (+, capped), total-time proximity (+ when both known), recency tie-breaker.
- Guards: excludes current recipe, excludes non-public recipes, dedupes by slug, deterministic sort, no invented synonyms.
- Client `recipe-details.js` uses existing `/api/recipes` responses (category + fallback general list) and ranks locally with the same transparent signals; keeps existing section/render contract.

### 6Q.5 Recipe-aware editorial collections
- Data contract extension is additive: `recipe_ids` added alongside existing `article_ids` (no migration).
- Existing article-only collections remain valid (`recipe_ids` defaults empty).
- Public collection detail now returns `recipes` (public only) and keeps `articles` in original collection order.
- Public collection page renders “Stories” and “Recipes” sections with clear labels; handles empty/article-only/recipe-only cases.
- Admin collection serializer/service accept and expose `recipe_ids`; admin collections UI has a Recipes modal (checkbox selection, preserves saved order, appends new selections) using existing admin modal styling.
- No automatic collection creation/population/publishing; no article association rewrites.

### 6Q.6 Recipe detail and mobile reading experience
- Preserved title/description/image/ingredients checklist/method/nutrition/notes/print/related/canonical URL behavior.
- Added scoped styles (`fw-recipe-detail-styles`) for: touch-friendly ingredient rows/labels, readable step spacing, mobile image aspect adjustment, print cleanup (hide nav/footer/theme toggle/print controls; static sticky aside).
- Ingredient checklist keeps native checkbox semantics with larger tap area.
- Related recipes remain compact editorial cards and use canonical recipe URLs.

## 4. API and data-contract changes (additive/backward-compatible)
- `/api/search` query params added (optional): `sort`, `max_time`, `min_servings`, `max_servings`. Existing params/response behavior preserved.
- `/api/recipes` query params added (optional): `sort`, `max_time`, `min_servings`, `max_servings`. Existing response shape preserved.
- Collection model/data: `recipe_ids` added (string array, default `[]`). Existing `article_ids` unchanged.
- Public collection payload: adds `recipes` array and `recipe_ids`/`article_ids` echoes; existing fields preserved.
- Admin collection payload: adds `recipe_ids`.
- No breaking route/slug/redirect changes.

## 5. Backward-compatibility findings
- Legacy `/api/search` callers without paging/mode still receive array response (unchanged).
- Existing search modes/ANY-ALL/match reasons/pagination remain intact.
- Existing article-only collections remain compatible (default empty `recipe_ids`).
- Existing recipe detail route/anchors/print button/related section remain.
- No global CSS/theme token/dropdown/accordion style files changed.

## 6. Tests added and results
Added:
- `functions/tests/recipeSearch.filters.test.js` (12 tests): total-time/servings parsing, max-time/min-servings filters, combined filters before pagination, A–Z, shortest-time unknown-last, newest, search+filters, empty-result case.
- `functions/tests/recipeRecommendations.test.js` (6 tests): excludes current/non-public, category+ingredient overlap ranking, unknown-time fallback, deterministic tie-break, no duplicates, fallback.

Run:
- `node --test tests/recipeSearch.test.js tests/recipeSearch.intent.test.js` (after 6Q.3 changes) — **33 pass, 0 fail**.
- `node --test tests/recipeSearch.filters.test.js` — **12 pass, 0 fail**.
- `node --test tests/recipeRecommendations.test.js` — **6 pass, 0 fail**.
- Full suite: `cd functions && node --test tests/*.test.js` — **172 pass, 0 fail**.

## 7. Browser / real local verification
Real local app (nodemon) on `http://localhost:4124` (not mocked):
- `/api/search?q=rice&mode=name&sort=shortest_time&paginated=true` returned 3 results in shortest-time order (Nigerian Egg Fried Rice, Coconut Rice, Jollof Rice).
- `/api/search?q=rice&mode=name&max_time=40&paginated=true` returned 2 results (Coconut Rice, Nigerian Egg Fried Rice); Jollof excluded.
- `/api/recipes?sort=shortest_time&limit=5` returned shortest-total-time-first results (Chapman Drink, Mango Smoothie, Tomato and Egg Stir-Fry, Fried Plantain, Nigerian Egg Fried Rice).
- Playwright (real page, real API): search UI showed new filter controls; “rice” name search returned 3; selecting Max total time “Up to 45 min” reduced results to 2 (Coconut Rice, Nigerian Egg Fried Rice).
- Playwright recipe detail (`/recipes/coconut-rice`, desktop): rendered recipe detail root, 7 ingredient checkboxes, 6 method steps, print button present, related links `/recipes/jollof-rice`, `/recipes/nigerian-egg-fried-rice`, `/recipes/ghanaian-style-groundnut-stew-peanut-stew`.
- Playwright recipe detail mobile (390x800): no horizontal overflow (`overflow=0`), ingredient row height ~54px, heading/content fit viewport.

Not fully browser-verified (data limitation): a published collection containing recipes was not present in local data, so collection-detail recipe rendering was verified by code-path/serializer shape check (`collectionPublic` includes `recipes` + `recipe_ids`) rather than an existing live collection record.

## 8. Known limitations / deferred work
- Search filter controls trigger when a search is active (query/ingredient search context); they do not turn the empty search panel into a browse listing by themselves (browse endpoint supports filters/sort).
- Related recipes on detail page are ranked client-side from existing `/api/recipes` responses (no new endpoint); logic is aligned with tested service helper but client duplicate is separate.
- No published collection-with-recipes record existed locally for end-to-end browser verification of a mixed collection; admin recipe-selection modal was code-integrated but not exercised against a live admin-auth session.
- Recipe time/servings parsing is defensive but limited to common text patterns; unknown/unparseable values are excluded from time/servings filters and sorted last for shortest-time.
- 6R-owned areas were avoided; no global CSS/theme/dropdown/accordion refactor performed.

## 9. Phase 6R / unrelated worktree preservation
- Did not revert or overwrite unrelated dirty worktree changes.
- Avoided global `public/css/styles.css`, theme tokens, dropdown styles, accordion styles, and unrelated Phase 6R-owned files.
- Changes were scoped to search/recipe/collection modules listed above.

## 10. Safety confirmation
- No deployment, no commits, no pushes.
- No migrations, no schema migration files, no direct DB writes/bulk mutations.
- No recipe import/publish/bulk update/destructive content operations.
- No `.env`/secrets inspection.
