document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('collection-root');
  const statusEl = document.getElementById('collection-status');
  if (!root || !window.cmsApi) return;
  (function ensureEditorialCards(){ if(window.FoodwaysEditorialCards){window.FoodwaysEditorialCards.install();return;} if(document.getElementById('fw-editorial-cards-script')) return; const s=document.createElement('script'); s.id='fw-editorial-cards-script'; s.src='/js/editorial-cards.js'; s.defer=true; document.head.appendChild(s); })();

  const fallbackImage = '/images/foodways-fallback.svg';
  const escapeHtml = (value) => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
  const safeUrl = (value, { allowRelative = true } = {}) => {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    if (allowRelative && raw.startsWith('/') && !raw.startsWith('//')) return raw;
    try { const url = new URL(raw, window.location.origin); if (url.protocol === 'http:' || url.protocol === 'https:') return url.href; } catch (_e) {}
    return '';
  };
  const formatDate = (iso) => { if (!iso) return ''; const d = new Date(iso); if (Number.isNaN(d.getTime())) return ''; return d.toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'}); };
  const formatLabel = (format) => ({feature:'Feature',essay:'Essay',profile:'Profile',guide:'Guide',recipe_story:'Recipe story',news_note:'News note',opinion:'Opinion',column:'Column',food_history:'Food history',cultural_feature:'Cultural feature',ingredient_guide:'Ingredient guide',interview:'Interview',explainer:'Explainer',photo_essay:'Photo essay',news:'News'}[format] || (format ? String(format).replace(/_/g,' ') : ''));
  const readingTime = (minutes) => { const n = Number(minutes); if (!Number.isFinite(n)||n<=0) return ''; return `${Math.max(1,Math.round(n))} min read`; };
  const announce = (msg) => { if (statusEl) statusEl.textContent = msg; };
  const getSlug = () => { const parts = window.location.pathname.split('/').filter(Boolean); return parts[0] === 'collections' ? decodeURIComponent(parts[1] || '') : ''; };

  const bindFallbackImages = (rootEl) => {
    rootEl.querySelectorAll('img[data-fallback-image="true"]').forEach((img) => {
      const applyFallback = () => { if (img.dataset.fallbackApplied === 'true') { img.style.visibility = 'hidden'; return; } img.dataset.fallbackApplied = 'true'; img.src = fallbackImage; };
      img.addEventListener('error', applyFallback);
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) applyFallback();
    });
  };

  const articleCard = (article, index) => {
    const slug = encodeURIComponent(String(article?.slug || ''));
    const href = `/articles/${slug}`;
    const title = article?.title || 'Untitled article';
    const dek = article?.dek || article?.excerpt || '';
    const image = safeUrl(article?.hero_image?.url, { allowRelative: true }) || fallbackImage;
    const alt = article?.hero_image?.alt || title;
    const author = Array.isArray(article?.authors) && article.authors.length ? article.authors.map((a)=>a?.name).filter(Boolean).join(', ') : '';
    const meta = [formatLabel(article?.format), formatDate(article?.published_at), readingTime(article?.reading_time)].filter(Boolean);
    return `
      <a href="${href}" class="fw-card group" aria-label="Read: ${escapeHtml(title)}">
        <div class="fw-card__media">
          <img src="${escapeHtml(image)}" alt="${escapeHtml(alt)}" loading="lazy" data-fallback-image="true">
        </div>
        <div class="fw-card__body">
          <p class="fw-card__kicker">${String(index + 1).padStart(2, '0')}${meta.length ? ` · ${escapeHtml(meta.join(' · '))}` : ''}</p>
          <h3 class="fw-card__title">${escapeHtml(title)}</h3>
          ${dek ? `<p class="fw-card__desc">${escapeHtml(dek)}</p>` : ''}
          ${author ? `<p class="fw-card__meta"><span>By ${escapeHtml(author)}</span></p>` : ''}
          <span class="fw-card__cta">Read story <i class="fas fa-arrow-right text-[8px]" aria-hidden="true"></i></span>
        </div>
      </a>`;
  };

  const pageError = (title, message, retry) => `
    <div class="fw-container py-12 lg:py-16">
      <div class="mx-auto max-w-2xl border-t border-ink/15 pt-8 dark:border-shell/15">
        <p class="fw-kicker">Collection</p>
        <h1 class="mt-3 font-display text-4xl font-medium tracking-[-0.02em] text-ink dark:text-shell">${escapeHtml(title)}</h1>
        <p class="mt-4 text-sm leading-7 text-ink/68 dark:text-shell/68">${escapeHtml(message)}</p>
        <div class="mt-6 flex flex-wrap gap-3">${retry ? '<button type="button" id="collection-retry" class="fw-button">Try again</button>' : ''}<a href="/articles" class="fw-button-ghost">Browse journal</a></div>
      </div>
    </div>`;

  const recipeCard = (recipe, index) => {
    const slug = encodeURIComponent(String(recipe?.slug || ''));
    const href = `/recipes/${slug}`;
    const title = recipe?.name || 'Untitled recipe';
    const desc = recipe?.description || '';
    const image = safeUrl(recipe?.image, { allowRelative: true }) || fallbackImage;
    const meta = [recipe?.category, recipe?.prep_time ? `Prep ${recipe.prep_time}` : '', recipe?.cook_time ? `Cook ${recipe.cook_time}` : '', recipe?.servings ? `Serves ${recipe.servings}` : ''].filter(Boolean);
    return `
      <a href="${href}" class="fw-card group" aria-label="View recipe: ${escapeHtml(title)}">
        <div class="fw-card__media">
          <img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" loading="lazy" data-fallback-image="true">
        </div>
        <div class="fw-card__body">
          <p class="fw-card__kicker">${String(index + 1).padStart(2, '0')} · Recipe</p>
          <h3 class="fw-card__title">${escapeHtml(title)}</h3>
          ${desc ? `<p class="fw-card__desc">${escapeHtml(desc)}</p>` : ''}
          ${meta.length ? `<p class="fw-card__meta"><span>${escapeHtml(meta.join(' · '))}</span></p>` : ''}
          <span class="fw-card__cta">View recipe <i class="fas fa-arrow-right text-[8px]" aria-hidden="true"></i></span>
        </div>
      </a>`;
  };

  function render(collection) {
    const name = collection?.name || 'Collection';
    const description = collection?.description || '';
    const cover = collection?.cover_image;
    const coverUrl = safeUrl(cover?.url, { allowRelative: true });
    const coverAlt = cover?.alt || name;
    const published = formatDate(collection?.published_at);
    // Preserve API order exactly - do not sort.
    const articles = Array.isArray(collection?.articles) ? collection.articles : [];
    const recipes = Array.isArray(collection?.recipes) ? collection.recipes : [];
    const count = articles.length;
    const recipeCount = recipes.length;

    root.innerHTML = `
      <section class="border-b border-ink/15 dark:border-shell/15">
        <div class="fw-container py-10 sm:py-14">
          <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/45 dark:text-shell/45">
            <a href="/" class="transition-colors hover:text-clay dark:hover:text-saffron">Home</a>
            <span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>
            <a href="/collections" class="transition-colors hover:text-clay dark:hover:text-saffron">Collections</a>
            <span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>
            <span class="max-w-[18rem] truncate text-ink/70 dark:text-shell/70 sm:max-w-[28rem]" aria-current="page">${escapeHtml(name)}</span>
          </nav>
          <div class="mt-6 grid gap-8 lg:grid-cols-[1fr_0.9fr] lg:items-end">
            <div>
              <p class="fw-kicker">Collection</p>
              <h1 class="mt-4 font-display text-[clamp(2.6rem,6vw,5rem)] font-medium leading-[0.94] tracking-[-0.04em] text-ink dark:text-shell">${escapeHtml(name)}</h1>
              ${description ? `<p class="mt-5 max-w-2xl text-base leading-8 text-ink/68 dark:text-shell/68 sm:text-lg">${escapeHtml(description)}</p>` : ''}
              <div class="mt-6 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">
                ${published ? `<span>Published ${escapeHtml(published)}</span>` : ''}
                <span>${count} ${count === 1 ? 'story' : 'stories'}</span>
                ${recipeCount ? `<span>${recipeCount} ${recipeCount === 1 ? 'recipe' : 'recipes'}</span>` : ''}
              </div>
            </div>
            ${coverUrl ? `<figure class="lg:justify-self-end w-full max-w-xl"><div class="overflow-hidden bg-shell dark:bg-white/5" style="aspect-ratio:4/3;"><img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(coverAlt)}" class="h-full w-full object-cover" loading="lazy" data-fallback-image="true"></div>${(cover?.caption || cover?.credit) ? `<figcaption class="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${escapeHtml([cover.caption, cover.credit].filter(Boolean).join(' / '))}</figcaption>` : ''}</figure>` : ''}
          </div>
        </div>
      </section>
      <section class="border-b border-ink/15 dark:border-shell/15" aria-labelledby="collection-stories-heading">
        <div class="fw-container py-10 lg:py-14">
          <div class="border-b border-ink/15 pb-5 dark:border-shell/15">
            <p class="fw-kicker">Stories</p>
            <h2 id="collection-stories-heading" class="mt-2 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell sm:text-4xl">In this collection</h2>
          </div>
          <div id="collection-articles" class="mt-8">
            ${articles.length
              ? `<div class="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3">${articles.map(articleCard).join('')}</div>`
              : (recipes.length
                ? `<div class="border-t border-ink/15 py-8 dark:border-shell/15"><p class="text-sm leading-7 text-ink/60 dark:text-shell/60">No stories in this collection.</p></div>`
                : `<div class="border-t border-ink/15 py-8 dark:border-shell/15"><p class="font-display text-2xl text-ink dark:text-shell">No items published yet.</p><p class="mt-2 text-sm leading-7 text-ink/60 dark:text-shell/60">Published stories and recipes in this collection will appear here.</p></div>`)}
          </div>
        </div>
      </section>
      ${recipes.length ? `
      <section class="border-b border-ink/15 dark:border-shell/15" aria-labelledby="collection-recipes-heading">
        <div class="fw-container py-10 lg:py-14">
          <div class="border-b border-ink/15 pb-5 dark:border-shell/15">
            <p class="fw-kicker">Recipes</p>
            <h2 id="collection-recipes-heading" class="mt-2 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell sm:text-4xl">Recipes in this collection</h2>
          </div>
          <div id="collection-recipes" class="mt-8">
            <div class="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3">${recipes.map(recipeCard).join('')}</div>
          </div>
        </div>
      </section>` : ''}`;
    bindFallbackImages(root);
  }

  async function load() {
    const slug = getSlug();
    if (!slug) { root.innerHTML = pageError('Collection not found', 'The collection link is missing or invalid.', false); return; }
    root.innerHTML = `<div class="fw-container py-10 lg:py-16"><p class="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">Loading collection...</p></div>`;
    announce('Loading collection');
    try {
      const collection = await window.cmsApi.getCollectionBySlug(slug);
      render(collection);
      document.title = `${collection?.name || 'Collection'} | FOODWAYS`;
      announce(`Loaded collection: ${collection?.name || ''}`);
    } catch (err) {
      console.error('Collection load failed:', err);
      if (err?.status === 404) {
        root.innerHTML = pageError('Collection not found', 'This collection may have been moved, unpublished, or does not exist.', false);
      } else {
        root.innerHTML = pageError('Unable to load collection', err?.message || 'Please try again.', true);
        document.getElementById('collection-retry')?.addEventListener('click', load);
      }
      announce('Error loading collection');
    }
  }

  load();
});
