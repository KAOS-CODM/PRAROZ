document.addEventListener("DOMContentLoaded", () => {
    (function ensureEditorialCards(){ if(window.FoodwaysEditorialCards){window.FoodwaysEditorialCards.install();return;} if(document.getElementById('fw-editorial-cards-script')) return; const s=document.createElement('script'); s.id='fw-editorial-cards-script'; s.src='/js/editorial-cards.js'; s.defer=true; document.head.appendChild(s); })();
    const container = document.getElementById("home-recipe-stream");
    if (!container || !window.API_BASE_URL) return;

    const fallbackImage = "/images/foodways-fallback.svg";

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
        if (!image) return "";
        if (/^https?:\/\//i.test(image)) return image;
        if (image.startsWith("/")) return image;
        return `${window.API_BASE_URL.replace(/\/api$/, "")}/${image}`;
    };

    const recipeUrl = (recipe) => `/recipes/${encodeURIComponent(recipe.slug || slugify(recipe.name))}`;

    const categoryLabel = (slug) => {
        const map = {
            'desserts-baking': 'Desserts & Baking',
            'burgers-sandwiches': 'Burgers & Sandwiches',
            'pizza': 'Pizza',
            'pasta-noodles': 'Pasta & Noodles',
            'rice-grains': 'Rice & Grains',
            'soups-stews': 'Soups & Stews',
            'snacks-small-chops': 'Snacks & Small Chops',
            'main-dishes': 'Main Dishes',
            'breakfast': 'Breakfast',
            'drinks': 'Drinks'
        };
        const key = String(slug || '').toLowerCase().trim();
        return map[key] || (key ? key.split('-').map(w => w ? w.charAt(0).toUpperCase() + w.slice(1) : w).join(' ') : 'Recipe');
    };

    const metaLine = (recipe) => {
        const items = [
            recipe.prep_time ? `Prep ${recipe.prep_time}` : "",
            recipe.cook_time ? `Cook ${recipe.cook_time}` : "",
            recipe.servings ? `Serves ${recipe.servings}` : ""
        ].filter(Boolean);
        if (!items.length) return "";
        return `
            <div class="mt-5 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">
                ${items.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}
            </div>
        `;
    };

    const renderRow = (recipe) => {
        const url = recipeUrl(recipe);
        const image = normalizeImage(recipe.image) || fallbackImage;
        return `
            <a href="${url}" class="fw-recipe-row group">
                <div>
                    <p class="fw-kicker">${escapeHtml(categoryLabel(recipe.category))}</p>
                    <h3 class="mt-2 font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink transition-colors group-hover:text-clay dark:text-shell dark:group-hover:text-saffron">
                        ${escapeHtml(recipe.name || "Untitled recipe")}
                    </h3>
                    ${recipe.description ? `
                        <p class="mt-2 line-clamp-2 text-sm leading-7 text-ink/60 dark:text-shell/60">
                            ${escapeHtml(recipe.description)}
                        </p>
                    ` : ""}
                    ${metaLine(recipe)}
                </div>
                <div class="fw-recipe-image">
                    <img src="${escapeHtml(image)}" alt="" loading="lazy" data-fallback="true">
                </div>
            </a>
        `;
    };

    const showEmpty = (title, message) => {
        container.innerHTML = `
            <div class="border-t border-ink/15 py-8 dark:border-shell/15">
                <p class="font-display text-2xl text-ink dark:text-shell">${escapeHtml(title)}</p>
                <p class="mt-2 max-w-xl text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(message)}</p>
                <a href="/submit" class="mt-5 fw-link">Share a recipe</a>
            </div>
        `;
    };

    const shuffle = (items) => {
        const arr = items.slice();
        for (let i = arr.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
        }
        return arr;
    };

    async function fetchAllRecipes() {
        const limit = 24;
        const firstRes = await fetch(`${window.API_BASE_URL}/recipes?page=1&limit=${limit}`);
        if (!firstRes.ok) throw new Error(`Recipes request failed: ${firstRes.status}`);
        const first = await firstRes.json();
        const recipes = Array.isArray(first.recipes) ? first.recipes.slice() : [];
        const totalPages = Math.min(Number(first?.pagination?.totalPages || 1), 5);
        if (totalPages > 1) {
            const pages = [];
            for (let p = 2; p <= totalPages; p += 1) pages.push(p);
            const rest = await Promise.all(pages.map((p) => fetch(`${window.API_BASE_URL}/recipes?page=${p}&limit=${limit}`).then(r => r.ok ? r.json() : { recipes: [] }).catch(() => ({ recipes: [] }))));
            rest.forEach((r) => { if (Array.isArray(r?.recipes)) recipes.push(...r.recipes); });
        }
        // de-dupe (display-safe: avoid showing duplicate records)
        const seen = new Set();
        const sorted = recipes.slice().sort((a, b) => (b?.slug ? 1 : 0) - (a?.slug ? 1 : 0));
        return sorted.filter((r) => {
            const idKey = String(r?.id || '').toLowerCase().trim();
            const slugKey = String(r?.slug || '').toLowerCase().trim();
            const nameKey = String(r?.name || '').toLowerCase().trim().replace(/\s+/g, ' ');
            const keys = [idKey, slugKey, nameKey].filter(Boolean);
            if (!keys.length) return false;
            if (keys.some((k) => seen.has(k))) return false;
            keys.forEach((k) => seen.add(k));
            return true;
        });
    }

    (async () => {
        try {
            const recipes = await fetchAllRecipes();

            if (!recipes.length) {
                showEmpty(
                    "The archive is being prepared.",
                    "Recipes will appear here as they are published. You can still browse the archive or contribute one."
                );
                return;
            }

            const withImages = recipes.filter((r) => normalizeImage(r.image));
            const carouselPicks = shuffle(withImages).slice(0, 5);
            const carouselIds = new Set(carouselPicks.map((r) => String(r.id || r.slug || r.name)));
            const restPool = recipes.filter((r) => !carouselIds.has(String(r.id || r.slug || r.name)));
            const more = restPool.slice(0, 4);

            container.innerHTML = `
                <div id="home-recipe-carousel"></div>
                ${more.length ? `
                    <div class="mt-10 border-t border-ink/15 pt-8 dark:border-shell/15">
                        <div class="mb-6 flex items-end justify-between gap-4">
                            <div>
                                <p class="fw-kicker">More from the archive</p>
                                <h3 class="mt-2 font-display text-2xl font-medium tracking-[-0.01em] text-ink dark:text-shell">More to cook</h3>
                            </div>
                        </div>
                        <div class="grid gap-x-10 sm:grid-cols-2">
                            ${more.map(renderRow).join("")}
                        </div>
                    </div>
                ` : ""}
            `;

            const carouselTarget = document.getElementById("home-recipe-carousel");
            if (carouselTarget && window.FoodwaysCarousel && carouselPicks.length) {
                window.FoodwaysCarousel.mount(carouselTarget, {
                    recipes: carouselPicks,
                    mode: "feature",
                    autoplayMs: 6000,
                    label: "Featured recipes from the archive"
                });
            } else if (carouselTarget) {
                // Fallback: render lead + rows
                const [lead, ...rest] = carouselPicks.length ? carouselPicks : recipes.slice(0, 5);
                carouselTarget.innerHTML = `
                    ${lead ? `
                        <article class="grid gap-6 border-t border-ink/15 pt-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-start dark:border-shell/15">
                            <div class="order-2 lg:order-1">
                                <p class="fw-kicker">${escapeHtml(categoryLabel(lead.category))}</p>
                                <h3 class="mt-3 font-display text-4xl font-medium leading-tight tracking-[-0.02em] text-ink sm:text-5xl dark:text-shell">
                                    <a href="${recipeUrl(lead)}" class="transition-colors hover:text-clay dark:hover:text-saffron">${escapeHtml(lead.name || "Untitled recipe")}</a>
                                </h3>
                                ${lead.description ? `<p class="mt-4 max-w-xl text-base leading-8 text-ink/65 dark:text-shell/65">${escapeHtml(lead.description)}</p>` : ""}
                                ${metaLine(lead)}
                                <a href="${recipeUrl(lead)}" class="mt-6 fw-link">Read the recipe</a>
                            </div>
                            <a href="${recipeUrl(lead)}" class="order-1 block aspect-[4/3] overflow-hidden bg-shell lg:order-2 dark:bg-white/5">
                                <img src="${escapeHtml(normalizeImage(lead.image) || fallbackImage)}" alt="${escapeHtml(lead.name || "Recipe")}" class="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.03]" loading="eager" data-fallback="true">
                            </a>
                        </article>` : ""}
                    ${rest.length ? `<div class="mt-10 grid gap-x-10 sm:grid-cols-2">${rest.map(renderRow).join("")}</div>` : ""}
                `;
            }

            // fallback image handler
            container.querySelectorAll('img[data-fallback="true"]').forEach((img) => {
                img.addEventListener('error', () => {
                    if (img.dataset.fallbackApplied === 'true') return;
                    img.dataset.fallbackApplied = 'true';
                    img.src = fallbackImage;
                });
            });
        } catch (error) {
            console.error("Home recipe stream failed:", error);
            showEmpty(
                "The archive is resting.",
                "Recipes could not be loaded right now. Please try the archive again in a moment."
            );
        }
    })();
});
