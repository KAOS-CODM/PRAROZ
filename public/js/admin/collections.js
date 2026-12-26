(function () {
  const state = { items: [], media: [], articles: [] };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  const slugify = (value) => String(value || "")
    .toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");

  const qs = (id) => document.getElementById(id);

  const label = (value) => String(value || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  function formatDate(value) {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function toLocalInputValue(value) {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function render() {
    const list = qs("collections-list");
    const total = qs("collections-total");
    if (total) total.textContent = `${state.items.length} ${state.items.length === 1 ? "collection" : "collections"}`;
    if (!list) return;

    if (!state.items.length) {
      list.innerHTML = `
        <div class="border-b border-ink/15 py-10 dark:border-shell/15">
          <p class="fw-kicker">No collections</p>
          <p class="mt-3 font-display text-2xl">No collections yet.</p>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">Curate articles into collections.</p>
        </div>`;
      return;
    }

    list.innerHTML = state.items.map((c) => {
      const scheduleLine = c.status === "scheduled" && c.scheduled_at
        ? `<p class="mt-2 text-xs text-ink/55 dark:text-shell/55">Scheduled for ${escapeHtml(formatDate(c.scheduled_at))}</p>`
        : "";
      const publishedLine = c.status === "published" && c.published_at
        ? `<p class="mt-2 text-xs text-ink/55 dark:text-shell/55">Published ${escapeHtml(formatDate(c.published_at))}</p>`
        : "";
      return `
      <article class="flex flex-col gap-3 border-b border-ink/10 py-5 sm:flex-row sm:items-start sm:justify-between dark:border-shell/10">
        <div>
          <p class="fw-kicker">${escapeHtml(label(c.status || "draft"))}</p>
          <h3 class="mt-2 font-display text-2xl font-medium tracking-[-0.01em]">${escapeHtml(c.name || "Untitled")}</h3>
          <p class="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">/${escapeHtml(c.slug || "")}</p>
          ${c.description ? `<p class="mt-3 max-w-3xl text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(c.description)}</p>` : ""}
          ${scheduleLine}
          ${publishedLine}
          <p class="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${(c.article_ids || []).length} articles · ${(c.recipe_ids || []).length} recipes</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="fw-button-ghost" data-edit="${escapeHtml(c.id)}">Edit</button>
          <button type="button" class="fw-button-ghost" data-articles="${escapeHtml(c.id)}">Articles</button>
          <button type="button" class="fw-button-ghost" data-recipes="${escapeHtml(c.id)}">Recipes</button>
          <button type="button" class="fw-button-ghost text-clay dark:text-saffron" data-delete="${escapeHtml(c.id)}">Delete</button>
        </div>
      </article>`;
    }).join("");

    list.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = state.items.find((x) => x.id === btn.getAttribute("data-edit"));
        if (item) openForm(item);
      });
    });
    list.querySelectorAll("[data-articles]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = state.items.find((x) => x.id === btn.getAttribute("data-articles"));
        if (item) openArticlesModal(item);
      });
    });
    list.querySelectorAll("[data-recipes]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = state.items.find((x) => x.id === btn.getAttribute("data-recipes"));
        if (item) openRecipesModal(item);
      });
    });
    list.querySelectorAll("[data-delete]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const item = state.items.find((x) => x.id === btn.getAttribute("data-delete"));
        if (!item) return;
        const aCount = (item.article_ids || []).length;
        const rCount = (item.recipe_ids || []).length;
        const msg = `Delete collection "${item.name}"? The collection will be removed${aCount||rCount ? ` (${aCount} article(s), ${rCount} recipe(s) associations will be removed)` : ''}. Articles and recipes will NOT be deleted.`;
        if (!window.confirm(msg)) return;
        try {
          await window.adminApi.apiCall(`/admin/collections/${item.id}`, 'DELETE');
          window.adminApi.showToast('Collection deleted', 'success');
          await load();
        } catch (err) {
          window.adminApi.showToast(err.message || 'Unable to delete collection', 'error');
        }
      });
    });
  }

  function getMediaUrl(media) { return media?.secure_url || media?.url || ""; }
  function findMedia(id) { return (state.media || []).find((m) => String(m.id || m._id) === String(id || "")) || null; }

  function workflowActionsHtml(collection) {
    if (!collection) return "";
    const actions = [];
    if (["draft", "in_review", "scheduled"].includes(collection.status)) actions.push({ action: "publish", label: "Publish" });
    if (["draft", "in_review"].includes(collection.status)) actions.push({ action: "schedule", label: "Schedule" });
    if (collection.status === "published") actions.push({ action: "unpublish", label: "Unpublish" });
    if (collection.status !== "archived") actions.push({ action: "archive", label: "Archive" });
    if (collection.status === "archived") actions.push({ action: "restore", label: "Restore to draft" });

    const scheduleInput = ["draft", "in_review"].includes(collection.status)
      ? `<div class="mt-4">
           <label class="fw-meta" for="collection-schedule-at">Schedule for (local time)</label>
           <input id="collection-schedule-at" class="fw-input mt-2" type="datetime-local" value="${escapeHtml(toLocalInputValue(collection.scheduled_at))}" />
           <p class="mt-2 text-xs text-ink/50 dark:text-shell/50">Set a future time, then click Schedule. Scheduled collections are not auto-published yet.</p>
         </div>`
      : (collection.status === "scheduled" && collection.scheduled_at
          ? `<p class="mt-4 text-sm text-ink/60 dark:text-shell/60">Scheduled for ${escapeHtml(formatDate(collection.scheduled_at))}. Automatic publication is not enabled for collections yet; publish manually when ready.</p>`
          : "");

    return `
      <div class="mt-6 border-t border-ink/10 pt-5 dark:border-shell/10">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="fw-meta">Publication</p>
            <p id="collection-status-text" class="mt-2 text-sm">Status: <span class="font-medium">${escapeHtml(label(collection.status || "draft"))}</span></p>
          </div>
        </div>
        ${scheduleInput}
        <div class="mt-4 flex flex-wrap gap-2" id="collection-workflow-actions">
          ${actions.map((a) => `<button type="button" class="fw-button-ghost" data-workflow="${a.action}">${escapeHtml(a.label)}</button>`).join("")}
        </div>
        <p id="collection-workflow-error" class="mt-3 hidden text-sm text-clay" role="alert"></p>
      </div>`;
  }

  function openForm(existing) {
    const root = qs("modal-root");
    if (!root) return;
    const isEdit = Boolean(existing);
    root.innerHTML = `
      <div class="modal-backdrop fw-admin-modal-overlay" data-modal-backdrop>
        <div class="fw-admin-modal-panel" role="dialog" aria-modal="true" aria-label="${isEdit ? "Edit collection" : "Create collection"}">
          <div class="fw-admin-modal-header flex items-start justify-between gap-4">
            <div class="min-w-0">
              <p class="fw-kicker">${isEdit ? "Edit collection" : "New collection"}</p>
              <h3 class="mt-2 font-display text-3xl font-medium tracking-[-0.02em]">${isEdit ? "Edit collection" : "Create a collection"}</h3>
              <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">${isEdit ? "Metadata changes are saved separately from publication actions." : "New collections start as drafts. Publish or schedule after saving."}</p>
            </div>
            <button type="button" id="collection-cancel-x" class="fw-button-ghost px-3 py-2 text-[10px]" aria-label="Close">Close</button>
          </div>
          <form id="collection-form" class="fw-admin-modal-form">
            <div class="fw-admin-modal-body space-y-4">
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="fw-meta" for="collection-name">Name</label>
                  <input id="collection-name" class="fw-input mt-2" required maxlength="160" value="${escapeHtml(existing?.name || "")}" />
                </div>
                <div>
                  <label class="fw-meta" for="collection-slug">Slug</label>
                  <input id="collection-slug" class="fw-input mt-2" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value="${escapeHtml(existing?.slug || "")}" />
                </div>
              </div>
              <div>
                <label class="fw-meta" for="collection-description">Description</label>
                <textarea id="collection-description" class="fw-input mt-2" rows="4" maxlength="2000">${escapeHtml(existing?.description || "")}</textarea>
              </div>
              <div>
                <div id="collection-cover-picker"></div>
              </div>
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="fw-meta" for="collection-seo-title">SEO title</label>
                  <input id="collection-seo-title" class="fw-input mt-2" maxlength="70" value="${escapeHtml(existing?.seo_title || "")}" />
                </div>
                <div>
                  <label class="fw-meta" for="collection-canonical">Canonical URL</label>
                  <input id="collection-canonical" class="fw-input mt-2" type="url" value="${escapeHtml(existing?.canonical_url || "")}" />
                </div>
              </div>
              <div>
                <label class="fw-meta" for="collection-seo-description">SEO description</label>
                <textarea id="collection-seo-description" class="fw-input mt-2" rows="2" maxlength="180">${escapeHtml(existing?.seo_description || "")}</textarea>
              </div>
              <p id="collection-form-error" class="hidden text-sm text-clay" role="alert"></p>
              ${isEdit ? workflowActionsHtml(existing) : ""}
            </div>
            <div class="fw-admin-modal-footer flex justify-end gap-3">
              <button type="button" id="collection-cancel" class="fw-button-ghost">Cancel</button>
              <button type="submit" id="collection-save" class="fw-button">${isEdit ? "Save changes" : "Save draft"}</button>
            </div>
          </form>
        </div>
      </div>`;

    const name = qs("collection-name");
    const slug = qs("collection-slug");
    const form = qs("collection-form");
    const errorEl = qs("collection-form-error");
    let slugTouched = Boolean(existing?.slug);
    slug.addEventListener("input", () => { slugTouched = true; });
    name.addEventListener("input", () => { if (!slugTouched) slug.value = slugify(name.value); });

    const existingCover = existing?.cover_media_id ? findMedia(existing.cover_media_id) : null;
    const coverPicker = window.FWImageSourcePicker?.create({
      container: qs("collection-cover-picker"),
      label: "Cover image",
      valueMode: "media_id",
      initialMediaId: existing?.cover_media_id || "",
      initialUrl: getMediaUrl(existingCover),
      helpText: "Upload a new image, paste an external URL, or choose approved media.",
    });

    const close = () => { root.innerHTML = ""; };
    qs("collection-cancel").addEventListener("click", close);
    const cancelX = qs("collection-cancel-x"); if (cancelX) cancelX.addEventListener("click", close);
    root.querySelector(".modal-backdrop").addEventListener("click", (e) => { if (e.target === e.currentTarget) close(); });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errorEl.classList.add("hidden");
      const coverValue = coverPicker ? coverPicker.getValue() : { mediaId: existing?.cover_media_id || "" };
      const payload = {
        name: name.value.trim(),
        slug: slug.value.trim(),
        description: qs("collection-description").value.trim(),
        cover_media_id: coverValue.mediaId || null,
        seo_title: qs("collection-seo-title").value.trim(),
        seo_description: qs("collection-seo-description").value.trim(),
        canonical_url: qs("collection-canonical").value.trim(),
      };
      const saveBtn = qs("collection-save");
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving...";
      try {
        if (isEdit) {
          await window.adminApi.apiCall(`/admin/collections/${existing.id}`, "PATCH", payload);
          window.adminApi.showToast("Collection saved", "success");
        } else {
          await window.adminApi.apiCall("/admin/collections", "POST", payload);
          window.adminApi.showToast("Draft collection created", "success");
        }
        close();
        await load();
      } catch (err) {
        errorEl.textContent = err.message || "Unable to save collection.";
        errorEl.classList.remove("hidden");
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? "Save changes" : "Save draft";
      }
    });

    root.querySelectorAll("[data-workflow]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const action = btn.getAttribute("data-workflow");
        const wfError = qs("collection-workflow-error");
        if (wfError) wfError.classList.add("hidden");
        btn.disabled = true;
        try {
          if (action === "publish") {
            await window.adminApi.apiCall(`/admin/collections/${existing.id}/publish`, "POST", {});
            window.adminApi.showToast("Collection published", "success");
          } else if (action === "schedule") {
            const raw = qs("collection-schedule-at")?.value;
            if (!raw) {
              throw new Error("Choose a future schedule time first.");
            }
            const iso = new Date(raw).toISOString();
            await window.adminApi.apiCall(`/admin/collections/${existing.id}/schedule`, "POST", { scheduled_at: iso });
            window.adminApi.showToast("Collection scheduled", "success");
          } else if (action === "unpublish") {
            await window.adminApi.apiCall(`/admin/collections/${existing.id}/unpublish`, "POST", {});
            window.adminApi.showToast("Collection unpublished", "success");
          } else if (action === "archive") {
            await window.adminApi.apiCall(`/admin/collections/${existing.id}/archive`, "POST", {});
            window.adminApi.showToast("Collection archived", "success");
          } else if (action === "restore") {
            await window.adminApi.apiCall(`/admin/collections/${existing.id}/restore`, "POST", {});
            window.adminApi.showToast("Collection restored to draft", "success");
          }
          close();
          await load();
        } catch (err) {
          if (wfError) {
            wfError.textContent = err.message || "Workflow action failed.";
            wfError.classList.remove("hidden");
          } else {
            window.adminApi.showToast(err.message || "Workflow action failed", "error");
          }
          btn.disabled = false;
        }
      });
    });
  }

  function openArticlesModal(collection) {
    const root = qs("modal-root");
    if (!root) return;
    const selected = new Set((collection.article_ids || []).map(String));
    const ordered = (collection.article_ids || []).map(String).filter((id) => state.articles.some((a) => a.id === id));
    for (const a of state.articles) if (!ordered.includes(a.id) && selected.has(a.id)) ordered.push(a.id);

    root.innerHTML = `
      <div class="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 px-4 py-6 overflow-y-auto">
        <div class="my-8 w-full max-w-3xl border border-ink/20 bg-paper p-6 shadow-2xl dark:border-shell/20 dark:bg-night">
          <p class="fw-kicker">Collection articles</p>
          <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em]">${escapeHtml(collection.name || "Collection")}</h3>
          <p class="mt-2 text-sm text-ink/60 dark:text-shell/60">Select articles and use arrows to order them. The saved order is used by the collection.</p>
          <div id="collection-articles-list" class="mt-6 max-h-[50vh] space-y-2 overflow-y-auto border-t border-ink/10 pt-4 dark:border-shell/10"></div>
          <p id="collection-articles-error" class="mt-3 hidden text-sm text-clay" role="alert"></p>
          <div class="mt-6 flex justify-end gap-3">
            <button type="button" id="collection-articles-cancel" class="fw-button-ghost">Cancel</button>
            <button type="button" id="collection-articles-save" class="fw-button">Save articles</button>
          </div>
        </div>
      </div>`;

    const listEl = qs("collection-articles-list");
    const errorEl = qs("collection-articles-error");

    function currentOrderedIds() {
      return ordered.filter((id) => selected.has(id));
    }

    function renderList() {
      const selectedIds = currentOrderedIds();
      const unselected = state.articles.filter((a) => !selected.has(a.id));
      const rows = [];
      selectedIds.forEach((id, index) => {
        const a = state.articles.find((x) => x.id === id);
        if (!a) return;
        rows.push(`
          <div class="flex items-center justify-between gap-3 border border-ink/10 px-3 py-2 dark:border-shell/10">
            <label class="flex items-center gap-3 text-sm">
              <input type="checkbox" data-article-toggle="${escapeHtml(id)}" checked class="h-4 w-4 accent-clay dark:accent-saffron" />
              <span>${escapeHtml(a.title || a.slug || id)}</span>
            </label>
            <div class="flex gap-2">
              <button type="button" class="fw-button-ghost px-2 py-1" data-move-up="${escapeHtml(id)}" ${index === 0 ? "disabled" : ""}>↑</button>
              <button type="button" class="fw-button-ghost px-2 py-1" data-move-down="${escapeHtml(id)}" ${index === selectedIds.length - 1 ? "disabled" : ""}>↓</button>
            </div>
          </div>`);
      });
      unselected.forEach((a) => {
        rows.push(`
          <div class="flex items-center justify-between gap-3 border border-ink/10 px-3 py-2 dark:border-shell/10">
            <label class="flex items-center gap-3 text-sm">
              <input type="checkbox" data-article-toggle="${escapeHtml(a.id)}" class="h-4 w-4 accent-clay dark:accent-saffron" />
              <span>${escapeHtml(a.title || a.slug || a.id)}</span>
            </label>
          </div>`);
      });
      listEl.innerHTML = rows.join("") || '<p class="fw-meta">No articles found.</p>';

      listEl.querySelectorAll("[data-article-toggle]").forEach((cb) => {
        cb.addEventListener("change", () => {
          const id = cb.getAttribute("data-article-toggle");
          if (cb.checked) { selected.add(id); if (!ordered.includes(id)) ordered.push(id); }
          else { selected.delete(id); }
          renderList();
        });
      });
      listEl.querySelectorAll("[data-move-up]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-move-up");
          const ids = currentOrderedIds();
          const idx = ids.indexOf(id);
          if (idx <= 0) return;
          const prev = ids[idx - 1];
          const posPrev = ordered.indexOf(prev);
          const posCur = ordered.indexOf(id);
          if (posPrev >= 0 && posCur >= 0) [ordered[posPrev], ordered[posCur]] = [ordered[posCur], ordered[posPrev]];
          renderList();
        });
      });
      listEl.querySelectorAll("[data-move-down]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-move-down");
          const pos = ordered.indexOf(id);
          if (pos >= 0 && pos < ordered.length - 1) { [ordered[pos + 1], ordered[pos]] = [ordered[pos], ordered[pos + 1]]; }
          renderList();
        });
      });
    }

    renderList();

    const close = () => { root.innerHTML = ""; };
    qs("collection-articles-cancel").addEventListener("click", close);
    root.querySelector(".modal-backdrop").addEventListener("click", (e) => { if (e.target === e.currentTarget) close(); });

    qs("collection-articles-save").addEventListener("click", async () => {
      errorEl.classList.add("hidden");
      const saveBtn = qs("collection-articles-save");
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving...";
      try {
        await window.adminApi.apiCall(`/admin/collections/${collection.id}/articles`, "PUT", { article_ids: currentOrderedIds() });
        window.adminApi.showToast("Collection articles updated", "success");
        close();
        await load();
      } catch (err) {
        errorEl.textContent = err.message || "Unable to save collection articles.";
        errorEl.classList.remove("hidden");
        saveBtn.disabled = false;
        saveBtn.textContent = "Save articles";
      }
    });
  }

  function openRecipesModal(collection) {
    const existing = document.getElementById('fw-collection-recipes-modal');
    if (existing) existing.remove();
    const selected = new Set((collection.recipe_ids || []).map(String));
    const ordered = (collection.recipe_ids || []).map(String).filter((id) => (state.recipes || []).some((r) => r.id === id));
    // include selected that might not be in loaded list
    (collection.recipe_ids || []).forEach((id) => { const s=String(id); if (s && !ordered.includes(s)) ordered.push(s); });

    const modal = document.createElement('div');
    modal.id = 'fw-collection-recipes-modal';
    modal.className = 'fw-admin-modal-root';
    modal.innerHTML = `
      <div class="fw-admin-modal-backdrop" data-close="1"></div>
      <div class="fw-admin-modal-panel" role="dialog" aria-modal="true" aria-label="Collection recipes">
        <div class="fw-admin-modal-header">
          <div>
            <p class="fw-kicker">Collection</p>
            <h2 class="mt-2 font-display text-3xl font-medium tracking-[-0.02em]">Recipes</h2>
            <p class="mt-2 text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(collection.name || '')}</p>
          </div>
          <button type="button" class="fw-button-ghost" data-close="1">Close</button>
        </div>
        <div class="fw-admin-modal-body">
          <p id="fw-col-recipes-error" class="hidden mb-4 border border-clay/25 bg-clay/5 px-4 py-3 text-sm text-clay dark:border-saffron/25 dark:bg-saffron/5 dark:text-saffron"></p>
          <p class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45 mb-4">Select recipes to include. Order follows the saved order; newly selected items are appended.</p>
          <div class="grid gap-2 max-h-[50vh] overflow-y-auto pr-1">
            ${(state.recipes || []).map((r) => `
              <label class="flex items-start gap-3 border border-ink/10 px-3 py-3 dark:border-shell/10">
                <input type="checkbox" value="${escapeHtml(r.id)}" ${selected.has(r.id) ? 'checked' : ''} class="mt-1">
                <span>
                  <span class="block text-sm text-ink dark:text-shell">${escapeHtml(r.name)}</span>
                  <span class="block font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${escapeHtml(r.category || r.slug || '')}</span>
                </span>
              </label>`).join('') || '<p class="text-sm text-ink/55 dark:text-shell/55">No recipes available.</p>'}
          </div>
        </div>
        <div class="fw-admin-modal-footer">
          <span class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45" id="fw-col-recipes-count"></span>
          <div class="flex gap-2">
            <button type="button" class="fw-button-ghost" data-close="1">Cancel</button>
            <button type="button" id="fw-col-recipes-save" class="fw-button">Save recipes</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    document.body.style.overflow = 'hidden';

    const close = () => { modal.remove(); document.body.style.overflow = ''; };
    modal.querySelectorAll('[data-close="1"]').forEach((el) => el.addEventListener('click', close));
    modal.addEventListener('click', (e) => { if (e.target?.dataset?.close === '1') close(); });

    const countEl = modal.querySelector('#fw-col-recipes-count');
    const getSelectedOrdered = () => {
      const checked = new Set(Array.from(modal.querySelectorAll('input[type="checkbox"]:checked')).map((i) => i.value));
      const base = ordered.filter((id) => checked.has(id));
      checked.forEach((id) => { if (!base.includes(id)) base.push(id); });
      return base;
    };
    const updateCount = () => { const n = getSelectedOrdered().length; if (countEl) countEl.textContent = `${n} selected`; };
    modal.querySelectorAll('input[type="checkbox"]').forEach((i) => i.addEventListener('change', updateCount));
    updateCount();

    modal.querySelector('#fw-col-recipes-save').addEventListener('click', async () => {
      const btn = modal.querySelector('#fw-col-recipes-save');
      const errEl = modal.querySelector('#fw-col-recipes-error');
      errEl.classList.add('hidden');
      btn.disabled = true; btn.textContent = 'Saving...';
      try {
        await window.adminApi.apiCall(`/admin/collections/${collection.id}`, 'PUT', { recipe_ids: getSelectedOrdered() });
        window.adminApi.showToast('Collection recipes updated', 'success');
        close();
        await load();
      } catch (err) {
        errEl.textContent = err.message || 'Unable to save collection recipes.';
        errEl.classList.remove('hidden');
        btn.disabled = false; btn.textContent = 'Save recipes';
      }
    });
  }

  async function load() {
    const list = qs("collections-list");
    if (list) list.innerHTML = '<p class="fw-meta py-8">Loading collections...</p>';
    try {
      const [collectionsPayload, mediaPayload, articlesPayload, recipesPayload] = await Promise.all([
        window.adminApi.apiCall("/admin/collections?limit=100"),
        window.adminApi.apiCall("/admin/media?limit=100").catch(() => ({ data: [] })),
        window.adminApi.apiCall("/admin/articles?limit=100").catch(() => ({ data: [] })),
        fetch('/api/recipes?limit=100').then(r => r.ok ? r.json() : {recipes:[]}).catch(() => ({recipes:[]})),
      ]);
      state.items = Array.isArray(collectionsPayload.data) ? collectionsPayload.data : [];
      state.media = Array.isArray(mediaPayload.data) ? mediaPayload.data : [];
      state.articles = Array.isArray(articlesPayload.data) ? articlesPayload.data : [];
      const recipesList = Array.isArray(recipesPayload?.recipes) ? recipesPayload.recipes : (Array.isArray(recipesPayload) ? recipesPayload : []);
      state.recipes = recipesList.map((r) => ({ id: String(r.slug || r._id || ''), slug: String(r.slug || ''), name: String(r.name || r.title || 'Untitled recipe'), category: String(r.category || '') })).filter((r) => r.id);
      render();
    } catch (err) {
      if (list) {
        list.innerHTML = `
          <div class="border-b border-ink/15 py-10 dark:border-shell/15">
            <p class="fw-kicker">Unable to load</p>
            <p class="mt-3 font-display text-2xl">${escapeHtml(err.message || "Could not load collections.")}</p>
          </div>`;
      }
      window.adminApi.showToast(err.message || "Unable to load collections", "error");
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const newLink = document.querySelector('a[href="/admin/collections/create"]');
    if (newLink) newLink.addEventListener("click", (e) => { e.preventDefault(); openForm(null); });
    await load();
    if (window.location.pathname.endsWith("/create")) openForm(null);
  });
})();
