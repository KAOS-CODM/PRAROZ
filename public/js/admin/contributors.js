(function () {
  const state = { items: [], media: [] };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  const slugify = (value) => String(value || "")
    .toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");

  const qs = (id) => document.getElementById(id);

  function render() {
    const list = qs("contributors-list");
    const total = qs("contributors-total");
    if (total) total.textContent = `${state.items.length} ${state.items.length === 1 ? "contributor" : "contributors"}`;
    if (!list) return;

    if (!state.items.length) {
      list.innerHTML = `
        <div class="border-b border-ink/15 py-10 dark:border-shell/15">
          <p class="fw-kicker">No contributors</p>
          <p class="mt-3 font-display text-2xl">No contributors yet.</p>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">Add writers and voices to the editorial desk.</p>
        </div>`;
      return;
    }

    list.innerHTML = state.items.map((c) => `
      <article class="flex flex-col gap-3 border-b border-ink/10 py-5 sm:flex-row sm:items-start sm:justify-between dark:border-shell/10">
        <div>
          <p class="fw-kicker">Contributor</p>
          <h3 class="mt-2 font-display text-2xl font-medium tracking-[-0.01em]">${escapeHtml(c.name || "Untitled")}</h3>
          <p class="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">/${escapeHtml(c.slug || "")}${c.location ? ` · ${escapeHtml(c.location)}` : ""}</p>
          ${c.bio ? `<p class="mt-3 max-w-3xl text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(c.bio)}</p>` : ""}
          <p class="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${Number(c.article_count || 0)} articles · ${Number(c.published_count || 0)} published</p>
        </div>
        <div class="flex gap-2">
          <button type="button" class="fw-button-ghost" data-view="${escapeHtml(c.id)}">View</button>
          <button type="button" class="fw-button-ghost" data-edit="${escapeHtml(c.id)}">Edit</button>
          <button type="button" class="fw-button-ghost text-clay dark:text-saffron" data-delete="${escapeHtml(c.id)}">Delete</button>
        </div>
      </article>
    `).join("");

    list.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = state.items.find((x) => x.id === btn.getAttribute("data-edit"));
        if (item) openForm(item);
      });
    });
    list.querySelectorAll("[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = state.items.find((x) => x.id === btn.getAttribute("data-view"));
        if (item) openView(item);
      });
    });
    list.querySelectorAll("[data-delete]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const item = state.items.find((x) => x.id === btn.getAttribute("data-delete"));
        if (!item) return;
        const count = Number(item.article_count || 0);
        const msg = count > 0
          ? `Delete contributor "${item.name}"? They are linked to ${count} article(s). You will be asked to reassign articles before deletion.`
          : `Delete contributor "${item.name}"? This cannot be undone.`;
        if (!window.confirm(msg)) return;
        try {
          await window.adminApi.apiCall(`/admin/contributors/${item.id}`, 'DELETE');
          window.adminApi.showToast('Contributor deleted', 'success');
          await load();
        } catch (err) {
          if (err?.code === 'CONTRIBUTOR_IN_USE' || /reassign/i.test(err?.message || '')) {
            const others = state.items.filter((c) => c.id !== item.id);
            if (!others.length) {
              window.adminApi.showToast('Cannot delete: contributor has linked articles and no other contributor exists for reassignment.', 'error');
              return;
            }
            const options = others.map((c, i) => `${i + 1}. ${c.name} (${c.slug || c.id})`).join('\n');
            const answer = window.prompt(`Reassign ${count} article(s) before deleting "${item.name}". Enter the number of the contributor to reassign to:\n\n${options}`);
            if (!answer) return;
            const idx = Number(String(answer).trim()) - 1;
            const target = others[idx];
            if (!target) { window.adminApi.showToast('Invalid reassignment selection', 'error'); return; }
            if (!window.confirm(`Reassign articles from "${item.name}" to "${target.name}" and delete "${item.name}"?`)) return;
            try {
              await window.adminApi.apiCall(`/admin/contributors/${item.id}?reassign_to=${encodeURIComponent(target.id)}`, 'DELETE');
              window.adminApi.showToast('Contributor reassigned and deleted', 'success');
              await load();
            } catch (e2) {
              window.adminApi.showToast(e2.message || 'Unable to delete contributor', 'error');
            }
            return;
          }
          window.adminApi.showToast(err.message || 'Unable to delete contributor', 'error');
        }
      });
    });
  }

  function getMediaUrl(media) { return media?.secure_url || media?.url || ""; }
  function findMedia(id) { return (state.media || []).find((m) => String(m.id || m._id) === String(id || "")) || null; }

  function openView(c) {
    const root = qs("modal-root");
    if (!root) return;
    const social = (c.social_links || []).map((l) => `
      <li><a class="underline decoration-ink/20 underline-offset-4 hover:text-clay dark:hover:text-saffron" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.platform)}</a>${l.verified ? ' <span class="fw-meta">(verified)</span>' : ""}</li>
    `).join("");
    root.innerHTML = `
      <div class="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 px-4 py-6 overflow-y-auto">
        <div class="my-8 w-full max-w-2xl border border-ink/20 bg-paper p-6 shadow-2xl dark:border-shell/20 dark:bg-night">
          <p class="fw-kicker">Contributor</p>
          <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em]">${escapeHtml(c.name || "")}</h3>
          <p class="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">/${escapeHtml(c.slug || "")}${c.location ? ` · ${escapeHtml(c.location)}` : ""}</p>
          ${c.bio ? `<p class="mt-5 text-sm leading-7 text-ink/70 dark:text-shell/70">${escapeHtml(c.bio)}</p>` : '<p class="mt-5 text-sm text-ink/50 dark:text-shell/50">No biography yet.</p>'}
          <div class="mt-5 grid gap-4 sm:grid-cols-2">
            <div><p class="fw-meta">Expertise</p><p class="mt-2 text-sm">${(c.expertise || []).length ? escapeHtml(c.expertise.join(", ")) : "—"}</p></div>
            <div><p class="fw-meta">Publication</p><p class="mt-2 text-sm">${escapeHtml(c.publication || "FOODWAYS")}</p></div>
          </div>
          <div class="mt-5"><p class="fw-meta">Social links</p>${social ? `<ul class="mt-2 space-y-1 text-sm">${social}</ul>` : '<p class="mt-2 text-sm">—</p>'}</div>
          <div class="mt-6 flex justify-end gap-3">
            <button type="button" id="view-close" class="fw-button-ghost">Close</button>
            <button type="button" id="view-edit" class="fw-button">Edit</button>
          </div>
        </div>
      </div>`;
    const close = () => { root.innerHTML = ""; };
    qs("view-close").addEventListener("click", close);
    root.querySelector(".modal-backdrop").addEventListener("click", (e) => { if (e.target === e.currentTarget) close(); });
    qs("view-edit").addEventListener("click", () => { close(); openForm(c); });
  }

  function parseExpertise(value) {
    return String(value || "").split(",").map((s) => s.trim()).filter(Boolean);
  }

  function socialLinksToText(links) {
    return (links || []).map((l) => `${l.platform || ""}|${l.url || ""}${l.verified ? "|verified" : ""}`).join("\n");
  }

  function parseSocialLinks(text) {
    return String(text || "").split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
      const [platform, url, verifiedFlag] = line.split("|").map((s) => (s || "").trim());
      return { platform, url, verified: verifiedFlag === "verified" || verifiedFlag === "true" };
    }).filter((l) => l.platform && l.url);
  }

  function openForm(existing) {
    const root = qs("modal-root");
    if (!root) return;
    const isEdit = Boolean(existing);
    root.innerHTML = `
      <div class="modal-backdrop fw-admin-modal-overlay" data-modal-backdrop>
        <div class="fw-admin-modal-panel" role="dialog" aria-modal="true" aria-label="${isEdit ? "Edit contributor" : "Create contributor"}">
          <div class="fw-admin-modal-header flex items-start justify-between gap-4">
            <div class="min-w-0">
              <p class="fw-kicker">${isEdit ? "Edit contributor" : "New contributor"}</p>
              <h3 class="mt-2 font-display text-3xl font-medium tracking-[-0.02em]">${isEdit ? "Edit contributor" : "Create a contributor"}</h3>
            </div>
            <button type="button" id="contrib-cancel-x" class="fw-button-ghost px-3 py-2 text-[10px]" aria-label="Close">Close</button>
          </div>
          <form id="contrib-form" class="fw-admin-modal-form">
            <div class="fw-admin-modal-body space-y-4">
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="fw-meta" for="contrib-name">Name</label>
                  <input id="contrib-name" class="fw-input mt-2" required maxlength="120" value="${escapeHtml(existing?.name || "")}" />
                </div>
                <div>
                  <label class="fw-meta" for="contrib-slug">Slug</label>
                  <input id="contrib-slug" class="fw-input mt-2" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value="${escapeHtml(existing?.slug || "")}" />
                </div>
              </div>
              <div>
                <label class="fw-meta" for="contrib-bio">Biography</label>
                <textarea id="contrib-bio" class="fw-input mt-2" rows="5" maxlength="2000">${escapeHtml(existing?.bio || "")}</textarea>
              </div>
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="fw-meta" for="contrib-location">Location</label>
                  <input id="contrib-location" class="fw-input mt-2" maxlength="120" value="${escapeHtml(existing?.location || "")}" />
                </div>
                <div>
                  <label class="fw-meta" for="contrib-expertise">Expertise (comma separated)</label>
                  <input id="contrib-expertise" class="fw-input mt-2" value="${escapeHtml((existing?.expertise || []).join(", "))}" />
                </div>
              </div>
              <div>
                <div id="contrib-portrait-picker"></div>
              </div>
              <div>
                <label class="fw-meta" for="contrib-social">Social links (one per line: platform|url|verified)</label>
                <textarea id="contrib-social" class="fw-input mt-2 font-mono text-xs" rows="4" placeholder="instagram|https://instagram.com/name|verified">${escapeHtml(socialLinksToText(existing?.social_links || []))}</textarea>
              </div>
              <p id="contrib-form-error" class="hidden text-sm text-clay" role="alert"></p>
            </div>
            <div class="fw-admin-modal-footer flex justify-end gap-3">
              <button type="button" id="contrib-cancel" class="fw-button-ghost">Cancel</button>
              <button type="submit" id="contrib-save" class="fw-button">${isEdit ? "Save changes" : "Create contributor"}</button>
            </div>
          </form>
        </div>
      </div>`;

    const name = qs("contrib-name");
    const slug = qs("contrib-slug");
    const form = qs("contrib-form");
    const errorEl = qs("contrib-form-error");
    let slugTouched = Boolean(existing?.slug);
    slug.addEventListener("input", () => { slugTouched = true; });
    name.addEventListener("input", () => { if (!slugTouched) slug.value = slugify(name.value); });

    const existingPortrait = existing?.portrait_media_id ? findMedia(existing.portrait_media_id) : null;
    const portraitPicker = window.FWImageSourcePicker?.create({
      container: qs("contrib-portrait-picker"),
      label: "Portrait image",
      valueMode: "media_id",
      initialMediaId: existing?.portrait_media_id || "",
      initialUrl: getMediaUrl(existingPortrait),
      helpText: "Upload a new image, paste an external URL, or choose approved media.",
    });

    const close = () => { root.innerHTML = ""; };
    qs("contrib-cancel").addEventListener("click", close);
    const cancelX = qs("contrib-cancel-x"); if (cancelX) cancelX.addEventListener("click", close);
    root.querySelector(".modal-backdrop").addEventListener("click", (e) => { if (e.target === e.currentTarget) close(); });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errorEl.classList.add("hidden");
      const portraitValue = portraitPicker ? portraitPicker.getValue() : { mediaId: existing?.portrait_media_id || "" };
      const payload = {
        name: name.value.trim(),
        slug: slug.value.trim(),
        bio: qs("contrib-bio").value.trim(),
        location: qs("contrib-location").value.trim(),
        portrait_media_id: portraitValue.mediaId || null,
        expertise: parseExpertise(qs("contrib-expertise").value),
        social_links: parseSocialLinks(qs("contrib-social").value),
        publication: "FOODWAYS",
      };
      const saveBtn = qs("contrib-save");
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving...";
      try {
        if (isEdit) {
          await window.adminApi.apiCall(`/admin/contributors/${existing.id}`, "PATCH", payload);
          window.adminApi.showToast("Contributor updated", "success");
        } else {
          await window.adminApi.apiCall("/admin/contributors", "POST", payload);
          window.adminApi.showToast("Contributor created", "success");
        }
        close();
        await load();
      } catch (err) {
        errorEl.textContent = err.message || "Unable to save contributor.";
        errorEl.classList.remove("hidden");
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? "Save changes" : "Create contributor";
      }
    });
  }

  async function load() {
    const list = qs("contributors-list");
    if (list) list.innerHTML = '<p class="fw-meta py-8">Loading contributors...</p>';
    try {
      const [contributorsPayload, mediaPayload] = await Promise.all([
        window.adminApi.apiCall("/admin/contributors?limit=100"),
        window.adminApi.apiCall("/admin/media?limit=100").catch(() => ({ data: [] })),
      ]);
      state.items = Array.isArray(contributorsPayload.data) ? contributorsPayload.data : [];
      state.media = Array.isArray(mediaPayload.data) ? mediaPayload.data : [];
      render();
    } catch (err) {
      if (list) {
        list.innerHTML = `
          <div class="border-b border-ink/15 py-10 dark:border-shell/15">
            <p class="fw-kicker">Unable to load</p>
            <p class="mt-3 font-display text-2xl">${escapeHtml(err.message || "Could not load contributors.")}</p>
          </div>`;
      }
      window.adminApi.showToast(err.message || "Unable to load contributors", "error");
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const newLink = document.querySelector('a[href="/admin/contributors/create"]');
    if (newLink) {
      newLink.addEventListener("click", (e) => { e.preventDefault(); openForm(null); });
    }
    await load();
    if (window.location.pathname.endsWith("/create")) openForm(null);
  });
})();
