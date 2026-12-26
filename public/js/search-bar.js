document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('search-input');
  const resultsDiv = document.getElementById('search-results');
  const clearBtn = document.getElementById('clear-search');
  if (!input || !resultsDiv) return;

  const pathParts = window.location.pathname.split('/').filter(Boolean);
  const pathCategory = pathParts.length > 0 ? decodeURIComponent(pathParts[0]).replace('.html', '') : '';
  const knownCategoryPages = new Set(['desserts-baking','burgers-sandwiches','pizza','pasta-noodles','rice-grains','soups-stews','snacks-small-chops','main-dishes','breakfast','drinks']);
  const defaultCategory = knownCategoryPages.has(pathCategory) ? pathCategory : '';

  const uiMode = (() => {
    const explicit = String(window.FOODWAYS_SEARCH_UI_MODE || input?.dataset?.searchUi || '').trim().toLowerCase();
    if (explicit === 'compact' || explicit === 'full') return explicit;
    const p = window.location.pathname.replace(/\/+$/, '') || '/';
    return (p === '/explore' || p === '/explore.html') ? 'full' : 'compact';
  })();

  const state = {
    mode: 'name', // name | ingredients | general
    query: '',
    ingredients: '',
    ingredientMode: 'any',
    category: defaultCategory,
    sort: '',
    maxTime: '',
    minServings: '',
    page: 1,
    limit: 8,
    loading: false,
    lastRequestId: 0,
    controller: null,
    debounceTimer: null,
  };

  const escapeHtml = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

  const slugify = (value) => String(value || '').toLowerCase().trim().replace(/\s+/g, '-').replace(/[^\w-]/g, '');

  function recipeUrl(recipe) {
    const slug = String(recipe?.slug || slugify(recipe?.name || '')).trim();
    if (slug) return `/recipes/${encodeURIComponent(slug)}`;
    return `/recipes/${encodeURIComponent(String(recipe?.category || '').toLowerCase())}/${encodeURIComponent(slugify(recipe?.name || ''))}`;
  }

  function normalizeImage(image) {
    if (!image) return '/images/foodways-fallback.svg';
    if (/^https?:\/\//i.test(image) || image.startsWith('/')) return image;
    return `${window.API_BASE_URL.replace(/\/api$/, '')}/${image}`;
  }

  function hasActiveSearch() {
    return state.query.trim().length > 0 || (state.mode === 'ingredients' && state.ingredients.trim().length > 0);
  }

  function buildControls() {
    if (document.getElementById('fw-search-controls')) return;
    const wrapper = input.closest('.relative');
    if (!wrapper) return;
    const controls = document.createElement('div');
    controls.id = 'fw-search-controls';
    controls.className = 'mt-3 border border-ink/10 bg-paper/70 p-3 dark:border-shell/10 dark:bg-night/40';
    controls.innerHTML = `
      <div class="flex flex-wrap items-center gap-2">
        <span class="fw-meta mr-1">Search by</span>
        <button type="button" data-search-mode="name" class="fw-search-mode border border-ink bg-ink px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-paper dark:border-shell dark:bg-shell dark:text-night">Recipe name</button>
        <button type="button" data-search-mode="ingredients" class="fw-search-mode border border-ink/15 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/65 dark:border-shell/15 dark:text-shell/65">Ingredients</button>
        <button type="button" data-search-mode="general" class="fw-search-mode border border-ink/15 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/65 dark:border-shell/15 dark:text-shell/65">General</button>
        <div id="fw-ingredient-mode-wrap" class="hidden flex-wrap items-center gap-2 sm:ml-2">
          <span class="fw-meta">Match</span>
          <label class="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/65 dark:text-shell/65"><input type="radio" name="fw-ingredient-mode" value="any" checked> Any</label>
          <label class="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/65 dark:text-shell/65"><input type="radio" name="fw-ingredient-mode" value="all"> All</label>
        </div>
      </div>
      <div id="fw-ingredient-input-wrap" class="mt-3 hidden">
        <label class="block">
          <span class="fw-meta">Ingredients (comma or line separated)</span>
          <input id="fw-ingredient-input" type="text" class="fw-input mt-2" placeholder="e.g. tomatoes, onions, rice" />
        </label>
        <p class="mt-2 text-xs leading-6 text-ink/55 dark:text-shell/55">Matches actual ingredient-list text only. "All" means every ingredient you entered appears in the recipe's ingredients.</p>
      </div>
      ${uiMode === 'full' ? `
      <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label class="block min-w-0">
          <span class="fw-meta">Category</span>
          <select id="fw-search-category" class="fw-input mt-2">
            <option value="">All categories</option>
            <option value="desserts-baking">Desserts & Baking</option>
            <option value="burgers-sandwiches">Burgers & Sandwiches</option>
            <option value="pizza">Pizza</option>
            <option value="pasta-noodles">Pasta & Noodles</option>
            <option value="rice-grains">Rice & Grains</option>
            <option value="soups-stews">Soups & Stews</option>
            <option value="snacks-small-chops">Snacks & Small Chops</option>
            <option value="main-dishes">Main Dishes</option>
            <option value="breakfast">Breakfast</option>
            <option value="drinks">Drinks</option>
          </select>
        </label>
        <label class="block min-w-0">
          <span class="fw-meta">Sort</span>
          <select id="fw-search-sort" class="fw-input mt-2">
            <option value="">Relevance (default)</option>
            <option value="newest">Newest first</option>
            <option value="az">Alphabetical (A–Z)</option>
            <option value="shortest_time">Shortest total time</option>
          </select>
        </label>
        <label class="block min-w-0">
          <span class="fw-meta">Max total time</span>
          <select id="fw-search-max-time" class="fw-input mt-2">
            <option value="">Any time</option>
            <option value="15">Up to 15 min</option>
            <option value="30">Up to 30 min</option>
            <option value="45">Up to 45 min</option>
            <option value="60">Up to 1 hour</option>
            <option value="90">Up to 1.5 hours</option>
          </select>
        </label>
        <label class="block min-w-0">
          <span class="fw-meta">Min servings</span>
          <select id="fw-search-min-servings" class="fw-input mt-2">
            <option value="">Any servings</option>
            <option value="2">2+ servings</option>
            <option value="4">4+ servings</option>
            <option value="6">6+ servings</option>
          </select>
        </label>
      </div>
      <div class="mt-3 flex gap-2">
        <button type="button" id="fw-search-submit" class="fw-button">Search</button>
        <button type="button" id="fw-search-reset" class="fw-button-ghost">Reset</button>
      </div>` : `
      <div class="mt-3 flex items-center justify-between gap-3">
        <p class="text-xs leading-6 text-ink/50 dark:text-shell/50">Find recipes by name, ingredients, or keyword.</p>
        <button type="button" id="fw-search-reset" class="fw-button-ghost px-0 py-1 text-[9px]">Reset</button>
      </div>`}
      <p id="fw-search-status" class="mt-3 min-h-[1.25rem] text-xs leading-6 text-ink/55 dark:text-shell/55" aria-live="polite"></p>
    `;
    wrapper.parentElement.insertBefore(controls, wrapper.nextSibling);

    const cat = controls.querySelector('#fw-search-category');
    if (cat && state.category) cat.value = state.category;

    controls.querySelectorAll('[data-search-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.getAttribute('data-search-mode') || 'recipe';
        state.page = 1;
        syncControls();
        if (hasActiveSearch()) scheduleSearch(0);
      });
    });

    controls.querySelectorAll('input[name="fw-ingredient-mode"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        state.ingredientMode = radio.value === 'all' ? 'all' : 'any';
        state.page = 1;
        if (hasActiveSearch()) scheduleSearch(0);
      });
    });

    const ingredientInput = controls.querySelector('#fw-ingredient-input');
    ingredientInput?.addEventListener('input', () => {
      state.ingredients = ingredientInput.value || '';
      state.page = 1;
      scheduleSearch(350);
      updateClearVisibility();
    });
    ingredientInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); state.page = 1; scheduleSearch(0); }
    });

    cat?.addEventListener('change', () => {
      state.category = cat.value || '';
      state.page = 1;
      if (hasActiveSearch()) scheduleSearch(0);
    });
    const sortEl = controls.querySelector('#fw-search-sort');
    const maxTimeEl = controls.querySelector('#fw-search-max-time');
    const minServingsEl = controls.querySelector('#fw-search-min-servings');
    sortEl?.addEventListener('change', () => { state.sort = sortEl.value || ''; state.page = 1; if (hasActiveSearch()) scheduleSearch(0); });
    maxTimeEl?.addEventListener('change', () => { state.maxTime = maxTimeEl.value || ''; state.page = 1; if (hasActiveSearch()) scheduleSearch(0); });
    minServingsEl?.addEventListener('change', () => { state.minServings = minServingsEl.value || ''; state.page = 1; if (hasActiveSearch()) scheduleSearch(0); });

    controls.querySelector('#fw-search-submit')?.addEventListener('click', () => { state.page = 1; scheduleSearch(0); });
    controls.querySelector('#fw-search-reset')?.addEventListener('click', resetSearch);
  }

  function syncControls() {
    const controls = document.getElementById('fw-search-controls');
    if (!controls) return;
    controls.querySelectorAll('[data-search-mode]').forEach((btn) => {
      const active = btn.getAttribute('data-search-mode') === state.mode;
      btn.className = `fw-search-mode border px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] ${active ? 'border-ink bg-ink text-paper dark:border-shell dark:bg-shell dark:text-night' : 'border-ink/15 text-ink/65 dark:border-shell/15 dark:text-shell/65'}`;
    });
    controls.querySelector('#fw-ingredient-input-wrap')?.classList.toggle('hidden', state.mode !== 'ingredients');
    controls.querySelector('#fw-ingredient-mode-wrap')?.classList.toggle('hidden', state.mode !== 'ingredients');
    const ingredientInput = controls.querySelector('#fw-ingredient-input');
    if (ingredientInput && ingredientInput.value !== state.ingredients) ingredientInput.value = state.ingredients;
    const cat = controls.querySelector('#fw-search-category');
    if (cat && cat.value !== state.category) cat.value = state.category;
    controls.querySelectorAll('input[name="fw-ingredient-mode"]').forEach((radio) => { radio.checked = radio.value === state.ingredientMode; });
  }

  function setStatus(message) {
    const el = document.getElementById('fw-search-status');
    if (el) el.textContent = message || '';
  }

  function updateClearVisibility() {
    if (!clearBtn) return;
    clearBtn.classList.toggle('hidden', !hasActiveSearch());
  }

  function showPanel() { resultsDiv.classList.remove('hidden'); }
  function hidePanel() { resultsDiv.classList.add('hidden'); }

  function renderLoading() {
    showPanel();
    resultsDiv.innerHTML = `<div class="p-4 text-center text-ink/55 dark:text-shell/55"><i class="fas fa-spinner fa-spin mr-2" aria-hidden="true"></i>Searching recipes...</div>`;
  }

  function renderError(message) {
    showPanel();
    resultsDiv.innerHTML = `
      <div class="p-6 text-center">
        <p class="text-sm text-clay">${escapeHtml(message || 'Could not load search results.')}</p>
        <button type="button" id="fw-search-retry" class="fw-button-ghost mt-4">Try again</button>
      </div>`;
    resultsDiv.querySelector('#fw-search-retry')?.addEventListener('click', () => scheduleSearch(0));
  }

  function renderEmpty() {
    showPanel();
    const term = state.mode === 'ingredients' ? (state.ingredients.trim() || state.query.trim()) : state.query.trim();
    resultsDiv.innerHTML = `
      <div class="p-6 text-center text-ink/60 dark:text-shell/60">
        <i class="fas fa-utensils text-2xl mb-2 block text-ink/25 dark:text-shell/25" aria-hidden="true"></i>
        <p class="text-sm">No recipes found${term ? ` for "<strong>${escapeHtml(term)}</strong>"` : ''}.</p>
        <p class="mt-2 text-xs leading-6 text-ink/45 dark:text-shell/45">Try a different name, a single ingredient like “chicken”, or switch to Any/All ingredient matching.</p>
      </div>`;
  }

  function reasonLabel(reason) {
    if (reason === 'name') return 'Recipe name match';
    if (reason === 'ingredient') return 'Ingredient match';
    if (reason === 'description') return 'Description match';
    return '';
  }

  function ensureSearchStyles() {
    if (document.getElementById('fw-search-result-styles')) return;
    const style = document.createElement('style');
    style.id = 'fw-search-result-styles';
    style.textContent = `
      .fw-search-result{display:flex;align-items:flex-start;gap:1rem;padding:1rem 1rem;border-bottom:1px solid rgba(25,23,19,.10);text-decoration:none;transition:background-color .2s ease, color .2s ease;}
      .fw-search-result:last-child{border-bottom:0;}
      .fw-search-result:hover{background:rgba(237,230,218,.55);}
      .fw-search-result:focus-visible{outline:2px solid #A64B2A;outline-offset:-2px;}
      .dark .fw-search-result{border-bottom-color:rgba(246,241,232,.10);}
      .dark .fw-search-result:hover{background:rgba(255,255,255,.04);}
      .dark .fw-search-result:focus-visible{outline-color:#D99A2B;}
      .fw-search-result__media{flex:0 0 84px;width:84px;height:84px;overflow:hidden;background:#EDE6DA;}
      .dark .fw-search-result__media{background:rgba(255,255,255,.06);}
      .fw-search-result__media img{width:100%;height:100%;object-fit:cover;display:block;}
      .fw-search-result__body{min-width:0;flex:1 1 auto;}
      .fw-search-result__title{margin:0;font-family:"Newsreader", Georgia, "Times New Roman", serif;font-size:1.3rem;line-height:1.2;letter-spacing:-0.01em;color:#191713;overflow-wrap:anywhere;}
      .dark .fw-search-result__title{color:#F6F1E8;}
      .fw-search-result:hover .fw-search-result__title{color:#A64B2A;}
      .dark .fw-search-result:hover .fw-search-result__title{color:#D99A2B;}
      .fw-search-result__desc{margin:.45rem 0 0;font-size:.82rem;line-height:1.7;color:rgba(25,23,19,.62);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;}
      .dark .fw-search-result__desc{color:rgba(246,241,232,.62);}
      .fw-search-result__meta{margin-top:.65rem;display:flex;flex-wrap:wrap;gap:.35rem .9rem;font-family:"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;font-size:9px;line-height:1.6;letter-spacing:.14em;text-transform:uppercase;color:rgba(25,23,19,.48);}
      .dark .fw-search-result__meta{color:rgba(246,241,232,.48);}
      .fw-search-result__meta .is-cat{color:#A64B2A;}
      .dark .fw-search-result__meta .is-cat{color:#D99A2B;}
      .fw-search-result__badges{margin-top:.55rem;display:flex;flex-wrap:wrap;gap:.4rem;}
      .fw-search-result__badge{display:inline-flex;align-items:center;border:1px solid rgba(25,23,19,.12);padding:.2rem .45rem;font-family:"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;font-size:9px;line-height:1.4;letter-spacing:.14em;text-transform:uppercase;color:rgba(25,23,19,.56);}
      .dark .fw-search-result__badge{border-color:rgba(246,241,232,.14);color:rgba(246,241,232,.58);}
      .fw-search-result__badge.is-match{border-color:rgba(62,74,58,.25);color:#3E4A3A;}
      .dark .fw-search-result__badge.is-match{border-color:rgba(217,154,43,.28);color:#D99A2B;}
      @media (min-width:640px){
        .fw-search-result{gap:1.1rem;padding:1.1rem 1.25rem;}
        .fw-search-result__media{flex-basis:104px;width:104px;height:104px;}
      }
    `;
    document.head.appendChild(style);
  }

  function renderResults(payload) {
    ensureSearchStyles();
    const recipes = Array.isArray(payload?.recipes) ? payload.recipes : (Array.isArray(payload) ? payload : []);
    const pagination = payload?.pagination || { totalRecipes: recipes.length, totalPages: 1, currentPage: 1, limit: state.limit, hasNextPage: false, hasPrevPage: false };
    const total = Number(pagination.totalRecipes || recipes.length || 0);
    const terms = Array.isArray(payload?.meta?.ingredients) ? payload.meta.ingredients : [];
    const query = payload?.meta?.query || state.query;
    const mode = payload?.meta?.mode || state.mode;

    showPanel();
    if (!recipes.length) { renderEmpty(); setStatus('No matching recipes.'); return; }

    const cards = recipes.map((recipe) => {
      const imageSrc = normalizeImage(recipe.image);
      const meta = [
        recipe.prep_time ? `Prep ${escapeHtml(recipe.prep_time)}` : '',
        recipe.cook_time ? `Cook ${escapeHtml(recipe.cook_time)}` : '',
        recipe.servings ? `Serves ${escapeHtml(recipe.servings)}` : '',
      ].filter(Boolean);
      const reasons = Array.isArray(recipe?._search?.reasons) ? recipe._search.reasons : [];
      const reasonBadges = reasons.map((r) => {
        const label = reasonLabel(r);
        if (!label) return '';
        return `<span class="fw-search-result__badge">${escapeHtml(label)}</span>`;
      }).join('');
      const matchCount = Number(recipe?._search?.ingredientMatchCount || 0);
      const matchTotal = Number(recipe?._search?.ingredientMatchTotal || 0);
      const showIngCount = matchTotal > 0 && (mode === 'ingredients' || reasons.includes('ingredient') || state.mode === 'ingredients');
      const matchLabel = showIngCount ? `<span class="fw-search-result__badge is-match">Matches ${matchCount}/${matchTotal} ingredients</span>` : '';
      const desc = String(recipe.description || '').trim();
      const category = String(recipe.category || '').trim();
      return `
        <a href="${escapeHtml(recipeUrl(recipe))}" class="fw-search-result">
          <div class="fw-search-result__media" aria-hidden="true">
            <img src="${escapeHtml(imageSrc)}" alt="" data-fallback="true" loading="lazy" />
          </div>
          <div class="fw-search-result__body">
            <div class="fw-search-result__meta" style="margin-top:0;margin-bottom:.45rem;">
              ${category ? `<span class="is-cat">${escapeHtml(category)}</span>` : ''}
            </div>
            <h3 class="fw-search-result__title">${escapeHtml(recipe.name || 'Recipe')}</h3>
            ${desc ? `<p class="fw-search-result__desc">${escapeHtml(desc)}</p>` : ''}
            ${(reasonBadges || matchLabel) ? `<div class="fw-search-result__badges">${reasonBadges}${matchLabel}</div>` : ''}
            ${meta.length ? `<div class="fw-search-result__meta">${meta.map((m) => `<span>${m}</span>`).join('')}</div>` : ''}
          </div>
        </a>`;
    }).join('');

    const summaryBits = [];
    const modeLabel = mode === 'name' ? 'recipe name' : mode === 'ingredients' ? 'ingredients' : 'general';
    summaryBits.push(`mode: ${modeLabel}`);
    if (query) summaryBits.push(`“${query}”`);
    if (terms.length) summaryBits.push(`${state.ingredientMode === 'all' ? 'all' : 'any'} of: ${terms.join(', ')}`);
    if (state.category) summaryBits.push(`category: ${state.category}`);

    const pager = pagination.totalPages > 1 ? `
      <div class="flex items-center justify-between gap-3 border-t border-ink/10 px-4 py-3 dark:border-shell/10">
        <button type="button" id="fw-search-prev" class="fw-button-ghost px-3 py-2 text-[9px]" ${pagination.hasPrevPage ? '' : 'disabled'}>Prev</button>
        <span class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/50 dark:text-shell/50">Page ${pagination.currentPage} of ${pagination.totalPages}</span>
        <button type="button" id="fw-search-next" class="fw-button-ghost px-3 py-2 text-[9px]" ${pagination.hasNextPage ? '' : 'disabled'}>Next</button>
      </div>` : '';

    resultsDiv.innerHTML = `
      <div class="border-b border-ink/10 px-4 py-3 dark:border-shell/10">
        <p class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/50 dark:text-shell/50">${total} ${total === 1 ? 'result' : 'results'}${summaryBits.length ? ` for ${escapeHtml(summaryBits.join(' · '))}` : ''}</p>
      </div>
      <div>${cards}</div>
      ${pager}`;

    resultsDiv.querySelectorAll('img[data-fallback="true"]').forEach((img) => {
      img.addEventListener('error', () => {
        if (img.dataset.fallbackApplied === 'true') { img.style.visibility = 'hidden'; return; }
        img.dataset.fallbackApplied = 'true';
        img.src = '/images/foodways-fallback.svg';
      }, { once: false });
    });

    resultsDiv.querySelector('#fw-search-prev')?.addEventListener('click', () => { if (pagination.hasPrevPage) { state.page -= 1; scheduleSearch(0); } });
    resultsDiv.querySelector('#fw-search-next')?.addEventListener('click', () => { if (pagination.hasNextPage) { state.page += 1; scheduleSearch(0); } });

    setStatus(`${total} ${total === 1 ? 'recipe' : 'recipes'} found.`);
  }
  async function runSearch() {
    const query = state.query.trim();
    const ingredients = state.ingredients.trim();
    const active = query.length > 0 || (state.mode === 'ingredients' && ingredients.length > 0);
    if (!active) {
      hidePanel();
      setStatus('');
      updateClearVisibility();
      return;
    }

    const requestId = ++state.lastRequestId;
    if (state.controller) {
      try { state.controller.abort(); } catch (_) {}
    }
    state.controller = new AbortController();
    renderLoading();
    setStatus('Searching...');
    updateClearVisibility();

    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (state.mode === 'ingredients' && ingredients) {
      params.set('ingredients', ingredients);
      params.set('ingredient_mode', state.ingredientMode);
    }
    params.set('mode', state.mode);
    if (state.category) params.set('category', state.category);
    if (state.sort) params.set('sort', state.sort);
    if (state.maxTime) params.set('max_time', state.maxTime);
    if (state.minServings) params.set('min_servings', state.minServings);
    params.set('page', String(state.page));
    params.set('limit', String(state.limit));
    params.set('paginated', 'true');

    try {
      const res = await fetch(`/api/search?${params.toString()}`, {
        signal: state.controller.signal,
        headers: { 'Accept': 'application/json' }
      });
      if (!res.ok) {
        let msg = 'Could not load search results.';
        try { const err = await res.json(); msg = err?.error || msg; } catch (_) {}
        throw new Error(msg);
      }
      const data = await res.json();
      if (requestId !== state.lastRequestId) return; // stale
      renderResults(data);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      if (requestId !== state.lastRequestId) return;
      console.error('Search error:', err);
      setStatus('Search failed.');
      renderError(err?.message || 'Error fetching results. Please try again.');
    }
  }

  function scheduleSearch(delay = 300) {
    clearTimeout(state.debounceTimer);
    updateClearVisibility();
    if (!hasActiveSearch()) {
      hidePanel();
      setStatus('');
      return;
    }
    state.debounceTimer = setTimeout(() => { runSearch(); }, delay);
  }

  function resetSearch() {
    state.query = '';
    state.ingredients = '';
    state.page = 1;
    state.ingredientMode = 'any';
    state.mode = 'name';
    state.category = defaultCategory;
    state.sort = '';
    state.maxTime = '';
    state.minServings = '';
    input.value = '';
    const ing = document.getElementById('fw-ingredient-input');
    if (ing) ing.value = '';
    const sortEl = document.getElementById('fw-search-sort');
    const maxTimeEl = document.getElementById('fw-search-max-time');
    const minServingsEl = document.getElementById('fw-search-min-servings');
    if (sortEl) sortEl.value = '';
    if (maxTimeEl) maxTimeEl.value = '';
    if (minServingsEl) minServingsEl.value = '';
    syncControls();
    updateClearVisibility();
    hidePanel();
    setStatus('');
    if (state.controller) { try { state.controller.abort(); } catch (_) {} }
  }

  buildControls();
  syncControls();
  updateClearVisibility();

  // Ensure results render in normal document flow (not overlay) and sit below controls.
  const controlsEl = document.getElementById('fw-search-controls');
  if (controlsEl && controlsEl.parentElement) {
    if (resultsDiv.parentElement !== controlsEl.parentElement || resultsDiv.compareDocumentPosition(controlsEl) & Node.DOCUMENT_POSITION_FOLLOWING) {
      // results before controls or in different parent: move after controls
      controlsEl.parentElement.insertBefore(resultsDiv, controlsEl.nextSibling);
    }
  }
  resultsDiv.classList.remove('absolute','left-0','right-0','top-full','z-50');
  resultsDiv.classList.add('mt-3');
  resultsDiv.style.position = 'static';
  resultsDiv.style.width = '100%';

  input.addEventListener('input', () => {
    state.query = input.value || '';
    state.page = 1;
    scheduleSearch(300);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hidePanel();
      input.blur();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      state.page = 1;
      scheduleSearch(0);
    }
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      resetSearch();
      input.focus();
    });
  }

  document.addEventListener('click', (e) => {
    const controls = document.getElementById('fw-search-controls');
    const container = input.closest('.relative')?.parentElement || input.parentElement;
    if (container && !container.contains(e.target) && !(controls && controls.contains(e.target))) {
      hidePanel();
    }
  });
});
