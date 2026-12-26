(function () {
  const state = {
    id: null,
    article: null,
    contributors: [],
    topics: [],
    tags: [],
    collections: [],
    media: [],
    blocks: [],
    saving: false,
    slugTouched: false,
  };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  const qs = (id) => document.getElementById(id);

  const slugify = (value) => String(value || "")
    .toLowerCase().trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const label = (value) => String(value || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  function selectedValues(select) {
    if (!select) return [];
    return Array.from(select.selectedOptions || []).map((o) => o.value).filter(Boolean);
  }

  function setSelectedValues(select, values) {
    if (!select) return;
    const set = new Set((values || []).map(String));
    Array.from(select.options || []).forEach((opt) => { opt.selected = set.has(opt.value); });
  }

  function fillSelect(select, items, { includeEmpty = false, emptyLabel = "None" } = {}) {
    if (!select) return;
    const opts = [];
    if (includeEmpty) opts.push(`<option value="">${escapeHtml(emptyLabel)}</option>`);
    for (const item of items) {
      const text = item.name || item.title || item.alt || item.cloudinary_public_id || item.slug || item.id;
      opts.push(`<option value="${escapeHtml(item.id)}">${escapeHtml(text)}</option>`);
    }
    select.innerHTML = opts.join("");
  }

  function setStatus(message) {
    const el = qs("save-status");
    if (el) el.textContent = message;
  }

  function countWords(text) {
    const clean = String(text || "").trim();
    return clean ? clean.split(/\s+/).length : 0;
  }

  function estimateReading() {
    let words = 0;
    for (const b of state.blocks) {
      words += countWords(b.text);
      words += countWords(b.caption);
      words += countWords(b.attribution);
      if (Array.isArray(b.items)) words += b.items.reduce((sum, i) => sum + countWords(i), 0);
    }
    const mins = words ? Math.max(1, Math.ceil(words / 200)) : 0;
    const el = qs("reading-meta");
    if (el) el.textContent = `${words} words · ${mins} min read`;
    return { word_count: words, reading_time: mins };
  }

  function makeBlock(type) {
    return {
      type,
      text: "",
      level: type === "heading" ? 2 : undefined,
      media_id: "",
      caption: "",
      credit: "",
      items: type === "list" ? [""] : [],
      url: "",
      attribution: "",
      recipe_slug: "",
      order: state.blocks.length,
    };
  }

  function normalizeBlock(block) {
    return {
      type: block.type || "paragraph",
      text: block.text || "",
      level: block.type === "heading" ? (Number(block.level) || 2) : undefined,
      media_id: block.media_id || "",
      caption: block.caption || "",
      credit: block.credit || "",
      items: Array.isArray(block.items) ? block.items : (block.type === "list" ? [""] : []),
      url: block.url || "",
      attribution: block.attribution || "",
      recipe_slug: block.recipe_slug || "",
      order: Number(block.order) || 0,
    };
  }

  function blockFieldsHtml(block, index) {
    const type = block.type;
    const mediaOpts = ['<option value="">Select media</option>'].concat(state.media.map((m) => {
      const text = m.alt || m.cloudinary_public_id || m.id;
      return `<option value="${escapeHtml(m.id)}" ${m.id === block.media_id ? "selected" : ""}>${escapeHtml(text)}</option>`;
    })).join("");

    if (type === "paragraph" || type === "pull_quote" || type === "quote" || type === "footnote") {
      return `
        <label class="fw-meta block">Text</label>
        <textarea data-field="text" data-index="${index}" class="fw-input mt-2" rows="${type === "paragraph" ? 5 : 3}">${escapeHtml(block.text || "")}</textarea>
        ${type === "quote" ? `<label class="fw-meta mt-4 block">Attribution</label><input data-field="attribution" data-index="${index}" class="fw-input mt-2" value="${escapeHtml(block.attribution || "")}" />` : ""}
      `;
    }
    if (type === "heading") {
      return `
        <div class="grid gap-4 sm:grid-cols-[120px_1fr]">
          <div>
            <label class="fw-meta block">Level</label>
            <select data-field="level" data-index="${index}" class="fw-input mt-2">
              ${[2,3,4].map((l) => `<option value="${l}" ${Number(block.level) === l ? "selected" : ""}>H${l}</option>`).join("")}
            </select>
          </div>
          <div>
            <label class="fw-meta block">Text</label>
            <input data-field="text" data-index="${index}" class="fw-input mt-2" value="${escapeHtml(block.text || "")}" />
          </div>
        </div>`;
    }
    if (type === "image") {
      const selected = (state.media || []).find((m) => String(m.id) === String(block.media_id || ""));
      const preview = getMediaUrl(selected);
      const selectedName = selected ? (selected.alt || selected.original_filename || selected.cloudinary_public_id || selected.id) : "";
      return `
        <div class="grid gap-4 lg:grid-cols-[180px_minmax(0,1fr)]">
          <div class="min-w-0">
            <div class="aspect-[4/3] overflow-hidden border border-ink/10 bg-ink/5 dark:border-shell/10 dark:bg-shell/5 flex items-center justify-center">
              ${preview ? `<img src="${escapeHtml(preview)}" alt="" class="max-h-full max-w-full object-contain" loading="lazy" />` : `<div class="px-3 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-ink/35 dark:text-shell/35">No image selected</div>`}
            </div>
          </div>
          <div class="min-w-0">
            <p class="fw-meta">Approved media library</p>
            <input type="hidden" data-field="media_id" data-index="${index}" value="${escapeHtml(block.media_id || "")}" />
            <p class="mt-2 text-sm leading-7 text-ink/60 dark:text-shell/60 [overflow-wrap:anywhere]">${selectedName ? `Selected: ${escapeHtml(selectedName)}` : "No approved media selected."}</p>
            <div class="mt-3 flex flex-wrap gap-2">
              <button type="button" class="fw-button px-3 py-2 text-[10px]" data-open-block-media="${index}">${block.media_id ? "Change image" : "Browse media library"}</button>
              ${block.media_id ? `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px]" data-clear-block-media="${index}">Remove</button>` : ""}
            </div>

            <div class="mt-5 grid gap-3 sm:grid-cols-2">
              <div>
                <label class="fw-meta block">Upload new</label>
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="fw-input mt-2" data-block-upload="${index}" />
                <button type="button" class="fw-button-ghost mt-2 px-3 py-2 text-[10px]" data-upload-block-image="${index}">Upload & use</button>
              </div>
              <div>
                <label class="fw-meta block">External image URL</label>
                <input type="url" class="fw-input mt-2" placeholder="https://..." data-block-url="${index}" />
                <button type="button" class="fw-button-ghost mt-2 px-3 py-2 text-[10px]" data-apply-block-url="${index}">Use URL</button>
              </div>
            </div>
            <p class="mt-2 text-xs leading-6 text-ink/45 dark:text-shell/45">Uploads register centrally as pending (usable immediately). External URLs are referenced without Cloudinary upload.</p>
            <p class="mt-1 hidden text-sm text-clay" data-block-error="${index}" role="alert"></p>
          </div>
        </div>
        <div class="mt-4 grid gap-4 sm:grid-cols-2">
          <div><label class="fw-meta block">Caption</label><input data-field="caption" data-index="${index}" class="fw-input mt-2" value="${escapeHtml(block.caption || "")}" /></div>
          <div><label class="fw-meta block">Credit</label><input data-field="credit" data-index="${index}" class="fw-input mt-2" value="${escapeHtml(block.credit || "")}" /></div>
        </div>`;
    }
    if (type === "list") {
      const items = (block.items && block.items.length ? block.items : [""]).map((item, itemIndex) => `
        <div class="flex gap-2">
          <input data-list-item="${index}" data-item-index="${itemIndex}" class="fw-input" value="${escapeHtml(item)}" />
          <button type="button" class="fw-button-ghost px-3" data-remove-list-item="${index}" data-item-index="${itemIndex}">Remove</button>
        </div>`).join("");
      return `
        <label class="fw-meta block">List items</label>
        <div class="mt-2 space-y-2">${items}</div>
        <button type="button" class="fw-button-ghost mt-3" data-add-list-item="${index}">Add item</button>`;
    }
    if (type === "embed") {
      return `<label class="fw-meta block">Embed URL</label><input data-field="url" data-index="${index}" class="fw-input mt-2" value="${escapeHtml(block.url || "")}" />`;
    }
    if (type === "recipe_link") {
      return `<label class="fw-meta block">Recipe slug</label><input data-field="recipe_slug" data-index="${index}" class="fw-input mt-2" value="${escapeHtml(block.recipe_slug || "")}" />`;
    }
    if (type === "divider") {
      return `<p class="text-sm text-ink/55 dark:text-shell/55">A horizontal divider will be rendered.</p>`;
    }
    return `<p class="text-sm text-ink/55 dark:text-shell/55">Unsupported block type.</p>`;
  }

  function renderBlocks() {
    const container = qs("blocks");
    if (!container) return;
    if (!state.blocks.length) {
      container.innerHTML = `<div class="border border-dashed border-ink/20 p-6 text-sm text-ink/55 dark:border-shell/20 dark:text-shell/55">No blocks yet. Add a block to start writing.</div>`;
      estimateReading();
      return;
    }
    container.innerHTML = state.blocks.map((block, index) => `
      <div class="border border-ink/15 p-4 dark:border-shell/15">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="fw-kicker">Block ${index + 1} · ${escapeHtml(label(block.type))}</p>
          <div class="flex gap-2">
            <button type="button" class="fw-button-ghost px-3 py-1" data-move-block="up" data-index="${index}" ${index === 0 ? "disabled" : ""}>Up</button>
            <button type="button" class="fw-button-ghost px-3 py-1" data-move-block="down" data-index="${index}" ${index === state.blocks.length - 1 ? "disabled" : ""}>Down</button>
            <button type="button" class="fw-button-ghost px-3 py-1 text-clay" data-remove-block="${index}">Remove</button>
          </div>
        </div>
        <div class="mt-4">${blockFieldsHtml(block, index)}</div>
      </div>
    `).join("");

    container.querySelectorAll("[data-field]").forEach((el) => {
      const handler = () => {
        const index = Number(el.getAttribute("data-index"));
        const field = el.getAttribute("data-field");
        if (!state.blocks[index]) return;
        let value = el.value;
        if (field === "level") value = Number(value);
        state.blocks[index][field] = value;
        estimateReading();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", handler);
    });

    container.querySelectorAll("[data-remove-block]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const index = Number(btn.getAttribute("data-remove-block"));
        state.blocks.splice(index, 1);
        renderBlocks();
      });
    });

    container.querySelectorAll("[data-move-block]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const index = Number(btn.getAttribute("data-index"));
        const dir = btn.getAttribute("data-move-block");
        const next = dir === "up" ? index - 1 : index + 1;
        if (next < 0 || next >= state.blocks.length) return;
        const tmp = state.blocks[index];
        state.blocks[index] = state.blocks[next];
        state.blocks[next] = tmp;
        renderBlocks();
      });
    });

    container.querySelectorAll("[data-add-list-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const index = Number(btn.getAttribute("data-add-list-item"));
        if (!state.blocks[index]) return;
        if (!Array.isArray(state.blocks[index].items)) state.blocks[index].items = [];
        state.blocks[index].items.push("");
        renderBlocks();
      });
    });

    container.querySelectorAll("[data-remove-list-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const index = Number(btn.getAttribute("data-remove-list-item"));
        const itemIndex = Number(btn.getAttribute("data-item-index"));
        const block = state.blocks[index];
        if (!block || !Array.isArray(block.items)) return;
        block.items.splice(itemIndex, 1);
        if (!block.items.length) block.items.push("");
        renderBlocks();
      });
    });

    container.querySelectorAll("[data-list-item]").forEach((input) => {
      input.addEventListener("input", () => {
        const index = Number(input.getAttribute("data-list-item"));
        const itemIndex = Number(input.getAttribute("data-item-index"));
        if (!state.blocks[index] || !Array.isArray(state.blocks[index].items)) return;
        state.blocks[index].items[itemIndex] = input.value;
        estimateReading();
      });
    });

    // Image block: browse approved media (Phase 6O.2 modal)
    container.querySelectorAll("[data-open-block-media]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const index = Number(btn.getAttribute("data-open-block-media"));
        if (!window.FWMediaLibraryModal || typeof window.FWMediaLibraryModal.open !== "function") {
          window.adminApi.showToast("Media library modal is unavailable.", "error");
          return;
        }
        window.FWMediaLibraryModal.open({
          selectedId: state.blocks[index]?.media_id || "",
          title: "Media Library",
          onSelect: (media) => {
            if (!media || !state.blocks[index]) return;
            if (!state.media.find((m) => String(m.id) === String(media.id))) state.media.unshift(media);
            state.blocks[index].media_id = media.id;
            renderBlocks();
          },
        });
      });
    });
    container.querySelectorAll("[data-clear-block-media]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const index = Number(btn.getAttribute("data-clear-block-media"));
        if (!state.blocks[index]) return;
        state.blocks[index].media_id = "";
        renderBlocks();
      });
    });

    // Image block: upload new (Phase 6O.1 central registration)
    container.querySelectorAll("[data-upload-block-image]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const index = Number(btn.getAttribute("data-upload-block-image"));
        const fileInput = container.querySelector(`[data-block-upload="${index}"]`);
        const errEl = container.querySelector(`[data-block-error="${index}"]`);
        const file = fileInput?.files?.[0];
        if (errEl) { errEl.classList.add("hidden"); errEl.textContent = ""; }
        if (!file) { if (errEl) { errEl.textContent = "Select an image file to upload."; errEl.classList.remove("hidden"); } return; }
        const allowed = ["image/png", "image/jpeg", "image/webp", "image/gif"];
        if (!allowed.includes(file.type)) { if (errEl) { errEl.textContent = "Unsupported file type. Use PNG, JPEG, WEBP, or GIF."; errEl.classList.remove("hidden"); } return; }
        if (file.size > 10 * 1024 * 1024) { if (errEl) { errEl.textContent = "File is too large. Maximum size is 10 MB."; errEl.classList.remove("hidden"); } return; }
        btn.disabled = true; btn.textContent = "Uploading...";
        try {
          const formData = new FormData();
          formData.append("image", file);
          formData.append("source", "admin_editor_upload");
          const res = await fetch(`${window.API_BASE_URL}/admin/media/upload`, {
            method: "POST",
            headers: { ...(localStorage.getItem("adminToken") ? { Authorization: `Bearer ${localStorage.getItem("adminToken")}` } : {}) },
            body: formData,
          });
          const data = await res.json().catch(() => null);
          if (!res.ok) throw new Error((data && data.error && data.error.message) || data?.error || data?.message || "Upload failed.");
          const media = data?.data;
          if (!media?.id) throw new Error("Upload completed but no media record was returned.");
          if (!state.media.find((m) => String(m.id) === String(media.id))) state.media.unshift(media);
          if (state.blocks[index]) state.blocks[index].media_id = media.id;
          renderBlocks();
          window.adminApi.showToast("Image uploaded (pending approval) and selected", "success");
        } catch (err) {
          if (errEl) { errEl.textContent = err.message || "Upload failed."; errEl.classList.remove("hidden"); }
          btn.disabled = false; btn.textContent = "Upload & use";
        }
      });
    });

    // Image block: external URL (Phase 6O.1 - reference record, no Cloudinary upload)
    container.querySelectorAll("[data-apply-block-url]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const index = Number(btn.getAttribute("data-apply-block-url"));
        const input = container.querySelector(`[data-block-url="${index}"]`);
        const errEl = container.querySelector(`[data-block-error="${index}"]`);
        const raw = String(input?.value || "").trim();
        if (errEl) { errEl.classList.add("hidden"); errEl.textContent = ""; }
        if (!/^https?:\/\//i.test(raw)) { if (errEl) { errEl.textContent = "Enter a valid http(s) image URL."; errEl.classList.remove("hidden"); } return; }
        btn.disabled = true; btn.textContent = "Applying...";
        try {
          const id = "external_url_" + btoa(unescape(encodeURIComponent(raw))).replace(/[^a-zA-Z0-9]/g, "").slice(0, 60);
          const res = await window.adminApi.apiCall("/admin/media", "POST", {
            cloudinary_public_id: id,
            secure_url: raw,
            url: raw,
            resource_type: "image",
            source: "external_url",
            approval_status: "approved",
            alt: "",
          });
          const media = res?.data;
          if (!media?.id) throw new Error("The external URL could not be registered as a media reference.");
          if (!state.media.find((m) => String(m.id) === String(media.id))) state.media.unshift(media);
          if (state.blocks[index]) state.blocks[index].media_id = media.id;
          renderBlocks();
          window.adminApi.showToast("External image URL selected", "success");
        } catch (err) {
          if (errEl) { errEl.textContent = err.message || "Unable to use external URL."; errEl.classList.remove("hidden"); }
          btn.disabled = false; btn.textContent = "Use URL";
        }
      });
    });

    estimateReading();
  }

  function collectBlocks() {
    return state.blocks.map((block, index) => {
      const base = { type: block.type, order: index };
      switch (block.type) {
        case "paragraph":
        case "pull_quote":
        case "footnote":
          return { ...base, text: String(block.text || "").trim() };
        case "heading":
          return { ...base, text: String(block.text || "").trim(), level: Number(block.level) || 2 };
        case "image":
          return { ...base, media_id: block.media_id || null, caption: String(block.caption || "").trim(), credit: String(block.credit || "").trim() };
        case "list":
          return { ...base, items: (block.items || []).map((i) => String(i || "").trim()).filter(Boolean) };
        case "quote":
          return { ...base, text: String(block.text || "").trim(), attribution: String(block.attribution || "").trim() };
        case "embed":
          return { ...base, url: String(block.url || "").trim() };
        case "recipe_link":
          return { ...base, recipe_slug: String(block.recipe_slug || "").trim().toLowerCase() };
        case "divider":
          return { ...base };
        default:
          return { ...base, text: String(block.text || "").trim() };
      }
    });
  }

  function collectForm() {
    return {
      title: qs("title").value.trim(),
      slug: qs("slug").value.trim(),
      dek: qs("dek").value.trim(),
      excerpt: qs("excerpt").value.trim(),
      format: qs("format").value,
      body_blocks: collectBlocks(),
      author_ids: selectedValues(qs("author_ids")),
      topic_ids: selectedValues(qs("topic_ids")),
      tag_ids: selectedValues(qs("tag_ids")),
      collection_ids: selectedValues(qs("collection_ids")),
      hero_media_id: qs("hero_media_id").value || null,
      is_featured: qs("is_featured").checked,
      editorial_rank: Number(qs("editorial_rank").value || 0),
      seo_title: qs("seo_title").value.trim(),
      seo_description: qs("seo_description").value.trim(),
      canonical_url: qs("canonical_url").value.trim(),
      social_image_url: qs("social_image_url").value.trim(),
      editorial_notes: qs("editorial_notes").value,
    };
  }

  function populateForm(article) {
    qs("title").value = article.title || "";
    qs("slug").value = article.slug || "";
    qs("dek").value = article.dek || "";
    qs("excerpt").value = article.excerpt || "";
    qs("format").value = article.format || "feature";
    qs("hero_media_id").value = article.hero_media_id || "";
    qs("editorial_rank").value = article.editorial_rank ?? 0;
    qs("is_featured").checked = article.is_featured === true;
    qs("seo_title").value = article.seo_title || "";
    qs("seo_description").value = article.seo_description || "";
    qs("canonical_url").value = article.canonical_url || "";
    qs("social_image_url").value = article.social_image_url || "";
    qs("editorial_notes").value = article.editorial_notes || "";
    setSelectedValues(qs("author_ids"), article.author_ids || []);
    setSelectedValues(qs("topic_ids"), article.topic_ids || []);
    setSelectedValues(qs("tag_ids"), article.tag_ids || []);
    setSelectedValues(qs("collection_ids"), article.collection_ids || []);
    state.blocks = (article.body_blocks || []).map(normalizeBlock).sort((a, b) => a.order - b.order);
    state.slugTouched = true;

    if (state.heroPicker) {
      const heroMedia = article.hero_media_id ? findMedia(article.hero_media_id) : null;
      state.heroPicker.setValue({ mediaId: article.hero_media_id || "", url: getMediaUrl(heroMedia), previewUrl: getMediaUrl(heroMedia) });
      syncHeroHidden();
    }
    if (state.socialImagePicker) {
      state.socialImagePicker.setValue({ url: article.social_image_url || "", mediaId: "", previewUrl: article.social_image_url || "" });
      syncSocialHidden();
    }

    renderBlocks();
    updateWorkflow(article);
    updateHeader(article);
  }

  function updateHeader(article) {
    const title = article?.title || qs("title").value.trim() || "Untitled.";
    qs("editor-title").textContent = title || "Untitled.";
    qs("editor-kicker").textContent = article ? "Edit article" : "New article";
  }

  function updateWorkflow(article) {
    qs("workflow-status").textContent = article?.status ? label(article.status) : "New";
    qs("workflow-revision").textContent = String(article?.revision ?? 0);
    renderWorkflowActions(article);
  }

  function canSubmit(article) { return article && article.status === "draft"; }
  function canReview(article) { return article && article.status === "in_review"; }
  function canPublish(article) { return article && ["draft", "in_review", "scheduled", "archived"].includes(article.status); }
  function canSchedule(article) { return article && ["draft", "in_review"].includes(article.status); }
  function canUnpublish(article) { return article && article.status === "published"; }
  function canArchive(article) { return article && article.status !== "archived"; }
  function canRestore(article) { return article && article.status === "archived"; }

  function renderWorkflowActions(article) {
    const container = qs("workflow-actions");
    if (!container) return;
    const actions = [];
    if (canSubmit(article)) actions.push({ id: "submit-review", label: "Submit for review" });
    if (canReview(article)) actions.push({ id: "approve-review", label: "Approve" });
    if (canReview(article)) actions.push({ id: "reject-review", label: "Reject" });
    if (canPublish(article)) actions.push({ id: "publish-now", label: "Publish" });
    if (canSchedule(article)) actions.push({ id: "schedule-article", label: "Schedule" });
    if (article && article.status === "scheduled") actions.push({ id: "cancel-schedule", label: "Cancel schedule" });
    if (canUnpublish(article)) actions.push({ id: "unpublish-article", label: "Unpublish" });
    if (canArchive(article)) actions.push({ id: "archive-article", label: "Archive" });
    if (canRestore(article)) actions.push({ id: "restore-article", label: "Restore to draft" });

    if (!actions.length) {
      container.innerHTML = `<p class="text-sm text-ink/55 dark:text-shell/55">Save the draft to enable workflow actions.</p>`;
      return;
    }
    container.innerHTML = actions.map((a) => `<button type="button" class="fw-button-ghost" data-action="${a.id}">${escapeHtml(a.label)}</button>`).join("");
    container.querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => handleAction(btn.getAttribute("data-action")));
    });
  }

  function getMediaUrl(media) { return media?.secure_url || media?.url || ""; }
  function findMedia(id) { return (state.media || []).find((m) => String(m.id || m._id) === String(id || "")) || null; }

  function syncHeroHidden() {
    const hidden = qs("hero_media_id");
    if (hidden && state.heroPicker) hidden.value = state.heroPicker.getValue().mediaId || "";
  }
  function syncSocialHidden() {
    const hidden = qs("social_image_url");
    if (hidden && state.socialImagePicker) hidden.value = state.socialImagePicker.getValue().url || "";
  }

  function initImagePickers() {
    const heroContainer = document.getElementById("hero-media-picker");
    if (heroContainer && window.FWImageSourcePicker && !state.heroPicker) {
      const existingHero = state.article?.hero_media_id ? findMedia(state.article.hero_media_id) : null;
      state.heroPicker = window.FWImageSourcePicker.create({
        container: heroContainer,
        label: "Hero image",
        valueMode: "media_id",
        initialMediaId: state.article?.hero_media_id || "",
        initialUrl: getMediaUrl(existingHero),
        helpText: "Upload a new image, paste an external URL, or choose approved media for the article hero.",
        onChange: () => syncHeroHidden(),
      });
      syncHeroHidden();
    }
    const socialContainer = document.getElementById("social-image-picker");
    if (socialContainer && window.FWImageSourcePicker && !state.socialImagePicker) {
      state.socialImagePicker = window.FWImageSourcePicker.create({
        container: socialContainer,
        label: "Social image",
        valueMode: "url",
        initialUrl: state.article?.social_image_url || "",
        initialMediaId: "",
        helpText: "Use a URL, upload a new image, or pick approved media for social previews.",
        onChange: () => syncSocialHidden(),
      });
      syncSocialHidden();
    }
  }

  async function loadReferenceData() {
    const [contributors, topics, tags, collections, media] = await Promise.all([
      window.adminApi.apiCall("/admin/contributors?limit=100").catch(() => ({ data: [] })),
      window.adminApi.apiCall("/admin/topics?limit=100").catch(() => ({ data: [] })),
      window.adminApi.apiCall("/admin/tags?limit=100").catch(() => ({ data: [] })),
      window.adminApi.apiCall("/admin/collections?limit=100").catch(() => ({ data: [] })),
      window.adminApi.apiCall("/admin/media?limit=100").catch(() => ({ data: [] })),
    ]);
    state.contributors = contributors.data || [];
    state.topics = topics.data || [];
    state.tags = tags.data || [];
    state.collections = collections.data || [];
    state.media = media.data || [];

    fillSelect(qs("author_ids"), state.contributors);
    fillSelect(qs("topic_ids"), state.topics);
    fillSelect(qs("tag_ids"), state.tags);
    fillSelect(qs("collection_ids"), state.collections);
    initImagePickers();
  }

  async function refreshMediaOptions() {
    try {
      const mediaPayload = await window.adminApi.apiCall("/admin/media?limit=100");
      state.media = Array.isArray(mediaPayload.data) ? mediaPayload.data : [];
      if (state.heroPicker) state.heroPicker.refreshMedia();
      renderBlocks();
      window.adminApi.showToast("Media options refreshed", "success");
    } catch (err) {
      window.adminApi.showToast(err.message || "Unable to refresh media", "error");
    }
  }

  async function loadArticle() {
    if (!state.id) {
      updateWorkflow(null);
      renderBlocks();
      return;
    }
    setStatus("Loading article...");
    const payload = await window.adminApi.apiCall(`/admin/articles/${state.id}`);
    state.article = payload.data;
    populateForm(state.article);
    setStatus(`Loaded · revision ${state.article.revision}`);
    await loadRevisions();
  }

  async function saveDraft() {
    if (state.saving) return;
    state.saving = true;
    const btn = qs("save-btn");
    btn.disabled = true;
    btn.textContent = "Saving...";
    setStatus("Saving draft...");
    try {
      const payload = collectForm();
      let response;
      if (!state.id) {
        response = await window.adminApi.apiCall("/admin/articles", "POST", payload);
        state.article = response.data;
        state.id = state.article.id;
        const url = new URL(window.location.href);
        url.searchParams.set("id", state.id);
        history.replaceState({}, "", url.toString());
        window.adminApi.showToast("Draft created", "success");
      } else {
        response = await window.adminApi.apiCall(`/admin/articles/${state.id}`, "PATCH", {
          ...payload,
          expected_revision: state.article?.revision,
          note: "Draft saved from editor",
        });
        state.article = response.data;
        window.adminApi.showToast("Draft saved", "success");
      }
      populateForm(state.article);
      setStatus(`Saved · revision ${state.article.revision}`);
      await loadRevisions();
    } catch (err) {
      window.adminApi.showToast(err.message || "Unable to save article", "error");
      setStatus(`Save failed: ${err.message || "unknown error"}`);
      if (err.code === "REVISION_CONFLICT") {
        window.adminApi.showToast("Reload the article to resolve the revision conflict.", "warning");
      }
    } finally {
      state.saving = false;
      btn.disabled = false;
      btn.textContent = "Save draft";
    }
  }

  async function handleAction(action) {
    if (!state.id || !state.article) {
      window.adminApi.showToast("Save the draft before using workflow actions.", "warning");
      return;
    }
    const note = qs("workflow-note").value.trim();
    const expected_revision = state.article.revision;
    try {
      let response;
      if (action === "submit-review") {
        response = await window.adminApi.apiCall(`/admin/articles/${state.id}/submit-review`, "POST", { expected_revision, note });
      } else if (action === "approve-review") {
        response = await window.adminApi.apiCall(`/admin/articles/${state.id}/review`, "POST", { decision: "approve", expected_revision, notes: note });
      } else if (action === "reject-review") {
        response = await window.adminApi.apiCall(`/admin/articles/${state.id}/review`, "POST", { decision: "reject", expected_revision, notes: note });
      } else if (action === "publish-now") {
        response = await window.adminApi.apiCall(`/admin/articles/${state.id}/publish`, "POST", { expected_revision, notes: note });
      } else if (action === "schedule-article") {
        const scheduledAt = qs("schedule-at").value;
        if (!scheduledAt) {
          window.adminApi.showToast("Choose a schedule time first.", "warning");
          return;
        }
        response = await window.adminApi.apiCall(`/admin/articles/${state.id}/schedule`, "POST", { expected_revision, scheduled_at: new Date(scheduledAt).toISOString() });
      } else if (action === "cancel-schedule") {
        response = await window.adminApi.apiCall(`/admin/articles/${state.id}/cancel-schedule`, "POST", { expected_revision });
      } else if (action === "unpublish-article") {
        response = await window.adminApi.apiCall(`/admin/articles/${state.id}/unpublish`, "POST", { expected_revision });
      } else if (action === "archive-article") {
        response = await window.adminApi.apiCall(`/admin/articles/${state.id}/archive`, "POST", { expected_revision });
      } else if (action === "restore-article") {
        response = await window.adminApi.apiCall(`/admin/articles/${state.id}/restore`, "POST", { expected_revision });
      } else {
        return;
      }
      state.article = response.data;
      populateForm(state.article);
      setStatus(`Updated · revision ${state.article.revision}`);
      window.adminApi.showToast("Workflow updated", "success");
      await loadRevisions();
    } catch (err) {
      window.adminApi.showToast(err.message || "Workflow action failed", "error");
      if (err.code === "REVISION_CONFLICT") {
        window.adminApi.showToast("Reload the article to resolve the revision conflict.", "warning");
      }
    }
  }

  async function loadRevisions() {
    const container = qs("revisions-list");
    if (!container) return;
    if (!state.id) {
      container.innerHTML = `<p class="text-ink/50 dark:text-shell/50">No revisions yet.</p>`;
      return;
    }
    try {
      const payload = await window.adminApi.apiCall(`/admin/articles/${state.id}/revisions?limit=10`);
      const items = payload.data || [];
      if (!items.length) {
        container.innerHTML = `<p class="text-ink/50 dark:text-shell/50">No revisions yet.</p>`;
        return;
      }
      container.innerHTML = items.map((rev) => `
        <div class="border-b border-ink/10 pb-3 dark:border-shell/10">
          <div class="flex items-center justify-between gap-3">
            <p class="font-mono text-[9px] uppercase tracking-[0.14em]">Rev ${rev.revision}</p>
            <button type="button" class="font-mono text-[9px] uppercase tracking-[0.14em] text-clay dark:text-saffron" data-restore-revision="${escapeHtml(rev.id)}">Restore</button>
          </div>
          <p class="mt-1 text-sm text-ink/60 dark:text-shell/60">${escapeHtml(rev.note || "No note")}</p>
        </div>
      `).join("");
      container.querySelectorAll("[data-restore-revision]").forEach((btn) => {
        btn.addEventListener("click", () => restoreRevision(btn.getAttribute("data-restore-revision")));
      });
    } catch (err) {
      container.innerHTML = `<p class="text-sm text-clay">${escapeHtml(err.message || "Unable to load revisions.")}</p>`;
    }
  }

  async function restoreRevision(revisionId) {
    if (!state.id || !state.article) return;
    const confirmed = await window.adminApi.confirmModal({
      title: "Restore revision",
      message: "Restore this revision into the current article? This creates a new revision.",
      confirmLabel: "Restore",
    });
    if (!confirmed) return;
    try {
      const response = await window.adminApi.apiCall(`/admin/articles/${state.id}/revisions/${revisionId}/restore`, "POST", {
        expected_revision: state.article.revision,
        note: "Restored from revision history",
      });
      state.article = response.data.article;
      populateForm(state.article);
      setStatus(`Restored · revision ${state.article.revision}`);
      window.adminApi.showToast("Revision restored", "success");
      await loadRevisions();
    } catch (err) {
      window.adminApi.showToast(err.message || "Unable to restore revision", "error");
    }
  }

  function renderPreview() {
    const title = qs("title").value.trim() || "Untitled";
    const dek = qs("dek").value.trim();
    const excerpt = qs("excerpt").value.trim();
    const blocks = collectBlocks();
    const body = blocks.map((block) => {
      switch (block.type) {
        case "paragraph": return `<p class="mb-5 text-base leading-8 text-ink/80 dark:text-shell/80">${escapeHtml(block.text || "")}</p>`;
        case "heading": return `<h${block.level || 2} class="mb-4 mt-8 font-display text-3xl font-medium">${escapeHtml(block.text || "")}</h${block.level || 2}>`;
        case "image": return `<figure class="my-6 border border-ink/10 p-3 dark:border-shell/10"><p class="fw-meta">Image: ${escapeHtml(block.media_id || "none")}</p>${block.caption ? `<figcaption class="mt-2 text-sm">${escapeHtml(block.caption)}</figcaption>` : ""}${block.credit ? `<p class="mt-1 text-xs text-ink/50 dark:text-shell/50">${escapeHtml(block.credit)}</p>` : ""}</figure>`;
        case "pull_quote": return `<blockquote class="my-6 border-l-2 border-clay pl-4 font-display text-2xl dark:border-saffron">${escapeHtml(block.text || "")}</blockquote>`;
        case "quote": return `<blockquote class="my-6 border-l-2 border-ink/20 pl-4 dark:border-shell/20"><p>${escapeHtml(block.text || "")}</p>${block.attribution ? `<cite class="mt-2 block text-sm not-italic text-ink/60 dark:text-shell/60">${escapeHtml(block.attribution)}</cite>` : ""}</blockquote>`;
        case "list": return `<ul class="my-5 list-disc space-y-2 pl-6">${(block.items || []).map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
        case "embed": return `<p class="my-4 fw-meta">Embed: ${escapeHtml(block.url || "")}</p>`;
        case "recipe_link": return `<p class="my-4 fw-meta">Recipe link: ${escapeHtml(block.recipe_slug || "")}</p>`;
        case "footnote": return `<p class="my-4 text-sm text-ink/60 dark:text-shell/60">Footnote: ${escapeHtml(block.text || "")}</p>`;
        case "divider": return `<hr class="my-8 border-ink/15 dark:border-shell/15" />`;
        default: return "";
      }
    }).join("");

    qs("preview-content").innerHTML = `
      <p class="fw-kicker">${escapeHtml(qs("format").value || "feature")}</p>
      <h1 class="mt-3 font-display text-5xl font-medium tracking-[-0.03em]">${escapeHtml(title)}</h1>
      ${dek ? `<p class="mt-4 text-xl leading-8 text-ink/70 dark:text-shell/70">${escapeHtml(dek)}</p>` : ""}
      ${excerpt ? `<p class="mt-4 text-base leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(excerpt)}</p>` : ""}
      <div class="mt-8">${body || '<p class="text-sm text-ink/50 dark:text-shell/50">No content blocks yet.</p>'}</div>
    `;
  }

  function openPreview() {
    renderPreview();
    qs("preview-modal").classList.remove("hidden");
    qs("preview-modal").classList.add("flex");
  }

  function closePreview() {
    qs("preview-modal").classList.add("hidden");
    qs("preview-modal").classList.remove("flex");
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    state.id = params.get("id");

    try {
      await loadReferenceData();
      await loadArticle();
    } catch (err) {
      window.adminApi.showToast(err.message || "Unable to load article editor", "error");
      setStatus(`Load failed: ${err.message || "unknown error"}`);
      renderBlocks();
      updateWorkflow(null);
    }

    const heroField = qs("hero_media_id");
    if (heroField && heroField.parentElement && !qs("refresh-media-btn")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "refresh-media-btn";
      btn.className = "fw-button-ghost mt-2";
      btn.textContent = "Refresh media list";
      btn.addEventListener("click", refreshMediaOptions);
      heroField.parentElement.appendChild(btn);
    }

    const title = qs("title");
    const slug = qs("slug");
    slug.addEventListener("input", () => { state.slugTouched = true; });
    title.addEventListener("input", () => {
      if (!state.slugTouched && !state.id) slug.value = slugify(title.value);
      updateHeader(state.article);
      estimateReading();
    });

    qs("add-block").addEventListener("click", () => {
      const type = qs("block-type").value || "paragraph";
      state.blocks.push(makeBlock(type));
      renderBlocks();
    });

    qs("save-btn").addEventListener("click", saveDraft);
    qs("refresh-revisions").addEventListener("click", loadRevisions);
    qs("preview-btn").addEventListener("click", openPreview);
    qs("close-preview").addEventListener("click", closePreview);
    qs("preview-modal").addEventListener("click", (e) => {
      if (e.target === qs("preview-modal")) closePreview();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closePreview();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveDraft();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
