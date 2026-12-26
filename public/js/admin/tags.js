(function () {
  const state = { items: [], loading: false };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  const slugify = (value) => String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const qs = (id) => document.getElementById(id);

  function render() {
    const list = qs("tags-list");
    const total = qs("tags-total");
    if (total) total.textContent = `${state.items.length} ${state.items.length === 1 ? "tag" : "tags"}`;
    if (!list) return;

    if (!state.items.length) {
      list.innerHTML = `
        <div class="border-b border-ink/15 py-10 dark:border-shell/15">
          <p class="fw-kicker">No tags</p>
          <p class="mt-3 font-display text-2xl">No tags yet.</p>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">Create a tag to organise articles.</p>
        </div>`;
      return;
    }

    list.innerHTML = state.items.map((tag) => `
      <article class="flex flex-col gap-3 border-b border-ink/10 py-5 sm:flex-row sm:items-start sm:justify-between dark:border-shell/10">
        <div>
          <p class="fw-kicker">Tag</p>
          <h3 class="mt-2 font-display text-2xl font-medium tracking-[-0.01em]">${escapeHtml(tag.name || "Untitled")}</h3>
          <p class="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">/${escapeHtml(tag.slug || "")}</p>
          ${tag.description ? `<p class="mt-3 max-w-3xl text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(tag.description)}</p>` : ""}
          <p class="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${Number(tag.article_count || 0)} articles · ${Number(tag.published_count || 0)} published</p>
        </div>
        <div class="flex gap-2">
          <button type="button" class="fw-button-ghost" data-edit="${escapeHtml(tag.id)}">Edit</button>
          <button type="button" class="fw-button-ghost text-clay dark:text-saffron" data-delete="${escapeHtml(tag.id)}">Delete</button>
        </div>
      </article>
    `).join("");

    list.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tag = state.items.find((item) => item.id === btn.getAttribute("data-edit"));
        if (tag) openForm(tag);
      });
    });
    list.querySelectorAll("[data-delete]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const tag = state.items.find((item) => item.id === btn.getAttribute("data-delete"));
        if (!tag) return;
        const count = Number(tag.article_count || 0);
        const msg = count > 0
          ? `Delete tag "${tag.name}"? This will remove it from ${count} article(s). Articles will not be deleted.`
          : `Delete tag "${tag.name}"? This cannot be undone.`;
        if (!window.confirm(msg)) return;
        try {
          await window.adminApi.apiCall(`/admin/tags/${tag.id}`, 'DELETE');
          window.adminApi.showToast('Tag deleted', 'success');
          await load();
        } catch (err) {
          window.adminApi.showToast(err.message || 'Unable to delete tag', 'error');
        }
      });
    });
  }

  function openForm(existing) {
    const root = qs("modal-root");
    if (!root) return;
    const isEdit = Boolean(existing);
    root.innerHTML = `
      <div class="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 px-4 py-6">
        <div class="w-full max-w-xl border border-ink/20 bg-paper p-6 shadow-2xl dark:border-shell/20 dark:bg-night">
          <p class="fw-kicker">${isEdit ? "Edit tag" : "New tag"}</p>
          <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em]">${isEdit ? "Edit tag" : "Create a tag"}</h3>
          <form id="tag-form" class="mt-6 space-y-4">
            <div>
              <label class="fw-meta" for="tag-name">Name</label>
              <input id="tag-name" class="fw-input mt-2" required maxlength="80" value="${escapeHtml(existing?.name || "")}" />
            </div>
            <div>
              <label class="fw-meta" for="tag-slug">Slug</label>
              <input id="tag-slug" class="fw-input mt-2" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value="${escapeHtml(existing?.slug || "")}" />
            </div>
            <div>
              <label class="fw-meta" for="tag-description">Description</label>
              <textarea id="tag-description" class="fw-input mt-2" rows="4" maxlength="500">${escapeHtml(existing?.description || "")}</textarea>
            </div>
            <p id="tag-form-error" class="hidden text-sm text-clay" role="alert"></p>
            <div class="flex justify-end gap-3 pt-2">
              <button type="button" id="tag-cancel" class="fw-button-ghost">Cancel</button>
              <button type="submit" id="tag-save" class="fw-button">${isEdit ? "Save changes" : "Create tag"}</button>
            </div>
          </form>
        </div>
      </div>`;

    const name = qs("tag-name");
    const slug = qs("tag-slug");
    const form = qs("tag-form");
    const errorEl = qs("tag-form-error");
    let slugTouched = Boolean(existing?.slug);

    slug.addEventListener("input", () => { slugTouched = true; });
    name.addEventListener("input", () => {
      if (!slugTouched) slug.value = slugify(name.value);
    });

    const close = () => { root.innerHTML = ""; };
    qs("tag-cancel").addEventListener("click", close);
    root.querySelector(".modal-backdrop").addEventListener("click", (e) => {
      if (e.target === e.currentTarget) close();
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errorEl.classList.add("hidden");
      const payload = {
        name: name.value.trim(),
        slug: slug.value.trim(),
        description: qs("tag-description").value.trim(),
      };
      const saveBtn = qs("tag-save");
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving...";
      try {
        if (isEdit) {
          await window.adminApi.apiCall(`/admin/tags/${existing.id}`, "PATCH", payload);
          window.adminApi.showToast("Tag updated", "success");
        } else {
          await window.adminApi.apiCall("/admin/tags", "POST", payload);
          window.adminApi.showToast("Tag created", "success");
        }
        close();
        await load();
      } catch (err) {
        errorEl.textContent = err.message || "Unable to save tag.";
        errorEl.classList.remove("hidden");
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? "Save changes" : "Create tag";
      }
    });
  }

  async function load() {
    const list = qs("tags-list");
    if (list) list.innerHTML = '<p class="fw-meta py-8">Loading tags...</p>';
    try {
      const payload = await window.adminApi.apiCall("/admin/tags?limit=100");
      state.items = Array.isArray(payload.data) ? payload.data : [];
      render();
    } catch (err) {
      if (list) {
        list.innerHTML = `
          <div class="border-b border-ink/15 py-10 dark:border-shell/15">
            <p class="fw-kicker">Unable to load</p>
            <p class="mt-3 font-display text-2xl">${escapeHtml(err.message || "Could not load tags.")}</p>
          </div>`;
      }
      window.adminApi.showToast(err.message || "Unable to load tags", "error");
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const newLink = document.querySelector('a[href="/admin/tags/create"]');
    if (newLink) {
      newLink.addEventListener("click", (e) => {
        e.preventDefault();
        openForm(null);
      });
    }
    await load();
    if (window.location.pathname.endsWith("/create")) {
      openForm(null);
    }
  });
})();
