(function () {
  const state = { items: [], media: [] };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  const slugify = (value) => String(value || "")
    .toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");

  const qs = (id) => document.getElementById(id);

  function render() {
    const list = qs("topics-list");
    const total = qs("topics-total");
    if (total) total.textContent = `${state.items.length} ${state.items.length === 1 ? "topic" : "topics"}`;
    if (!list) return;

    if (!state.items.length) {
      list.innerHTML = `
        <div class="border-b border-ink/15 py-10 dark:border-shell/15">
          <p class="fw-kicker">No topics</p>
          <p class="mt-3 font-display text-2xl">No topics yet.</p>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">Create a topic to structure the editorial archive.</p>
        </div>`;
      return;
    }

    list.innerHTML = state.items.map((topic) => `
      <article class="flex flex-col gap-3 border-b border-ink/10 py-5 sm:flex-row sm:items-start sm:justify-between dark:border-shell/10">
        <div>
          <p class="fw-kicker">Topic</p>
          <h3 class="mt-2 font-display text-2xl font-medium tracking-[-0.01em]">${escapeHtml(topic.name || "Untitled")}</h3>
          <p class="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">/${escapeHtml(topic.slug || "")}</p>
          ${topic.description ? `<p class="mt-3 max-w-3xl text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(topic.description)}</p>` : ""}
          <p class="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${Number(topic.article_count || 0)} articles · ${Number(topic.published_count || 0)} published</p>
        </div>
        <div class="flex gap-2">
          <button type="button" class="fw-button-ghost" data-edit="${escapeHtml(topic.id)}">Edit</button>
          <button type="button" class="fw-button-ghost text-clay dark:text-saffron" data-delete="${escapeHtml(topic.id)}">Delete</button>
        </div>
      </article>
    `).join("");

    list.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const topic = state.items.find((item) => item.id === btn.getAttribute("data-edit"));
        if (topic) openForm(topic);
      });
    });
    list.querySelectorAll("[data-delete]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const topic = state.items.find((item) => item.id === btn.getAttribute("data-delete"));
        if (!topic) return;
        const count = Number(topic.article_count || 0);
        const msg = count > 0
          ? `Delete topic "${topic.name}"? This will remove it from ${count} article(s) and detach child topics. Articles will not be deleted.`
          : `Delete topic "${topic.name}"? Child topics will be detached. This cannot be undone.`;
        if (!window.confirm(msg)) return;
        try {
          await window.adminApi.apiCall(`/admin/topics/${topic.id}`, 'DELETE');
          window.adminApi.showToast('Topic deleted', 'success');
          await load();
        } catch (err) {
          window.adminApi.showToast(err.message || 'Unable to delete topic', 'error');
        }
      });
    });
  }

  function getMediaUrl(media) { return media?.secure_url || media?.url || ""; }
  function findMedia(id) { return (state.media || []).find((m) => String(m.id || m._id) === String(id || "")) || null; }

  function parentOptions(selectedId, currentId) {
    const opts = ['<option value="">No parent topic</option>'];
    for (const t of state.items) {
      if (currentId && t.id === currentId) continue;
      opts.push(`<option value="${escapeHtml(t.id)}" ${t.id === selectedId ? "selected" : ""}>${escapeHtml(t.name)}</option>`);
    }
    return opts.join("");
  }

  function openForm(existing) {
    const root = qs("modal-root");
    if (!root) return;
    const isEdit = Boolean(existing);
    root.innerHTML = `
      <div class="modal-backdrop fw-admin-modal-overlay" data-modal-backdrop>
        <div class="fw-admin-modal-panel" role="dialog" aria-modal="true" aria-label="${isEdit ? "Edit topic" : "Create topic"}">
          <div class="fw-admin-modal-header flex items-start justify-between gap-4">
            <div class="min-w-0">
              <p class="fw-kicker">${isEdit ? "Edit topic" : "New topic"}</p>
              <h3 class="mt-2 font-display text-3xl font-medium tracking-[-0.02em]">${isEdit ? "Edit topic" : "Create a topic"}</h3>
            </div>
            <button type="button" id="topic-cancel-x" class="fw-button-ghost px-3 py-2 text-[10px]" aria-label="Close">Close</button>
          </div>
          <form id="topic-form" class="fw-admin-modal-form">
            <div class="fw-admin-modal-body space-y-4">
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="fw-meta" for="topic-name">Name</label>
                  <input id="topic-name" class="fw-input mt-2" required maxlength="120" value="${escapeHtml(existing?.name || "")}" />
                </div>
                <div>
                  <label class="fw-meta" for="topic-slug">Slug</label>
                  <input id="topic-slug" class="fw-input mt-2" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value="${escapeHtml(existing?.slug || "")}" />
                </div>
              </div>
              <div>
                <label class="fw-meta" for="topic-description">Description</label>
                <textarea id="topic-description" class="fw-input mt-2" rows="4" maxlength="2000">${escapeHtml(existing?.description || "")}</textarea>
              </div>
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="fw-meta" for="topic-parent">Parent topic</label>
                  <select id="topic-parent" class="fw-input mt-2">${parentOptions(existing?.parent_topic_id || "", existing?.id || "")}</select>
                </div>
                <div>
                  <label class="fw-meta" for="topic-accent">Accent colour (hex)</label>
                  <input id="topic-accent" class="fw-input mt-2" placeholder="#A64B2A" value="${escapeHtml(existing?.accent_color || "")}" />
                </div>
              </div>
              <div>
                <div id="topic-cover-picker"></div>
              </div>
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="fw-meta" for="topic-seo-title">SEO title</label>
                  <input id="topic-seo-title" class="fw-input mt-2" maxlength="70" value="${escapeHtml(existing?.seo_title || "")}" />
                </div>
                <div>
                  <label class="fw-meta" for="topic-canonical">Canonical URL</label>
                  <input id="topic-canonical" class="fw-input mt-2" type="url" value="${escapeHtml(existing?.canonical_url || "")}" />
                </div>
              </div>
              <div>
                <label class="fw-meta" for="topic-seo-description">SEO description</label>
                <textarea id="topic-seo-description" class="fw-input mt-2" rows="2" maxlength="180">${escapeHtml(existing?.seo_description || "")}</textarea>
              </div>
              <p id="topic-form-error" class="hidden text-sm text-clay" role="alert"></p>
            </div>
            <div class="fw-admin-modal-footer flex justify-end gap-3">
              <button type="button" id="topic-cancel" class="fw-button-ghost">Cancel</button>
              <button type="submit" id="topic-save" class="fw-button">${isEdit ? "Save changes" : "Create topic"}</button>
            </div>
          </form>
        </div>
      </div>`;

    const name = qs("topic-name");
    const slug = qs("topic-slug");
    const form = qs("topic-form");
    const errorEl = qs("topic-form-error");
    let slugTouched = Boolean(existing?.slug);
    slug.addEventListener("input", () => { slugTouched = true; });
    name.addEventListener("input", () => { if (!slugTouched) slug.value = slugify(name.value); });

    // Image source picker (Phase 6O.1)
    const existingCover = existing?.cover_media_id ? findMedia(existing.cover_media_id) : null;
    const coverPicker = window.FWImageSourcePicker?.create({
      container: qs("topic-cover-picker"),
      label: "Cover image",
      valueMode: "media_id",
      initialMediaId: existing?.cover_media_id || "",
      initialUrl: getMediaUrl(existingCover),
      helpText: "Upload a new image, paste an external URL, or choose approved media.",
    });

    const close = () => { root.innerHTML = ""; };
    qs("topic-cancel").addEventListener("click", close);
    const cancelX = qs("topic-cancel-x"); if (cancelX) cancelX.addEventListener("click", close);
    root.querySelector(".modal-backdrop").addEventListener("click", (e) => { if (e.target === e.currentTarget) close(); });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errorEl.classList.add("hidden");
      const coverValue = coverPicker ? coverPicker.getValue() : { mediaId: existing?.cover_media_id || "" };
      const payload = {
        name: name.value.trim(),
        slug: slug.value.trim(),
        description: qs("topic-description").value.trim(),
        parent_topic_id: qs("topic-parent").value || null,
        cover_media_id: coverValue.mediaId || null,
        accent_color: qs("topic-accent").value.trim(),
        seo_title: qs("topic-seo-title").value.trim(),
        seo_description: qs("topic-seo-description").value.trim(),
        canonical_url: qs("topic-canonical").value.trim(),
      };
      const saveBtn = qs("topic-save");
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving...";
      try {
        if (isEdit) {
          await window.adminApi.apiCall(`/admin/topics/${existing.id}`, "PATCH", payload);
          window.adminApi.showToast("Topic updated", "success");
        } else {
          await window.adminApi.apiCall("/admin/topics", "POST", payload);
          window.adminApi.showToast("Topic created", "success");
        }
        close();
        await load();
      } catch (err) {
        errorEl.textContent = err.message || "Unable to save topic.";
        errorEl.classList.remove("hidden");
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? "Save changes" : "Create topic";
      }
    });
  }

  async function load() {
    const list = qs("topics-list");
    if (list) list.innerHTML = '<p class="fw-meta py-8">Loading topics...</p>';
    try {
      const [topicsPayload, mediaPayload] = await Promise.all([
        window.adminApi.apiCall("/admin/topics?limit=100"),
        window.adminApi.apiCall("/admin/media?limit=100").catch(() => ({ data: [] })),
      ]);
      state.items = Array.isArray(topicsPayload.data) ? topicsPayload.data : [];
      state.media = Array.isArray(mediaPayload.data) ? mediaPayload.data : [];
      render();
    } catch (err) {
      if (list) {
        list.innerHTML = `
          <div class="border-b border-ink/15 py-10 dark:border-shell/15">
            <p class="fw-kicker">Unable to load</p>
            <p class="mt-3 font-display text-2xl">${escapeHtml(err.message || "Could not load topics.")}</p>
          </div>`;
      }
      window.adminApi.showToast(err.message || "Unable to load topics", "error");
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const newLink = document.querySelector('a[href="/admin/topics/create"]');
    if (newLink) {
      newLink.addEventListener("click", (e) => { e.preventDefault(); openForm(null); });
    }
    await load();
    if (window.location.pathname.endsWith("/create")) openForm(null);
  });
})();
