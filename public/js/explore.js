/*
  Fully database-driven Explore page (no hardcoded categories, no category.json)

  Responsibilities:
  loadExplore()
  fetchContents()
  fetchRecipes()
  groupRecipesByCategory()
  renderHero()
  renderFeaturedCategories()
  renderCategoryGrid()
  renderLatestRecipes()
  showEmptyState()
*/

const FALLBACK_IMAGE = '/images/foodways-fallback.svg';
  (function ensureEditorialCards(){ if(window.FoodwaysEditorialCards){window.FoodwaysEditorialCards.install();return;} if(document.getElementById('fw-editorial-cards-script')) return; const s=document.createElement('script'); s.id='fw-editorial-cards-script'; s.src='/js/editorial-cards.js'; s.defer=true; document.head.appendChild(s); })();

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function normalizeImageUrlMaybe(imageUrl) {
  if (!imageUrl) return imageUrl;
  if (/^https?:\/\//i.test(imageUrl)) return imageUrl;
  if (imageUrl.startsWith('/')) return imageUrl;
  return `${window.API_BASE_URL.replace(/\/api$/, '')}/${imageUrl}`;
}

function safeImageSrc(imageUrl) {
  const src = normalizeImageUrlMaybe(imageUrl);
  return src || FALLBACK_IMAGE;
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]/g, '');
}

function pluralize(count, singular, plural) {
  const n = Number(count);
  if (Number.isNaN(n)) return singular;
  if (n === 1) return singular;
  return plural || `${singular}s`;
}

const CANONICAL_CATEGORIES = [
  { slug: 'desserts-baking', name: 'Desserts & Baking', description: 'Cakes, pastries and sweet things worth lingering over.' },
  { slug: 'burgers-sandwiches', name: 'Burgers & Sandwiches', description: 'Handheld comfort, layered and generously made.' },
  { slug: 'pizza', name: 'Pizza', description: 'Blistered crusts, familiar slices and generous toppings.' },
  { slug: 'pasta-noodles', name: 'Pasta & Noodles', description: 'Bowls of comfort, sauced, tossed and deeply satisfying.' },
  { slug: 'rice-grains', name: 'Rice & Grains', description: 'The dishes that anchor tables across cultures.' },
  { slug: 'soups-stews', name: 'Soups & Stews', description: 'Slow pots, deep flavour and warmth in every spoonful.' },
  { slug: 'snacks-small-chops', name: 'Snacks & Small Chops', description: 'Small bites for gatherings, cravings and in-between moments.' },
  { slug: 'main-dishes', name: 'Main Dishes', description: 'The centrepiece meals that bring people to the table.' },
  { slug: 'breakfast', name: 'Breakfast', description: 'Morning plates to start the day with care.' },
  { slug: 'drinks', name: 'Drinks', description: 'Refreshers, sips and pours for every kind of occasion.' }
];

const CATEGORY_BY_SLUG = CANONICAL_CATEGORIES.reduce((acc, c) => { acc[c.slug] = c; return acc; }, {});

function canonicalCategorySlug(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) return '';
  if (CATEGORY_BY_SLUG[raw]) return raw;
  const normalized = raw.replace(/\s+/g, '-').replace(/[^\w-]/g, '');
  if (CATEGORY_BY_SLUG[normalized]) return normalized;
  // legacy mappings
  const legacy = { desserts: 'desserts-baking', burgers: 'burgers-sandwiches', pasta: 'pasta-noodles', appetizer: 'snacks-small-chops', appetizers: 'snacks-small-chops' };
  return legacy[normalized] || normalized;
}

function categoryDisplayName(slugOrName) {
  const slug = canonicalCategorySlug(slugOrName);
  if (CATEGORY_BY_SLUG[slug]) return CATEGORY_BY_SLUG[slug].name;
  const s = String(slugOrName || '').trim();
  if (!s) return 'Other';
  return s.split('-').map(w => w ? w.charAt(0).toUpperCase() + w.slice(1) : w).join(' ');
}

function categoryDescription(slugOrName) {
  const slug = canonicalCategorySlug(slugOrName);
  if (CATEGORY_BY_SLUG[slug]) return CATEGORY_BY_SLUG[slug].description;
  return `Recipes from the ${categoryDisplayName(slugOrName).toLowerCase()} archive.`;
}

function toSubtitle(categoryName) {
  return categoryDescription(categoryName);
}

function mergeCanonicalCategories(apiCategories) {
  const list = Array.isArray(apiCategories) ? apiCategories : [];
  const bySlug = new Map();
  for (const item of list) {
    const slug = canonicalCategorySlug(item?.name || item?.slug || '');
    if (!slug) continue;
    if (!bySlug.has(slug)) bySlug.set(slug, item);
  }

  return CANONICAL_CATEGORIES.map((cat) => {
    const found = bySlug.get(cat.slug);
    const recipes = Array.isArray(found?.recipes) ? found.recipes : [];
    return {
      slug: cat.slug,
      name: cat.name,
      description: cat.description,
      count: Number(found?.count || 0),
      image: found?.image || recipes[0]?.image || '',
      recipes: recipes
    };
  });
}

function groupRecipesByCategory(recipes) {
  const list = Array.isArray(recipes) ? recipes : [];
  const map = new Map();
  for (const recipe of list) {
    const slug = canonicalCategorySlug(recipe?.category);
    if (!slug) continue;
    if (!map.has(slug)) map.set(slug, []);
    map.get(slug).push(recipe);
  }
  return CANONICAL_CATEGORIES.map((cat) => ({
    slug: cat.slug,
    name: cat.name,
    description: cat.description,
    count: (map.get(cat.slug) || []).length,
    recipes: (map.get(cat.slug) || [])
  }));
}

function showEmptyState(container, { message = 'No recipes have been published yet.' } = {}) {
  if (!container) return;

  container.innerHTML = `
    <div class="border-t border-ink/15 py-10 dark:border-shell/15">
      <p class="fw-kicker">Nothing to browse</p>
      <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell">
        The archive is being prepared.
      </h3>
      <p class="mt-3 max-w-xl text-sm leading-7 text-ink/60 dark:text-shell/60">
        ${escapeHtml(message)}
      </p>
    </div>
  `;
}

function createCategoryCard(category) {
  const name = category?.name || 'Other';
  const slug = category?.slug || canonicalCategorySlug(name);
  const count = Number(category?.count || 0);
  const recipes = Array.isArray(category?.recipes) ? category.recipes : [];
  const description = category?.description || categoryDescription(slug || name);

  const previews = recipes.slice(0, 3);
  const thumbsHtml = previews
    .map((r) => {
      const src = safeImageSrc(r?.image);
      return `
        <img
          src="${escapeHtml(src)}"
          alt=""
          class="h-12 w-12 object-cover bg-shell dark:bg-white/5"
          loading="lazy"
          data-fallback="true"
        />
      `;
    })
    .join('');

  const missing = Math.max(0, 3 - previews.length);
  const placeholders = Array.from({ length: missing }).map(() => `
      <div class="h-12 w-12 bg-shell/70 dark:bg-white/5 border border-ink/5 dark:border-shell/10" aria-hidden="true"></div>
  `).join('');

  const pluralText = `${count} ${pluralize(count, 'Recipe', 'Recipes')}`;
  const href = `/category/${encodeURIComponent(slug || name.toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]/g, ''))}`;

  return `
    <a href="${href}" class="group block border-t border-ink/15 py-6 dark:border-shell/15">
      <div class="flex items-start justify-between gap-5">
        <div>
          <h3 class="font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink transition-colors group-hover:text-clay dark:text-shell dark:group-hover:text-saffron">
            ${escapeHtml(name)}
          </h3>
          <p class="mt-2 max-w-sm text-sm leading-6 text-ink/60 dark:text-shell/60">
            ${escapeHtml(description)}
          </p>
        </div>

        <span class="shrink-0 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">
          ${escapeHtml(pluralText)}
        </span>
      </div>

      <div class="mt-5 flex items-center gap-2" aria-hidden="true">
        ${thumbsHtml}
        ${placeholders}
      </div>

      <span class="mt-5 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-clay dark:text-saffron">
        Browse
        <i class="fas fa-arrow-right" aria-hidden="true"></i>
      </span>
    </a>
  `;
}

function renderFeaturedCategories(container, groupedCategories) {
  if (!container) return;
  const list = Array.isArray(groupedCategories) ? groupedCategories : [];
  if (!list.length) {
    showEmptyState(container);
    return;
  }
  const featured = list
    .slice()
    .sort((a, b) => (b.count - a.count) || a.name.localeCompare(b.name))
    .slice(0, 6);

  container.innerHTML = `
    <div class="grid gap-x-10 md:grid-cols-2">
      ${featured.map(createCategoryCard).join('')}
    </div>
  `;
}

function renderCategoryGrid(container, groupedCategories) {
  if (!container) return;
  const list = Array.isArray(groupedCategories) ? groupedCategories : [];
  if (!list.length) {
    showEmptyState(container, { message: 'No recipes have been published yet.' });
    return;
  }
  container.innerHTML = `
    <div class="grid gap-x-10 sm:grid-cols-2 xl:grid-cols-3">
      ${list.map(createCategoryCard).join('')}
    </div>
  `;
}

function renderLatestRecipes(sectionContainer, recipes) {
  if (!sectionContainer) return;

  const list = Array.isArray(recipes) ? recipes : [];
  if (!list.length) {
    // Keep existing layout from project.js? This task requires empty state.
    sectionContainer.innerHTML = '';
    // Latest recipes is currently handled by project.js in explore.html, but we keep
    // this for completeness in case we wire it.
    showEmptyState(sectionContainer, { message: 'No recipes have been published yet.' });
    return;
  }

  // Newest 6: prefer createdAt, then created_at, then datePublished.
  const normalizeDate = (r) => {
    const v = r?.createdAt || r?.created_at || r?.datePublished;
    if (!v) return undefined;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return undefined;
    return d.getTime();
  };

  const sorted = list
    .slice()
    .sort((a, b) => {
      const ta = normalizeDate(a) ?? 0;
      const tb = normalizeDate(b) ?? 0;
      return tb - ta;
    })
    .slice(0, 6);

  // Reuse existing premium recipe cards from project.js? We can’t.
  // So render a minimal grid consistent with Explore feel.
  sectionContainer.innerHTML = `
    <div class="space-y-6">
      <div class="flex items-center justify-between gap-4 border-b border-ink/15 pb-4 dark:border-shell/15">
        <p class="fw-meta">${sorted.length} ${pluralize(sorted.length, 'Recipe', 'Recipes')}</p>
      </div>

      <div class="grid gap-x-10 sm:grid-cols-2">
        ${sorted
          .map((r) => {
            const name = r?.title || r?.name || 'Recipe';
            const catSlug = canonicalCategorySlug(r?.category || '');
            const cat = categoryDisplayName(catSlug || r?.category || 'Other');
            const recipeSlug = (r?.slug || slugify(name)).toString().trim();
            const href = `/recipes/${encodeURIComponent(recipeSlug)}`;
            const src = safeImageSrc(r?.image);
            const meta = [
              r?.prep_time ? `Prep ${r.prep_time}` : '',
              r?.cook_time ? `Cook ${r.cook_time}` : '',
              r?.servings ? `Serves ${r.servings}` : ''
            ].filter(Boolean);

            return `
              <a href="${href}" class="fw-recipe-row group">
                <div>
                  <p class="fw-kicker">${escapeHtml(cat)}</p>
                  <h3 class="mt-2 font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink transition-colors group-hover:text-clay dark:text-shell dark:group-hover:text-saffron">
                    ${escapeHtml(name)}
                  </h3>
                  ${r?.description ? `
                    <p class="mt-2 line-clamp-2 text-sm leading-7 text-ink/60 dark:text-shell/60">
                      ${escapeHtml(r.description)}
                    </p>
                  ` : ''}
                  ${meta.length ? `
                    <div class="mt-4 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">
                      ${meta.map((item) => `<span>${escapeHtml(item)}</span>`).join('')}
                    </div>
                  ` : ''}
                  <span class="mt-4 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-clay dark:text-saffron">
                    Read recipe
                    <i class="fas fa-arrow-right" aria-hidden="true"></i>
                  </span>
                </div>

                <div class="fw-recipe-image">
                  <img src="${escapeHtml(src)}" alt="" loading="lazy" data-fallback="true" />
                </div>
              </a>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

function renderHero(contentsExplore, contentContainer) {
  if (!contentContainer) return;

  const c = contentsExplore || {};
  const title = c.title || 'The Journal';
  const descriptionParts = Array.isArray(c.description) ? c.description : [];
  const descriptionHtml = descriptionParts.join('');

  contentContainer.innerHTML = `
    <section class="border-b border-ink/15 pb-10 dark:border-shell/15" data-reveal="up">
      <p class="fw-kicker">Explore FOODWAYS</p>

      <h1 class="mt-4 max-w-4xl font-display text-5xl font-medium leading-[0.95] tracking-[-0.03em] text-ink sm:text-6xl lg:text-7xl dark:text-shell">
        ${escapeHtml(title)}
      </h1>

      <div class="mt-8 grid gap-8 lg:grid-cols-[1fr_0.45fr] lg:items-start">
        <div class="fw-prose max-w-2xl">
          ${descriptionHtml}
        </div>

        <div class="border-t border-ink/15 pt-4 dark:border-shell/15">
          <p class="fw-meta">Discover</p>
          <p class="mt-3 text-sm leading-7 text-ink/60 dark:text-shell/60">
            Journal stories, recipe categories and dishes from the FOODWAYS archive.
          </p>
          <div class="mt-4 flex flex-wrap gap-4">
            <a href="#explore-stories" class="fw-link">Browse stories</a>
            <a href="#all-categories-grid" class="fw-link">Browse recipes</a>
          </div>
        </div>
      </div>
    </section>
  `;
}

async function fetchContents() {
  const res = await fetch(`${window.API_BASE_URL}/data/contents`, {
    headers: { 'x-api-key': 'yemite01' },
  });
  if (!res.ok) throw new Error(`Failed to load contents: ${res.status}`);
  const data = await res.json();
  return data;
}

async function fetchRecipes(page = 1, limit = 12) {
  const res = await fetch(`${window.API_BASE_URL}/recipes?page=${page}&limit=${limit}`);
  if (!res.ok) throw new Error(`Failed to load recipes: ${res.status}`);
  return await res.json();
}

async function fetchCategories() {
  const res = await fetch(`${window.API_BASE_URL}/recipes/categories`);
  if (!res.ok) throw new Error(`Failed to load categories: ${res.status}`);
  return await res.json();
}

async function fetchAllPublishedRecipes({ maxPages = 5, limit = 24 } = {}) {
  // Respect pagination; fetch only what we need (bounded).
  const first = await fetchRecipes(1, limit);
  const recipes = Array.isArray(first?.recipes) ? first.recipes.slice() : [];
  const totalPages = Math.min(Number(first?.pagination?.totalPages || 1), maxPages);
  if (totalPages <= 1) return recipes;

  const pages = [];
  for (let p = 2; p <= totalPages; p += 1) pages.push(p);
  const rest = await Promise.all(pages.map((p) => fetchRecipes(p, limit).catch(() => ({ recipes: [] }))));
  for (const r of rest) {
    if (Array.isArray(r?.recipes)) recipes.push(...r.recipes);
  }
  // de-dupe by id/slug/name (display-safe: avoid showing duplicate records)
  const seen = new Set();
  const sorted = recipes.slice().sort((a, b) => (b?.slug ? 1 : 0) - (a?.slug ? 1 : 0));
  return sorted.filter((r) => {
    const idKey = String(r?.id || r?._id || '').toLowerCase().trim();
    const slugKey = String(r?.slug || '').toLowerCase().trim();
    const nameKey = String(r?.name || '').toLowerCase().trim().replace(/\s+/g, ' ');
    const keys = [idKey, slugKey, nameKey].filter(Boolean);
    if (!keys.length) return false;
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });
}

function shuffle(items) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  }
  return arr;
}

function pickDiscoveryRecipes(recipes, count = 6) {
  const eligible = (Array.isArray(recipes) ? recipes : []).filter((r) => {
    const img = String(r?.image || '').trim();
    return img && isPublicRecipeCandidate(r);
  });
  return shuffle(eligible).slice(0, count);
}

function isPublicRecipeCandidate(recipe) {
  // Defensive: public API should already exclude drafts/archived, but never expose them.
  const status = String(recipe?.status || '').toLowerCase();
  return !status || status === 'published';
}

function renderDiscoveryShowcase(recipes) {
  const container = document.getElementById('explore-discovery-carousel');
  if (!container) return;
  if (container.__fwCarousel && typeof container.__fwCarousel.destroy === 'function') {
    container.__fwCarousel.destroy();
    container.__fwCarousel = null;
  }

  const picks = pickDiscoveryRecipes(recipes, 6);
  if (!picks.length) {
    container.innerHTML = `
      <div class="border-t border-ink/15 py-8 dark:border-shell/15">
        <p class="font-display text-2xl text-ink dark:text-shell">Nothing to discover just yet.</p>
        <p class="mt-2 max-w-xl text-sm leading-7 text-ink/60 dark:text-shell/60">Published recipes with photos will appear here as the archive grows.</p>
      </div>`;
    return;
  }

  if (window.FoodwaysCarousel && typeof window.FoodwaysCarousel.mount === 'function') {
    container.__fwCarousel = window.FoodwaysCarousel.mount(container, {
      recipes: picks,
      mode: 'compact',
      autoplayMs: 0,
      label: 'A little something to discover'
    });
  } else {
    // Fallback (no JS carousel): simple editorial list
    container.innerHTML = `<div class="grid gap-x-10 sm:grid-cols-2">${picks.map((r) => {
      const name = r?.name || 'Recipe';
      const href = `/recipes/${encodeURIComponent(r?.slug || slugify(name))}`;
      const cat = categoryDisplayName(r?.category || '');
      const src = safeImageSrc(r?.image);
      return `<a href="${href}" class="fw-recipe-row group">
        <div>
          <p class="fw-kicker">${escapeHtml(cat)}</p>
          <h3 class="mt-2 font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink transition-colors group-hover:text-clay dark:text-shell dark:group-hover:text-saffron">${escapeHtml(name)}</h3>
          ${r?.description ? `<p class="mt-2 line-clamp-2 text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(r.description)}</p>` : ''}
          <span class="mt-4 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-clay dark:text-saffron">Read recipe <i class="fas fa-arrow-right" aria-hidden="true"></i></span>
        </div>
        <div class="fw-recipe-image"><img src="${escapeHtml(src)}" alt="" loading="lazy" data-fallback="true"></div>
      </a>`;
    }).join('')}</div>`;
  }
}

async function loadExplore() {
  const featuredContainer = document.getElementById('featured-categories');
  const allCategoriesContainer = document.getElementById('all-categories-grid');
  const contentContainer = document.getElementById('content');
  const latestContainer = document.getElementById('recipe-container');
  const discoveryContainer = document.getElementById('explore-discovery-carousel');

  if (featuredContainer) featuredContainer.innerHTML = '<div class="min-h-30"></div>';
  if (allCategoriesContainer) allCategoriesContainer.innerHTML = '<div class="min-h-30"></div>';

  try {
    const currentPage = Number(new URLSearchParams(location.search).get('page')) || 1;

    const [contentsData, recipeData, categories] = await Promise.all([
      fetchContents(),
      fetchRecipes(currentPage, 12),
      fetchCategories()
    ]);

    const recipes = Array.isArray(recipeData?.recipes) ? recipeData.recipes : [];
    const exploreContents = contentsData?.explore || {};
    renderHero(exploreContents, contentContainer);

    const mergedCategories = mergeCanonicalCategories(categories);
    renderFeaturedCategories(featuredContainer, mergedCategories);
    renderCategoryGrid(allCategoriesContainer, mergedCategories);

    // Latest editorial stories (independent from recipe discovery).
    loadExploreStories();

    // Latest recipes (newest 6 from current page payload)
    if (latestContainer) {
      if (recipes.length) renderLatestRecipes(latestContainer, recipes);
      else showEmptyState(latestContainer, { message: 'No recipes have been published yet.' });
    }

    // Discovery showcase: fetch all published recipes (bounded, paginated) then pick random selection once.
    if (discoveryContainer) {
      try {
        const allRecipes = await fetchAllPublishedRecipes({ maxPages: 5, limit: 24 });
        const source = allRecipes.length ? allRecipes : recipes;
        renderDiscoveryShowcase(source);
        const refresh = document.getElementById('explore-discover-refresh');
        if (refresh) {
          refresh.addEventListener('click', (e) => {
            e.preventDefault();
            renderDiscoveryShowcase(source);
            const heading = document.getElementById('explore-discover-title');
            if (heading) heading.scrollIntoView({ block: 'nearest' });
          });
        }
      } catch (discoveryErr) {
        console.error('Explore discovery showcase failed:', discoveryErr);
        discoveryContainer.innerHTML = `
          <div class="border-t border-ink/15 py-8 dark:border-shell/15">
            <p class="font-display text-2xl text-ink dark:text-shell">The discovery shelf is resting.</p>
            <p class="mt-2 max-w-xl text-sm leading-7 text-ink/60 dark:text-shell/60">Recipes could not be loaded right now. Please refresh to try again.</p>
          </div>`;
      }
    }
  } catch (err) {
    console.error('Explore load error:', err);
    const msg = 'Recipes could not be loaded right now. Please try again in a moment.';
    // Still show canonical categories so the page is useful.
    const fallback = mergeCanonicalCategories([]);
    if (featuredContainer) renderFeaturedCategories(featuredContainer, fallback);
    if (allCategoriesContainer) renderCategoryGrid(allCategoriesContainer, fallback);
    if (latestContainer) showEmptyState(latestContainer, { message: msg });
    const discoveryContainer2 = document.getElementById('explore-discovery-carousel');
    if (discoveryContainer2) {
      discoveryContainer2.innerHTML = `
        <div class="border-t border-ink/15 py-8 dark:border-shell/15">
          <p class="font-display text-2xl text-ink dark:text-shell">The archive is resting.</p>
          <p class="mt-2 max-w-xl text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(msg)}</p>
        </div>`;
    }
  }
}

async function loadExploreStories() {
  const container = document.getElementById('explore-stories');
  if (!container || !window.cmsApi) {
    if (container) container.innerHTML = '<p class="text-sm leading-7 text-ink/55 dark:text-shell/55">Stories are unavailable right now.</p>';
    return;
  }

  const fallbackImage = '/images/foodways-fallback.svg';
  const formatDate = (iso) => { if (!iso) return ''; const d = new Date(iso); if (Number.isNaN(d.getTime())) return ''; return d.toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'}); };
  const formatLabel = (format) => ({feature:'Feature',essay:'Essay',profile:'Profile',guide:'Guide',recipe_story:'Recipe story',news_note:'News note',opinion:'Opinion',column:'Column',food_history:'Food history',cultural_feature:'Cultural feature',ingredient_guide:'Ingredient guide',interview:'Interview',explainer:'Explainer',photo_essay:'Photo essay',news:'News'}[format] || (format ? String(format).replace(/_/g,' ') : ''));
  const safeUrl = (value, { allowRelative = true } = {}) => {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    if (allowRelative && raw.startsWith('/') && !raw.startsWith('//')) return raw;
    try { const url = new URL(raw, window.location.origin); if (url.protocol === 'http:' || url.protocol === 'https:') return url.href; } catch (_e) {}
    return '';
  };

  try {
    const result = await window.cmsApi.listArticles({ limit: 4 });
    const items = Array.isArray(result?.data) ? result.data : [];
    if (!items.length) {
      container.innerHTML = `
        <div class="border-t border-ink/15 py-6 dark:border-shell/15">
          <p class="font-display text-2xl text-ink dark:text-shell">No stories published yet.</p>
          <p class="mt-2 text-sm leading-7 text-ink/60 dark:text-shell/60">Editorial stories will appear here as they are published.</p>
        </div>`;
      return;
    }

    container.innerHTML = `
      <div class="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-4">
        ${items.map((article) => {
          const href = `/articles/${encodeURIComponent(String(article?.slug || ''))}`;
          const title = article?.title || 'Untitled article';
          const dek = article?.dek || article?.excerpt || '';
          const image = safeUrl(article?.hero_image?.url, { allowRelative: true }) || fallbackImage;
          const alt = article?.hero_image?.alt || title;
          const meta = [formatLabel(article?.format), formatDate(article?.published_at)].filter(Boolean);
          const author = Array.isArray(article?.authors) && article.authors.length ? article.authors.map((a)=>a?.name).filter(Boolean).join(', ') : '';
          return `
            <article class="group border-t border-ink/15 pt-5 dark:border-shell/15">
              <a href="${href}" class="block overflow-hidden bg-shell dark:bg-white/5" style="aspect-ratio:4/3;">
                <img src="${escapeHtml(image)}" alt="${escapeHtml(alt)}" class="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]" loading="lazy" data-fallback-image="true">
              </a>
              <div class="mt-4">
                <p class="fw-kicker">Story</p>
                ${meta.length ? `<p class="mt-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">${escapeHtml(meta.join(' · '))}</p>` : ''}
                <h3 class="mt-3 font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink dark:text-shell">
                  <a href="${href}" class="transition-colors hover:text-clay dark:hover:text-saffron">${escapeHtml(title)}</a>
                </h3>
                ${dek ? `<p class="mt-3 text-sm leading-7 text-ink/65 dark:text-shell/65 line-clamp-2">${escapeHtml(dek)}</p>` : ''}
                ${author ? `<p class="mt-4 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">By ${escapeHtml(author)}</p>` : ''}
              </div>
            </article>`;
        }).join('')}
      </div>`;

    container.querySelectorAll('img[data-fallback-image="true"]').forEach((img) => {
      const applyFallback = () => { if (img.dataset.fallbackApplied === 'true') { img.style.visibility = 'hidden'; return; } img.dataset.fallbackApplied = 'true'; img.src = fallbackImage; };
      img.addEventListener('error', applyFallback);
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) applyFallback();
    });
  } catch (err) {
    console.error('Explore stories load failed:', err);
    container.innerHTML = `
      <div class="border-t border-ink/15 py-6 dark:border-shell/15">
        <p class="font-display text-2xl text-ink dark:text-shell">Stories could not be loaded.</p>
        <p class="mt-2 text-sm leading-7 text-ink/60 dark:text-shell/60">Editorial stories are unavailable right now. Recipes are still available below.</p>
      </div>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const hasExploreMounts =
    document.getElementById('featured-categories') || document.getElementById('all-categories-grid');

  if (!hasExploreMounts) return;
  loadExplore();
});

