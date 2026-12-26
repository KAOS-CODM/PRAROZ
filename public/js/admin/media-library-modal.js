/**
 * FOODWAYS reusable Media Library modal (Phase 6O.2)
 * Approved/legacy media only. Server-side pagination/search/sort.
 */
(function () {
  function esc(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }
  function mediaUrl(m) { return m?.secure_url || m?.url || ""; }
  function label(m) { return m?.alt || m?.original_filename || m?.cloudinary_public_id || "Untitled image"; }
  function fmtDate(v) {
    if (!v) return "—";
    const d = new Date(v); if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }
  function fmtBytes(bytes) {
    const n = Number(bytes || 0);
    if (!n) return "—";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function getFocusable(root) {
    return [...root.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')]
      .filter((el) => !el.disabled && el.offsetParent !== null);
  }

  async function fetchPage({ page, limit, q, sort, source }) {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(limit));
    if (q) params.set("q", q);
    if (sort) params.set("sort", sort);
    if (source) params.set("source", source);
    // default approval_status = approved+legacy (server default)
    const res = await window.adminApi.apiCall(`/admin/media?${params.toString()}`);
    const items = Array.isArray(res?.data) ? res.data : (Array.isArray(res?.items) ? res.items : []);
    const pagination = res?.pagination || {};
    return {
      items,
      total: Number(pagination.total || 0),
      page: Number(pagination.page || page),
      totalPages: Number(pagination.total_pages || 1),
    };
  }

  function lockBodyScroll() {
    const body = document.body;
    const count = Number(body.dataset.fwScrollLockCount || "0");
    if (count === 0) body.dataset.fwScrollLockPrevOverflow = body.style.overflow || "";
    body.dataset.fwScrollLockCount = String(count + 1);
    body.style.overflow = "hidden";
  }
  function unlockBodyScroll() {
    const body = document.body;
    const count = Number(body.dataset.fwScrollLockCount || "0");
    const next = Math.max(0, count - 1);
    if (next === 0) {
      body.style.overflow = body.dataset.fwScrollLockPrevOverflow || "";
      delete body.dataset.fwScrollLockPrevOverflow;
      delete body.dataset.fwScrollLockCount;
    } else {
      body.dataset.fwScrollLockCount = String(next);
    }
  }
  // Defensive cleanup for stale lock (no modal present)
  function syncScrollLock() {
    if (!document.getElementById("fw-media-library-modal") && Number(document.body.dataset.fwScrollLockCount || "0") > 0) {
      document.body.style.overflow = document.body.dataset.fwScrollLockPrevOverflow || "";
      delete document.body.dataset.fwScrollLockPrevOverflow;
      delete document.body.dataset.fwScrollLockCount;
    }
  }

  function openMediaLibraryModal(options = {}) {
    // Prevent duplicate stacked instances
    const existing = document.getElementById("fw-media-library-modal");
    if (existing) {
      existing.remove();
      unlockBodyScroll();
      syncScrollLock();
    }

    const onSelect = typeof options.onSelect === "function" ? options.onSelect : () => {};
    const initialSelectedId = options.selectedId ? String(options.selectedId) : "";
    const title = options.title || "Media Library";

    lockBodyScroll();

    const root = document.createElement("div");
    root.id = "fw-media-library-modal";
    root.innerHTML = `
      <div class="fw-media-modal-root fixed inset-0" role="dialog" aria-modal="true" aria-label="Media library">
        <div class="absolute inset-0 bg-ink/55" data-ml-close="backdrop"></div>
        <div class="fw-media-modal-panel flex min-h-0 flex-col border border-ink/15 bg-paper shadow-2xl dark:border-shell/15 dark:bg-night" data-ml-panel>
          <div class="flex items-start justify-between gap-4 border-b border-ink/10 px-4 py-4 sm:px-6 dark:border-shell/10">
            <div class="min-w-0">
              <p class="fw-kicker">Approved media</p>
              <h2 class="mt-2 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell">${esc(title)}</h2>
              <p class="mt-1 text-sm leading-7 text-ink/55 dark:text-shell/55">Browse, search and select an approved image. Pending and rejected uploads are excluded.</p>
            </div>
            <div class="flex items-center gap-3">
              <p id="ml-total" class="hidden sm:block fw-meta">—</p>
              <button type="button" class="fw-button-ghost px-3 py-2" data-ml-close="button" aria-label="Close media library">Close</button>
            </div>
          </div>

          <div class="border-b border-ink/10 px-4 py-4 sm:px-6 dark:border-shell/10">
            <div class="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_180px_auto] md:items-end">
              <label class="block min-w-0">
                <span class="fw-meta">Search</span>
                <input id="ml-search" type="search" class="fw-input mt-2" placeholder="Search filename, alt, source..." />
              </label>
              <label class="block min-w-0">
                <span class="fw-meta">Sort</span>
                <select id="ml-sort" class="fw-input mt-2">
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                  <option value="name_asc">Name A–Z</option>
                  <option value="name_desc">Name Z–A</option>
                </select>
              </label>
              <label class="block min-w-0">
                <span class="fw-meta">Source</span>
                <select id="ml-source" class="fw-input mt-2">
                  <option value="">All sources</option>
                  <option value="admin_upload">Admin upload</option>
                  <option value="admin_media_page">Media page</option>
                  <option value="admin_editor_upload">Editor upload</option>
                  <option value="external_url">External URL</option>
                  <option value="public_recipe_submission">Public submission</option>
                </select>
              </label>
              <div class="flex gap-2">
                <button type="button" id="ml-clear" class="fw-button-ghost px-3 py-2 text-[10px]">Clear</button>
              </div>
            </div>
            <p id="ml-result-count" class="mt-3 fw-meta">Loading...</p>
          </div>

          <div class="fw-media-modal-content grid min-h-0 flex-1 overflow-y-auto gap-0 lg:grid-cols-[minmax(0,1fr)_340px] lg:overflow-hidden">
            <div class="fw-media-modal-grid min-h-0 px-4 py-4 sm:px-6 lg:overflow-y-auto" id="ml-grid-wrap">
              <div id="ml-grid" class="grid grid-cols-2 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"></div>
              <div id="ml-state" class="mt-4"></div>
              <div id="ml-pagination" class="mt-6 flex flex-wrap items-center justify-between gap-3"></div>
            </div>

            <aside class="fw-media-modal-aside min-h-0 border-t border-ink/10 bg-paper px-4 py-4 dark:border-shell/10 dark:bg-night sm:px-5 lg:overflow-y-auto lg:border-l lg:border-t-0" aria-label="Selected image preview">
              <p class="fw-meta">Selected image</p>
              <div id="ml-preview" class="mt-3">
                <div class="aspect-[4/3] overflow-hidden border border-ink/10 bg-ink/5 dark:border-shell/10 dark:bg-shell/5 flex items-center justify-center">
                  <p class="px-4 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-ink/35 dark:text-shell/35">No image selected</p>
                </div>
              </div>
              <div class="mt-5 flex flex-wrap gap-2">
                <button type="button" id="ml-use" class="fw-button" disabled>Use this image</button>
                <button type="button" id="ml-cancel" class="fw-button-ghost">Cancel</button>
              </div>
            </aside>
          </div>
        </div>
      </div>`;
    document.body.appendChild(root);

    const state = { page: 1, limit: 24, q: "", sort: "newest", source: "", total: 0, totalPages: 1, items: [], selected: null, loading: false, error: "" };
    // pre-select id (resolved after load)
    state.pendingSelectId = initialSelectedId;

    const el = (id) => root.querySelector(id);
    const grid = el('#ml-grid');
    const stateEl = el('#ml-state');
    const paginationEl = el('#ml-pagination');
    const totalEl = el('#ml-total');
    const resultCountEl = el('#ml-result-count');
    const previewEl = el('#ml-preview');
    const useBtn = el('#ml-use');

    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      root.remove();
      document.removeEventListener('keydown', onKeyDown);
      unlockBodyScroll();
      syncScrollLock();
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key === 'Tab') {
        const focusables = getFocusable(root);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }

    root.addEventListener('click', (e) => {
      const closeEl = e.target.closest('[data-ml-close]');
      if (closeEl) { close(); }
    });
    el('#ml-cancel').addEventListener('click', close);
    document.addEventListener('keydown', onKeyDown);

    function renderPreview() {
      const m = state.selected;
      if (!m) {
        previewEl.innerHTML = `
          <div class="aspect-[4/3] overflow-hidden border border-ink/10 bg-ink/5 dark:border-shell/10 dark:bg-shell/5 flex items-center justify-center">
            <p class="px-4 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-ink/35 dark:text-shell/35">No image selected</p>
          </div>`;
        useBtn.disabled = true;
        return;
      }
      const url = mediaUrl(m);
      const dims = (m.width && m.height) ? `${m.width} × ${m.height}` : '—';
      previewEl.innerHTML = `
        <div class="aspect-[4/3] overflow-hidden border border-ink/10 bg-ink/5 dark:border-shell/10 dark:bg-shell/5 flex items-center justify-center">
          ${url ? `<img src="${esc(url)}" alt="${esc(m.alt || '')}" class="max-h-full max-w-full object-contain" />` : `<p class="fw-meta">No preview</p>`}
        </div>
        <dl class="mt-4 space-y-2 text-sm">
          <div><dt class="fw-meta">Filename / alt</dt><dd class="mt-1 text-ink/75 dark:text-shell/75 [overflow-wrap:anywhere]">${esc(m.original_filename || m.alt || '—')}</dd></div>
          <div><dt class="fw-meta">Alt text</dt><dd class="mt-1 text-ink/75 dark:text-shell/75 [overflow-wrap:anywhere]">${esc(m.alt || '—')}</dd></div>
          <div><dt class="fw-meta">Dimensions</dt><dd class="mt-1 text-ink/75 dark:text-shell/75">${esc(dims)}</dd></div>
          <div><dt class="fw-meta">Source</dt><dd class="mt-1 text-ink/75 dark:text-shell/75 [overflow-wrap:anywhere]">${esc((m.source || '—').replace(/_/g, ' '))}</dd></div>
          <div><dt class="fw-meta">Uploaded</dt><dd class="mt-1 text-ink/75 dark:text-shell/75">${esc(fmtDate(m.created_at))}</dd></div>
          <div><dt class="fw-meta">Size</dt><dd class="mt-1 text-ink/75 dark:text-shell/75">${esc(fmtBytes(m.bytes))}</dd></div>
        </dl>`;
      useBtn.disabled = false;
    }
    function renderGrid() {
      if (state.loading) {
        grid.innerHTML = '';
        stateEl.innerHTML = `<div class="border border-ink/10 p-8 text-center dark:border-shell/10"><p class="fw-meta">Loading media…</p></div>`;
        return;
      }
      if (state.error) {
        grid.innerHTML = '';
        stateEl.innerHTML = `
          <div class="border border-clay/20 bg-clay/5 p-6 dark:border-saffron/20 dark:bg-saffron/5">
            <p class="fw-kicker">Could not load media</p>
            <p class="mt-2 text-sm leading-7 text-ink/65 dark:text-shell/65 [overflow-wrap:anywhere]">${esc(state.error)}</p>
            <button type="button" id="ml-retry" class="fw-button-ghost mt-4">Retry</button>
          </div>`;
        el('#ml-retry')?.addEventListener('click', () => load());
        return;
      }
      if (!state.items.length) {
        grid.innerHTML = '';
        stateEl.innerHTML = `
          <div class="border border-ink/10 p-8 dark:border-shell/10">
            <p class="fw-kicker">No results</p>
            <p class="mt-3 font-display text-2xl text-ink dark:text-shell">No approved media found.</p>
            <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">Try a different search, clear filters, or approve newly uploaded images in the Media page.</p>
          </div>`;
        return;
      }
      stateEl.innerHTML = '';
      grid.innerHTML = state.items.map((m) => {
        const url = mediaUrl(m);
        const selected = state.selected && String(state.selected.id) === String(m.id);
        const name = label(m);
        return `
          <button type="button" class="group min-w-0 text-left focus:outline-none" data-ml-select="${esc(m.id)}" aria-pressed="${selected ? 'true' : 'false'}" aria-label="Select ${esc(name)}">
            <div class="aspect-[4/3] overflow-hidden border ${selected ? 'border-clay ring-2 ring-clay/30 dark:border-saffron dark:ring-saffron/30' : 'border-ink/10 dark:border-shell/10 group-hover:border-ink/30 dark:group-hover:border-shell/30'} bg-ink/5 dark:bg-shell/5 flex items-center justify-center">
              ${url ? `<img src="${esc(url)}" alt="${esc(m.alt || '')}" loading="lazy" class="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-[1.01]" />` : `<span class="fw-meta">No preview</span>`}
            </div>
            <p class="mt-2 truncate font-mono text-[10px] uppercase tracking-[0.08em] text-ink/55 dark:text-shell/55" title="${esc(name)}">${esc(name)}</p>
          </button>`;
      }).join('');

      grid.querySelectorAll('[data-ml-select]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-ml-select');
          const item = state.items.find((m) => String(m.id) === String(id));
          if (!item) return;
          state.selected = item;
          renderGrid();
          renderPreview();
        });
      });
    }

    function renderPagination() {
      const p = state.page;
      const totalPages = state.totalPages;
      totalEl.textContent = `${state.total} ${state.total === 1 ? 'item' : 'items'}`;
      resultCountEl.textContent = state.loading ? 'Loading...' : `${state.total} ${state.total === 1 ? 'result' : 'results'}${state.q || state.source ? ' (filtered)' : ''}`;
      if (totalPages <= 1) { paginationEl.innerHTML = ''; return; }
      paginationEl.innerHTML = `
        <p class="fw-meta">Page ${p} / ${totalPages}</p>
        <div class="flex items-center gap-2">
          <button type="button" class="fw-button-ghost px-3 py-2 text-[10px]" data-ml-page="prev" ${p <= 1 ? 'disabled' : ''}>Previous</button>
          <button type="button" class="fw-button-ghost px-3 py-2 text-[10px]" data-ml-page="next" ${p >= totalPages ? 'disabled' : ''}>Next</button>
        </div>`;
      paginationEl.querySelector('[data-ml-page="prev"]')?.addEventListener('click', () => { if (state.page > 1) { state.page -= 1; load(); } });
      paginationEl.querySelector('[data-ml-page="next"]')?.addEventListener('click', () => { if (state.page < state.totalPages) { state.page += 1; load(); } });
    }

    async function load() {
      state.loading = true;
      state.error = "";
      renderGrid();
      renderPagination();
      try {
        const res = await fetchPage({ page: state.page, limit: state.limit, q: state.q, sort: state.sort, source: state.source });
        state.items = res.items;
        state.total = res.total;
        state.page = res.page;
        state.totalPages = Math.max(1, res.totalPages || 1);
        // resolve pending selection
        if (state.pendingSelectId && !state.selected) {
          const found = state.items.find((m) => String(m.id) === String(state.pendingSelectId));
          if (found) state.selected = found;
          state.pendingSelectId = "";
        }
        state.loading = false;
        renderGrid();
        renderPagination();
        renderPreview();
      } catch (err) {
        state.loading = false;
        state.error = err?.message || 'Unable to load media.';
        state.items = [];
        state.total = 0;
        state.totalPages = 1;
        renderGrid();
        renderPagination();
        renderPreview();
      }
    }

    // Controls
    let searchTimer = null;
    el('#ml-search').addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      const val = e.target.value;
      searchTimer = setTimeout(() => { state.q = val.trim(); state.page = 1; load(); }, 250);
    });
    el('#ml-sort').addEventListener('change', (e) => { state.sort = e.target.value; state.page = 1; load(); });
    el('#ml-source').addEventListener('change', (e) => { state.source = e.target.value; state.page = 1; load(); });
    el('#ml-clear').addEventListener('click', () => {
      state.q = ""; state.sort = "newest"; state.source = ""; state.page = 1;
      el('#ml-search').value = ""; el('#ml-sort').value = "newest"; el('#ml-source').value = "";
      load();
    });
    useBtn.addEventListener('click', () => {
      if (!state.selected) return;
      onSelect(state.selected);
      close();
    });

    // initial focus
    setTimeout(() => { el('#ml-search')?.focus(); }, 0);
    renderPreview();
    load();
  }

  // Defensive: clear stale lock if modal is not present (e.g. interrupted close)
  syncScrollLock();

  window.FWMediaLibraryModal = { open: openMediaLibraryModal, _syncScrollLock: syncScrollLock };
})();
