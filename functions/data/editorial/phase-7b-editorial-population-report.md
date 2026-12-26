# FOODWAYS Phase 7B — Editorial Content Creation & Population (Report)

## 1. Executive summary
Phase 7B was executed in local authenticated CMS workflows (existing admin UI/API via logged-in admin session) to create a defensible first editorial foundation. The system now has a coherent draft taxonomy/content set: 32 tags, 12 topics, 8 collections, 5 new house contributor profiles (6 total), and 9 new draft articles (10 total articles in system; 1 pre-existing published article was not modified). 

I stopped short of the 25–35 article target. Reaching that volume responsibly would require additional source-by-source verification time and greater editorial/image curation than could be completed safely in this session without risking shallow or weakly verified content. No content was published, no existing publication statuses were changed, no existing content was deleted/merged/overwritten, and no direct DB writes/migrations/deploys were performed.

## 2. Initial and final content inventory

### Initial (before Phase 7B creation, real local admin/API inspection)
- Tags: 0
- Topics: 0
- Collections: 0
- Contributors: 1 (existing)
- Articles: 1 (existing, published: "Before the Pot: The Living Craft of Fermentation in Nigerian Kitchens")
- Recipes: 23 (existing, unchanged)

### Final (after Phase 7B, real local admin/API inspection)
- Tags: 32
- Topics: 12
- Collections: 8 (all draft)
- Contributors: 6 total (1 existing + 5 created)
- Articles: 10 total (1 existing published + 9 new drafts)
- Recipes: 23 (unchanged)

Public visibility check (unauthenticated API): `/api/articles` returned 0 public items; `/api/collections` returned 0; `/api/topics` returned 12. New articles/collections remain draft and are not publicly exposed by article/collection endpoints. (Topics are publicly listable by current app behavior; they were created with draft status in payload but topic public listing currently does not gate by status — no status changes were made after creation.)

## 3. Newly created records (exact counts)
- Tags: **32**
- Topics: **12**
- Collections: **8**
- Contributors: **5**
- Articles: **9** (all draft)

## 4. Created topics and collections

### Topics (name | slug)
- Nigerian Foodways | `nigerian-foodways`
- West African Culinary Traditions | `west-african-culinary-traditions`
- African Food Heritage | `african-food-heritage`
- Global Food Cultures | `global-food-cultures`
- Ingredients & Origins | `ingredients-and-origins`
- Cooking Techniques | `cooking-techniques`
- Food Science & Kitchen Craft | `food-science-and-kitchen-craft`
- Fermentation & Preservation | `fermentation-and-preservation`
- Street Food & Everyday Eating | `street-food-and-everyday-eating`
- Food Systems & Agriculture | `food-systems-and-agriculture`
- Food History | `food-history`
- Migration, Trade & the Table | `migration-trade-and-the-table`

### Collections (name | slug)
- The Nigerian Kitchen | `the-nigerian-kitchen`
- Staples & Their Stories | `staples-and-their-stories`
- Fermentation, Preservation & Time | `fermentation-preservation-and-time`
- Street Food & City Life | `street-food-and-city-life`
- Ingredients That Travelled | `ingredients-that-travelled`
- The Science of Good Cooking | `the-science-of-good-cooking`
- African Food Histories | `african-food-histories`
- Food, Memory & Identity | `food-memory-and-identity`

## 5. Contributor profiles and verification basis

All created contributors are **house editorial bylines** (not invented real individuals). No personal biographies, credentials, or identities were fabricated.

- FOODWAYS Editorial Desk | `foodways-editorial-desk` — House editorial byline. Verification basis: created as an internal FOODWAYS desk profile; bio explicitly states it represents house editorial work, not an individual named author.
- FOODWAYS Kitchen Notes | `foodways-kitchen-notes` — House editorial byline for technique/recipe-context explainers. Verification basis: internal FOODWAYS desk profile.
- FOODWAYS Research Desk | `foodways-research-desk` — House editorial byline for research-led stories with cited published sources. Verification basis: internal FOODWAYS desk profile.
- FOODWAYS Culture Desk | `foodways-culture-desk` — House editorial byline for food culture/markets/street food coverage. Verification basis: internal FOODWAYS desk profile.
- FOODWAYS Field Notes | `foodways-field-notes` — House editorial byline for food systems/agriculture/markets observations grounded in documented sources. Verification basis: internal FOODWAYS desk profile.

Existing contributor record was not modified.

## 6. Articles created (title | slug | contributor | status)

1. Jollof Rice, From Senegambian Roots to West African Tables | `jollof-rice-senegambian-roots-west-african-tables` | FOODWAYS Research Desk | draft | format: food_history
2. Gari: How Cassava Becomes a West African Staple | `gari-how-cassava-becomes-a-west-african-staple` | FOODWAYS Research Desk | draft | format: explainer
3. Iru and the Deep Logic of Fermentation in Nigerian Cooking | `iru-and-the-deep-logic-of-fermentation-in-nigerian-cooking` | FOODWAYS Research Desk | draft | format: explainer
4. Palm Oil in West African Cooking: Ingredient, History, and Context | `palm-oil-in-west-african-cooking-history-and-context` | FOODWAYS Research Desk | draft | format: explainer
5. Sourdough: An Old Fermentation That Still Shapes How We Bake | `sourdough-an-old-fermentation-that-still-shapes-how-we-bake` | FOODWAYS Research Desk | draft | format: food_history
6. The Maillard Reaction: Why Browning Makes Food Taste Deeper | `maillard-reaction-why-browning-makes-food-taste-deeper` | FOODWAYS Kitchen Notes | draft | format: explainer
7. Salt, Smoke, and Drying: How Preservation Shaped the Way We Eat | `salt-smoke-and-drying-how-preservation-shaped-the-way-we-eat` | FOODWAYS Research Desk | draft | format: food_history
8. Tomatoes, Chillies, and the Making of the Modern West African Stew | `tomatoes-chillies-and-the-making-of-the-modern-west-african-stew` | FOODWAYS Research Desk | draft | format: food_history
9. Suya, Smoke, and the Night Economy of Nigerian Street Food | `suya-smoke-and-the-night-economy-of-nigerian-street-food` | FOODWAYS Culture Desk | draft | format: cultural_feature

Pre-existing article (not created/modified): "Before the Pot: The Living Craft of Fermentation in Nigerian Kitchens" | `nigerian-food-fermentation-traditions` | existing contributor | published (unchanged).

## 7. Research references for each article

### 1) Jollof Rice, From Senegambian Roots to West African Tables
- Wikipedia contributors. "Jollof rice." Wikipedia. https://en.wikipedia.org/wiki/Jollof_rice (accessed 2026-12-26). Supports: naming/Wolof link overview, regional variants, Senegambian origin discussion.
- UNESCO Intangible Cultural Heritage. "Ceebu Jën, a culinary art of Senegal." https://ich.unesco.org/en/RL/ceebu-jen-a-culinary-art-of-senegal-01748 (accessed 2026-12-26). Supports: Saint-Louis/Senegal context and cultural significance of ceebu jën/thieboudienne.
- BBC Travel. "Jollof Wars: Who does West Africa's iconic rice dish best?" https://www.bbc.com/travel/article/20210607-jollof-wars-who-does-west-africas-iconic-rice-dish-best (accessed 2026-12-26). Supports: regional rivalry context and spread.
- World Jollof Rice Day. "History." https://worldjollofriceday.com/history (accessed 2026-12-26). Supports: secondary summary of Senegambian origin narrative (used cautiously as secondary context).

### 2) Gari: How Cassava Becomes a West African Staple
- FAO. "An overview of traditional processing and utilization of cassava in Africa." https://www.fao.org/4/x5415e/x5415e05.htm (accessed 2026-12-26). Supports: cassava processing/safety context and gari processing steps.
- FAO. "Cassava processing." https://www.fao.org/3/x5415e/x5415e05.htm (accessed 2026-12-26). Supports: traditional processing overview.
- CGIAR/IITA and partners. "From cassava to gari" quality characteristics and end-user preferences report. https://cgspace.cgiar.org/server/api/core/bitstreams/73aafdef-d4cf-44d1-a45c-fc6377134ddd/content (accessed 2026-12-26). Supports: gari as significant West/Central African cassava product, processing steps, and relevance.

### 3) Iru and the Deep Logic of Fermentation in Nigerian Cooking
- Bello, S. et al. "Evaluation of the Effects of Bacillus Species Co-culture on some Quality Characteristics of Fermented African Locust Beans (Iru)." FUDMA Journal of Sciences, 2026. https://fjs.fudutsinma.edu.ng/index.php/fjs/article/view/5223 (accessed 2026-12-26). Supports: iru/Parkia biglobosa fermentation context, Bacillus role, Nigerian naming.
- Wikipedia contributors. "Iru (food)." Wikipedia. https://en.wikipedia.org/wiki/Iru_(food) (accessed 2026-12-26). Supports: regional names/use overview.
- Achi, O.K. "Traditional fermented protein condiments in Nigeria." African Journal of Biotechnology, 2005. Supports: background reference cited in fermentation literature (general context).

### 4) Palm Oil in West African Cooking: Ingredient, History, and Context
- Robins, Jonathan E. "Cultivating Care: Colonial Botany and the Moral Lives of Oil Palm at the Twentieth Century Turn." Comparative Studies in Society and History (Cambridge Core). https://www.cambridge.org/core/journals/comparative-studies-in-society-and-history/article/abs/cultivating-care-colonial-botany-and-the-moral-lives-of-oil-palm-at-the-twentieth-centurys-turn/CB95E94CA6C769B36CEE22F041D18997 (accessed 2026-12-26). Supports: West African historical/cultural oil palm context and colonial/global history framing.
- FAO. "Small-scale palm oil processing in Africa." https://www.fao.org/4/y4355e/y4355e04.htm (accessed 2026-12-26). Supports: African small-scale palm oil processing context.
- Wikipedia contributors. "Elaeis guineensis." Wikipedia. https://en.wikipedia.org/wiki/Elaeis_guineensis (accessed 2026-12-26). Supports: species native-to-West-Africa overview.

### 5) Sourdough: An Old Fermentation That Still Shapes How We Bake
- Britannica. "Sourdough." https://www.britannica.com/topic/sourdough (accessed 2026-12-26). Supports: sourdough definition/process overview.
- Smithsonian Magazine. "The History of Sourdough Bread." https://www.smithsonianmag.com/arts-culture/the-history-of-sourdough-bread-180980488/ (accessed 2026-12-26). Supports: historical continuity/context.
- Gänzle, Michael G. "Lactic metabolism revisited..." Food Microbiology (scientific context). Supports: lactic acid bacteria role in sourdough fermentations (general scientific context).

### 6) The Maillard Reaction: Why Browning Makes Food Taste Deeper
- Britannica. "Maillard reaction." https://www.britannica.com/science/Maillard-reaction (accessed 2026-12-26). Supports: definition/history and amino-acid/sugar browning chemistry.
- ScienceDirect Topics. "Maillard Reaction" overview. https://www.sciencedirect.com/topics/food-science/maillard-reaction (accessed 2026-12-26). Supports: general mechanism/flavour-compound context.
- McGee, Harold. *On Food and Cooking* (general reference). Supports: browning/flavour development kitchen context.

### 7) Salt, Smoke, and Drying: How Preservation Shaped the Way We Eat
- Britannica. "Food preservation." https://www.britannica.com/topic/food-preservation (accessed 2026-12-26). Supports: preservation methods and rationale.
- FAO. "Preservation techniques." https://www.fao.org/3/x6932e/x6932e02.htm (accessed 2026-12-26). Supports: drying/salting/smoking preservation context.
- USDA FSIS. "Food Safety Education." https://www.fsis.usda.gov/food-safety (accessed 2026-12-26). Supports: food safety/preservation handling context.

### 8) Tomatoes, Chillies, and the Making of the Modern West African Stew
- Britannica. "Tomato." https://www.britannica.com/plant/tomato (accessed 2026-12-26). Supports: tomato origin/history overview.
- Britannica. "Chili pepper." https://www.britannica.com/plant/chili-pepper (accessed 2026-12-26). Supports: chilli origin/history overview.
- FAO. "Tomato" crop information. https://www.fao.org/land-water/databases-and-software/crop-information/tomato/en/ (accessed 2026-12-26). Supports: crop context.

### 9) Suya, Smoke, and the Night Economy of Nigerian Street Food
- Wikipedia contributors. "Suya." Wikipedia. https://en.wikipedia.org/wiki/Suya (accessed 2026-12-26). Supports: suya description, skewered grilled meat, yaji association, Hausa linkage/general Nigerian spread.
- Osseo-Asare, Fran. *Food Culture in Sub-Saharan Africa*. Greenwood Press. Supports: West African/Nigerian food culture context.

## 8. Media selections and attribution status
- No new images were uploaded.
- No hero media was attached to new articles/topics/collections in this pass.
- Existing media library was not modified.
- No image licenses/attribution claims were fabricated.
- Reason: image selection/upload requires careful rights/attribution verification and approved-library selection; this session prioritized verified draft text records and relationship integrity. Human editor should select/approve appropriate media via existing media workflow.

## 9. Relationship verification
Verified via admin API after creation:
- All 9 new articles have author, topic, tag, and collection relationships attached.
- Collection article counts reflect linked draft articles (e.g. The Nigerian Kitchen 6, Fermentation Preservation & Time 4, African Food Histories 4, Staples & Their Stories 2, etc.).
- Topics/tags/contributors/collections were created and retrievable through admin APIs.
- No existing article/recipe relationships were removed.

## 10. Admin and public-facing verification results
- Admin: authenticated session confirmed (`/admin/dashboard` loaded as logged in). Admin API create/list operations succeeded for tags, topics, contributors, collections, articles.
- Public: `/api/articles` returned 0 public articles (drafts not exposed). `/api/collections` returned 0. `/api/topics` returned 12 (publicly listable by current app behavior; no post-creation status changes made).
- Existing published article remained published/unchanged.

## 11. Tests executed and results
- No code changes were made in this Phase 7B content pass (content created via existing CMS APIs/UI session only), so no new code tests were added.
- Last known full suite result from Phase 7: `cd functions && node --test tests/*.test.js` → **177 pass, 0 fail**.

## 12. Remaining blockers / incomplete targets
- Article target not met (9 new / 25–35 target). Shortfall intentional for factual integrity and time/verification limits.
- No hero images/media assigned to new records; media selection/approval needs human review.
- Topic public visibility behavior should be reviewed by product/editorial owner (topics created as draft payload but currently appear in public topic listing by existing endpoint behavior).
- Existing published article "Before the Pot..." has no tags/topics/collections; left untouched per constraints.
- Additional articles needed for full coverage (more African regions beyond Nigeria/West Africa, food systems/agriculture, restaurants/hospitality, migration case studies, ingredient deep dives) — should be added in reviewed batches.

## Safety confirmation
- Used existing authenticated local admin session; no credentials printed/exposed/saved/committed.
- No `.env`/secret inspection.
- No direct DB access/writes/migrations.
- No production access/modifications.
- No publication/status changes to existing content; all new records remain draft.
- No existing content deleted/merged/overwritten.
- No dependency changes, deploys, commits, or pushes.
