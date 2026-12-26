document.addEventListener('DOMContentLoaded', () => {
  const listEl = document.getElementById('articles-list');
  const paginationEl = document.getElementById('articles-pagination');
  const statusEl = document.getElementById('articles-status');
  const formatEl = document.getElementById('articles-format');
  if (!listEl || !paginationEl || !window.cmsApi) return;

  const fallbackImage = '/images/foodways-fallback.svg';

  const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

  const safeUrl = (value, { allowRelative = true } = {}) => {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    if (allowRelative && raw.startsWith('/') && !raw.startsWith('//')) return raw;
    try {
      const url = new URL(raw, window.location.origin);
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
    } catch (_e) {}
    return '';
  };

  const formatDate = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  };

  const formatLabel = (format) => {
    const labels = {
      feature: 'Feature', essay: 'Essay', profile: 'Profile', guide: 'Guide',
      recipe_story: 'Recipe story', news_note: 'News note', opinion: 'Opinion', column: 'Column'
    };
    return labels[format] || (format ? String(format).replace(/_/g, ' ') : '');
  };

  const readingTime = (minutes) => {
    const n = Number(minutes);
    if (!Number.isFinite(n) || n <= 0) return '';
    return `${Math.max(1, Math.round(n))} min read`;
  };

  const getParams = () => {
    const sp = new URLSearchParams(window.location.search);
    const page = Number(sp.get('page') || '1');
    return {
      page: Number.isInteger(page) && page > 0 ? page : 1,
      format: sp.get('format') || '',
    };
  };

  const setParams = (next) => {
    const sp = new URLSearchParams();
    if (next.page && next.page > 1) sp.set('page', String(next.page));
    if (next.format) sp.set('format', next.format);
    const qs = sp.toString();
    const url = window.location.pathname + (qs ? `?${qs}` : '');
    window.history.pushState({ ...next }, '', url);
  };

  const announce = (msg) => { if (statusEl) statusEl.textContent = msg; };

  const renderLoading = () => {
    paginationEl.classList.add('hidden');
    paginationEl.innerHTML = '';
    listEl.innerHTML = `
      <div class="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
        ${Array.from({ length: 6 }).map(() => `
          <article class="border-t border-ink/15 pt-5 dark:border-shell/15">
            <div class="bg-ink/5 dark:bg-shell/5" style="aspect-ratio:4/3;"></div>
            <div class="mt-4 h-2 w-20 bg-ink/10 dark:bg-shell/10"></div>
            <div class="mt-3 h-7 w-4/5 bg-ink/10 dark:bg-shell/10"></div>
            <div class="mt-3 h-4 w-full bg-ink/10 dark:bg-shell/10"></div>
            <div class="mt-2 h-4 w-2/3 bg-ink/10 dark:bg-shell/10"></div>
          </article>`).join('')}
      </div>`;
  };

  const renderError = (message) => {
    paginationEl.classList.add('hidden');
    paginationEl.innerHTML = '';
    listEl.innerHTML = `
      <div class="border-t border-ink/15 py-10 dark:border-shell/15">
        <p class="fw-kicker">Could not load</p>
        <p class="mt-3 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell">The journal is unavailable right now.</p>
        <p class="mt-3 max-w-xl text-sm leading-7 text-ink/65 dark:text-shell/65">${escapeHtml(message || 'Please try again.')}</p>
        <button type="button" id="articles-retry" class="fw-button mt-6">Try again</button>
      </div>`;
    document.getElementById('articles-retry')?.addEventListener('click', () => load(getParams()));
  };

  const renderEmpty = () => {
    paginationEl.classList.add('hidden');
    paginationEl.innerHTML = '';
    listEl.innerHTML = `
      <div class="border-t border-ink/15 py-10 dark:border-shell/15">
        <p class="fw-kicker">The Journal</p>
        <p class="mt-3 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell">No stories published yet.</p>
        <p class="mt-3 max-w-xl text-sm leading-7 text-ink/65 dark:text-shell/65">Editorial stories will appear here as they are published. In the meantime, the recipe archive remains open.</p>
        <a href="/explore" class="fw-link mt-6">Browse recipes</a>
      </div>`;
  };

  const articleCard = (article) => {
    const slug = encodeURIComponent(String(article?.slug || ''));
    const href = `/articles/${slug}`;
    const title = article?.title || 'Untitled article';
    const dek = article?.dek || article?.excerpt || '';
    const image = safeUrl(article?.hero_image?.url, { allowRelative: true }) || fallbackImage;
    const alt = article?.hero_image?.alt || title;
    const author = Array.isArray(article?.authors) && article.authors.length
      ? article.authors.map((a) => a?.name).filter(Boolean).join(', ')
      : '';
    const date = formatDate(article?.published_at);
    const rt = readingTime(article?.reading_time);
    const format = formatLabel(article?.format);
    const meta = [format, date, rt].filter(Boolean);

    return `
      <article class="group border-t border-ink/15 pt-5 dark:border-shell/15">
        <a href="${href}" class="block overflow-hidden bg-shell dark:bg-white/5" style="aspect-ratio:4/3;">
          <img src="${escapeHtml(image)}" alt="${escapeHtml(alt)}" class="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]" loading="lazy" data-fallback-image="true">
        </a>
        <div class="mt-4">
          ${meta.length ? `<p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">${escapeHtml(meta.join(' · '))}</p>` : ''}
          <h3 class="mt-3 font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink dark:text-shell sm:text-3xl">
            <a href="${href}" class="transition-colors hover:text-clay dark:hover:text-saffron">${escapeHtml(title)}</a>
          </h3>
          ${dek ? `<p class="mt-3 text-sm leading-7 text-ink/68 dark:text-shell/68">${escapeHtml(dek)}</p>` : ''}
          ${author ? `<p class="mt-4 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">By ${escapeHtml(author)}</p>` : ''}
          <a href="${href}" class="fw-link mt-5" aria-label="Read: ${escapeHtml(title)}">Read story</a>
        </div>
      </article>`;
  };

  const renderPagination = (pagination, params) => {
    const { page, total_pages, has_prev, has_next, total } = pagination;
    if (!total_pages || total_pages <= 1) {
      paginationEl.classList.add('hidden');
      paginationEl.innerHTML = '';
      return;
    }
    paginationEl.classList.remove('hidden');
    const makeBtn = (label, targetPage, disabled, ariaLabel) => `
      <button type="button" class="fw-button-ghost px-3 py-2 text-[10px] ${disabled ? 'opacity-40 pointer-events-none' : ''}" data-page="${targetPage}" ${disabled ? 'disabled' : ''} aria-label="${escapeHtml(ariaLabel)}">
        ${escapeHtml(label)}
      </button>`;
    paginationEl.innerHTML = `
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">Page ${page} of ${total_pages} <span class="text-ink/35 dark:text-shell/35">(${total} ${total === 1 ? 'story' : 'stories'})</span></p>
        <div class="flex flex-wrap gap-2">
          ${makeBtn('Previous', page - 1, !has_prev, 'Previous page')}
          ${makeBtn('Next', page + 1, !has_next, 'Next page')}
        </div>
      </div>`;
    paginationEl.querySelectorAll('[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPage = Number(btn.getAttribute('data-page'));
        if (!Number.isInteger(nextPage) || nextPage < 1) return;
        const next = { ...params, page: nextPage };
        setParams(next);
        load(next);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  };

  const bindFallbackImages = (root) => {
    root.querySelectorAll('img[data-fallback-image="true"]').forEach((img) => {
      const applyFallback = () => {
        if (img.dataset.fallbackApplied === 'true') {
          img.style.visibility = 'hidden';
          return;
        }
        img.dataset.fallbackApplied = 'true';
        img.src = fallbackImage;
      };
      img.addEventListener('error', applyFallback);
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) applyFallback();
    });
  };

  async function load(params) {
    const current = { page: params.page || 1, format: params.format || '' };
    if (formatEl) formatEl.value = current.format;
    renderLoading();
    announce('Loading articles');
    try {
      const result = await window.cmsApi.listArticles({
        page: current.page,
        limit: 9,
        format: current.format || undefined,
      });
      const items = Array.isArray(result.data) ? result.data : [];
      if (!items.length) {
        renderEmpty();
        announce('No articles found');
        return;
      }
      listEl.innerHTML = `
        <div class="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
          ${items.map(articleCard).join('')}
        </div>`;
      bindFallbackImages(listEl);
      renderPagination(result.pagination, current);
      announce(`${items.length} articles loaded`);
    } catch (err) {
      console.error('Articles load failed:', err);
      renderError(err?.message || 'Unable to load articles.');
      announce('Error loading articles');
    }
  }

  formatEl?.addEventListener('change', () => {
    const next = { page: 1, format: formatEl.value || '' };
    setParams(next);
    load(next);
  });

  window.addEventListener('popstate', () => {
    load(getParams());
  });

  load(getParams());
});
