document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('home-journal-stream');
  if (!container || !window.cmsApi) return;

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
  const bindFallbackImages = (rootEl) => {
    rootEl.querySelectorAll('img[data-fallback-image="true"]').forEach((img) => {
      const applyFallback = () => { if (img.dataset.fallbackApplied === 'true') { img.style.visibility = 'hidden'; return; } img.dataset.fallbackApplied = 'true'; img.src = fallbackImage; };
      img.addEventListener('error', applyFallback);
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) applyFallback();
    });
  };

  const storyMeta = (article) => [formatLabel(article?.format), formatDate(article?.published_at), readingTime(article?.reading_time)].filter(Boolean);
  const storyAuthor = (article) => Array.isArray(article?.authors) && article.authors.length ? article.authors.map((a)=>a?.name).filter(Boolean).join(', ') : '';

  const card = (article) => {
    const href = `/articles/${encodeURIComponent(String(article?.slug || ''))}`;
    const title = article?.title || 'Untitled article';
    const dek = article?.dek || article?.excerpt || '';
    const image = safeUrl(article?.hero_image?.url, { allowRelative: true }) || fallbackImage;
    const alt = article?.hero_image?.alt || title;
    const meta = storyMeta(article);
    const author = storyAuthor(article);
    return `
      <article class="group border-t border-ink/15 pt-5 dark:border-shell/15">
        <a href="${href}" class="block overflow-hidden bg-shell dark:bg-white/5" style="aspect-ratio:4/3;">
          <img src="${escapeHtml(image)}" alt="${escapeHtml(alt)}" class="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]" loading="lazy" data-fallback-image="true">
        </a>
        <div class="mt-4">
          ${meta.length ? `<p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">${escapeHtml(meta.join(' · '))}</p>` : ''}
          <h3 class="mt-3 font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink dark:text-shell">
            <a href="${href}" class="transition-colors hover:text-clay dark:hover:text-saffron">${escapeHtml(title)}</a>
          </h3>
          ${dek ? `<p class="mt-3 text-sm leading-7 text-ink/65 dark:text-shell/65">${escapeHtml(dek)}</p>` : ''}
          ${author ? `<p class="mt-4 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">By ${escapeHtml(author)}</p>` : ''}
        </div>
      </article>`;
  };

  const lead = (article) => {
    const href = `/articles/${encodeURIComponent(String(article?.slug || ''))}`;
    const title = article?.title || 'Untitled article';
    const dek = article?.dek || article?.excerpt || '';
    const image = safeUrl(article?.hero_image?.url, { allowRelative: true }) || fallbackImage;
    const alt = article?.hero_image?.alt || title;
    const meta = storyMeta(article);
    const author = storyAuthor(article);
    return `
      <article class="grid gap-6 border-t border-ink/15 pt-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-start dark:border-shell/15">
        <div class="order-2 lg:order-1">
          <p class="fw-kicker">Featured story</p>
          ${meta.length ? `<p class="mt-3 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">${escapeHtml(meta.join(' · '))}</p>` : ''}
          <h3 class="mt-3 font-display text-4xl font-medium leading-tight tracking-[-0.02em] text-ink sm:text-5xl dark:text-shell">
            <a href="${href}" class="transition-colors hover:text-clay dark:hover:text-saffron">${escapeHtml(title)}</a>
          </h3>
          ${dek ? `<p class="mt-4 max-w-xl text-base leading-8 text-ink/65 dark:text-shell/65">${escapeHtml(dek)}</p>` : ''}
          ${author ? `<p class="mt-5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">By ${escapeHtml(author)}</p>` : ''}
          <a href="${href}" class="mt-6 fw-link">Read story</a>
        </div>
        <a href="${href}" class="order-1 block overflow-hidden bg-shell dark:bg-white/5 lg:order-2" style="aspect-ratio:4/3;">
          <img src="${escapeHtml(image)}" alt="${escapeHtml(alt)}" class="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.02]" loading="eager" data-fallback-image="true">
        </a>
      </article>`;
  };

  (async () => {
    try {
      const [featuredRes, latestRes] = await Promise.all([
        window.cmsApi.listArticles({ featured: true, limit: 1 }).catch(() => ({ data: [] })),
        window.cmsApi.listArticles({ limit: 4 }).catch(() => ({ data: [] })),
      ]);
      const featured = Array.isArray(featuredRes?.data) ? featuredRes.data[0] : null;
      let latest = Array.isArray(latestRes?.data) ? latestRes.data : [];
      if (featured?.id) latest = latest.filter((a) => String(a?.id) !== String(featured.id));
      if (!featured) {
        // no featured: use latest as primary list
        const items = latest.slice(0, 3);
        if (!items.length) return; // keep static fallback
        container.innerHTML = `<div class="grid gap-x-8 gap-y-10 md:grid-cols-3">${items.map(card).join('')}</div>`;
        bindFallbackImages(container);
        return;
      }
      const rest = latest.slice(0, 3);
      container.innerHTML = `
        ${lead(featured)}
        ${rest.length ? `<div class="mt-10 grid gap-x-8 gap-y-10 md:grid-cols-3">${rest.map(card).join('')}</div>` : ''}
      `;
      bindFallbackImages(container);
    } catch (err) {
      console.error('Home journal feed failed:', err);
      // keep static fallback
    }
  })();
});
