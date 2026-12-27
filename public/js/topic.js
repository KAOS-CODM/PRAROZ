document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('topic-root');
  const statusEl = document.getElementById('topic-status');
  if (!root || !window.cmsApi) return;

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
  const getSlug = () => { const parts = window.location.pathname.split('/').filter(Boolean); return parts[0] === 'topics' ? decodeURIComponent(parts[1] || '') : ''; };
  const getPage = () => { const p = Number(new URLSearchParams(window.location.search).get('page') || '1'); return Number.isInteger(p) && p > 0 ? p : 1; };
  const setPage = (page) => { const sp = new URLSearchParams(window.location.search); if (page > 1) sp.set('page', String(page)); else sp.delete('page'); const qs = sp.toString(); window.history.pushState({page}, '', window.location.pathname + (qs ? `?${qs}` : '')); };

  const bindFallbackImages = (rootEl) => {
    rootEl.querySelectorAll('img[data-fallback-image="true"]').forEach((img) => {
      const applyFallback = () => { if (img.dataset.fallbackApplied === 'true') { img.style.visibility = 'hidden'; return; } img.dataset.fallbackApplied = 'true'; img.src = fallbackImage; };
      img.addEventListener('error', applyFallback);
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) applyFallback();
    });
  };

  const articleCard = (article) => {
    const slug = encodeURIComponent(String(article?.slug || ''));
    const href = `/articles/${slug}`;
    const title = article?.title || 'Untitled article';
    const dek = article?.dek || article?.excerpt || '';
    const image = safeUrl(article?.hero_image?.url, { allowRelative: true }) || fallbackImage;
    const alt = article?.hero_image?.alt || title;
    const author = Array.isArray(article?.authors) && article.authors.length ? article.authors.map((a)=>a?.name).filter(Boolean).join(', ') : '';
    const meta = [formatLabel(article?.format), formatDate(article?.published_at), readingTime(article?.reading_time)].filter(Boolean);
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

  const renderPagination = (container, pagination, onPage) => {
    const { page, total_pages, has_prev, has_next, total } = pagination;
    if (!total_pages || total_pages <= 1) { container.innerHTML = ''; container.classList.add('hidden'); return; }
    container.classList.remove('hidden');
    const btn = (label, target, disabled, aria) => `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px] ${disabled ? 'opacity-40 pointer-events-none' : ''}" data-page="${target}" ${disabled ? 'disabled' : ''} aria-label="${escapeHtml(aria)}">${escapeHtml(label)}</button>`;
    container.innerHTML = `<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">Page ${page} of ${total_pages} <span class="text-ink/35 dark:text-shell/35">(${total} ${total === 1 ? 'story' : 'stories'})</span></p><div class="flex flex-wrap gap-2">${btn('Previous', page-1, !has_prev, 'Previous page')}${btn('Next', page+1, !has_next, 'Next page')}</div></div>`;
    container.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => { const p = Number(b.getAttribute('data-page')); if (Number.isInteger(p) && p > 0) onPage(p); }));
  };

  const pageError = (title, message, retry) => `
    <div class="fw-container py-12 lg:py-16">
      <div class="mx-auto max-w-2xl border-t border-ink/15 pt-8 dark:border-shell/15">
        <p class="fw-kicker">Topic</p>
        <h1 class="mt-3 font-display text-4xl font-medium tracking-[-0.02em] text-ink dark:text-shell">${escapeHtml(title)}</h1>
        <p class="mt-4 text-sm leading-7 text-ink/68 dark:text-shell/68">${escapeHtml(message)}</p>
        <div class="mt-6 flex flex-wrap gap-3">${retry ? '<button type="button" id="topic-retry" class="fw-button">Try again</button>' : ''}<a href="/articles" class="fw-button-ghost">Browse journal</a></div>
      </div>
    </div>`;

  function renderTopicShell(topic) {
    const name = topic?.name || 'Topic';
    const description = topic?.description || '';
    const cover = topic?.cover_image;
    const coverUrl = safeUrl(cover?.url, { allowRelative: true });
    const coverAlt = cover?.alt || name;
    const count = Number(topic?.article_count) || 0;
    const parent = topic?.parent;
    const children = Array.isArray(topic?.children) ? topic.children.filter(c => c && c.slug) : [];
    return `
      <section class="border-b border-ink/15 dark:border-shell/15">
        <div class="fw-container py-10 sm:py-14">
          <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/45 dark:text-shell/45">
            <a href="/" class="transition-colors hover:text-clay dark:hover:text-saffron">Home</a>
            <span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>
            <a href="/topics" class="transition-colors hover:text-clay dark:hover:text-saffron">Topics</a>
            <span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>
            <span class="max-w-[18rem] truncate text-ink/70 dark:text-shell/70 sm:max-w-[28rem]" aria-current="page">${escapeHtml(name)}</span>
          </nav>
          <div class="mt-6 grid gap-8 lg:grid-cols-[1fr_0.9fr] lg:items-end">
            <div>
              <p class="fw-kicker">Topic</p>
              ${parent?.slug ? `<p class="mt-4 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">Part of <a class="underline decoration-ink/20 underline-offset-4 hover:text-clay dark:decoration-shell/20 dark:hover:text-saffron" href="/topics/${encodeURIComponent(parent.slug)}">${escapeHtml(parent.name || parent.slug)}</a></p>` : ''}
              <h1 class="mt-4 font-display text-[clamp(2.6rem,6vw,5rem)] font-medium leading-[0.94] tracking-[-0.04em] text-ink dark:text-shell">${escapeHtml(name)}</h1>
              ${description ? `<p class="mt-5 max-w-2xl text-base leading-8 text-ink/68 dark:text-shell/68 sm:text-lg">${escapeHtml(description)}</p>` : ''}
              <p class="mt-6 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">${count} ${count === 1 ? 'story' : 'stories'}</p>
              ${children.length ? `<div class="mt-6"><p class="fw-meta">Subtopics</p><div class="mt-3 flex flex-wrap gap-2">${children.map((c) => `<a href="/topics/${encodeURIComponent(c.slug)}" class="border border-ink/15 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/70 transition-colors hover:border-clay hover:text-clay dark:border-shell/15 dark:text-shell/70 dark:hover:border-saffron dark:hover:text-saffron">${escapeHtml(c.name || c.slug)}</a>`).join('')}</div></div>` : ''}
            </div>
            ${coverUrl ? `<figure class="lg:justify-self-end w-full max-w-xl"><div class="overflow-hidden bg-shell dark:bg-white/5" style="aspect-ratio:4/3;"><img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(coverAlt)}" class="h-full w-full object-cover" loading="lazy" data-fallback-image="true"></div>${(cover?.caption || cover?.credit) ? `<figcaption class="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${escapeHtml([cover.caption, cover.credit].filter(Boolean).join(' / '))}</figcaption>` : ''}</figure>` : ''}
          </div>
        </div>
      </section>
      <section class="border-b border-ink/15 dark:border-shell/15" aria-labelledby="topic-stories-heading">
        <div class="fw-container py-10 lg:py-14">
          <div class="border-b border-ink/15 pb-5 dark:border-shell/15">
            <p class="fw-kicker">Stories</p>
            <h2 id="topic-stories-heading" class="mt-2 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell sm:text-4xl">In this topic</h2>
          </div>
          <div id="topic-articles" class="mt-8" aria-live="polite"></div>
          <nav id="topic-pagination" class="mt-10 hidden border-t border-ink/15 pt-6 dark:border-shell/15" aria-label="Topic articles pagination"></nav>
        </div>
      </section>`;
  }

  async function loadArticles(slug, page) {
    const listEl = document.getElementById('topic-articles');
    const pagEl = document.getElementById('topic-pagination');
    if (!listEl || !pagEl) return;
    listEl.innerHTML = `<div class="border-t border-ink/15 py-8 font-mono text-[10px] uppercase tracking-[0.16em] text-ink/50 dark:border-shell/15 dark:text-shell/50">Loading stories...</div>`;
    pagEl.classList.add('hidden'); pagEl.innerHTML = '';
    try {
      const result = await window.cmsApi.listArticles({ topic: slug, page, limit: 9 });
      const items = Array.isArray(result.data) ? result.data : [];
      if (!items.length) {
        listEl.innerHTML = `<div class="border-t border-ink/15 py-8 dark:border-shell/15"><p class="font-display text-2xl text-ink dark:text-shell">No stories published yet.</p><p class="mt-2 text-sm leading-7 text-ink/60 dark:text-shell/60">There are no published stories in this topic right now.</p></div>`;
        return;
      }
      listEl.innerHTML = `<div class="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3">${items.map(articleCard).join('')}</div>`;
      bindFallbackImages(listEl);
      renderPagination(pagEl, result.pagination, (nextPage) => { setPage(nextPage); loadArticles(slug, nextPage); window.scrollTo({top:0,behavior:'smooth'}); });
    } catch (err) {
      console.error('Topic articles load failed:', err);
      listEl.innerHTML = `<div class="border-t border-ink/15 py-8 dark:border-shell/15"><p class="font-display text-2xl text-ink dark:text-shell">Stories could not be loaded.</p><p class="mt-2 text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(err?.message || 'Please try again.')}</p><button type="button" id="topic-articles-retry" class="fw-button mt-5">Try again</button></div>`;
      document.getElementById('topic-articles-retry')?.addEventListener('click', () => loadArticles(slug, getPage()));
    }
  }

  async function load() {
    const slug = getSlug();
    const page = getPage();
    if (!slug) { root.innerHTML = pageError('Topic not found', 'The topic link is missing or invalid.', false); return; }
    root.innerHTML = `<div class="fw-container py-10 lg:py-16"><p class="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">Loading topic...</p></div>`;
    announce('Loading topic');
    try {
      const topic = await window.cmsApi.getTopicBySlug(slug);
      root.innerHTML = renderTopicShell(topic);
      bindFallbackImages(root);
      document.title = `${topic?.name || 'Topic'} | FOODWAYS`;
      announce(`Loaded topic: ${topic?.name || ''}`);
      await loadArticles(slug, page);
    } catch (err) {
      console.error('Topic load failed:', err);
      const status = err?.status;
      if (status === 404) {
        root.innerHTML = pageError('Topic not found', 'This topic may have been moved or does not exist.', false);
      } else {
        root.innerHTML = pageError('Unable to load topic', err?.message || 'Please try again.', true);
        document.getElementById('topic-retry')?.addEventListener('click', load);
      }
      announce('Error loading topic');
    }
  }

  window.addEventListener('popstate', () => {
    const slug = getSlug();
    if (!slug) return;
    if (!document.getElementById('topic-articles')) { load(); return; }
    loadArticles(slug, getPage());
  });
  load();
});
