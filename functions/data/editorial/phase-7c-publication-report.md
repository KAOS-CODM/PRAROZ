# FOODWAYS Phase 7C — Editorial Completion, Free Image Sourcing & Publication Activation (Report)

## 1. Verified starting inventory (real local CMS/admin API)
- Tags: 32 (existing from Phase 7B)
- Topics: 12 (existing from Phase 7B)
- Collections: 8 (existing from Phase 7B, draft)
- Contributors: 6 total (1 pre-existing + 5 Phase 7B house profiles)
- Articles: 10 total (1 pre-existing published + 9 Phase 7B drafts at start of 7C)
- Recipes: 23 (unchanged)

Pre-existing published article (untouched): "Before the Pot: The Living Craft of Fermentation in Nigerian Kitchens" (`nigerian-food-fermentation-traditions`).

## 2. Images sourced and selected (Wikimedia Commons)
All selected images were sourced from Wikimedia Commons file pages with visible license declarations. No Google Images search results were used as licensing proof. No image was assumed free without checking the file license page.

| # | File (uploaded name) | Used for | Source page | Original file URL | Creator | License | Attribution / note | Accessed |
|---|---|---|---|---|---|---|---|---|
| 1 | A_Nigeria_Jollof_Rice_with_chicken.jpg | Article: Jollof Rice...; Collection: The Nigerian Kitchen | https://commons.wikimedia.org/wiki/File:A_Nigeria_Jollof_Rice_with_chicken.jpg | https://upload.wikimedia.org/wikipedia/commons/c/c9/A_Nigeria_Jollof_Rice_with_chicken.jpg | Ei'eke | CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/deed.en) | "Ei'eke / Wikimedia Commons, CC BY-SA 4.0" (attribution required; keep license/share-alike notice) | 2026-12-26 |
| 2 | Gari_processing.jpg | Article: Gari...; Collection: Staples & Their Stories | https://commons.wikimedia.org/wiki/File:Gari_processing.jpg | https://upload.wikimedia.org/wikipedia/commons/1/11/Gari_processing.jpg | Liberty photography (Wikimedia Commons user) | CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/deed.en) | "Liberty photography / Wikimedia Commons, CC BY-SA 4.0" | 2026-12-26 |
| 3 | Afitin_04.jpg | Article: Iru...; Collection: Fermentation, Preservation & Time | https://commons.wikimedia.org/wiki/File:Afitin_04.jpg | https://upload.wikimedia.org/wikipedia/commons/b/b8/Afitin_04.jpg | Aimeabibis | CC0 1.0 Public Domain Dedication (https://creativecommons.org/publicdomain/zero/1.0/) | Attribution not required by license; source/creator recorded | 2026-12-26 |
| 4 | Palm_oil_in_a_bowl.jpg | Article: Palm Oil...; Collections: Ingredients That Travelled, African Food Histories | https://commons.wikimedia.org/wiki/File:Palm_oil_in_a_bowl.jpg | https://upload.wikimedia.org/wikipedia/commons/d/db/Palm_oil_in_a_bowl.jpg | Kulttuurinavigaattori | CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/) | Attribution not required by license; source/creator recorded | 2026-12-26 |
| 5 | Suya.jpg | Article: Suya...; Collection: Street Food & City Life | https://commons.wikimedia.org/wiki/File:Suya.jpg | https://upload.wikimedia.org/wikipedia/commons/5/54/Suya.jpg | olaoluwapemi ogunmola | CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/) | Attribution not required by license; source/creator recorded | 2026-12-26 |
| 6 | Sourdough_bread.jpg | Article: Sourdough...; Collection: Food, Memory & Identity | https://commons.wikimedia.org/wiki/File:Sourdough_bread.jpg | https://upload.wikimedia.org/wikipedia/commons/3/3c/Sourdough_bread.jpg | Anasuyas | CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/) | Attribution not required by license; source/creator recorded | 2026-12-26 |
| 7 | Smoked_fish.jpg | Article: Salt, Smoke, and Drying... | https://commons.wikimedia.org/wiki/File:Smoked_fish.jpg | https://upload.wikimedia.org/wikipedia/commons/7/7a/Smoked_fish.jpg | Daniela | CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/) | Attribution not required by license; source/creator recorded | 2026-12-26 |

## 3. Images rejected / not used
- No unsuitable images were uploaded. Two content items had no suitable verified free image attached in this pass:
  - **The Maillard Reaction: Why Browning Makes Food Taste Deeper** (article): no verified, clearly licensed image with strong direct relevance was selected/uploaded in time; article published without hero image (presentation supports no-hero).
  - **Tomatoes, Chillies, and the Making of the Modern West African Stew** (article): no verified, clearly licensed image selected/uploaded in this pass; published without hero image.
  - **The Science of Good Cooking** (collection): no ideal verified cover image selected; collection published without cover image.
- Rejected by default: any image without clear license/attribution proof, any Google Images result as proof, and generic unrelated imagery.

## 4. Media registration and approval results
- All 7 images were uploaded through the existing admin media upload workflow (`/admin/media/upload`) and registered in central media library.
- Upload records were created as pending (admin upload workflow behavior), then approved through existing admin approval endpoint/workflow (`/admin/media/:id/approve`).
- Approval status: all 7 approved.
- Source recorded as `phase7c_wikimedia_commons` (6 API uploads) / `admin_media_page` (1 UI upload).
- Credit/caption fields include creator + source + license. Original filename preserved as uploaded filename.

**Model limitation (documented):** Media model does not have dedicated license URL / source URL / rights-status fields. License and source URL were recorded in caption/credit text and in this report; this is not a full structured rights-management record. Images are not falsely marked as "fully verified" beyond the recorded source/license evidence.

## 5. Article-by-article editorial review

| Article | Slug | Review | Hero image | Result |
|---|---|---|---|---|
| Jollof Rice, From Senegambian Roots to West African Tables | jollof-rice-senegambian-roots-west-african-tables | Headline/slug/dek/body/references present; claims scoped (Senegambian/Wolof/thieboudienne context, regional adaptation) and sourced; tags/topics/collections/author attached. | Yes (CC BY-SA 4.0) | Published |
| Gari: How Cassava Becomes a West African Staple | gari-how-cassava-becomes-a-west-african-staple | Processing/safety/economy claims sourced to FAO/CGIAR; no invented stats. | Yes (CC BY-SA 4.0) | Published |
| Iru and the Deep Logic of Fermentation in Nigerian Cooking | iru-and-the-deep-logic-of-fermentation-in-nigerian-cooking | Fermentation/cultural claims modest and sourced; Parkia biglobosa/Bacillus context referenced. | Yes (CC0) | Published |
| Palm Oil in West African Cooking: Ingredient, History, and Context | palm-oil-in-west-african-cooking-history-and-context | Balanced context (West African culinary use vs global commodity concerns) with cited sources. | Yes (CC0) | Published |
| Sourdough: An Old Fermentation That Still Shapes How We Bake | sourdough-an-old-fermentation-that-still-shapes-how-we-bake | General fermentation/history claims; sources cited; no overclaiming. | Yes (CC0) | Published |
| The Maillard Reaction: Why Browning Makes Food Taste Deeper | maillard-reaction-why-browning-makes-food-taste-deeper | Science explanation scoped; references included. | No (no verified suitable image attached) | Published (no hero) |
| Salt, Smoke, and Drying: How Preservation Shaped the Way We Eat | salt-smoke-and-drying-how-preservation-shaped-the-way-we-eat | Preservation methods described generally with references. | Yes (CC0) | Published |
| Tomatoes, Chillies, and the Making of the Modern West African Stew | tomatoes-chillies-and-the-making-of-the-modern-west-african-stew | Global-origin/local-adaptation framing careful and sourced. | No (no verified suitable image attached) | Published (no hero) |
| Suya, Smoke, and the Night Economy of Nigerian Street Food | suya-smoke-and-the-night-economy-of-nigerian-street-food | Cultural/street-food description factual and modest; references included. Note: article was already in published state when 7C publish pass ran (unexpected); hero image was attached and status preserved/published. | Yes (CC0) | Published |

## 6. Article publication results and canonical URLs
All 9 Phase 7B articles are published (eligible). Pre-existing published article unchanged.

- /articles/jollof-rice-senegambian-roots-west-african-tables
- /articles/gari-how-cassava-becomes-a-west-african-staple
- /articles/iru-and-the-deep-logic-of-fermentation-in-nigerian-cooking
- /articles/palm-oil-in-west-african-cooking-history-and-context
- /articles/sourdough-an-old-fermentation-that-still-shapes-how-we-bake
- /articles/maillard-reaction-why-browning-makes-food-taste-deeper
- /articles/salt-smoke-and-drying-how-preservation-shaped-the-way-we-eat
- /articles/tomatoes-chillies-and-the-making-of-the-modern-west-african-stew
- /articles/suya-smoke-and-the-night-economy-of-nigerian-street-food

## 7. Collection publication results and URLs
All 8 collections published.

- /collections/staples-and-their-stories (cover: yes)
- /collections/african-food-histories (cover: yes)
- /collections/fermentation-preservation-and-time (cover: yes)
- /collections/the-science-of-good-cooking (cover: no)
- /collections/ingredients-that-travelled (cover: yes)
- /collections/the-nigerian-kitchen (cover: yes)
- /collections/street-food-and-city-life (cover: yes)
- /collections/food-memory-and-identity (cover: yes)

## 8. Topic lifecycle and public visibility findings
- Topic model has **no publication status field** and no topic publish/unpublish workflow (confirmed in `functions/models/Topic.js` and admin routes).
- Public `/api/topics` returns all topics by current design. This explains Phase 7B observation.
- Because there is no topic lifecycle, topics could not be "published" via workflow; no schema change was made.
- Public topic pages expose topic metadata; article visibility remains controlled by article publication state. Published articles are intentionally public; no unpublished draft articles remain.

## 9. Contributor profile results
- 5 Phase 7B house contributor profiles remain intact and clearly labeled as FOODWAYS house desks (not real individuals).
- Existing contributor unchanged.
- Contributor records are available through existing CMS/public data structures; no fake credentials added.

## 10. Public API and browser verification
- Public API: `/api/articles?limit=20` returned 10 published articles (9 new + 1 pre-existing), with hero image flags as expected.
- Public API: `/api/collections?limit=20` returned 8 published collections with cover/article counts.
- Public API: collection detail `/api/collections/the-nigerian-kitchen` returned cover image and 6 articles.
- Browser (real local app): article detail page `/articles/jollof-rice-senegambian-roots-west-african-tables` rendered H1, body content, and Cloudinary hero image.
- Browser: collection page `/collections/the-nigerian-kitchen` loaded (title/H1) but article cards/images were not observed in rendered DOM during quick check despite API returning full article/cover data; flagged for frontend follow-up (not a content/publication-status issue).
- Browser: `/articles` archive page loaded but did not render article cards in quick check despite public API returning articles; flagged for frontend follow-up.
- Recipes: not modified (no recipe status/content changes).

## 11. Test results
- `cd functions && node --test tests/*.test.js` → **177 pass, 0 fail**.

## 12. Items still awaiting human review
- Two published articles have no hero image (Maillard Reaction; Tomatoes/Chillies stew) — need verified free image selection.
- "The Science of Good Cooking" collection has no cover image.
- Media model lacks structured rights/license fields; license evidence is in caption/credit/report only.
- Confirm public articles archive and collection detail frontend rendering (API is correct; rendered cards/images were inconsistent in quick browser check).
- Editorial copy review for tone/house style and final fact-check pass by human editor before any production deployment.
- Suya article was already in published state when 7C publish pass encountered it (unexpected); status left as published per authorization to publish eligible new Phase 7B content.

## 13. Confirmation
- Pre-existing published article "Before the Pot..." was not modified.
- No recipe publication status/content changed.
- No existing records deleted/merged/overwritten.
- No direct DB writes/migrations.
- No production access/deploy/commit/push.
- Temp upload files removed from `public/uploads/_phase7c_tmp`.
