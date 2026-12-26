document.addEventListener('DOMContentLoaded', () => {
  const listEl = document.getElementById('collections-list');
  const paginationEl = document.getElementById('collections-pagination');
  const statusEl = document.getElementById('collections-status');
  if (!listEl || !paginationEl || !window.cmsApi) return;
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
  const announce = (msg) => { if (statusEl) statusEl.textContent = msg; };
  const getPage = () => { const p = Number(new URLSearchParams(window.location.search).get('page') || '1'); return Number.isInteger(p) && p > 0 ? p : 1; };
  const setPage = (page) => { const sp = new URLSearchParams(); if (page > 1) sp.set('page', String(page)); const qs = sp.toString(); window.history.pushState({page}, '', window.location.pathname + (qs ? `?${qs}` : '')); };

  const bindFallbackImages = (root) => {
    root.querySelectorAll('img[data-fallback-image="true"]').forEach((img) => {
      const applyFallback = () => { if (img.dataset.fallbackApplied === 'true') { img.style.visibility = 'hidden'; return; } img.dataset.fallbackApplied = 'true'; img.src = fallbackImage; };
      img.addEventListener('error', applyFallback);
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) applyFallback();
    });
  };

  const card = (collection) => {
    const href = `/collections/${encodeURIComponent(String(collection?.slug || ''))}`;
    const name = collection?.name || 'Untitled collection';
    const desc = collection?.description || '';
    const image = safeUrl(collection?.cover_image?.url, { allowRelative: true }) || fallbackImage;
    const alt = collection?.cover_image?.alt || name;
    const published = formatDate(collection?.published_at);
    const count = Number(collection?.article_count ?? (Array.isArray(collection?.articles) ? collection.articles.length : 0)) || 0;
    return `
      <a href="${href}" class="fw-card fw-card--collection group" aria-label="View collection: ${escapeHtml(name)}">
        <div class="fw-card__media">
          <img src="${escapeHtml(image)}" alt="${escapeHtml(alt)}" loading="lazy" data-fallback-image="true">
        </div>
        <div class="fw-card__body">
          <p class="fw-card__kicker">${published ? `Collection · ${escapeHtml(published)}` : 'Collection'}${count ? ` · ${count} ${count === 1 ? 'story' : 'stories'}` : ''}</p>
          <h3 class="fw-card__title">${escapeHtml(name)}</h3>
          ${desc ? `<p class="fw-card__desc">${escapeHtml(desc)}</p>` : ''}
          <span class="fw-card__cta">View collection <i class="fas fa-arrow-right text-[8px]" aria-hidden="true"></i></span>
        </div>
      </a>`;
  };

  const renderLoading = () => {
    paginationEl.classList.add('hidden'); paginationEl.innerHTML = '';
    listEl.innerHTML = `<div class="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true">${Array.from({length:6}).map(()=>`<article class="border-t border-ink/15 pt-5 dark:border-shell/15"><div class="bg-ink/5 dark:bg-shell/5" style="aspect-ratio:4/3;"></div><div class="mt-4 h-2 w-20 bg-ink/10 dark:bg-shell/10"></div><div class="mt-3 h-7 w-3/4 bg-ink/10 dark:bg-shell/10"></div><div class="mt-3 h-4 w-full bg-ink/10 dark:bg-shell/10"></div></article>`).join('')}</div>`;
  };
  const renderError = (message) => {
    paginationEl.classList.add('hidden'); paginationEl.innerHTML = '';
    listEl.innerHTML = `<div class="border-t border-ink/15 py-10 dark:border-shell/15"><p class="fw-kicker">Could not load</p><p class="mt-3 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell">Collections are unavailable right now.</p><p class="mt-3 max-w-xl text-sm leading-7 text-ink/65 dark:text-shell/65">${escapeHtml(message || 'Please try again.')}</p><button type="button" id="collections-retry" class="fw-button mt-6">Try again</button></div>`;
    document.getElementById('collections-retry')?.addEventListener('click', () => load(getPage()));
  };
  const renderEmpty = () => {
    paginationEl.classList.add('hidden'); paginationEl.innerHTML = '';
    listEl.innerHTML = `<div class="border-t border-ink/15 py-10 dark:border-shell/15"><p class="fw-kicker">Collections</p><p class="mt-3 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell">No collections published yet.</p><p class="mt-3 max-w-xl text-sm leading-7 text-ink/65 dark:text-shell/65">Curated collections will appear here as they are published.</p></div>`;
  };
  const renderPagination = (pagination) => {
    const { page, total_pages, has_prev, has_next, total } = pagination;
    if (!total_pages || total_pages <= 1) { paginationEl.classList.add('hidden'); paginationEl.innerHTML = ''; return; }
    paginationEl.classList.remove('hidden');
    const btn = (label, target, disabled, aria) => `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px] ${disabled ? 'opacity-40 pointer-events-none' : ''}" data-page="${target}" ${disabled ? 'disabled' : ''} aria-label="${escapeHtml(aria)}">${escapeHtml(label)}</button>`;
    paginationEl.innerHTML = `<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">Page ${page} of ${total_pages} <span class="text-ink/35 dark:text-shell/35">(${total} ${total === 1 ? 'collection' : 'collections'})</span></p><div class="flex flex-wrap gap-2">${btn('Previous', page-1, !has_prev, 'Previous page')}${btn('Next', page+1, !has_next, 'Next page')}</div></div>`;
    paginationEl.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => { const p = Number(b.getAttribute('data-page')); if (Number.isInteger(p) && p > 0) { setPage(p); load(p); window.scrollTo({top:0,behavior:'smooth'}); } }));
  };

  async function load(page) {
    renderLoading(); announce('Loading collections');
    try {
      const result = await window.cmsApi.listCollections({ page, limit: 12 });
      const items = Array.isArray(result.data) ? result.data : [];
      if (!items.length) { renderEmpty(); announce('No collections found'); return; }
      listEl.innerHTML = `<div class="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3">${items.map(card).join('')}</div>`;
      bindFallbackImages(listEl);
      renderPagination(result.pagination);
      announce(`${items.length} collections loaded`);
    } catch (err) {
      console.error('Collections load failed:', err);
      renderError(err?.message || 'Unable to load collections.');
      announce('Error loading collections');
    }
  }

  window.addEventListener('popstate', () => load(getPage()));
  load(getPage());
});
