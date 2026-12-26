/**
 * Shared FOODWAYS admin image-source picker (Phase 6O.1)
 * Supports: Upload New (central pending registration), External Image URL, Approved Media Library.
 * Works with existing vanilla admin architecture. No dependencies.
 */
(function () {
  function escapeHtml(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  function normalizeUrl(url) {
    const v = String(url || "").trim();
    if (!v) return "";
    if (/^https?:\/\//i.test(v)) return v;
    return "";
  }

  function getMediaUrl(media) {
    if (!media) return "";
    return media.secure_url || media.url || "";
  }

  async function uploadMediaFile(file, onProgress) {
    const formData = new FormData();
    formData.append("image", file);
    formData.append("source", "admin_editor_upload");
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${window.API_BASE_URL}/admin/media/upload`);
      const token = localStorage.getItem("adminToken");
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.upload.addEventListener("progress", (e) => {
        if (e.lengthComputable && typeof onProgress === "function") onProgress(Math.round((e.loaded / e.total) * 100));
      });
      xhr.addEventListener("load", () => {
        let data = null;
        try { data = JSON.parse(xhr.responseText); } catch (_) {}
        if (xhr.status === 401) {
          localStorage.removeItem("adminToken");
          if (window.location.pathname.startsWith("/admin") && window.location.pathname !== "/admin/login") window.location.replace("/admin/login");
          reject(new Error("Session expired. Please sign in again."));
          return;
        }
        if (xhr.status >= 200 && xhr.status < 300) return resolve(data);
        const message = (data && data.error && data.error.message) || data?.error || data?.message || `Upload failed (${xhr.status})`;
        reject(new Error(message));
      });
      xhr.addEventListener("error", () => reject(new Error("Network error during upload.")));
      xhr.send(formData);
    });
  }

  async function fetchApprovedMedia(limit = 100) {
    const res = await window.adminApi.apiCall(`/admin/media?limit=${encodeURIComponent(limit)}`);
    return Array.isArray(res?.data) ? res.data : (Array.isArray(res?.items) ? res.items : []);
  }

  async function registerExternalUrl(url) {
    // Create/reference a media record for an external URL without Cloudinary upload.
    // Uses existing POST /admin/media endpoint. Not a Cloudinary asset upload.
    const clean = normalizeUrl(url);
    if (!clean) throw new Error("Enter a valid http(s) image URL.");
    // deterministic-ish id to avoid duplicates for same URL
    const id = "external_url_" + btoa(unescape(encodeURIComponent(clean))).replace(/[^a-zA-Z0-9]/g, "").slice(0, 60);
    const res = await window.adminApi.apiCall("/admin/media", "POST", {
      cloudinary_public_id: id,
      secure_url: clean,
      url: clean,
      resource_type: "image",
      source: "external_url",
      approval_status: "approved",
      alt: "",
    });
    return res?.data || null;
  }

  function createImageSourcePicker(opts) {
    const config = {
      container: opts.container, // DOM element
      label: opts.label || "Image",
      valueMode: opts.valueMode || "url", // "url" | "media_id"
      initialUrl: opts.initialUrl || "",
      initialMediaId: opts.initialMediaId || "",
      helpText: opts.helpText || "",
      onChange: typeof opts.onChange === "function" ? opts.onChange : () => {},
    };

    const state = {
      mode: "library", // upload | url | library
      url: config.initialUrl || "",
      mediaId: config.initialMediaId || "",
      previewUrl: config.initialUrl || "",
      busy: false,
      error: "",
      mediaItems: null,
      mediaSearch: "",
    };

    // infer initial mode
    if (state.url && !state.mediaId) state.mode = "url";
    else state.mode = "library";

    const root = config.container;
    root.classList.add("min-w-0");

    function emit() {
      config.onChange({ url: state.url, mediaId: state.mediaId, previewUrl: state.previewUrl, mode: state.mode });
    }

    function setError(msg) { state.error = msg || ""; render(); }
    function setBusy(v) { state.busy = !!v; render(); }

    function currentPreview() {
      return state.previewUrl || state.url || "";
    }

    function render() {
      const preview = currentPreview();
      root.innerHTML = `
        <div class="min-w-0 border border-ink/10 bg-paper p-3 dark:border-shell/10 dark:bg-night/20">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="fw-meta">${escapeHtml(config.label)}</p>
              ${config.helpText ? `<p class="mt-1 text-xs leading-6 text-ink/50 dark:text-shell/50">${escapeHtml(config.helpText)}</p>` : ""}
            </div>
            ${preview ? `<button type="button" data-isp-action="clear" class="fw-button-ghost px-2 py-1 text-[10px]">Remove</button>` : ""}
          </div>

          <div class="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Image source">
            ${tabBtn("upload", "Upload new")}
            ${tabBtn("url", "External URL")}
            ${tabBtn("library", "Approved media")}
          </div>

          <div class="mt-4 grid gap-4 lg:grid-cols-[180px_minmax(0,1fr)]">
            <div class="min-w-0">
              <div class="aspect-[4/3] overflow-hidden border border-ink/10 bg-ink/5 dark:border-shell/10 dark:bg-shell/5">
                ${preview
                  ? `<img src="${escapeHtml(preview)}" alt="Selected image preview" class="h-full w-full object-cover" data-isp-preview="1" />`
                  : `<div class="flex h-full items-center justify-center px-3 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-ink/35 dark:text-shell/35">No image selected</div>`}
              </div>
              ${state.mediaId ? `<p class="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/40 dark:text-shell/40 [overflow-wrap:anywhere]">Media ID: ${escapeHtml(state.mediaId)}</p>` : ""}
            </div>
            <div class="min-w-0">${renderMode()}</div>
          </div>

          ${state.error ? `<p class="mt-3 text-sm text-clay" role="alert">${escapeHtml(state.error)}</p>` : ""}
        </div>`;

      bind();
      bindPreviewFallback();
    }

    function tabBtn(mode, label) {
      const active = state.mode === mode;
      const cls = active
        ? "border border-ink bg-ink px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-paper dark:border-shell dark:bg-shell dark:text-night"
        : "border border-ink/15 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/60 hover:border-clay hover:text-clay dark:border-shell/15 dark:text-shell/60";
      return `<button type="button" class="${cls}" data-isp-mode="${mode}">${label}</button>`;
    }

    function renderMode() {
      if (state.mode === "upload") {
        return `
          <label class="fw-meta block" for="">Upload a new image</label>
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="fw-input mt-2" data-isp-file />
          <p class="mt-2 text-xs leading-6 text-ink/50 dark:text-shell/50">Uploads through the server and registers centrally as <strong>pending approval</strong>. The image is usable immediately.</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <button type="button" class="fw-button px-3 py-2 text-[10px]" data-isp-action="upload" ${state.busy ? "disabled" : ""}>${state.busy ? "Uploading..." : "Upload image"}</button>
          </div>
          <div data-isp-progress-wrap class="mt-3 hidden">
            <div class="h-2 w-full bg-ink/10 dark:bg-shell/10"><div data-isp-progress class="h-2 bg-clay dark:bg-saffron" style="width:0%"></div></div>
            <p data-isp-progress-text class="mt-2 text-xs text-ink/55 dark:text-shell/55">0%</p>
          </div>`;
      }
      if (state.mode === "url") {
        return `
          <label class="fw-meta block">External image URL</label>
          <input type="url" class="fw-input mt-2" placeholder="https://..." value="${escapeHtml(state.mode === 'url' ? (state.url || '') : '')}" data-isp-url />
          <p class="mt-2 text-xs leading-6 text-ink/50 dark:text-shell/50">Uses an external URL. External URLs are not uploaded to Cloudinary.</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <button type="button" class="fw-button px-3 py-2 text-[10px]" data-isp-action="apply-url" ${state.busy ? "disabled" : ""}>${state.busy ? "Applying..." : "Use URL"}</button>
          </div>`;
      }
      // library - use modal for discovery (Phase 6O.2)
      const selectedLabel = state.mediaId ? (state.url ? 'Image selected from approved media' : `Selected media ID: ${state.mediaId}`) : 'No image selected';
      return `
        <label class="fw-meta block">Approved media library</label>
        <p class="mt-2 text-sm leading-7 text-ink/60 dark:text-shell/60">Browse the approved library in a dedicated media modal. Pending and rejected uploads are excluded.</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <button type="button" class="fw-button px-3 py-2 text-[10px]" data-isp-action="open-media-library">${state.mediaId ? 'Change image' : 'Browse media library'}</button>
          ${state.mediaId ? '<button type="button" class="fw-button-ghost px-3 py-2 text-[10px]" data-isp-action="clear">Remove selection</button>' : ''}
        </div>
        <p class="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45 [overflow-wrap:anywhere]">${escapeHtml(selectedLabel)}</p>`;
    }

    function bindPreviewFallback() {
      const img = root.querySelector('[data-isp-preview="1"]');
      if (!img) return;
      img.addEventListener('error', () => {
        img.style.display = 'none';
      });
    }

    function bind() {
      root.querySelectorAll('[data-isp-mode]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          state.mode = btn.getAttribute('data-isp-mode');
          state.error = '';
          render();
          if (state.mode === 'library' && !state.mediaItems) await loadMedia();
        });
      });
      const clear = root.querySelector('[data-isp-action="clear"]');
      if (clear) clear.addEventListener('click', () => {
        state.url = ''; state.mediaId = ''; state.previewUrl = ''; state.error = ''; render(); emit();
      });
      const openLibrary = root.querySelector('[data-isp-action="open-media-library"]');
      if (openLibrary) openLibrary.addEventListener('click', () => {
        if (!window.FWMediaLibraryModal || typeof window.FWMediaLibraryModal.open !== 'function') {
          setError('Media library modal is unavailable.');
          return;
        }
        window.FWMediaLibraryModal.open({
          selectedId: state.mediaId,
          title: 'Media Library',
          onSelect: (media) => {
            state.mediaId = media.id || '';
            state.url = getMediaUrl(media) || '';
            state.previewUrl = state.url;
            state.error = '';
            render();
            emit();
          }
        });
      });
      const uploadBtn = root.querySelector('[data-isp-action="upload"]');
      if (uploadBtn) uploadBtn.addEventListener('click', handleUpload);
      const applyUrl = root.querySelector('[data-isp-action="apply-url"]');
      if (applyUrl) applyUrl.addEventListener('click', handleApplyUrl);
      const urlInput = root.querySelector('[data-isp-url]');
      if (urlInput) urlInput.addEventListener('input', (e) => { state.url = e.target.value; });
      const search = root.querySelector('[data-isp-media-search]');
      if (search) search.addEventListener('input', (e) => { state.mediaSearch = e.target.value; render(); const s = root.querySelector('[data-isp-media-search]'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } });
      const refresh = root.querySelector('[data-isp-action="refresh-media"]');
      if (refresh) refresh.addEventListener('click', async () => { state.mediaItems = null; render(); await loadMedia(); });
      root.querySelectorAll('[data-isp-select-media]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-isp-select-media');
          const media = (state.mediaItems || []).find((m) => String(m.id) === String(id));
          if (!media) return;
          state.mediaId = media.id;
          state.url = getMediaUrl(media);
          state.previewUrl = getMediaUrl(media);
          state.error = '';
          render();
          emit();
        });
      });
    }

    async function loadMedia() {
      try {
        state.mediaItems = await fetchApprovedMedia(100);
        // if we have a selected ID but no preview, try to resolve
        if (state.mediaId && !state.previewUrl) {
          const found = state.mediaItems.find(m => String(m.id) === String(state.mediaId));
          if (found) { state.previewUrl = getMediaUrl(found); if (!state.url) state.url = getMediaUrl(found); }
        }
        render();
      } catch (err) {
        state.error = err.message || 'Unable to load approved media.';
        state.mediaItems = [];
        render();
      }
    }

    async function handleUpload() {
      const input = root.querySelector('[data-isp-file]');
      const file = input?.files?.[0];
      if (!file) return setError('Select an image file to upload.');
      const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
      if (!allowed.includes(file.type)) return setError('Unsupported file type. Use PNG, JPEG, WEBP, or GIF.');
      if (file.size > 10 * 1024 * 1024) return setError('File is too large. Maximum size is 10 MB.');
      state.error = '';
      state.busy = true;
      render();
      try {
        const progressWrap = root.querySelector('[data-isp-progress-wrap]');
        const progressBar = root.querySelector('[data-isp-progress]');
        const progressText = root.querySelector('[data-isp-progress-text]');
        if (progressWrap) progressWrap.classList.remove('hidden');
        const result = await uploadMediaFile(file, (p) => {
          if (progressBar) progressBar.style.width = p + '%';
          if (progressText) progressText.textContent = p + '%';
        });
        const media = result?.data;
        if (!media) throw new Error('Upload completed but no media record was returned.');
        state.mediaId = media.id || '';
        state.url = getMediaUrl(media) || '';
        state.previewUrl = state.url;
        state.busy = false;
        state.error = '';
        // keep media cache coherent
        if (Array.isArray(state.mediaItems)) {
          // uploaded item is pending so not added to approved picker cache
        }
        render();
        emit();
      } catch (err) {
        state.busy = false;
        state.error = err.message || 'Upload failed.';
        render();
      }
    }

    async function handleApplyUrl() {
      const input = root.querySelector('[data-isp-url]');
      const raw = String(input?.value || state.url || '').trim();
      const clean = normalizeUrl(raw);
      if (!clean) return setError('Enter a valid http(s) image URL.');
      state.error = '';

      if (config.valueMode === 'media_id') {
        // ID-based field: create/reference a media record (not a Cloudinary upload).
        state.busy = true; render();
        try {
          const media = await registerExternalUrl(clean);
          if (!media || !media.id) throw new Error('The external URL could not be registered as a media reference.');
          state.mediaId = media.id;
          state.url = getMediaUrl(media) || clean;
          state.previewUrl = state.url;
          state.busy = false;
          render();
          emit();
        } catch (err) {
          state.busy = false;
          state.error = err.message || 'Unable to use external URL.';
          render();
        }
        return;
      }

      // URL-based field
      state.url = clean;
      state.previewUrl = clean;
      state.mediaId = '';
      render();
      emit();
    }

    // initial render
    render();
    // Resolve preview for existing media ID when we don't have URL (best effort)
    if (state.mediaId && !state.previewUrl) {
      fetchApprovedMedia(100).then((items) => {
        const found = items.find((m) => String(m.id) === String(state.mediaId));
        if (found) { state.previewUrl = getMediaUrl(found); if (!state.url) state.url = getMediaUrl(found); render(); }
      }).catch(() => {});
    }

    return {
      getValue() { return { url: state.url, mediaId: state.mediaId, previewUrl: state.previewUrl }; },
      setValue({ url = '', mediaId = '', previewUrl = '' } = {}) {
        state.url = url || '';
        state.mediaId = mediaId || '';
        state.previewUrl = previewUrl || url || '';
        state.error = '';
        render();
        if (state.mediaId && !state.previewUrl) loadMedia();
      },
      refreshMedia() { state.mediaItems = null; return loadMedia(); },
    };
  }

  window.FWImageSourcePicker = { create: createImageSourcePicker };
})();
