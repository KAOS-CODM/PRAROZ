(function () {
  const state = { id: null, page: null, dirty: false, saving: false, blocks: [] };

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  const val = (id) => ($(id)?.value ?? "").trim();
  const setVal = (id, v) => { const n = $(id); if (n) n.value = v ?? ""; };

  function slugify(value) {
    return String(value || "").trim().toLowerCase().replace(/['"]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/-{2,}/g, "-");
  }

  function showFeedback(msg, type = "info") {
    const n = $("editor-feedback");
    if (!n) return;
    n.className = "mt-6 border px-4 py-3 text-sm";
    const map = {
      success: ["border-olive/40", "bg-olive/10", "text-olive"],
      error: ["border-clay/40", "bg-clay/10", "text-clay"],
      warning: ["border-saffron/40", "bg-saffron/10", "text-ink"],
      info: ["border-ink/15", "bg-paper", "text-ink/70", "dark:border-shell/15", "dark:bg-night", "dark:text-shell/70"],
    };
    n.classList.add(...(map[type] || map.info));
    n.textContent = msg;
  }
  function clearFeedback() { const n = $("editor-feedback"); if (n) { n.className = "mt-6 hidden border px-4 py-3 text-sm"; n.textContent = ""; } }

  function setDirty(v) {
    state.dirty = Boolean(v);
    $("editor-meta").textContent = `${state.page?.status || "draft"} · ${state.dirty ? "unsaved changes" : "saved"}${state.page?.revision ? ` · rev ${state.page.revision}` : ""}`;
  }

  function readForm() {
    return {
      title: val("page-title"),
      slug: val("page-slug"),
      excerpt: val("page-excerpt"),
      content_blocks: state.blocks.map((b, i) => normalizeBlockForSave(b, i)),
      featured_media_id: val("page-featured-media-id") || null,
      seo_title: val("page-seo-title"),
      seo_description: val("page-seo-description"),
      social_image_url: val("page-social-image-url"),
      canonical_url: val("page-canonical-url"),
    };
  }

  function normalizeBlockForSave(block, index) {
    const type = block.type;
    const base = { type, order: index };
    if (type === "paragraph") return { ...base, text: block.text || "" };
    if (type === "heading") return { ...base, text: block.text || "", level: Number(block.level) || 2 };
    if (type === "image") return { ...base, media_id: block.media_id || "", caption: block.caption || "", credit: block.credit || "" };
    if (type === "quote") return { ...base, text: block.text || "", attribution: block.attribution || "" };
    if (type === "list") return { ...base, items: String(block.itemsText || "").split("\n").map((s) => s.trim()).filter(Boolean) };
    if (type === "callout") return { ...base, text: block.text || "", variant: block.variant || "note", label: block.label || "" };
    if (type === "link") return { ...base, label: block.label || "", url: block.url || "", text: block.text || "" };
    return { ...base, text: block.text || "" };
  }

  function blockFromSaved(block) {
    const b = { ...block };
    if (b.type === "list") b.itemsText = Array.isArray(b.items) ? b.items.join("\n") : "";
    return b;
  }

  function generatedCanonical() {
    const slug = sanitizeSlug(val("page-slug") || (state.current && state.current.slug) || "");
    if (!slug) return "";
    const origin = window.location.origin;
    return `${origin}/${encodeURIComponent(slug)}`;
  }

  function updateCanonicalHint() {
    const el = $("page-canonical-generated");
    if (el) el.textContent = generatedCanonical() || "Save a slug to generate the canonical URL.";
  }

  function fillForm(page) {
    setVal("page-title", page.title || "");
    setVal("page-slug", page.slug || "");
    setVal("page-excerpt", page.excerpt || "");
    setVal("page-featured-media-id", page.featured_media_id || "");
    setVal("page-seo-title", page.seo_title || "");
    setVal("page-seo-description", page.seo_description || "");
    setVal("page-social-image-url", page.social_image_url || "");
    setVal("page-canonical-url", page.canonical_url || "");
    state.blocks = Array.isArray(page.content_blocks) ? page.content_blocks.map(blockFromSaved) : [];
    renderBlocks();
    updateCanonicalHint();
  }

  function blockFieldsHtml(block, index) {
    const t = block.type;
    const commonTop = `
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/45 dark:text-shell/45">${esc(t)} block</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="fw-button-ghost" data-block-action="up" data-index="${index}">Up</button>
          <button type="button" class="fw-button-ghost" data-block-action="down" data-index="${index}">Down</button>
          <button type="button" class="fw-button-ghost" data-block-action="remove" data-index="${index}">Remove</button>
        </div>
      </div>`;
    const wrap = (inner) => `<div class="border border-ink/15 p-4 dark:border-shell/15" data-block-index="${index}">${commonTop}<div class="mt-4 grid gap-4">${inner}</div></div>`;
    if (t === "paragraph") return wrap(`<label class="block"><span class="fw-meta">Text</span><textarea data-bf="text" rows="5" class="fw-input mt-2">${esc(block.text || "")}</textarea></label>`);
    if (t === "heading") return wrap(`<label class="block"><span class="fw-meta">Level</span><select data-bf="level" class="fw-input mt-2"><option value="2" ${Number(block.level)===2?"selected":""}>H2</option><option value="3" ${Number(block.level)===3?"selected":""}>H3</option><option value="4" ${Number(block.level)===4?"selected":""}>H4</option></select></label><label class="block"><span class="fw-meta">Text</span><input data-bf="text" type="text" class="fw-input mt-2" value="${esc(block.text || "")}" /></label>`);
    if (t === "image") return wrap(`<label class="block"><span class="fw-meta">Media ID</span><input data-bf="media_id" type="text" class="fw-input mt-2" value="${esc(block.media_id || "")}" /></label><label class="block"><span class="fw-meta">Caption</span><input data-bf="caption" type="text" class="fw-input mt-2" value="${esc(block.caption || "")}" /></label><label class="block"><span class="fw-meta">Credit</span><input data-bf="credit" type="text" class="fw-input mt-2" value="${esc(block.credit || "")}" /></label>`);
    if (t === "quote") return wrap(`<label class="block"><span class="fw-meta">Quote text</span><textarea data-bf="text" rows="4" class="fw-input mt-2">${esc(block.text || "")}</textarea></label><label class="block"><span class="fw-meta">Attribution</span><input data-bf="attribution" type="text" class="fw-input mt-2" value="${esc(block.attribution || "")}" /></label>`);
    if (t === "list") return wrap(`<label class="block"><span class="fw-meta">Items (one per line)</span><textarea data-bf="itemsText" rows="5" class="fw-input mt-2">${esc(block.itemsText || "")}</textarea></label>`);
    if (t === "callout") return wrap(`<label class="block"><span class="fw-meta">Variant</span><select data-bf="variant" class="fw-input mt-2"><option value="note" ${block.variant==="note"?"selected":""}>Note</option><option value="info" ${block.variant==="info"?"selected":""}>Info</option><option value="warning" ${block.variant==="warning"?"selected":""}>Warning</option></select></label><label class="block"><span class="fw-meta">Label (optional)</span><input data-bf="label" type="text" class="fw-input mt-2" value="${esc(block.label || "")}" /></label><label class="block"><span class="fw-meta">Text</span><textarea data-bf="text" rows="4" class="fw-input mt-2">${esc(block.text || "")}</textarea></label>`);
    if (t === "link") return wrap(`<label class="block"><span class="fw-meta">Label</span><input data-bf="label" type="text" class="fw-input mt-2" value="${esc(block.label || "")}" /></label><label class="block"><span class="fw-meta">URL</span><input data-bf="url" type="text" class="fw-input mt-2" value="${esc(block.url || "")}" /></label><label class="block"><span class="fw-meta">Supporting text (optional)</span><input data-bf="text" type="text" class="fw-input mt-2" value="${esc(block.text || "")}" /></label>`);
    return wrap(`<p class="text-sm">Unsupported block type.</p>`);
  }

  function renderBlocks() {
    const container = $("blocks-container");
    container.innerHTML = state.blocks.map((b, i) => blockFieldsHtml(b, i)).join("");
    $("blocks-empty").classList.toggle("hidden", state.blocks.length > 0);
  }

  function syncBlocksFromDom() {
    document.querySelectorAll("[data-block-index]").forEach((node) => {
      const index = Number(node.getAttribute("data-block-index"));
      const block = state.blocks[index];
      if (!block) return;
      node.querySelectorAll("[data-bf]").forEach((field) => {
        const key = field.getAttribute("data-bf");
        block[key] = field.type === "checkbox" ? field.checked : field.value;
      });
    });
  }

  function addBlock(type) {
    const base = { type };
    if (type === "heading") { base.level = 2; base.text = ""; }
    if (type === "list") base.itemsText = "";
    if (type === "callout") { base.variant = "note"; base.text = ""; base.label = ""; }
    state.blocks.push(base);
    renderBlocks();
    setDirty(true);
  }

  function moveBlock(index, dir) {
    const next = index + dir;
    if (next < 0 || next >= state.blocks.length) return;
    const [item] = state.blocks.splice(index, 1);
    state.blocks.splice(next, 0, item);
    renderBlocks();
    setDirty(true);
  }

  function removeBlock(index) {
    state.blocks.splice(index, 1);
    renderBlocks();
    setDirty(true);
  }

  async function loadPage() {
    const id = new URLSearchParams(window.location.search).get("id");
    if (!id) {
      state.page = { status: "draft", revision: 0 };
      renderBlocks();
      setDirty(false);
      return;
    }
    const res = await window.adminApi.apiCall(`/admin/static-pages/${encodeURIComponent(id)}`);
    state.id = id;
    state.page = res.data;
    $("editor-heading").textContent = state.page.title || "Edit page";
    fillForm(state.page);
    setDirty(false);
    updateActionButtons();
    await loadRevisions();
  }

  function updateActionButtons() {
    const status = state.page?.status || "draft";
    $("btn-publish").classList.toggle("hidden", status === "published");
    $("btn-unpublish").classList.toggle("hidden", status !== "published");
    $("btn-save").textContent = status === "published" ? "Save changes" : "Save draft";
  }

  async function saveDraft({ silent = false } = {}) {
    if (state.saving) return null;
    syncBlocksFromDom();
    const payload = readForm();
    if (!payload.title) { showFeedback("Title is required.", "error"); throw new Error("Title is required."); }
    if (!payload.slug) payload.slug = slugify(payload.title);

    state.saving = true;
    clearFeedback();
    try {
      let res;
      if (!state.id) {
        res = await window.adminApi.apiCall("/admin/static-pages", "POST", payload);
        state.id = res.data.id;
        state.page = res.data;
        history.replaceState({}, "", `${window.location.pathname}?id=${encodeURIComponent(state.id)}`);
      } else {
        res = await window.adminApi.apiCall(`/admin/static-pages/${encodeURIComponent(state.id)}`, "PUT", {
          ...payload,
          expected_revision: state.page?.revision,
        });
        state.page = res.data;
      }
      $("editor-heading").textContent = state.page.title || "Edit page";
      fillForm(state.page);
      setDirty(false);
      updateActionButtons();
      await loadRevisions();
      if (!silent) { window.adminApi.showToast("Page saved", "success"); showFeedback("Saved.", "success"); }
      return state.page;
    } catch (err) {
      showFeedback(err.message || "Unable to save page.", "error");
      window.adminApi.showToast(err.message || "Unable to save page", "error");
      throw err;
    } finally {
      state.saving = false;
    }
  }

  async function publish() {
    if (!state.id) await saveDraft({ silent: true });
    else if (state.dirty) await saveDraft({ silent: true });
    const ok = await window.adminApi.confirmModal({ title: "Publish page", message: "Publish this page? It will become eligible for public retrieval by slug.", confirmLabel: "Publish", cancelLabel: "Cancel" });
    if (!ok) return;
    try {
      const res = await window.adminApi.apiCall(`/admin/static-pages/${encodeURIComponent(state.id)}/publish`, "POST", { expected_revision: state.page?.revision });
      state.page = res.data;
      fillForm(state.page);
      setDirty(false);
      updateActionButtons();
      await loadRevisions();
      window.adminApi.showToast("Page published", "success");
      showFeedback("Page published.", "success");
    } catch (err) { showFeedback(err.message || "Publish failed.", "error"); }
  }

  async function unpublish() {
    const ok = await window.adminApi.confirmModal({ title: "Unpublish page", message: "Unpublish this page? It will no longer be publicly retrievable.", confirmLabel: "Unpublish", cancelLabel: "Cancel" });
    if (!ok) return;
    try {
      const res = await window.adminApi.apiCall(`/admin/static-pages/${encodeURIComponent(state.id)}/unpublish`, "POST", { expected_revision: state.page?.revision });
      state.page = res.data;
      fillForm(state.page);
      setDirty(false);
      updateActionButtons();
      await loadRevisions();
      window.adminApi.showToast("Page unpublished", "success");
      showFeedback("Page unpublished.", "success");
    } catch (err) { showFeedback(err.message || "Unpublish failed.", "error"); }
  }

  async function preview() {
    try {
      if (!state.id || state.dirty) {
        const ok = await window.adminApi.confirmModal({ title: "Save before preview", message: "Preview shows the saved version. Save current changes before previewing?", confirmLabel: "Save and preview", cancelLabel: "Cancel" });
        if (!ok) return;
        await saveDraft({ silent: true });
      }
      window.open(`/admin/static-page-preview?id=${encodeURIComponent(state.id)}`, "_blank", "noopener");
    } catch (_e) { /* saveDraft already surfaced */ }
  }

  async function loadRevisions() {
    const node = $("revisions-list");
    if (!state.id) { node.innerHTML = "Save the page to see revisions."; return; }
    try {
      const res = await window.adminApi.apiCall(`/admin/static-pages/${encodeURIComponent(state.id)}/revisions?limit=10`);
      const items = res.data || [];
      if (!items.length) { node.innerHTML = "No revisions yet."; return; }
      node.innerHTML = items.map((r) => `
        <div class="border-t border-ink/10 pt-3 dark:border-shell/10">
          <p class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">Revision ${esc(String(r.revision))}</p>
          <p class="mt-1 text-sm">${esc(r.note || "Saved")}</p>
          <p class="mt-1 text-xs text-ink/45 dark:text-shell/45">${esc(r.editor_name || "")} · ${esc(new Date(r.created_at).toLocaleString())}</p>
        </div>
      `).join("");
    } catch (_e) {
      node.innerHTML = "Unable to load revisions.";
    }
  }

  function bind() {
    $("btn-add-block").addEventListener("click", () => { syncBlocksFromDom(); addBlock($("new-block-type").value); });
    $("btn-save").addEventListener("click", () => saveDraft());
    $("btn-publish").addEventListener("click", publish);
    $("btn-unpublish").addEventListener("click", unpublish);
    $("btn-preview").addEventListener("click", preview);
    $("btn-refresh-revisions").addEventListener("click", loadRevisions);
    $("page-title").addEventListener("input", () => { if (!state.id && !val("page-slug")) setVal("page-slug", slugify(val("page-title"))); setDirty(true); });
    ["page-slug","page-excerpt","page-featured-media-id","page-seo-title","page-seo-description","page-social-image-url","page-canonical-url"].forEach((id) => $(id).addEventListener("input", () => { setDirty(true); if (id === 'page-slug') updateCanonicalHint(); }));
    $("blocks-container").addEventListener("input", () => setDirty(true));
    $("blocks-container").addEventListener("click", (event) => {
      const btn = event.target.closest("[data-block-action]");
      if (!btn) return;
      syncBlocksFromDom();
      const index = Number(btn.getAttribute("data-index"));
      const action = btn.getAttribute("data-block-action");
      if (action === "remove") removeBlock(index);
      if (action === "up") moveBlock(index, -1);
      if (action === "down") moveBlock(index, 1);
    });
    window.addEventListener("beforeunload", (e) => { if (!state.dirty) return; e.preventDefault(); e.returnValue = ""; });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    bind();
    try {
      await loadPage();
      clearFeedback();
    } catch (err) {
      console.error(err);
      showFeedback(err.message || "Unable to load page.", "error");
    }
  });
})();
