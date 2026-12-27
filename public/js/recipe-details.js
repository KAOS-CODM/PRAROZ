document.addEventListener("DOMContentLoaded", () => {
  (function ensureEditorialCards(){ if(window.FoodwaysEditorialCards){window.FoodwaysEditorialCards.install();return;} if(document.getElementById('fw-editorial-cards-script')) return; const s=document.createElement('script'); s.id='fw-editorial-cards-script'; s.src='/js/editorial-cards.js'; s.defer=true; document.head.appendChild(s); })();
    const recipeRoot = document.getElementById("recipe-details");

    if (!recipeRoot) return;

    const decodeSegment = (value) => {
        try {
            return decodeURIComponent(value);
        } catch {
            return value;
        }
    };

    const pathParts = window.location.pathname.split("/").filter(Boolean);
    // Support canonical /recipes/:slug and legacy /recipes/:category/:slug
    let category = "";
    let recipeSlug = "";
    if (pathParts[0] === "recipes" && pathParts.length === 2) {
        recipeSlug = decodeSegment(pathParts[1] || "");
    } else if (pathParts[0] === "recipes" && pathParts.length >= 3) {
        category = decodeSegment(pathParts[1] || "");
        recipeSlug = decodeSegment(pathParts[2] || "");
    }

    const escapeHtml = (value) => String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

    const slugify = (value) => String(value || "")
        .toLowerCase()
        .trim()
        .replace(/\s+/g, "-")
        .replace(/[^\w-]/g, "");

    const normalizeImage = (image) => {
        if (!image) return "/images/foodways-fallback.svg";
        if (/^https?:\/\//i.test(image)) return image;
        return `/${String(image).replace(/^\/+/, "")}`;
    };

    const displayValue = (value) => {
        if (value === null || value === undefined) return "";
        return String(value).trim();
    };

    const cleanMeta = (value) => {
        const text = displayValue(value);
        if (!text) return "";
        if (/^(minutes?|hours?|seconds?|people|slices?|pieces?)$/i.test(text)) return "";
        return text;
    };

    const capitalize = (value) => {
        const text = displayValue(value);
        if (!text) return "";
        return text.charAt(0).toUpperCase() + text.slice(1);
    };

    const recipeUrl = (recipe, fallbackCategory = "") => {
        const slug = recipe?.slug || slugify(recipe?.name);
        if (!slug) return "/explore";
        return `/recipes/${encodeURIComponent(slug)}`;
    };

    const HTML_BLOCK_RE = /<\s*(ol|ul|li|p|div|section|article|br)\b/i;

    const parseHtmlToLines = (value) => {
        const html = String(value ?? "").trim();
        if (!html || !HTML_BLOCK_RE.test(html)) return null;

        // Parse in a detached document. Nothing is inserted into the live page.
        const doc = new DOMParser().parseFromString(html, "text/html");
        doc.querySelectorAll("script, style, noscript, iframe, object, embed")
            .forEach((node) => node.remove());
        doc.querySelectorAll("br").forEach((node) => node.replaceWith(" "));

        const listItems = [...doc.querySelectorAll("li")]
            .map((item) => item.textContent.replace(/\s+/g, " ").trim())
            .filter(Boolean);

        if (listItems.length) return listItems;

        doc.body.querySelectorAll("p, div, section, article, h1, h2, h3, h4, h5, h6")
            .forEach((node) => node.append("\n"));

        const lines = doc.body.textContent
            .split(/\n+/)
            .map((item) => item.replace(/\s+/g, " ").trim())
            .filter(Boolean);

        return lines.length ? lines : null;
    };

    const normalizeList = (value) => {
        const items = [];

        const visit = (entry) => {
            if (entry === null || entry === undefined) return;
            if (Array.isArray(entry)) {
                entry.forEach(visit);
                return;
            }

            const text = String(entry).trim();
            if (!text) return;

            const parsed = parseHtmlToLines(text);
            if (parsed) {
                parsed.forEach(visit);
                return;
            }

            text.split(/\r?\n+/g)
                .map((item) => item.replace(/^\s*[-*•]\s*/, "").trim())
                .filter(Boolean)
                .forEach((item) => items.push(item));
        };

        visit(value);
        return items;
    };

    const cleanStep = (value) => String(value ?? "")
        .replace(/\u00a0/g, " ")
        .replace(/\s+/g, " ")
        .replace(/^\s*(?:step\s*)?\d+\s*[.)\-:]\s*/i, "")
        .trim();

    const normalizeSteps = (value) => normalizeList(value)
        .map(cleanStep)
        .filter((step) => step && !/^-{3,}$/.test(step));

    const isPlaceholderText = (value) => {
        const text = displayValue(value);
        if (!text) return true;
        return /^(coming soon|lorem ipsum(\s+dolor)?|n\/?a|tbd|todo|placeholder|no description( available)?)[!.\s]*$/i.test(text);
    };

    const cleanDescription = (value) => isPlaceholderText(value) ? "" : displayValue(value);

    const renderLoading = () => {
        recipeRoot.innerHTML = `
            <div class="fw-container py-14 sm:py-20">
                <p class="fw-kicker" role="status">FOODWAYS recipe archive</p>
                <div class="mt-6 h-12 w-4/5 animate-pulse bg-ink/10 dark:bg-shell/10"></div>
                <div class="mt-4 h-5 w-3/5 animate-pulse bg-ink/10 dark:bg-shell/10"></div>
                <div class="mt-10 grid gap-8 lg:grid-cols-[1fr_0.6fr]">
                    <div class="space-y-3">
                        <div class="h-4 w-full animate-pulse bg-ink/10 dark:bg-shell/10"></div>
                        <div class="h-4 w-11/12 animate-pulse bg-ink/10 dark:bg-shell/10"></div>
                        <div class="h-4 w-4/5 animate-pulse bg-ink/10 dark:bg-shell/10"></div>
                    </div>
                    <div class="aspect-[4/5] animate-pulse bg-ink/10 dark:bg-shell/10"></div>
                </div>
            </div>
        `;
    };

    const renderNotFound = () => {
        recipeRoot.innerHTML = `
            <section class="fw-container py-16 sm:py-24">
                <p class="fw-kicker">FOODWAYS recipe archive</p>
                <h1 class="mt-4 max-w-3xl font-display text-5xl font-medium leading-[0.95] tracking-[-0.03em] text-ink sm:text-6xl dark:text-shell">
                    Recipe not found.
                </h1>
                <p class="mt-5 max-w-xl text-base leading-8 text-ink/65 dark:text-shell/65">
                    The recipe you are looking for may have been removed, renamed, or the link may be incomplete.
                </p>
                <div class="mt-8 flex flex-wrap gap-4">
                    <a href="/explore" class="fw-button">Browse recipes</a>
                    <a href="/" class="fw-button-ghost">Go home</a>
                </div>
            </section>
        `;
    };

    const renderRelated = (related) => {
        if (!related.length) return "";

        return `
            <section class="border-t border-ink/15 pt-5 dark:border-shell/15">
                <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h2 class="fw-kicker">More from the archive</h2>
                        <p class="mt-2 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell">
                            Keep cooking.
                        </p>
                    </div>
                    <a href="/explore" class="fw-link">All recipes</a>
                </div>

                <div class="mt-6 grid gap-x-8 sm:grid-cols-2">
                    ${related.map((recipe) => `
                        <a href="${recipeUrl(recipe, category)}" class="fw-recipe-row group">
                            <div>
                                <p class="fw-kicker">${escapeHtml(recipe.category || category || "Recipe")}</p>
                                <h3 class="mt-2 font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink transition-colors group-hover:text-clay dark:text-shell dark:group-hover:text-saffron">
                                    ${escapeHtml(recipe.name || "Untitled recipe")}
                                </h3>
                                ${cleanDescription(recipe.description) ? `
                                    <p class="mt-2 line-clamp-2 text-sm leading-7 text-ink/60 dark:text-shell/60">
                                        ${escapeHtml(cleanDescription(recipe.description))}
                                    </p>
                                ` : ""}
                                <span class="mt-4 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-clay dark:text-saffron">
                                    Read recipe
                                    <i class="fas fa-arrow-right" aria-hidden="true"></i>
                                </span>
                            </div>

                            <div class="fw-recipe-image self-center">
                                <img
                                    src="${escapeHtml(normalizeImage(recipe.image))}"
                                    alt=""
                                    loading="lazy"
                                    data-fallback="true"
                                >
                            </div>
                        </a>
                    `).join("")}
                </div>
            </section>
        `;
    };

    const ensureRecipeStyles = () => {
        if (document.getElementById('fw-recipe-detail-styles')) return;
        const style = document.createElement('style');
        style.id = 'fw-recipe-detail-styles';
        style.textContent = `
          .fw-recipe-detail .fw-recipe-ingredient{display:flex;gap:.85rem;align-items:flex-start;border-bottom:1px solid rgba(25,23,19,.10);padding:.85rem 0;}
          .dark .fw-recipe-detail .fw-recipe-ingredient{border-bottom-color:rgba(246,241,232,.10);}
          .fw-recipe-detail .fw-recipe-ingredient input{margin-top:.2rem;width:1.05rem;height:1.05rem;flex:0 0 auto;accent-color:#A64B2A;}
          .dark .fw-recipe-detail .fw-recipe-ingredient input{accent-color:#D99A2B;}
          .fw-recipe-detail .fw-recipe-ingredient label{font-size:.92rem;line-height:1.75;color:rgba(25,23,19,.82);cursor:pointer;}
          .dark .fw-recipe-detail .fw-recipe-ingredient label{color:rgba(246,241,232,.82);}
          .fw-recipe-detail .fw-recipe-step{display:grid;grid-template-columns:2.5rem minmax(0,1fr);gap:1rem;border-bottom:1px solid rgba(25,23,19,.10);padding:1.25rem 0;}
          .dark .fw-recipe-detail .fw-recipe-step{border-bottom-color:rgba(246,241,232,.10);}
          @media (max-width:640px){
            .fw-recipe-detail .fw-recipe-step{grid-template-columns:2rem minmax(0,1fr);gap:.75rem;padding:1rem 0;}
            .fw-recipe-detail .fw-recipe-hero-image{aspect-ratio:4/4;}
          }
          @media print{
            body{background:#fff !important;}
            #navbar-container,#dynamic-footer,#theme-toggle,#print-recipe,.fw-search-shell,#sidebar,.fw-share,.no-print{display:none !important;}
            .fw-recipe-detail .lg\:sticky{position:static !important;}
            .fw-recipe-detail .fw-recipe-hero-image{aspect-ratio:auto;max-height:320px;}
            .fw-recipe-detail img{max-height:320px;object-fit:cover;}
            .fw-recipe-detail a[href]:after{content:'' !important;}
          }
        `;
        document.head.appendChild(style);
      }

    const renderRecipe = (recipe, related) => {
        ensureRecipeStyles();
        const name = recipe.name || "Untitled recipe";
        const description = cleanDescription(recipe.description);
        const categoryName = capitalize(recipe.category || category || "Recipe");
        const image = normalizeImage(recipe.image);
        const imageAlt = displayValue(recipe.image_alt || recipe.imageAlt)
            || (name ? `${name} - finished dish` : "");

        const extra = recipe.extraContent || {};
        const nutrition = extra.nutrition || {};

        const prep = cleanMeta(extra.prepTime || recipe.prep_time);
        const cook = cleanMeta(extra.cookTime || recipe.cook_time);
        const servings = cleanMeta(extra.servings || recipe.servings);

        const ingredients = normalizeList(recipe.ingredients);
        const instructions = normalizeSteps(recipe.instructions);

        const nutritionItems = [
            { label: "Calories", value: displayValue(nutrition.calories || recipe.calories) },
            { label: "Protein", value: displayValue(nutrition.protein || recipe.protein) },
            { label: "Carbs", value: displayValue(nutrition.carbs || recipe.carbs) },
            { label: "Fat", value: displayValue(nutrition.fat || recipe.fat) }
        ].filter((item) => item.value);

        const chefTips = cleanDescription(extra.chefTips || recipe.chef_tips);

        const facts = [
            { label: "Prep", value: prep },
            { label: "Cook", value: cook },
            { label: "Serves", value: servings }
        ].filter((item) => item.value);

        recipeRoot.innerHTML = `
            <article class="fw-recipe-detail">
                <header class="border-b border-ink/15 dark:border-shell/15">
                    <div class="fw-container pt-8 sm:pt-12">
                        <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/45 dark:text-shell/45">
                            <a href="/" class="transition-colors hover:text-clay dark:hover:text-saffron">Home</a>
                            <span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>
                            <a href="/explore" class="transition-colors hover:text-clay dark:hover:text-saffron">Explore</a>
                            <span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>
                            ${(() => {
                              const rawCat = String(recipe.category || state.category || "").trim();
                              const catSlug = rawCat.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
                              const catLabel = (catSlug || rawCat)
                                .split("-")
                                .filter(Boolean)
                                .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                                .join(" ") || categoryName;
                              return catSlug ? `<a href="/category/${encodeURIComponent(catSlug)}" class="transition-colors hover:text-clay dark:hover:text-saffron">${escapeHtml(catLabel)}</a><span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>` : "";
                            })()}
                            <span class="max-w-[18rem] truncate text-ink/70 dark:text-shell/70 sm:max-w-[28rem]" aria-current="page">${escapeHtml(name)}</span>
                        </nav>

                        <div class="mt-8 grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-end">
                            <div>
                                <p class="fw-kicker">${escapeHtml(categoryName)} · Recipe</p>

                                <h1 class="mt-4 max-w-4xl font-display text-5xl font-medium leading-[0.95] tracking-[-0.03em] text-ink sm:text-6xl lg:text-7xl dark:text-shell">
                                    ${escapeHtml(name)}
                                </h1>

                                ${description ? `
                                    <p class="mt-5 max-w-2xl text-lg leading-8 text-ink/65 dark:text-shell/65">
                                        ${escapeHtml(description)}
                                    </p>
                                ` : ""}

                                ${facts.length ? `
                                    <dl class="mt-8 flex flex-wrap gap-x-10 gap-y-4 border-y border-ink/15 py-4 dark:border-shell/15">
                                        ${facts.map((fact) => `
                                            <div>
                                                <dt class="fw-meta">${fact.label}</dt>
                                                <dd class="mt-1 font-display text-xl text-ink dark:text-shell">${escapeHtml(fact.value)}</dd>
                                            </div>
                                        `).join("")}
                                    </dl>
                                ` : ""}
                            </div>

                            <figure>
                                <div class="fw-recipe-hero-image aspect-[4/5] overflow-hidden bg-shell dark:bg-white/5">
                                    <img
                                        src="${escapeHtml(image)}"
                                        alt="${escapeHtml(imageAlt)}"
                                        class="h-full w-full object-cover"
                                        loading="eager"
                                        data-fallback="true"
                                    >
                                </div>
                            </figure>
                        </div>
                    </div>
                </header>

                <div class="fw-container grid gap-12 py-12 lg:grid-cols-[0.62fr_1.38fr]">
                    <aside class="space-y-10 lg:sticky lg:top-8 lg:h-fit">
                        <section class="border-t border-ink/15 pt-5 dark:border-shell/15">
                            <h2 class="fw-kicker">Ingredients</h2>

                            ${ingredients.length ? `
                                <ul class="mt-5" aria-label="Ingredients">
                                    ${ingredients.map((ingredient, index) => `
                                        <li class="fw-recipe-ingredient">
                                            <input
                                                id="ingredient-${index}"
                                                type="checkbox"
                                            >
                                            <label for="ingredient-${index}">
                                                ${escapeHtml(ingredient)}
                                            </label>
                                        </li>
                                    `).join("")}
                                </ul>
                            ` : `
                                <p class="mt-4 text-sm leading-7 text-ink/55 dark:text-shell/55">Ingredients were not provided with this recipe.</p>
                            `}
                        </section>

                        ${nutritionItems.length ? `
                            <section class="border-t border-ink/15 pt-5 dark:border-shell/15">
                                <h2 class="fw-kicker">Nutrition</h2>
                                <dl class="mt-4 grid grid-cols-2 gap-4">
                                    ${nutritionItems.map((item) => `
                                        <div>
                                            <dt class="fw-meta">${item.label}</dt>
                                            <dd class="mt-1 font-display text-2xl text-ink dark:text-shell">${escapeHtml(item.value)}</dd>
                                        </div>
                                    `).join("")}
                                </dl>
                                <p class="mt-4 fw-meta">As provided with the recipe.</p>
                            </section>
                        ` : ""}

                        ${chefTips ? `
                            <section class="border-t border-ink/15 pt-5 dark:border-shell/15">
                                <h2 class="fw-kicker">Notes</h2>
                                <p class="mt-4 text-sm leading-7 text-ink/70 dark:text-shell/70">${escapeHtml(chefTips)}</p>
                            </section>
                        ` : ""}

                        <button id="print-recipe" type="button" class="fw-button-ghost w-full print:hidden">
                            <i class="fa-solid fa-print" aria-hidden="true"></i>
                            Print recipe
                        </button>
                    </aside>

                    <div class="space-y-12">
                        <section class="border-t border-ink/15 pt-5 dark:border-shell/15">
                            <h2 class="fw-kicker">Method</h2>

                            ${instructions.length ? `
                                <ol class="mt-6">
                                    ${instructions.map((step, index) => `
                                        <li class="fw-recipe-step">
                                            <span class="font-mono text-[10px] uppercase tracking-[0.16em] text-clay dark:text-saffron pt-1">
                                                ${String(index + 1).padStart(2, "0")}
                                            </span>
                                            <p class="text-base leading-8 text-ink/80 dark:text-shell/80">${escapeHtml(step)}</p>
                                        </li>
                                    `).join("")}
                                </ol>
                            ` : `
                                <p class="mt-4 text-sm leading-7 text-ink/55 dark:text-shell/55">Cooking instructions were not provided with this recipe.</p>
                            `}
                        </section>

                        ${renderRelated(related)}
                    </div>
                </div>
            </article>
        `;

        document.getElementById("print-recipe")?.addEventListener("click", () => window.print());
    };

    const normTokens = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9\s-]/g,' ').split(/\s+/).filter(t => t.length >= 3);
    const ingredientTokens = (recipe) => {
        const items = Array.isArray(recipe?.ingredients) ? recipe.ingredients : [];
        const stop = new Set(['cup','cups','tbsp','tsp','tablespoon','tablespoons','teaspoon','teaspoons','and','with','for','the','into','from','small','medium','large','chopped','sliced','minced','fresh','dried','ground','optional','taste','salt','water','oil']);
        const out = new Set();
        items.forEach((line) => normTokens(line).forEach((t) => { if (!stop.has(t) && !/^\d+$/.test(t)) out.add(t); }));
        return out;
    };
    const parseMinutes = (value) => {
        const raw = String(value ?? '').trim().toLowerCase();
        if (!raw) return null;
        let total = 0; let matched = false;
        const hr = raw.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h)\b/);
        const min = raw.match(/(\d+(?:\.\d+)?)\s*(minutes?|mins?|m)\b/);
        if (hr) { total += Math.round(Number(hr[1]) * 60); matched = true; }
        if (min) { total += Math.round(Number(min[1])); matched = true; }
        if (matched) return total;
        const num = raw.match(/(\d+(?:\.\d+)?)/);
        if (num && /min|minute|hour|hr/.test(raw)) return Math.round(Number(num[1]) * (/hour|hr/.test(raw) ? 60 : 1));
        return null;
    };
    const totalMinutes = (r) => {
        const p = parseMinutes(r?.prep_time ?? r?.prepTime);
        const c = parseMinutes(r?.cook_time ?? r?.cookTime);
        if (p == null && c == null) return null;
        return (p || 0) + (c || 0);
    };
    const scoreRelated = (base, candidate) => {
        let score = 0;
        const baseCat = String(base?.category || '').toLowerCase();
        const candCat = String(candidate?.category || '').toLowerCase();
        if (baseCat && candCat && baseCat === candCat) score += 50;
        const a = ingredientTokens(base);
        const b = ingredientTokens(candidate);
        let overlap = 0;
        b.forEach((t) => { if (a.has(t)) overlap += 1; });
        score += Math.min(overlap, 8) * 4;
        const at = totalMinutes(base);
        const bt = totalMinutes(candidate);
        if (at != null && bt != null) {
          const diff = Math.abs(at - bt);
          if (diff <= 10) score += 8; else if (diff <= 20) score += 5; else if (diff <= 40) score += 2;
        }
        // recency tie-breaker
        const rec = new Date(candidate?.created_at || candidate?.date || 0).getTime() || 0;
        return { score, overlap, recency: rec };
      };

    const loadRelated = async (recipe) => {
        try {
            const relatedCategory = recipe.category || category;
            const requests = [fetch(`/api/recipes?category=${encodeURIComponent(relatedCategory)}&page=1&limit=12`)];
            requests.push(fetch(`/api/recipes?page=1&limit=12`));
            const [catRes, allRes] = await Promise.all(requests);
            const catData = catRes.ok ? await catRes.json() : { recipes: [] };
            const allData = allRes.ok ? await allRes.json() : { recipes: [] };
            const combined = [...(catData.recipes || []), ...(allData.recipes || [])];
            const seen = new Set();
            const baseSlug = String(recipe?.slug || slugify(recipe?.name || ''));
            const candidates = [];
            for (const item of combined) {
                const s = String(item?.slug || slugify(item?.name || ''));
                if (!s || s === baseSlug) continue;
                if (seen.has(s)) continue;
                seen.add(s);
                candidates.push(item);
            }
            candidates.sort((a,b) => {
                const sa = scoreRelated(recipe,a);
                const sb = scoreRelated(recipe,b);
                if (sb.score !== sa.score) return sb.score - sa.score;
                if (sb.overlap !== sa.overlap) return sb.overlap - sa.overlap;
                if (sb.recency !== sa.recency) return sb.recency - sa.recency;
                return String(a?.name||'').localeCompare(String(b?.name||''));
            });
            return candidates.slice(0, 3);
        } catch (error) {
            console.warn("Related recipes unavailable:", error);
            return [];
        }
    };

    const loadRecipe = async () => {
        if (!recipeSlug) {
            renderNotFound();
            return;
        }

        renderLoading();

        try {
            const apiUrl = category
                ? `/api/recipes/${encodeURIComponent(category)}/${encodeURIComponent(recipeSlug)}`
                : `/api/recipes/by-slug/${encodeURIComponent(recipeSlug)}`;
            const response = await fetch(apiUrl);

            if (!response.ok) throw new Error(`Recipe request failed: ${response.status}`);

            const recipe = await response.json();

            if (!recipe || !recipe.name) throw new Error("Recipe payload is empty");

            const related = await loadRelated(recipe);

            renderRecipe(recipe, related);
        } catch (error) {
            console.error("Failed to load recipe:", error);
            renderNotFound();
        }
    };

    loadRecipe();
});
