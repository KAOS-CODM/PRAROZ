document.addEventListener('DOMContentLoaded', () => {
  if (!window.cmsApi) return;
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
  const announce = (id, msg) => { const el = document.getElementById(id); if (el) el.textContent = msg; };
  const bindFallbackImages = (root) => {
    root.querySelectorAll('img[data-fallback-image="true"]').forEach((img) => {
      const applyFallback = () => { if (img.dataset.fallbackApplied === 'true') { img.style.visibility = 'hidden'; return; } img.dataset.fallbackApplied = 'true'; img.src = fallbackImage; };
      img.addEventListener('error', applyFallback);
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) applyFallback();
    });
  };

  const loading = () => `<div class="border-t border-ink/15 py-6 font-mono text-[10px] uppercase tracking-[0.16em] text-ink/45 dark:border-shell/15 dark:text-shell/45">Loading...</div>`;
  const errorBox = (title, msg, retryId) => `<div class="border-t border-ink/15 py-6 dark:border-shell/15"><p class="font-display text-2xl text-ink dark:text-shell">${escapeHtml(title)}</p><p class="mt-2 text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(msg || 'Please try again.')}</p><button type="button" id="${retryId}" class="fw-button mt-5">Try again</button></div>`;
  const emptyBox = (title, msg) => `<div class="border-t border-ink/15 py-6 dark:border-shell/15"><p class="font-display text-2xl text-ink dark:text-shell">${escapeHtml(title)}</p><p class="mt-2 text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(msg)}</p></div>`;

  const topicCard = (t) => {
    const href = `/topics/${encodeURIComponent(String(t?.slug || ''))}`;
    const name = t?.name || 'Untitled topic';
    const desc = t?.description || '';
    const img = safeUrl(t?.cover_image?.url, { allowRelative: true }) || fallbackImage;
    const alt = t?.cover_image?.alt || name;
    const count = Number(t?.article_count) || 0;
    return `<article class="group border-t border-ink/15 pt-5 dark:border-shell/15"><a href="${href}" class="block overflow-hidden bg-shell dark:bg-white/5" style="aspect-ratio:4/3;"><img src="${escapeHtml(img)}" alt="${escapeHtml(alt)}" class="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]" loading="lazy" data-fallback-image="true"></a><div class="mt-4"><p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">${count} ${count===1?'story':'stories'}</p><h3 class="mt-3 font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink dark:text-shell"><a href="${href}" class="transition-colors hover:text-clay dark:hover:text-saffron">${escapeHtml(name)}</a></h3>${desc ? `<p class="mt-3 text-sm leading-7 text-ink/68 dark:text-shell/68 line-clamp-2">${escapeHtml(desc)}</p>` : ''}</div></article>`;
  };

  const contributorCard = (c) => {
    const href = `/contributors/${encodeURIComponent(String(c?.slug || ''))}`;
    const name = c?.name || 'Unnamed contributor';
    const bio = c?.bio || '';
    const img = safeUrl(c?.portrait?.url, { allowRelative: true }) || fallbackImage;
    const alt = c?.portrait?.alt || name;
    const count = Number(c?.article_count) || 0;
    const location = c?.location || '';
    return `<article class="group border-t border-ink/15 pt-5 dark:border-shell/15"><a href="${href}" class="block overflow-hidden bg-shell dark:bg-white/5" style="aspect-ratio:4/5;"><img src="${escapeHtml(img)}" alt="${escapeHtml(alt)}" class="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]" loading="lazy" data-fallback-image="true"></a><div class="mt-4">${location ? `<p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/45 dark:text-shell/45">${escapeHtml(location)}</p>` : ''}<h3 class="mt-2 font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink dark:text-shell"><a href="${href}" class="transition-colors hover:text-clay dark:hover:text-saffron">${escapeHtml(name)}</a></h3>${bio ? `<p class="mt-3 text-sm leading-7 text-ink/68 dark:text-shell/68 line-clamp-2">${escapeHtml(bio)}</p>` : ''}<p class="mt-3 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 dark:text-shell/55">${count} ${count===1?'story':'stories'}</p></div></article>`;
  };

  const collectionCard = (c) => {
    const href = `/collections/${encodeURIComponent(String(c?.slug || ''))}`;
    const name = c?.name || 'Untitled collection';
    const desc = c?.description || '';
    const img = safeUrl(c?.cover_image?.url, { allowRelative: true }) || fallbackImage;
    const alt = c?.cover_image?.alt || name;
    const published = formatDate(c?.published_at);
    return `<article class="group border-t border-ink/15 pt-5 dark:border-shell/15"><a href="${href}" class="block overflow-hidden bg-shell dark:bg-white/5" style="aspect-ratio:4/3;"><img src="${escapeHtml(img)}" alt="${escapeHtml(alt)}" class="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]" loading="lazy" data-fallback-image="true"></a><div class="mt-4">${published ? `<p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">Published ${escapeHtml(published)}</p>` : '<p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">Collection</p>'}<h3 class="mt-3 font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink dark:text-shell"><a href="${href}" class="transition-colors hover:text-clay dark:hover:text-saffron">${escapeHtml(name)}</a></h3>${desc ? `<p class="mt-3 text-sm leading-7 text-ink/68 dark:text-shell/68 line-clamp-2">${escapeHtml(desc)}</p>` : ''}</div></article>`;
  };

  async function loadSection({containerId, statusId, retryId, fetcher, renderItem, emptyTitle, emptyMsg, errorTitle}) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = loading();
    announce(statusId, 'Loading');
    try {
      const result = await fetcher();
      const items = Array.isArray(result?.data) ? result.data : [];
      if (!items.length) { el.innerHTML = emptyBox(emptyTitle, emptyMsg); announce(statusId, emptyTitle); return; }
      el.innerHTML = `<div class="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3">${items.map(renderItem).join('')}</div>`;
      bindFallbackImages(el);
      announce(statusId, `${items.length} items loaded`);
    } catch (err) {
      console.error(`${containerId} load failed:`, err);
      el.innerHTML = errorBox(errorTitle, err?.message, retryId);
      document.getElementById(retryId)?.addEventListener('click', () => loadSection({containerId, statusId, retryId, fetcher, renderItem, emptyTitle, emptyMsg, errorTitle}));
      announce(statusId, 'Error loading section');
    }
  }

  loadSection({ containerId:'discover-topics', statusId:'discover-topics-status', retryId:'discover-topics-retry', fetcher: () => window.cmsApi.listTopics({page:1, limit:6}), renderItem: topicCard, emptyTitle:'No topics yet.', emptyMsg:'Topics will appear here as the journal grows.', errorTitle:'Topics could not be loaded.' });
  loadSection({ containerId:'discover-contributors', statusId:'discover-contributors-status', retryId:'discover-contributors-retry', fetcher: () => window.cmsApi.listContributors({page:1, limit:6}), renderItem: contributorCard, emptyTitle:'No contributors yet.', emptyMsg:'Contributor profiles will appear here as stories are published.', errorTitle:'Contributors could not be loaded.' });
  loadSection({ containerId:'discover-collections', statusId:'discover-collections-status', retryId:'discover-collections-retry', fetcher: () => window.cmsApi.listCollections({page:1, limit:6}), renderItem: collectionCard, emptyTitle:'No collections yet.', emptyMsg:'Curated collections will appear here as they are published.', errorTitle:'Collections could not be loaded.' });
});
