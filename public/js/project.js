(function () {
  (function ensureEditorialCards(){ if(window.FoodwaysEditorialCards){window.FoodwaysEditorialCards.install();return;} if(document.getElementById('fw-editorial-cards-script')) return; const s=document.createElement('script'); s.id='fw-editorial-cards-script'; s.src='/js/editorial-cards.js'; s.defer=true; document.head.appendChild(s); })();
  const CATEGORY_META = {
    "desserts-baking": { name: "Desserts & Baking", description: "Sweet finishes, baked comforts and recipes made for the last course or the afternoon table." },
    "burgers-sandwiches": { name: "Burgers & Sandwiches", description: "Handheld meals built with texture, sauce and satisfying layers." },
    "pizza": { name: "Pizza", description: "Crisp bases, generous toppings and slices meant to be shared." },
    "pasta-noodles": { name: "Pasta & Noodles", description: "Comforting bowls, sauced strands and noodle dishes with character." },
    "rice-grains": { name: "Rice & Grains", description: "Everyday staples and celebratory pots built around grains." },
    "soups-stews": { name: "Soups & Stews", description: "Slow-simmered bowls, rich broths and deeply comforting pots." },
    "snacks-small-chops": { name: "Snacks & Small Chops", description: "Small bites, party favourites and the foods that disappear first." },
    "main-dishes": { name: "Main Dishes", description: "The centre of the table: hearty plates for lunch, dinner and gathering." },
    "breakfast": { name: "Breakfast", description: "Morning recipes, from quick starts to slow, generous breakfasts." },
    "drinks": { name: "Drinks", description: "Refreshing pours, warm cups and drinks for every mood." },
    "appetizers": { name: "Appetizers", description: "Opening plates and small starters to begin a meal well." },
    "salads": { name: "Salads", description: "Fresh, crisp combinations with colour and balance." },
    "desserts": { name: "Desserts", description: "Sweet treats and after-meal favourites." },
    "burgers": { name: "Burgers", description: "Juicy burgers and stacked handheld favourites." },
    "pasta": { name: "Pasta", description: "Pasta dishes for comfort and everyday cooking." }
  };

  const CANONICAL_NAV = [
    "desserts-baking", "burgers-sandwiches", "pizza", "pasta-noodles", "rice-grains",
    "soups-stews", "snacks-small-chops", "main-dishes", "breakfast", "drinks"
  ];

  const state = { page: "pasta-noodles", all: [], filtered: [], currentPage: 1, perPage: 12, search: "", sort: "newest" };

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }
  function slugify(s) { return String(s||"").toLowerCase().replace(/\s+/g,"-").replace(/[^\w-]/g,""); }
  function normalizeImageUrlMaybe(imageUrl) {
    if (!imageUrl) return "/images/foodways-fallback.svg";
    if (/^https?:\/\//i.test(imageUrl)) return imageUrl;
    if (imageUrl.startsWith("/")) return imageUrl;
    return `${window.API_BASE_URL.replace(/\/api$/, "")}/${imageUrl}`;
  }
  function formatCategoryName(page) {
    const p = String(page||"").toLowerCase();
    if (CATEGORY_META[p]) return CATEGORY_META[p].name;
    return p.split("-").map(w => w ? w.charAt(0).toUpperCase()+w.slice(1) : w).join(" ");
  }
  function getCategoryMeta(page) {
    const p = String(page||"").toLowerCase();
    return CATEGORY_META[p] || { name: formatCategoryName(p), description: "Recipes from the FOODWAYS archive." };
  }
  function getPage() {
    return window.location.pathname.split("/").pop().replace(".html","") || "pasta-noodles";
  }
  function getParams() {
    const p = new URLSearchParams(window.location.search);
    return { page: Math.max(1, parseInt(p.get("page") || "1", 10) || 1) };
  }

  function setLoading() {
    const container = document.getElementById("recipe-container");
    if (container) container.innerHTML = '<div class="border-t border-ink/15 py-10 dark:border-shell/15"><p class="fw-meta">Loading recipes…</p></div>';
  }

  function renderHero(page, count, heroImage, heroTitle) {
    const content = document.getElementById("content");
    if (!content) return;
    const meta = getCategoryMeta(page);
    const title = heroTitle || meta.name;
    const desc = meta.description;
    const img = normalizeImageUrlMaybe(heroImage);
    content.innerHTML = `
      <nav aria-label="Breadcrumb" class="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/45 dark:text-shell/45">
        <a href="/" class="transition-colors hover:text-clay dark:hover:text-saffron">Home</a>
        <span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>
        <a href="/explore" class="transition-colors hover:text-clay dark:hover:text-saffron">Explore</a>
        <span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>
        <span class="text-ink/70 dark:text-shell/70" aria-current="page">${escapeHtml(meta.name)}</span>
      </nav>
      <section class="grid gap-8 border-b border-ink/15 pb-10 dark:border-shell/15 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-end">
        <div class="min-w-0">
          <p class="fw-kicker">Recipe category</p>
          <h1 class="mt-4 max-w-4xl font-display text-5xl font-medium leading-[0.95] tracking-[-0.03em] text-ink sm:text-6xl dark:text-shell">${escapeHtml(title)}</h1>
          <p class="mt-5 max-w-2xl text-base leading-8 text-ink/65 dark:text-shell/65">${escapeHtml(desc)}</p>
          <div class="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">
            <span>${count} ${count === 1 ? "Recipe" : "Recipes"}</span>
            <span>From the FOODWAYS archive</span>
          </div>
        </div>
        <figure class="min-w-0">
          <div class="aspect-[4/3] overflow-hidden bg-shell dark:bg-white/5">
            <img src="${escapeHtml(img)}" alt="${escapeHtml(title)}" class="h-full w-full object-cover" loading="eager" data-fallback="true">
          </div>
          <figcaption class="mt-3 fw-meta">${escapeHtml(meta.name)}</figcaption>
        </figure>
      </section>`;
    bindImageFallbacks(content);
  }

  function renderCategoryNav(activePage) {
    const nav = document.getElementById("category-nav");
    if (!nav) return;
    nav.innerHTML = CANONICAL_NAV.map((slug) => {
      const active = slug === activePage;
      const cls = active
        ? "border border-ink bg-ink px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-paper dark:border-shell dark:bg-shell dark:text-night"
        : "border border-ink/15 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/65 hover:border-clay hover:text-clay dark:border-shell/15 dark:text-shell/65 dark:hover:border-saffron dark:hover:text-saffron";
      return `<a href="/category/${escapeHtml(slug)}" class="${cls}" ${active ? 'aria-current="page"' : ""}>${escapeHtml(formatCategoryName(slug))}</a>`;
    }).join("") + `<a href="/explore" class="border border-transparent px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-clay underline decoration-clay/30 underline-offset-4 dark:text-saffron">All recipes</a>`;
  }

  function bindImageFallbacks(container) {
    if (!container) return;
    container.querySelectorAll("img[data-fallback='true']").forEach((img) => {
      img.addEventListener("error", () => {
        if (img.dataset.fallbackApplied === "true") { img.style.visibility = "hidden"; return; }
        img.dataset.fallbackApplied = "true";
        img.src = "/images/foodways-fallback.svg";
      });
    });
  }

  function getRecipeUrl(recipe) {
    // Prefer canonical slug route for public recipe detail
    const slug = String(recipe.slug || slugify(recipe.name || "")).trim();
    if (slug) return `/recipes/${encodeURIComponent(slug)}`;
    const categorySlug = String(recipe.category || state.page || "").toLowerCase();
    return `/recipes/${encodeURIComponent(categorySlug)}/${encodeURIComponent(slugify(recipe.name || ""))}`;
  }

  function cardHtml(recipe) {
    const imageUrl = normalizeImageUrlMaybe(recipe.image);
    const meta = [
      recipe.prep_time || recipe.prepTime ? `Prep ${recipe.prep_time || recipe.prepTime}` : "",
      recipe.cook_time || recipe.cookTime ? `Cook ${recipe.cook_time || recipe.cookTime}` : "",
      recipe.servings ? `Serves ${recipe.servings}` : ""
    ].filter(Boolean);
    const name = recipe.name || "Recipe";
    const desc = String(recipe.description || "").trim();
    return `
      <a href="${getRecipeUrl(recipe)}" class="fw-card group">
        <div class="fw-card__media">
          <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(name)}" loading="lazy" data-fallback="true">
        </div>
        <div class="fw-card__body">
          <p class="fw-card__kicker">${escapeHtml(recipe.category || formatCategoryName(state.page))}</p>
          <h3 class="fw-card__title">${escapeHtml(name)}</h3>
          ${desc ? `<p class="fw-card__desc" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(desc)}</p>` : ""}
          ${meta.length ? `<div class="fw-card__meta">${meta.map(m => `<span>${escapeHtml(m)}</span>`).join("")}</div>` : ""}
          <span class="fw-card__cta">Read recipe <i class="fas fa-arrow-right text-[8px]" aria-hidden="true"></i></span>
        </div>
      </a>`;
  }

  function applyFilters() {
    const q = state.search.trim().toLowerCase();
    let items = [...state.all];
    if (q) {
      items = items.filter(r => [r.name, r.description, ...(Array.isArray(r.ingredients)?r.ingredients:[])].filter(Boolean).join(" ").toLowerCase().includes(q));
    }
    if (state.sort === "az") {
      items.sort((a,b) => String(a.name||"").localeCompare(String(b.name||"")));
    } else {
      items.sort((a,b) => new Date(b.created_at||b.date||0) - new Date(a.created_at||a.date||0));
    }
    state.filtered = items;
  }

  function renderCollection() {
    const container = document.getElementById("recipe-container");
    const title = document.getElementById("category-collection-title");
    if (!container) return;
    applyFilters();
    const total = state.filtered.length;
    if (title) title.textContent = total === 1 ? "1 recipe" : `${total} recipes`;

    if (!total) {
      container.innerHTML = `
        <div class="border-t border-ink/15 py-12 dark:border-shell/15">
          <p class="fw-kicker">Nothing here yet</p>
          <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell">${state.search ? "No recipes match this search." : "No recipes found in this category yet."}</h3>
          <p class="mt-3 max-w-xl text-sm leading-7 text-ink/60 dark:text-shell/60">${state.search ? "Try a different search term or clear the filter." : "Try another section of the archive, or check back as the journal grows."}</p>
          ${state.search ? '<button type="button" id="clear-category-search" class="fw-button-ghost mt-6">Clear search</button>' : '<a href="/explore" class="fw-button mt-6">Explore all recipes</a>'}
        </div>`;
      const clear = document.getElementById("clear-category-search");
      if (clear) clear.addEventListener("click", () => { state.search = ""; const input = document.getElementById("category-search"); if (input) input.value = ""; state.currentPage = 1; renderCollection(); renderPagination(); });
      return;
    }

    const totalPages = Math.max(1, Math.ceil(total / state.perPage));
    if (state.currentPage > totalPages) state.currentPage = totalPages;
    const start = (state.currentPage - 1) * state.perPage;
    const pageItems = state.filtered.slice(start, start + state.perPage);
    container.innerHTML = `<div id="category-recipe-grid" class="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" style="column-gap:2rem;row-gap:3rem;">${pageItems.map(cardHtml).join("")}</div>`;
    bindImageFallbacks(container);
    renderPagination(totalPages);
  }
  function renderPagination(totalPages) {
    const container = document.getElementById("pagination");
    if (!container) return;
    const current = state.currentPage;
    const total = totalPages || 1;
    if (total <= 1) { container.innerHTML = ""; return; }

    const pages = [];
    pages.push(1);
    let startPage = Math.max(2, current - 2);
    let endPage = Math.min(total - 1, current + 2);
    if (startPage > 2) pages.push("...");
    for (let i = startPage; i <= endPage; i++) pages.push(i);
    if (endPage < total - 1) pages.push("...");
    if (total > 1 && pages[pages.length - 1] !== total) pages.push(total);
    const uniquePages = pages.filter((p, i) => p !== pages[i-1]);

    const link = (page, label, active=false, disabled=false) => {
      const base = "inline-flex h-10 min-w-10 items-center justify-center border px-3 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors";
      const cls = active
        ? `${base} border-ink bg-ink text-paper dark:border-shell dark:bg-shell dark:text-night`
        : `${base} border-ink/15 text-ink/70 hover:border-clay hover:text-clay dark:border-shell/15 dark:text-shell/70 dark:hover:border-saffron dark:hover:text-saffron`;
      const dis = disabled ? " opacity-35 pointer-events-none" : "";
      return `<a href="?page=${page}" data-page="${page}" class="${cls}${dis}" ${active ? 'aria-current="page"' : ""}>${escapeHtml(label)}</a>`;
    };

    let html = '<nav class="mt-10 flex flex-wrap items-center justify-center gap-2" aria-label="Pagination">';
    html += link(Math.max(1, current - 1), "Prev", false, current <= 1);
    uniquePages.forEach((p) => {
      if (p === "...") html += '<span class="px-2 font-mono text-[10px] text-ink/35 dark:text-shell/35">…</span>';
      else html += link(p, String(p), p === current, false);
    });
    html += link(Math.min(total, current + 1), "Next", false, current >= total);
    html += '</nav>';
    container.innerHTML = html;
    container.querySelectorAll('a[data-page]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const p = parseInt(a.getAttribute('data-page'), 10);
        if (!p || p === state.currentPage) return;
        state.currentPage = p;
        const url = new URL(window.location.href);
        url.searchParams.set('page', String(p));
        window.history.pushState({}, '', url);
        renderCollection();
        document.getElementById('category-collection-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  async function fetchJson(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    return res.json();
  }

  async function loadCategoryPage() {
    state.page = getPage();
    state.currentPage = getParams().page;
    const meta = getCategoryMeta(state.page);
    document.title = `${meta.name} | FOODWAYS`;

    const searchInput = document.getElementById('category-search');
    const sortSelect = document.getElementById('category-sort');
    if (searchInput) searchInput.addEventListener('input', () => { state.search = searchInput.value || ''; state.currentPage = 1; renderCollection(); });
    if (sortSelect) sortSelect.addEventListener('change', () => { state.sort = sortSelect.value || 'newest'; state.currentPage = 1; renderCollection(); });

    renderCategoryNav(state.page);
    setLoading();

    try {
      // Fetch category metadata/content if available
      let contentData = null;
      try {
        const data = await fetchJson(`${window.API_BASE_URL}/data/contents`);
        const key = state.page;
        contentData = data && data[key] ? data[key] : (data && data[key.replace(/-/g,'_')] ? data[key.replace(/-/g,'_')] : null);
      } catch (_) { contentData = null; }

      // Fetch recipes for this category (large limit for client-side search/sort)
      const result = await fetchJson(`${window.API_BASE_URL}/recipes?category=${encodeURIComponent(state.page)}&page=1&limit=200`);
      state.all = Array.isArray(result?.recipes) ? result.recipes : (Array.isArray(result) ? result : []);
      const count = Number(result?.pagination?.totalRecipes || state.all.length || 0);

      // If empty, try fetching all recipes and filter by category (fallback for legacy naming)
      if (!state.all.length) {
        try {
          const allRes = await fetchJson(`${window.API_BASE_URL}/recipes?page=1&limit=200`);
          const all = Array.isArray(allRes?.recipes) ? allRes.recipes : [];
          state.all = all.filter(r => String(r.category||'').toLowerCase() === String(state.page).toLowerCase());
        } catch (_) {}
      }

      const heroImage = contentData?.image || state.all[0]?.image || '/images/foodways-fallback.svg';
      const heroTitle = contentData?.title || meta.name;
      renderHero(state.page, state.all.length || count, heroImage, heroTitle);

      // if contentData has intro html, inject into hero? we already show meta description.
      // also show contentData description as extra context if it exists and is plain text
      if (contentData && contentData.description) {
        const hero = document.querySelector('#content .fw-prose');
        if (hero && !hero.textContent.trim()) hero.innerHTML = contentData.description;
      }

      renderCollection();
    } catch (err) {
      console.error('Category page error:', err);
      const content = document.getElementById('content');
      if (content) content.innerHTML = `<div class="border-t border-ink/15 py-10 dark:border-shell/15"><p class="fw-kicker">Error</p><h1 class="mt-3 font-display text-4xl text-ink dark:text-shell">Could not load this category.</h1><p class="mt-3 text-sm leading-7 text-ink/60 dark:text-shell/60">Please refresh or try again.</p></div>`;
      const container = document.getElementById('recipe-container');
      if (container) container.innerHTML = `<div class="border-t border-ink/15 py-10 dark:border-shell/15"><p class="text-sm text-clay">Failed to load recipes.</p></div>`;
    }
  }

  window.addEventListener('popstate', () => {
    state.currentPage = getParams().page;
    renderCollection();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadCategoryPage);
  else loadCategoryPage();
})();
