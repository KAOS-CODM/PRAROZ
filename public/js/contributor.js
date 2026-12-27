document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('contributor-root');
  const statusEl = document.getElementById('contributor-status');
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
  const getSlug = () => { const parts = window.location.pathname.split('/').filter(Boolean); return parts[0] === 'contributors' ? decodeURIComponent(parts[1] || '') : ''; };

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

  const pageError = (title, message, retry) => `
    <div class="fw-container py-12 lg:py-16">
      <div class="mx-auto max-w-2xl border-t border-ink/15 pt-8 dark:border-shell/15">
        <p class="fw-kicker">Contributor</p>
        <h1 class="mt-3 font-display text-4xl font-medium tracking-[-0.02em] text-ink dark:text-shell">${escapeHtml(title)}</h1>
        <p class="mt-4 text-sm leading-7 text-ink/68 dark:text-shell/68">${escapeHtml(message)}</p>
        <div class="mt-6 flex flex-wrap gap-3">${retry ? '<button type="button" id="contributor-retry" class="fw-button">Try again</button>' : ''}<a href="/articles" class="fw-button-ghost">Browse journal</a></div>
      </div>
    </div>`;

  function renderSocialLinks(links) {
    const safe = (Array.isArray(links) ? links : [])
      .map((l) => ({ platform: String(l?.platform || '').trim(), url: safeUrl(l?.url, { allowRelative: false }) }))
      .filter((l) => l.url && l.platform);
    if (!safe.length) return '';
    return `<div class="mt-6 flex flex-wrap gap-3" aria-label="Social links">${safe.map((l) => `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" class="border border-ink/15 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/70 transition-colors hover:border-clay hover:text-clay dark:border-shell/15 dark:text-shell/70 dark:hover:border-saffron dark:hover:text-saffron">${escapeHtml(l.platform)}</a>`).join('')}</div>`;
  }

  function render(contributor) {
    const name = contributor?.name || 'Contributor';
    const bio = contributor?.bio || '';
    const location = contributor?.location || '';
    const expertise = Array.isArray(contributor?.expertise) ? contributor.expertise.filter(Boolean).map(String) : [];
    const portrait = contributor?.portrait;
    const portraitUrl = safeUrl(portrait?.url, { allowRelative: true });
    const portraitAlt = portrait?.alt || name;
    const count = Number(contributor?.article_count) || 0;
    const articles = Array.isArray(contributor?.articles) ? contributor.articles : [];

    root.innerHTML = `
      <section class="border-b border-ink/15 dark:border-shell/15">
        <div class="fw-container py-10 sm:py-14">
          <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/45 dark:text-shell/45">
            <a href="/" class="transition-colors hover:text-clay dark:hover:text-saffron">Home</a>
            <span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>
            <a href="/contributors" class="transition-colors hover:text-clay dark:hover:text-saffron">Contributors</a>
            <span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>
            <span class="max-w-[18rem] truncate text-ink/70 dark:text-shell/70 sm:max-w-[28rem]" aria-current="page">${escapeHtml(name)}</span>
          </nav>
          <div class="mt-6 grid gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
            <div>
              ${portraitUrl ? `<div class="max-w-sm overflow-hidden bg-shell dark:bg-white/5" style="aspect-ratio:4/5;"><img src="${escapeHtml(portraitUrl)}" alt="${escapeHtml(portraitAlt)}" class="h-full w-full object-cover" loading="lazy" data-fallback-image="true"></div>` : `<div class="max-w-sm border border-ink/10 bg-shell/40 dark:border-shell/10 dark:bg-white/[0.03]" style="aspect-ratio:4/5;"></div>`}
            </div>
            <div>
              <p class="fw-kicker">Contributor</p>
              <h1 class="mt-4 font-display text-[clamp(2.6rem,6vw,4.8rem)] font-medium leading-[0.94] tracking-[-0.04em] text-ink dark:text-shell">${escapeHtml(name)}</h1>
              ${location ? `<p class="mt-4 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">${escapeHtml(location)}</p>` : ''}
              ${bio ? `<p class="mt-5 max-w-2xl text-base leading-8 text-ink/68 dark:text-shell/68 sm:text-lg">${escapeHtml(bio)}</p>` : ''}
              ${expertise.length ? `<div class="mt-6"><p class="fw-meta">Expertise</p><div class="mt-3 flex flex-wrap gap-2">${expertise.map((item) => `<span class="border border-ink/15 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/60 dark:border-shell/15 dark:text-shell/60">${escapeHtml(item)}</span>`).join('')}</div></div>` : ''}
              ${renderSocialLinks(contributor?.social_links)}
              <p class="mt-6 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">${count} ${count === 1 ? 'published story' : 'published stories'}</p>
            </div>
          </div>
        </div>
      </section>
      <section class="border-b border-ink/15 dark:border-shell/15" aria-labelledby="contributor-stories-heading">
        <div class="fw-container py-10 lg:py-14">
          <div class="border-b border-ink/15 pb-5 dark:border-shell/15">
            <p class="fw-kicker">Stories</p>
            <h2 id="contributor-stories-heading" class="mt-2 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell sm:text-4xl">By ${escapeHtml(name)}</h2>
          </div>
          <div id="contributor-articles" class="mt-8">
            ${articles.length
              ? `<div class="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3">${articles.map(articleCard).join('')}</div>${count > articles.length ? `<p class="mt-8 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">Showing ${articles.length} of ${count} published stories.</p>` : ''}`
              : `<div class="border-t border-ink/15 py-8 dark:border-shell/15"><p class="font-display text-2xl text-ink dark:text-shell">No stories published yet.</p><p class="mt-2 text-sm leading-7 text-ink/60 dark:text-shell/60">Published stories by this contributor will appear here.</p></div>`}
          </div>
        </div>
      </section>`;
    bindFallbackImages(root);
  }

  async function load() {
    const slug = getSlug();
    if (!slug) { root.innerHTML = pageError('Contributor not found', 'The contributor link is missing or invalid.', false); return; }
    root.innerHTML = `<div class="fw-container py-10 lg:py-16"><p class="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">Loading contributor...</p></div>`;
    announce('Loading contributor');
    try {
      const contributor = await window.cmsApi.getContributorBySlug(slug);
      render(contributor);
      document.title = `${contributor?.name || 'Contributor'} | FOODWAYS`;
      announce(`Loaded contributor: ${contributor?.name || ''}`);
    } catch (err) {
      console.error('Contributor load failed:', err);
      if (err?.status === 404) {
        root.innerHTML = pageError('Contributor not found', 'This contributor profile may have been moved or does not exist.', false);
      } else {
        root.innerHTML = pageError('Unable to load contributor', err?.message || 'Please try again.', true);
        document.getElementById('contributor-retry')?.addEventListener('click', load);
      }
      announce('Error loading contributor');
    }
  }

  load();
});
