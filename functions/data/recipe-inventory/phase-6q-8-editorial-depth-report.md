# FOODWAYS Phase 6Q.8 — Unified Editorial Card Design with Immersive Depth

## 1. Executive summary
Implemented a restrained "Warm Modernist Editorial Depth" card language across the requested recipe/topic/collection surfaces using a shared scoped style injector (no global CSS/theme-token edits). Recipe row cards (homepage/explore/related) and grid cards (category recipes, topics, collections, collection-detail items) now share one visual family: warm paper surfaces, subtle resting shadows, restrained borders, editorial typography, gentle hover lift/zoom, and visible keyboard focus.

No API/routes/data-contract/schema/dependency/deploy/commit/push changes.

## 2. Files changed
- `public/js/editorial-cards.js` — new shared scoped style injector (`window.FoodwaysEditorialCards.install()`), idempotent.
- `public/js/project.js` — loads shared card style; recipe category grid cards converted to shared `fw-card` markup.
- `public/js/home-editorial.js` — loads shared card style (homepage recipe row cards).
- `public/js/explore.js` — loads shared card style (explore recipe row cards).
- `public/js/recipe-details.js` — loads shared card style (related recipe row cards).
- `public/js/topics.js` — loads shared card style; topic cards converted to shared `fw-card` markup (single-link, no nested interactive elements).
- `public/js/collections.js` — loads shared card style; collection cards converted to shared `fw-card fw-card--collection` markup.
- `public/js/collection.js` — loads shared card style; collection-detail article/recipe cards converted to shared `fw-card` markup.
- `functions/data/recipe-inventory/phase-6q-8-editorial-depth-report.md` — this report.

## 3. Card design changes by content type

### Recipe cards
- **Category grid (project.js):** image-led elevated cards with resting shadow + border, 4:3 image, `object-fit: cover`, serif title, description clamp, prep/cook/servings meta, CTA. Hover/focus: subtle lift (~4px) and image zoom (1.02). 
- **Homepage/explore/related row cards (`fw-recipe-row`):** kept existing row structure/content; added restrained resting depth on image container, hover lift, focus outline, and gentle image zoom via shared scoped CSS.

### Topic cards
- Converted to single-link `fw-card` (no nested links). Photography-led cover, kicker with story count, serif title, description, "View topic" CTA. Same shadow/border/hover/focus language as recipe cards.

### Collection cards
- Converted to single-link `fw-card fw-card--collection` (slightly more expressive): taller cover ratio, stronger resting shadow, larger serif title, collection/date/count metadata, editorial description, "View collection" CTA.

## 4. Shared visual conventions
- Warm paper-tinted surface (`rgba(246,241,232,0.72)` light / dark translucent surface).
- Ink typography; Newsreader serif titles; IBM Plex Mono metadata/kickers/CTA; body text uses existing sans.
- Soft layered shadows visible at rest; stronger but restrained on hover.
- Warm subtle borders (`ink/shell` tints), clay/saffron hover/focus accents.
- Consistent image treatment: overflow-hidden media, `object-fit: cover`, gentle zoom on hover.
- No 3D transforms/perspective, no glassmorphism, no neon/heavy shadows, no excessive rounding/gradients.

## 5. Responsive verification
- Category grid (`/main-dishes`, desktop 1280px): 2 cards rendered, no horizontal overflow, gaps preserved (32px/48px from 6Q.7).
- Mobile check (390px, category page): no horizontal overflow; cards fit viewport.
- Topics page: 2 cards rendered, no overflow.
- Collections page: no published collection cards in local data; page loaded with no overflow.

## 6. Accessibility verification
- Keyboard focus: visible `:focus-visible` outline on `.fw-card` and `.fw-recipe-row` (clay light / saffron dark).
- No nested interactive elements in updated topic/collection/collection-detail grid cards (whole card is one link).
- Hover not required for understanding (content/CTA visible at rest).
- Reduced motion: `@media (prefers-reduced-motion: reduce)` disables transitions/transforms for cards/images.
- Touch: no hover-dependent functionality.

## 7. Automated test results
- `cd functions && node --test tests/*.test.js` → **172 pass, 0 fail**.

## 8. Browser verification (real local app)
Local app: `http://localhost:4124` (nodemon), Playwright DOM/layout checks.
- Homepage (`/`): editorial card style loaded; 4 `.fw-recipe-row` cards present; row image container has resting shadow + border; no horizontal overflow.
- Category grid (`/main-dishes`): 2 `.fw-card` recipe cards; resting shadow/border present; `border-radius: 0px`; image `object-fit: cover`; no overflow.
- Topics (`/topics`): 2 `.fw-card` topic cards; style loaded; no overflow.
- Collections (`/collections`): style loaded; no overflow; no published collection cards in local data to visually confirm collection-specific count badge.
- Recipe detail related cards use existing `.fw-recipe-row` markup and receive shared row style (covered by code + style load on recipe-details).

## 9. Known limitations
- I did not capture screenshot artifacts in this pass; verification is based on Playwright DOM/CSS measurements.
- Collections directory had no published local collection records at verification time, so collection-card live data rendering (count/date) was not visually confirmed in-browser beyond code inspection.
- Row-card depth is applied via scoped additive CSS targeting existing `.fw-recipe-row` (no global CSS file edit). Existing global row layout remains in place.
- I did not modify global `public/css/styles.css` or theme tokens; some legacy utility classes remain in markup where harmless.

## 10. Safety / preservation confirmation
- No deployment, commits, pushes, migrations, DB writes, or dependency changes.
- No global CSS/theme-token/dropdown/accordion/shared 6R-owned UI files modified.
- Unrelated dirty worktree changes were preserved and not reverted.
