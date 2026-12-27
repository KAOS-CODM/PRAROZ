document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('article-root');
  const statusEl = document.getElementById('article-status');
  if (!root || !window.cmsApi) return;

  const fallbackImage = '/images/foodways-fallback.svg';

  const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

  const safeHttpUrl = (value, { allowRelative = false } = {}) => {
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
      recipe_story: 'Recipe story', news_note: 'News note', opinion: 'Opinion', column: 'Column',
      food_history: 'Food history', cultural_feature: 'Cultural feature', ingredient_guide: 'Ingredient guide',
      interview: 'Interview', explainer: 'Explainer', photo_essay: 'Photo essay', news: 'News'
    };
    return labels[format] || (format ? String(format).replace(/_/g, ' ') : '');
  };

  const announce = (msg) => { if (statusEl) statusEl.textContent = msg; };

  const getSlug = () => {
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (parts[0] !== 'articles') return '';
    return decodeURIComponent(parts[1] || '');
  };

  const renderLoading = () => {
    root.innerHTML = `
      <div class="fw-container py-10 lg:py-16">
        <div class="mx-auto max-w-3xl">
          <div class="h-2 w-24 bg-ink/10 dark:bg-shell/10"></div>
          <div class="mt-5 h-14 w-4/5 bg-ink/10 dark:bg-shell/10"></div>
          <div class="mt-4 h-5 w-full bg-ink/10 dark:bg-shell/10"></div>
          <div class="mt-2 h-5 w-2/3 bg-ink/10 dark:bg-shell/10"></div>
          <div class="mt-10 bg-ink/5 dark:bg-shell/5" style="aspect-ratio:16/9;"></div>
        </div>
      </div>`;
  };

  const renderError = (title, message, showRetry) => {
    root.innerHTML = `
      <div class="fw-container py-12 lg:py-16">
        <div class="mx-auto max-w-2xl border-t border-ink/15 pt-8 dark:border-shell/15">
          <p class="fw-kicker">The Journal</p>
          <h1 class="mt-3 font-display text-4xl font-medium tracking-[-0.02em] text-ink dark:text-shell">${escapeHtml(title)}</h1>
          <p class="mt-4 text-sm leading-7 text-ink/68 dark:text-shell/68">${escapeHtml(message)}</p>
          <div class="mt-6 flex flex-wrap gap-3">
            ${showRetry ? '<button type="button" id="article-retry" class="fw-button">Try again</button>' : ''}
            <a href="/articles" class="fw-button-ghost">Back to journal</a>
          </div>
        </div>
      </div>`;
    document.getElementById('article-retry')?.addEventListener('click', load);
  };

  const renderImageFigure = (media, caption, credit, extraClass = '') => {
    const url = safeHttpUrl(media?.url, { allowRelative: true }) || fallbackImage;
    const alt = media?.alt || caption || 'Article image';
    const width = Number(media?.width) > 0 ? Number(media.width) : null;
    const height = Number(media?.height) > 0 ? Number(media.height) : null;
    const focalX = typeof media?.focal_point?.x === 'number' ? media.focal_point.x : 0.5;
    const focalY = typeof media?.focal_point?.y === 'number' ? media.focal_point.y : 0.5;
    const objectPosition = `${Math.round(focalX * 100)}% ${Math.round(focalY * 100)}%`;
    const captionText = caption || media?.caption || '';
    const creditText = credit || media?.credit || '';
    return `
      <figure class="my-10 ${extraClass}">
        <div class="overflow-hidden bg-shell dark:bg-white/5">
          <img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" loading="lazy" data-fallback-image="true"
            ${width ? `width="${width}"` : ''} ${height ? `height="${height}"` : ''}
            class="h-auto w-full object-cover" style="object-position:${escapeHtml(objectPosition)};">
        </div>
        ${(captionText || creditText) ? `
          <figcaption class="mt-3 flex flex-col gap-1 border-l border-ink/15 pl-3 dark:border-shell/15">
            ${captionText ? `<p class="text-sm leading-7 text-ink/70 dark:text-shell/70">${escapeHtml(captionText)}</p>` : ''}
            ${creditText ? `<p class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${escapeHtml(creditText)}</p>` : ''}
          </figcaption>` : ''}
      </figure>`;
  };

  const renderEmbed = (block) => {
    const rawUrl = safeHttpUrl(block?.url);
    if (!rawUrl) return fallbackBlock('Embed unavailable.');
    let parsed;
    try { parsed = new URL(rawUrl); } catch (_e) { return fallbackBlock('Embed unavailable.'); }
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    const protocolOk = parsed.protocol === 'https:';
    if (!protocolOk) return fallbackBlock('Embed unavailable.');

    // YouTube
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
      let id = '';
      if (host === 'youtu.be') id = parsed.pathname.split('/').filter(Boolean)[0] || '';
      else if (parsed.pathname === '/watch') id = parsed.searchParams.get('v') || '';
      else if (parsed.pathname.startsWith('/embed/')) id = parsed.pathname.split('/')[2] || '';
      id = (id || '').replace(/[^a-zA-Z0-9_-]/g, '');
      if (!id) return externalLinkEmbed(rawUrl);
      const src = `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
      return embedFrame(src, 'YouTube video');
    }

    // Vimeo
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      const id = (parts.find((p) => /^\d+$/.test(p)) || '').trim();
      if (!id) return externalLinkEmbed(rawUrl);
      const src = `https://player.vimeo.com/video/${encodeURIComponent(id)}`;
      return embedFrame(src, 'Vimeo video');
    }

    // Spotify
    if (host === 'open.spotify.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && /^[a-zA-Z0-9]+$/.test(parts[1])) {
        const type = parts[0];
        const id = parts[1];
        if (['track','album','playlist','episode','show'].includes(type)) {
          const src = `https://open.spotify.com/embed/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
          return embedFrame(src, 'Spotify embed', '352');
        }
      }
      return externalLinkEmbed(rawUrl);
    }

    return externalLinkEmbed(rawUrl);
  };

  const embedFrame = (src, title, height = '480') => `
    <figure class="my-10">
      <div class="overflow-hidden border border-ink/10 bg-shell dark:border-shell/10 dark:bg-white/5">
        <iframe src="${escapeHtml(src)}" title="${escapeHtml(title)}" loading="lazy"
          class="w-full" style="aspect-ratio:16/9;min-height:${height === '352' ? '352px' : '240px'};"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
      </div>
    </figure>`;

  const externalLinkEmbed = (url) => `
    <aside class="my-10 border border-ink/15 p-5 dark:border-shell/15">
      <p class="fw-kicker">External media</p>
      <p class="mt-3 text-sm leading-7 text-ink/70 dark:text-shell/70">This embed is from an external source.</p>
      <a href="${escapeHtml(url)}" class="fw-link mt-4" target="_blank" rel="noopener noreferrer">Open external link</a>
    </aside>`;

  const fallbackBlock = (message) => `
    <aside class="my-8 border border-dashed border-ink/20 p-4 dark:border-shell/20">
      <p class="text-sm leading-7 text-ink/55 dark:text-shell/55">${escapeHtml(message)}</p>
    </aside>`;

  const renderRecipeLink = (block) => {
    const slug = String(block?.recipe_slug || '').trim();
    if (!slug) return fallbackBlock('Recipe link unavailable.');
    // Recipe slugs are stored as slug/name-slug values; keep URL-safe.
    const safeSlug = slug.toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!safeSlug) return fallbackBlock('Recipe link unavailable.');
    const href = `/recipes/_/${encodeURIComponent(safeSlug)}`; // category unknown; resolve via search/detail? better point to archive search by slug-like name
    // Better: link to search with query as readable name
    const label = slug.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
    return `
      <aside class="my-10 border-y border-ink/15 py-6 dark:border-shell/15">
        <p class="fw-kicker">From the recipe archive</p>
        <p class="mt-3 font-display text-2xl font-medium tracking-[-0.01em] text-ink dark:text-shell">${escapeHtml(label)}</p>
        <p class="mt-2 text-sm leading-7 text-ink/65 dark:text-shell/65">A related recipe from the FOODWAYS archive.</p>
        <a class="fw-link mt-4" href="/explore?search=${encodeURIComponent(slug.replace(/-/g, ' '))}">Find this recipe</a>
      </aside>`;
  };

  const renderList = (items) => {
    const clean = (Array.isArray(items) ? items : []).map((i) => String(i ?? '').trim()).filter(Boolean);
    if (!clean.length) return fallbackBlock('List unavailable.');
    return `
      <ul class="my-8 list-disc space-y-3 pl-6 text-base leading-8 text-ink/80 dark:text-shell/80">
        ${clean.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
      </ul>`;
  };

  const renderBlock = (block) => {
    const type = String(block?.type || '');
    switch (type) {
      case 'paragraph':
        return block.text ? `<p class="my-6 text-[1.05rem] leading-8 text-ink/82 dark:text-shell/82 sm:text-lg sm:leading-9">${escapeHtml(block.text)}</p>` : '';
      case 'heading': {
        const level = Number(block.level) === 3 ? 3 : 2;
        const tag = level === 3 ? 'h3' : 'h2';
        const cls = level === 3
          ? 'mt-10 mb-4 font-display text-2xl font-medium tracking-[-0.01em] text-ink dark:text-shell sm:text-3xl'
          : 'mt-12 mb-4 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell sm:text-4xl';
        return block.text ? `<${tag} class="${cls}">${escapeHtml(block.text)}</${tag}>` : '';
      }
      case 'list':
        return renderList(block.items);
      case 'quote':
      case 'pull_quote':
        return block.text ? `
          <blockquote class="my-10 border-l-2 border-clay/60 pl-5 dark:border-saffron/60">
            <p class="font-display text-2xl leading-snug tracking-[-0.01em] text-ink dark:text-shell sm:text-3xl">${escapeHtml(block.text)}</p>
            ${block.attribution ? `<footer class="mt-4 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">${escapeHtml(block.attribution)}</footer>` : ''}
          </blockquote>` : '';
      case 'image':
        if (!block.media) return fallbackBlock('Image unavailable.');
        return renderImageFigure(block.media, block.caption, block.credit);
      case 'gallery': {
        const images = Array.isArray(block.media) ? block.media : (block.media ? [block.media] : []);
        const clean = images.filter(Boolean);
        if (!clean.length) return fallbackBlock('Gallery unavailable.');
        return `<div class="my-10 grid gap-4 sm:grid-cols-2">${clean.map((m) => renderImageFigure(m, m?.caption, m?.credit, 'my-0')).join('')}</div>`;
      }
      case 'embed':
        return renderEmbed(block);
      case 'recipe_link':
        return renderRecipeLink(block);
      case 'callout':
        return block.text ? `
          <aside class="my-10 border border-ink/15 bg-shell/35 p-6 dark:border-shell/15 dark:bg-white/[0.03]">
            <p class="fw-kicker">Note</p>
            <p class="mt-3 text-base leading-8 text-ink/78 dark:text-shell/78">${escapeHtml(block.text)}</p>
          </aside>` : '';
      case 'footnote':
        return block.text ? `
          <aside class="my-8 border-t border-ink/10 pt-4 dark:border-shell/10">
            <p class="text-sm leading-7 text-ink/60 dark:text-shell/60"><span class="fw-meta mr-2">Note</span>${escapeHtml(block.text)}</p>
          </aside>` : '';
      case 'divider':
        return '<hr class="my-10 border-0 border-t border-ink/15 dark:border-shell/15" />';
      default:
        return fallbackBlock('This content block could not be displayed.');
    }
  };

  const bindFallbackImages = (rootEl) => {
    rootEl.querySelectorAll('img[data-fallback-image="true"]').forEach((img) => {
      const applyFallback = () => {
        if (img.dataset.fallbackApplied === 'true') { img.style.visibility = 'hidden'; return; }
        img.dataset.fallbackApplied = 'true';
        img.src = fallbackImage;
      };
      img.addEventListener('error', applyFallback);
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) applyFallback();
    });
  };

  const renderArticle = (article) => {
    const title = article?.title || 'Untitled article';
    const dek = article?.dek || '';
    const author = Array.isArray(article?.authors) && article.authors.length
      ? article.authors.map((a) => a?.name).filter(Boolean).join(', ')
      : '';
    const date = formatDate(article?.published_at);
    const updated = formatDate(article?.updated_at);
    const rt = Number(article?.reading_time) > 0 ? `${Math.max(1, Math.round(Number(article.reading_time)))} min read` : '';
    const format = formatLabel(article?.format);
    const topics = Array.isArray(article?.topics) ? article.topics.map((t) => t?.name).filter(Boolean) : [];
    const meta = [format, date, rt].filter(Boolean);
    const hero = article?.hero_image?.url ? renderImageFigure(article.hero_image, '', '', 'mt-8') : '';
    const blocks = Array.isArray(article?.body_blocks) ? [...article.body_blocks].sort((a,b) => (Number(a?.order)||0) - (Number(b?.order)||0)) : [];
    const bodyHtml = blocks.length
      ? blocks.map(renderBlock).join('')
      : `<p class="my-8 text-base leading-8 text-ink/68 dark:text-shell/68">This story has no published body content yet.</p>`;

    root.innerHTML = `
      <article class="pb-14">
        <header class="border-b border-ink/15 dark:border-shell/15">
          <div class="fw-container py-10 sm:py-14">
            <div class="mx-auto max-w-4xl">
              <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/45 dark:text-shell/45">
                <a href="/" class="transition-colors hover:text-clay dark:hover:text-saffron">Home</a>
                <span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>
                <a href="/articles" class="transition-colors hover:text-clay dark:hover:text-saffron">Journal</a>
                <span aria-hidden="true" class="text-ink/30 dark:text-shell/30">/</span>
                <span class="max-w-[18rem] truncate text-ink/70 dark:text-shell/70 sm:max-w-[28rem]" aria-current="page">${escapeHtml(title)}</span>
              </nav>
              ${meta.length ? `<p class="mt-6 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">${escapeHtml(meta.join(' · '))}</p>` : ''}
              <h1 class="mt-4 font-display text-[clamp(2.4rem,5.5vw,4.8rem)] font-medium leading-[0.96] tracking-[-0.04em] text-ink dark:text-shell">${escapeHtml(title)}</h1>
              ${dek ? `<p class="mt-5 max-w-3xl text-lg leading-8 text-ink/72 dark:text-shell/72 sm:text-xl">${escapeHtml(dek)}</p>` : ''}
              <div class="mt-6 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">
                ${author ? `<span>By ${escapeHtml(author)}</span>` : ''}
                ${updated && updated !== date ? `<span>Updated ${escapeHtml(updated)}</span>` : ''}
              </div>
              ${topics.length ? `<div class="mt-5 flex flex-wrap gap-2" aria-label="Topics">${topics.map((t) => `<span class="border border-ink/15 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/60 dark:border-shell/15 dark:text-shell/60">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
            </div>
            ${hero ? `<div class="mx-auto mt-2 max-w-5xl">${hero}</div>` : ''}
          </div>
        </header>
        <div class="fw-container">
          <div class="mx-auto max-w-3xl pt-8">
            ${bodyHtml}
            <div class="mt-14 border-t border-ink/15 pt-6 dark:border-shell/15">
              <a href="/articles" class="fw-link">Back to journal</a>
            </div>
          </div>
        </div>
      </article>`;
    bindFallbackImages(root);
  };

  async function load() {
    const slug = getSlug();
    if (!slug) {
      renderError('Article not found', 'The article link is missing or invalid.', false);
      return;
    }
    renderLoading();
    announce('Loading article');
    try {
      const article = await window.cmsApi.getArticleBySlug(slug);
      renderArticle(article);
      announce(`Loaded article: ${article?.title || ''}`);
      document.title = `${article?.title || 'Article'} | FOODWAYS`;
    } catch (err) {
      console.error('Article detail load failed:', err);
      const status = err?.status;
      if (status === 404) {
        renderError('Story not found', 'This story may have been moved, unpublished, or never existed.', false);
      } else {
        renderError('Unable to load story', err?.message || 'Please try again.', true);
      }
      announce('Error loading article');
    }
  }

  load();
});
