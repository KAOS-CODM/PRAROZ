(function () {
  const state = {
    items: [],
    page: 1,
    limit: 30,
    total: 0,
    totalPages: 1,
    loading: false,
    search: "",
    tab: "pending", // pending | approved
  };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  const qs = (id) => document.getElementById(id);

  function formatDate(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (!n) return "—";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function getListContainer() {
    return document.querySelector('section[aria-label="Media gallery"] .grid');
  }

  function getFilteredItems() {
    const q = state.search.trim().toLowerCase();
    if (!q) return state.items;
    return state.items.filter((m) => {
      const hay = [m.alt, m.caption, m.credit, m.cloudinary_public_id, m.format, m.folder, m.source, m.original_filename, m.approval_status, ...(m.tags || [])]
        .filter(Boolean).join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  function statusBadge(status) {
    const s = String(status || "approved").toLowerCase();
    if (s === "pending") return '<span class="inline-flex items-center border border-saffron/30 bg-saffron/10 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-clay dark:text-saffron">Awaiting approval</span>';
    if (s === "rejected") return '<span class="inline-flex items-center border border-clay/30 bg-clay/5 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-clay">Rejected</span>';
    return '<span class="inline-flex items-center border border-olive/30 bg-olive/10 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-olive dark:text-green-300">Approved</span>';
  }

  function sourceLabel(source) {
    const s = String(source || "").trim();
    if (!s) return "—";
    return s.replace(/_/g, " ");
  }

  function renderTabs() {
    document.querySelectorAll("[data-media-tab]").forEach((btn) => {
      const active = btn.getAttribute("data-media-tab") === state.tab;
      btn.style.borderBottom = active ? "1px solid currentColor" : "1px solid transparent";
      btn.style.opacity = active ? "1" : "0.65";
    });
    const note = qs("media-tab-note");
    if (note) {
      note.textContent = state.tab === "pending"
        ? "Newly uploaded images awaiting library approval. They remain usable by their originating content."
        : "Approved media available for normal CMS reuse.";
    }
  }

  function render() {
    renderTabs();
    const container = getListContainer();
    if (!container) return;

    const items = getFilteredItems();
    if (!items.length) {
      container.innerHTML = `
        <div class="col-span-full border-b border-ink/15 py-10 dark:border-shell/15">
          <p class="fw-kicker">${state.search ? "No matches" : (state.tab === "pending" ? "Newly uploaded" : "Approved media")}</p>
          <p class="mt-3 font-display text-2xl">${state.search ? "No media matches this search." : (state.tab === "pending" ? "No images awaiting approval." : "No approved media yet.")}</p>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">${state.search ? "Try a different search term." : (state.tab === "pending" ? "New uploads from public submissions, admin editors, and the media page will appear here." : "Approved images will appear here for reuse across the CMS.")}</p>
        </div>`;
      renderPagination();
      return;
    }

    container.innerHTML = items.map((m) => {
      const url = m.secure_url || m.url || "";
      const title = m.alt || m.original_filename || m.cloudinary_public_id || "Untitled media";
      const dims = m.width && m.height ? `${m.width} × ${m.height}` : "—";
      const mime = m.format ? `image/${escapeHtml(m.format)}` : (m.resource_type || "image");
      const isPending = String(m.approval_status || "approved").toLowerCase() === "pending";
      return `
        <article class="min-w-0 border border-ink/10 bg-paper dark:border-shell/10 dark:bg-night/40">
          <button type="button" class="block w-full text-left" data-open-media="${escapeHtml(m.id)}" aria-label="Open media details">
            <div class="aspect-[4/3] overflow-hidden bg-ink/5 dark:bg-shell/5">
              ${url ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(m.alt || "")}" class="h-full w-full object-cover" loading="lazy" />` : `<div class="flex h-full items-center justify-center fw-meta">No preview</div>`}
            </div>
          </button>
          <div class="min-w-0 p-4">
            <div class="flex items-start justify-between gap-3">
              <p class="min-w-0 truncate font-display text-xl font-medium tracking-[-0.01em]">${escapeHtml(title)}</p>
              ${statusBadge(m.approval_status)}
            </div>
            <p class="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${escapeHtml(mime)} · ${escapeHtml(dims)}</p>
            <p class="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${escapeHtml(formatBytes(m.bytes))} · ${escapeHtml(formatDate(m.created_at))}</p>
            <p class="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">Source: ${escapeHtml(sourceLabel(m.source))}</p>
            <div class="mt-4 flex flex-wrap gap-2">
              <button type="button" class="fw-button-ghost" data-open-media="${escapeHtml(m.id)}">Details</button>
              ${isPending ? `<button type="button" class="fw-button px-3 py-2 text-[10px]" data-approve-media="${escapeHtml(m.id)}">Approve</button>` : ""}
              ${isPending ? `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px] text-clay" data-reject-media="${escapeHtml(m.id)}">Reject</button>` : ""}
            </div>
          </div>
        </article>`;
    }).join("");

    container.querySelectorAll("[data-open-media]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = state.items.find((m) => m.id === btn.getAttribute("data-open-media"));
        if (item) openDetails(item);
      });
    });
    container.querySelectorAll("[data-approve-media]").forEach((btn) => {
      btn.addEventListener("click", () => approveMedia(btn.getAttribute("data-approve-media")));
    });
    container.querySelectorAll("[data-reject-media]").forEach((btn) => {
      btn.addEventListener("click", () => rejectMedia(btn.getAttribute("data-reject-media")));
    });

    renderPagination();
  }

  function renderPagination() {
    let bar = qs("media-pagination");
    const section = document.querySelector('section[aria-label="Media gallery"]');
    if (!section) return;
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "media-pagination";
      bar.className = "mt-6 flex flex-wrap items-center justify-between gap-3";
      section.appendChild(bar);
    }
    if (state.totalPages <= 1 && !state.total) { bar.innerHTML = ""; return; }
    bar.innerHTML = `
      <p class="fw-meta">${state.total} ${state.total === 1 ? "item" : "items"}${state.search ? " (filtered on this page)" : ""}</p>
      <div class="flex items-center gap-2">
        <button type="button" class="fw-button-ghost" id="media-prev" ${state.page <= 1 ? "disabled" : ""}>Previous</button>
        <span class="fw-meta">Page ${state.page} / ${state.totalPages}</span>
        <button type="button" class="fw-button-ghost" id="media-next" ${state.page >= state.totalPages ? "disabled" : ""}>Next</button>
      </div>`;
    const prev = qs("media-prev");
    const next = qs("media-next");
    if (prev) prev.addEventListener("click", () => { if (state.page > 1) { state.page -= 1; load(); } });
    if (next) next.addEventListener("click", () => { if (state.page < state.totalPages) { state.page += 1; load(); } });
  }
  async function approveMedia(id) {
    if (!id) return;
    try {
      await window.adminApi.apiCall(`/admin/media/${encodeURIComponent(id)}/approve`, "POST", {});
      window.adminApi.showToast("Media approved for library", "success");
      await load();
    } catch (err) {
      window.adminApi.showToast(err.message || "Unable to approve media", "error");
    }
  }

  async function rejectMedia(id) {
    if (!id) return;
    const confirmed = await window.adminApi.confirmModal({
      title: "Reject media",
      message: "Reject this media from the official library? The image URL will remain available for any content already using it.",
      confirmLabel: "Reject",
      confirmClass: "bg-clay text-paper dark:bg-saffron dark:text-night",
    });
    if (!confirmed) return;
    try {
      await window.adminApi.apiCall(`/admin/media/${encodeURIComponent(id)}/reject`, "POST", {});
      window.adminApi.showToast("Media rejected from library", "success");
      await load();
    } catch (err) {
      window.adminApi.showToast(err.message || "Unable to reject media", "error");
    }
  }

  function openUploadModal() {
    const root = qs("modal-root");
    if (!root) return;
    root.innerHTML = `
      <div class="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 px-4 py-6 overflow-y-auto">
        <div class="my-8 w-full max-w-xl border border-ink/20 bg-paper p-6 shadow-2xl dark:border-shell/20 dark:bg-night">
          <p class="fw-kicker">New media</p>
          <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em]">Upload image</h3>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">Uploads an image to Cloudinary and registers it centrally as <strong>awaiting approval</strong>. The image URL is usable immediately.</p>
          <form id="media-upload-form" class="mt-6 space-y-4">
            <div>
              <label class="fw-meta" for="media-file">Image file</label>
              <input id="media-file" class="fw-input mt-2" type="file" accept="image/png,image/jpeg,image/webp" required />
              <p class="mt-2 text-xs text-ink/45 dark:text-shell/45">Supported: PNG, JPEG, WEBP. Max 8 MB.</p>
            </div>
            <div>
              <label class="fw-meta" for="media-alt">Alt text</label>
              <input id="media-alt" class="fw-input mt-2" maxlength="300" placeholder="Describe the image" />
            </div>
            <div>
              <label class="fw-meta" for="media-caption">Caption</label>
              <input id="media-caption" class="fw-input mt-2" maxlength="500" />
            </div>
            <div>
              <label class="fw-meta" for="media-credit">Credit</label>
              <input id="media-credit" class="fw-input mt-2" maxlength="200" />
            </div>
            <div id="media-upload-progress-wrap" class="hidden">
              <p class="fw-meta">Upload progress</p>
              <div class="mt-2 h-2 w-full bg-ink/10 dark:bg-shell/10">
                <div id="media-upload-progress" class="h-2 bg-clay dark:bg-saffron" style="width:0%"></div>
              </div>
              <p id="media-upload-progress-text" class="mt-2 text-xs text-ink/55 dark:text-shell/55">0%</p>
            </div>
            <p id="media-upload-error" class="hidden text-sm text-clay" role="alert"></p>
            <div class="flex justify-end gap-3 pt-2">
              <button type="button" id="media-upload-cancel" class="fw-button-ghost">Cancel</button>
              <button type="submit" id="media-upload-submit" class="fw-button">Upload</button>
            </div>
          </form>
          <p class="mt-6 border-t border-ink/10 pt-4 text-xs text-ink/45 dark:border-shell/10 dark:text-shell/45">External image import by URL is not supported by the current backend API.</p>
        </div>
      </div>`;

    const close = () => { root.innerHTML = ""; };
    qs("media-upload-cancel").addEventListener("click", close);
    root.querySelector(".modal-backdrop").addEventListener("click", (e) => { if (e.target === e.currentTarget) close(); });

    qs("media-upload-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errorEl = qs("media-upload-error");
      errorEl.classList.add("hidden");
      const fileInput = qs("media-file");
      const file = fileInput.files && fileInput.files[0];
      if (!file) { errorEl.textContent = "Select an image file."; errorEl.classList.remove("hidden"); return; }
      const allowed = ["image/png", "image/jpeg", "image/webp"];
      if (!allowed.includes(file.type)) { errorEl.textContent = "Unsupported file type. Use PNG, JPEG, or WEBP."; errorEl.classList.remove("hidden"); return; }
      if (file.size > 8 * 1024 * 1024) { errorEl.textContent = "File is too large. Maximum size is 8 MB."; errorEl.classList.remove("hidden"); return; }

      const submit = qs("media-upload-submit");
      submit.disabled = true; submit.textContent = "Uploading...";
      const progressWrap = qs("media-upload-progress-wrap");
      const progressBar = qs("media-upload-progress");
      const progressText = qs("media-upload-progress-text");
      progressWrap.classList.remove("hidden");
      progressBar.style.width = "0%"; progressText.textContent = "0%";

      const formData = new FormData();
      formData.append("image", file);
      formData.append("alt", qs("media-alt").value.trim());
      formData.append("caption", qs("media-caption").value.trim());
      formData.append("credit", qs("media-credit").value.trim());
      formData.append("source", "admin_media_page");

      try {
        const result = await uploadMedia(formData, (percent) => {
          progressBar.style.width = `${percent}%`;
          progressText.textContent = `${percent}%`;
        });
        window.adminApi.showToast("Media uploaded and registered (awaiting approval)", "success");
        close();
        state.tab = "pending";
        await load(1);
        if (result && result.data) openDetails(result.data);
      } catch (err) {
        errorEl.textContent = err.message || "Unable to upload media.";
        errorEl.classList.remove("hidden");
        submit.disabled = false;
        submit.textContent = "Upload";
      }
    });
  }

  function uploadMedia(formData, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${window.API_BASE_URL}/admin/media/upload`);
      const token = localStorage.getItem("adminToken");
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

      xhr.upload.addEventListener("progress", (e) => {
        if (e.lengthComputable && typeof onProgress === "function") {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      });

      xhr.addEventListener("load", () => {
        let data = null;
        try { data = JSON.parse(xhr.responseText); } catch (_) { data = null; }

        if (xhr.status === 401) {
          localStorage.removeItem("adminToken");
          if (window.location.pathname.startsWith("/admin") && window.location.pathname !== "/admin/login") {
            window.location.replace("/admin/login");
          }
          reject(new Error("Session expired. Please sign in again."));
          return;
        }

        if (xhr.status >= 200 && xhr.status < 300) { resolve(data); return; }

        const message = (data && data.error && data.error.message) || data?.error || data?.message || `Upload failed (${xhr.status})`;
        const err = new Error(message);
        err.status = xhr.status;
        err.code = data?.error?.code;
        reject(err);
      });

      xhr.addEventListener("error", () => reject(new Error("Network error during upload.")));
      xhr.addEventListener("abort", () => reject(new Error("Upload was cancelled.")));
      xhr.send(formData);
    });
  }
  function openDetails(media) {
    const root = qs("modal-root");
    if (!root) return;
    const url = media.secure_url || media.url || "";
    const tags = Array.isArray(media.tags) ? media.tags.join(", ") : "";
    const isPending = String(media.approval_status || "approved").toLowerCase() === "pending";

    root.innerHTML = `
      <div class="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 px-4 py-6 overflow-y-auto">
        <div class="my-8 w-full max-w-4xl border border-ink/20 bg-paper p-6 shadow-2xl dark:border-shell/20 dark:bg-night">
          <div class="flex items-start justify-between gap-4">
            <div class="min-w-0">
              <p class="fw-kicker">Media details</p>
              <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em] [overflow-wrap:anywhere]">${escapeHtml(media.alt || media.original_filename || media.cloudinary_public_id || "Media")}</h3>
              <div class="mt-3 flex flex-wrap gap-2">${statusBadge(media.approval_status)}<span class="fw-meta">Source: ${escapeHtml(sourceLabel(media.source))}</span></div>
            </div>
            <button type="button" id="media-details-close" class="fw-button-ghost">Close</button>
          </div>

          <div class="mt-6 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <div class="min-w-0">
              <div class="overflow-hidden border border-ink/10 bg-ink/5 dark:border-shell/10 dark:bg-shell/5">
                ${url ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(media.alt || "")}" class="max-h-[60vh] w-full object-contain" />` : `<div class="flex aspect-[4/3] items-center justify-center fw-meta">No preview</div>`}
              </div>
              <div class="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <p><span class="fw-meta">Dimensions</span><br /><span class="text-ink/70 dark:text-shell/70">${escapeHtml(media.width && media.height ? `${media.width} × ${media.height}` : "—")}</span></p>
                <p><span class="fw-meta">Format</span><br /><span class="text-ink/70 dark:text-shell/70">${escapeHtml(media.format ? `image/${media.format}` : (media.resource_type || "—"))}</span></p>
                <p><span class="fw-meta">Size</span><br /><span class="text-ink/70 dark:text-shell/70">${escapeHtml(formatBytes(media.bytes))}</span></p>
                <p><span class="fw-meta">Created</span><br /><span class="text-ink/70 dark:text-shell/70">${escapeHtml(formatDate(media.created_at))}</span></p>
                <p class="sm:col-span-2"><span class="fw-meta">Original filename</span><br /><span class="text-ink/70 dark:text-shell/70 [overflow-wrap:anywhere]">${escapeHtml(media.original_filename || "—")}</span></p>
                <p class="sm:col-span-2"><span class="fw-meta">Cloudinary ID</span><br /><span class="break-all font-mono text-xs text-ink/70 dark:text-shell/70">${escapeHtml(media.cloudinary_public_id || "—")}</span></p>
                <p class="sm:col-span-2"><span class="fw-meta">URL</span><br />${url ? `<a class="break-all text-sm text-clay underline decoration-ink/20 underline-offset-4 dark:text-saffron" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(url)}</a>` : `<span class="text-ink/70 dark:text-shell/70">—</span>`}</p>
              </div>
              ${isPending ? `<div class="mt-5 flex flex-wrap gap-2 border-t border-ink/10 pt-4 dark:border-shell/10"><button type="button" id="media-detail-approve" class="fw-button">Approve to library</button><button type="button" id="media-detail-reject" class="fw-button-ghost text-clay">Reject</button></div>` : ""}
              <p class="mt-4 text-xs leading-6 text-ink/45 dark:text-shell/45">Approval controls official library reuse. Existing content references keep working regardless of approval state.</p>
            </div>

            <div class="min-w-0">
              <form id="media-edit-form" class="space-y-4">
                <div>
                  <label class="fw-meta" for="media-edit-alt">Alt text</label>
                  <input id="media-edit-alt" class="fw-input mt-2" maxlength="300" value="${escapeHtml(media.alt || "")}" />
                </div>
                <div>
                  <label class="fw-meta" for="media-edit-caption">Caption</label>
                  <textarea id="media-edit-caption" class="fw-input mt-2" rows="3" maxlength="500">${escapeHtml(media.caption || "")}</textarea>
                </div>
                <div>
                  <label class="fw-meta" for="media-edit-credit">Credit</label>
                  <input id="media-edit-credit" class="fw-input mt-2" maxlength="200" value="${escapeHtml(media.credit || "")}" />
                </div>
                <div>
                  <label class="fw-meta" for="media-edit-tags">Tags (comma separated)</label>
                  <input id="media-edit-tags" class="fw-input mt-2" value="${escapeHtml(tags)}" />
                </div>
                <p id="media-edit-error" class="hidden text-sm text-clay" role="alert"></p>
                <div class="flex justify-end gap-3 pt-2">
                  <button type="submit" id="media-edit-save" class="fw-button">Save metadata</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>`;

    const close = () => { root.innerHTML = ""; };
    qs("media-details-close").addEventListener("click", close);
    root.querySelector(".modal-backdrop").addEventListener("click", (e) => { if (e.target === e.currentTarget) close(); });

    const approveBtn = qs("media-detail-approve");
    if (approveBtn) approveBtn.addEventListener("click", async () => { await approveMedia(media.id); close(); });
    const rejectBtn = qs("media-detail-reject");
    if (rejectBtn) rejectBtn.addEventListener("click", async () => { await rejectMedia(media.id); close(); });

    qs("media-edit-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errorEl = qs("media-edit-error");
      errorEl.classList.add("hidden");
      const save = qs("media-edit-save");
      save.disabled = true; save.textContent = "Saving...";
      try {
        const payload = {
          alt: qs("media-edit-alt").value.trim(),
          caption: qs("media-edit-caption").value.trim(),
          credit: qs("media-edit-credit").value.trim(),
          tags: qs("media-edit-tags").value.split(",").map((t) => t.trim()).filter(Boolean),
        };
        const res = await window.adminApi.apiCall(`/admin/media/${encodeURIComponent(media.id)}`, "PATCH", payload);
        window.adminApi.showToast("Media updated", "success");
        close();
        await load();
        if (res && res.data) openDetails(res.data);
      } catch (err) {
        errorEl.textContent = err.message || "Unable to save media.";
        errorEl.classList.remove("hidden");
      } finally {
        save.disabled = false;
        save.textContent = "Save metadata";
      }
    });
  }

  async function load(page = state.page) {
    state.loading = true;
    state.page = page;
    renderTabs();
    const container = getListContainer();
    if (container) container.innerHTML = '<p class="fw-meta">Loading media...</p>';
    try {
      const params = new URLSearchParams({ page: String(state.page), limit: String(state.limit) });
      params.set("approval_status", state.tab === "pending" ? "pending" : "approved");
      const res = await window.adminApi.apiCall(`/admin/media?${params.toString()}`);
      const items = Array.isArray(res?.data) ? res.data : (Array.isArray(res?.items) ? res.items : []);
      state.items = items;
      const pagination = res?.pagination || {};
      state.total = Number(pagination.total || items.length || 0);
      state.totalPages = Number(pagination.total_pages || 1);
      state.page = Number(pagination.page || state.page);
      render();
    } catch (err) {
      if (container) container.innerHTML = `<p class="text-sm text-clay">${escapeHtml(err.message || "Unable to load media")}</p>`;
      window.adminApi.showToast(err.message || "Unable to load media", "error");
    } finally {
      state.loading = false;
    }
  }

  async function init() {
    document.querySelectorAll("[data-media-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tab = btn.getAttribute("data-media-tab") === "approved" ? "approved" : "pending";
        state.page = 1;
        load(1);
      });
    });

    const uploadBtn = qs("create-media-btn");
    if (uploadBtn) uploadBtn.addEventListener("click", openUploadModal);

    // Add search input if not present
    const section = document.querySelector('section[aria-label="Media gallery"]');
    if (section && !qs("media-search")) {
      const wrap = document.createElement("div");
      wrap.className = "mt-4 max-w-xs";
      wrap.innerHTML = '<label class="fw-meta" for="media-search">Search</label><input id="media-search" class="fw-input mt-2" type="search" placeholder="Alt, filename, source..." />';
      const note = qs("media-tab-note");
      (note?.parentNode || section).insertBefore(wrap, note ? note.nextSibling : null);
      qs("media-search").addEventListener("input", (e) => { state.search = e.target.value || ""; render(); });
    }

    renderTabs();
    await load(1);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
