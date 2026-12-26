# FOODWAYS Phase 6Q.7 — Search Presentation & Layout Flow Correction

## Executive summary
Implemented a focused local presentation/layout correction:
- Homepage search is now **compact** (no discovery filter dashboard; keeps search input + mode/ingredient interaction + editorial result rows).
- Explore search remains **full** (archive heading + modes + category/sort/time/servings + ingredient ANY/ALL + pagination/results).
- Search results now render in **normal document flow** (no absolute overlay), so they push content down; internal bounded scrolling (`max-height` + `overflow-y:auto`) is preserved.
- Category recipe card spacing increased consistently via the shared category-grid renderer (`project.js`).

No search/ranking/API contract changes. No DB writes/migrations/dependency changes/deploy/commits/pushes.

## Files changed
- `public/js/search-bar.js` — added explicit UI mode (`compact` for homepage/default, `full` for Explore; optional `window.FOODWAYS_SEARCH_UI_MODE`/`data-search-ui` override); hid filter dashboard in compact mode; enforced normal-flow results placement (moves results after controls, removes absolute overlay classes).
- `public/index.html` — changed results container from absolute overlay to normal-flow container; changed label to compact “Search recipes”.
- `public/explore.html` — changed results container from absolute overlay to normal-flow container (full Explore UI preserved).
- `public/js/project.js` — increased shared category-grid spacing (inline `column-gap:2rem; row-gap:3rem`) for consistent card separation across category pages.
- `functions/data/recipe-inventory/phase-6q-7-search-presentation-report.md` — this report.

## Implementation details

### 1) Compact vs full search
- **Compact (homepage):** search input, mode buttons (Recipe name/Ingredients/General), ingredient input/match controls when ingredient mode selected, result rows/count/loading/empty states, reset. No category/sort/max-time/min-servings dashboard.
- **Full (Explore):** same search core plus category, sort, max total time, min servings, Search/Reset controls, existing Explore heading/section remains.

### 2) Normal-flow results (no overlay)
- Removed absolute overlay positioning from homepage/explore results containers (`absolute left-0 right-0 top-full z-50`).
- JS also normalizes legacy overlay classes at runtime and positions results after the controls block.
- Results remain `hidden` when empty/cleared; when shown they occupy layout space and push following content down.
- Internal scrolling preserved with existing bounded container (`max-h-96 overflow-y-auto`).

### 3) Category card spacing
- Updated shared category grid in `public/js/project.js` (used by category pages) to use consistent larger gaps.
- Used inline gap styles to avoid dependency on missing compiled Tailwind gap utilities.
- Preserved existing card design/content/image aspect behavior.

## Tests
- Syntax checks: `node --check public/js/search-bar.js && node --check public/js/project.js` ✅
- Full suite: `cd functions && node --test tests/*.test.js` → **172 pass, 0 fail**.

## Real local browser verification (localhost:4124, real app/API)
### Homepage (compact)
- Controls present: mode buttons yes; sort/max-time/min-servings/category selectors **no**.
- Label: “Search recipes”.
- Results container position: `static` (normal flow), `max-height: 384px`, `overflow-y: auto`.
- Search “rice” showed 3 editorial rows; results bottom was above next section top (`pushesDown: true`).
- Clearing search hid results and restored layout (results height 0).

### Explore (full)
- Full controls present (mode/category/sort/max time/min servings) and heading “Explore Recipes”.
- Results container position: `static`.
- Search “chicken” showed 1 result; content below was pushed down (`pushesDown: true`); internal scroll bounds preserved.

### Category page (`/main-dishes`)
- Desktop: grid gaps computed as `column-gap 32px`, `row-gap 48px`; no horizontal overflow.
- Mobile (390px): row gap 48px; no horizontal overflow.

## Limitations / notes
- I did not add a screenshot artifact for this pass (Playwright screenshot call timed out in this environment earlier); verification is based on DOM/layout measurements.
- Category grid spacing fix uses inline gap styles because the project serves a built `styles.css` and some gap utility classes may not be present.
- No global CSS/theme-token/dropdown/accordion files were modified.

## Safety confirmation
- No deployment, no commits, no pushes.
- No migrations, no DB writes.
- No API/search ranking logic changes.
- Phase 6R/unrelated worktree changes preserved (no reverts).
