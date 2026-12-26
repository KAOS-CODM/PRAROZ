document.addEventListener('DOMContentLoaded', () => {
  const listEl = document.getElementById('contributors-list');
  const paginationEl = document.getElementById('contributors-pagination');
  const statusEl = document.getElementById('contributors-status');
  if (!listEl || !paginationEl || !window.cmsApi) return;

  const fallbackImage = '/images/foodways-fallback.svg';
  const escapeHtml = (value) => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
  const safeUrl = (value, { allowRelative = true } = {}) => {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    if (allowRelative && raw.startsWith('/') && !raw.startsWith('//')) return raw;
    try { const url = new URL(raw, window.location.origin); if (url.protocol === 'http:' || url.protocol === 'https:') return url.href; } catch (_e) {}
    return '';
  };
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

  const card = (contributor) => {
    const href = `/contributors/${encodeURIComponent(String(contributor?.slug || ''))}`;
    const name = contributor?.name || 'Unnamed contributor';
    const bio = contributor?.bio || '';
    const image = safeUrl(contributor?.portrait?.url, { allowRelative: true }) || fallbackImage;
    const alt = contributor?.portrait?.alt || name;
    const count = Number(contributor?.article_count) || 0;
    const location = contributor?.location || '';
    const expertise = Array.isArray(contributor?.expertise) ? contributor.expertise.filter(Boolean).slice(0, 2) : [];
    return `
      <article class="group border-t border-ink/15 pt-5 dark:border-shell/15">
        <a href="${href}" class="block overflow-hidden bg-shell dark:bg-white/5" style="aspect-ratio:4/5;">
          <img src="${escapeHtml(image)}" alt="${escapeHtml(alt)}" class="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]" loading="lazy" data-fallback-image="true">
        </a>
        <div class="mt-4">
          ${location ? `<p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/45 dark:text-shell/45">${escapeHtml(location)}</p>` : ''}
          <h3 class="mt-2 font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink dark:text-shell sm:text-3xl">
            <a href="${href}" class="transition-colors hover:text-clay dark:hover:text-saffron">${escapeHtml(name)}</a>
          </h3>
          ${bio ? `<p class="mt-3 text-sm leading-7 text-ink/68 dark:text-shell/68 line-clamp-2">${escapeHtml(bio)}</p>` : ''}
          ${expertise.length ? `<p class="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/50 dark:text-shell/50">${escapeHtml(expertise.join(' · '))}</p>` : ''}
          <p class="mt-3 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">${count} ${count === 1 ? 'story' : 'stories'}</p>
          <a href="${href}" class="fw-link mt-5" aria-label="View contributor: ${escapeHtml(name)}">View profile</a>
        </div>
      </article>`;
  };

  const renderLoading = () => {
    paginationEl.classList.add('hidden'); paginationEl.innerHTML = '';
    listEl.innerHTML = `<div class="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true">${Array.from({length:6}).map(()=>`<article class="border-t border-ink/15 pt-5 dark:border-shell/15"><div class="bg-ink/5 dark:bg-shell/5" style="aspect-ratio:4/5;"></div><div class="mt-4 h-7 w-3/4 bg-ink/10 dark:bg-shell/10"></div><div class="mt-3 h-4 w-full bg-ink/10 dark:bg-shell/10"></div></article>`).join('')}</div>`;
  };
  const renderError = (message) => {
    paginationEl.classList.add('hidden'); paginationEl.innerHTML = '';
    listEl.innerHTML = `<div class="border-t border-ink/15 py-10 dark:border-shell/15"><p class="fw-kicker">Could not load</p><p class="mt-3 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell">Contributors are unavailable right now.</p><p class="mt-3 max-w-xl text-sm leading-7 text-ink/65 dark:text-shell/65">${escapeHtml(message || 'Please try again.')}</p><button type="button" id="contributors-retry" class="fw-button mt-6">Try again</button></div>`;
    document.getElementById('contributors-retry')?.addEventListener('click', () => load(getPage()));
  };
  const renderEmpty = () => {
    paginationEl.classList.add('hidden'); paginationEl.innerHTML = '';
    listEl.innerHTML = `<div class="border-t border-ink/15 py-10 dark:border-shell/15"><p class="fw-kicker">Contributors</p><p class="mt-3 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell">No contributors published yet.</p><p class="mt-3 max-w-xl text-sm leading-7 text-ink/65 dark:text-shell/65">Contributor profiles will appear here as stories are published.</p></div>`;
  };
  const renderPagination = (pagination) => {
    const { page, total_pages, has_prev, has_next, total } = pagination;
    if (!total_pages || total_pages <= 1) { paginationEl.classList.add('hidden'); paginationEl.innerHTML = ''; return; }
    paginationEl.classList.remove('hidden');
    const btn = (label, target, disabled, aria) => `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px] ${disabled ? 'opacity-40 pointer-events-none' : ''}" data-page="${target}" ${disabled ? 'disabled' : ''} aria-label="${escapeHtml(aria)}">${escapeHtml(label)}</button>`;
    paginationEl.innerHTML = `<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">Page ${page} of ${total_pages} <span class="text-ink/35 dark:text-shell/35">(${total} ${total === 1 ? 'contributor' : 'contributors'})</span></p><div class="flex flex-wrap gap-2">${btn('Previous', page-1, !has_prev, 'Previous page')}${btn('Next', page+1, !has_next, 'Next page')}</div></div>`;
    paginationEl.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => { const p = Number(b.getAttribute('data-page')); if (Number.isInteger(p) && p > 0) { setPage(p); load(p); window.scrollTo({top:0,behavior:'smooth'}); } }));
  };

  async function load(page) {
    renderLoading(); announce('Loading contributors');
    try {
      const result = await window.cmsApi.listContributors({ page, limit: 12 });
      const items = Array.isArray(result.data) ? result.data : [];
      if (!items.length) { renderEmpty(); announce('No contributors found'); return; }
      listEl.innerHTML = `<div class="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3">${items.map(card).join('')}</div>`;
      bindFallbackImages(listEl);
      renderPagination(result.pagination);
      announce(`${items.length} contributors loaded`);
    } catch (err) {
      console.error('Contributors load failed:', err);
      renderError(err?.message || 'Unable to load contributors.');
      announce('Error loading contributors');
    }
  }

  window.addEventListener('popstate', () => load(getPage()));
  load(getPage());
});
