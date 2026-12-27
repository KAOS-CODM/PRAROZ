(function () {
  const GROUPS = ["general", "navigation", "footer", "homepage", "newsletter", "seo", "social"];
  const state = { loaded: null, saving: false, dirty: false };

  const $ = (id) => document.getElementById(id);
  const qa = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const asString = (v) => (typeof v === "string" ? v : v == null ? "" : String(v));
  const clone = (v) => JSON.parse(JSON.stringify(v));

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  function setStatus(message, tone = "muted") {
    const el = $("settings-status");
    if (!el) return;
    el.textContent = message;
    el.className = "text-sm " + (tone === "error" ? "text-clay" : tone === "success" ? "text-olive" : "text-ink/60 dark:text-shell/60");
  }

  function setFeedback(message, type = "info") {
    const box = $("settings-feedback");
    if (!box) return;
    if (!message) {
      box.className = "mt-6 hidden border px-4 py-3 text-sm";
      box.textContent = "";
      return;
    }
    const styles = {
      error: "mt-6 border border-clay/40 bg-clay/10 px-4 py-3 text-sm text-clay",
      success: "mt-6 border border-olive/40 bg-olive/10 px-4 py-3 text-sm text-olive",
      info: "mt-6 border border-ink/15 bg-paper px-4 py-3 text-sm text-ink/70 dark:border-shell/15 dark:bg-night dark:text-shell/70",
    };
    box.className = styles[type] || styles.info;
    box.textContent = message;
  }

  function markDirty(nextDirty = true) {
    state.dirty = Boolean(nextDirty);
    const saveBtn = $("save-settings");
    const discardBtn = $("discard-settings");
    if (saveBtn) saveBtn.disabled = !state.dirty || state.saving;
    if (discardBtn) discardBtn.disabled = !state.dirty || state.saving;
    setStatus(state.dirty ? "Unsaved changes" : "All changes saved", state.dirty ? "error" : "muted");
  }

  function inputValue(id) { return asString($(id)?.value).trim(); }
  function checkboxValue(id) { return Boolean($(id)?.checked); }
  function setInput(id, value) { const el = $(id); if (el) el.value = asString(value); }
  function setCheck(id, value) { const el = $(id); if (el) el.checked = Boolean(value); }

  /* ---------- Navigation ---------- */
  function navRow(item = {}, index = 0) {
    const row = document.createElement("div");
    row.setAttribute("data-nav-row", "");
    row.className = "grid gap-4 border-t border-ink/10 px-4 py-4 first:border-t-0 dark:border-shell/10 md:grid-cols-2";
    row.innerHTML = `
      <label class="block"><span class="fw-meta">Label</span><input data-field="label" type="text" maxlength="40" class="fw-input mt-2" value="${escapeHtml(asString(item.label))}" placeholder="Journal" /></label>
      <label class="block"><span class="fw-meta">Destination</span><input data-field="href" type="text" maxlength="500" class="fw-input mt-2" value="${escapeHtml(asString(item.href))}" placeholder="/articles" /></label>
      <label class="block"><span class="fw-meta">Order</span><input data-field="order" type="number" min="0" max="999" class="fw-input mt-2" value="${escapeHtml(String(Number.isFinite(Number(item.order)) ? Number(item.order) : index))}" /></label>
      <div class="flex flex-wrap items-end gap-4">
        <label class="inline-flex items-center gap-2 pb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink/65 dark:text-shell/65"><input data-field="visible" type="checkbox" class="h-4 w-4" ${item.visible !== false ? "checked" : ""} />Visible</label>
        <div class="pb-2"><button type="button" class="fw-button-ghost" data-action="remove-nav">Remove</button></div>
      </div>`;
    return row;
  }
  function renderNavItems(items) {
    const body = $("nav-items-body");
    body.innerHTML = "";
    const rows = Array.isArray(items) ? items : [];
    if (!rows.length) {
      body.innerHTML = '<p id="nav-empty-row" class="px-4 py-6 text-sm text-ink/55 dark:text-shell/55">No navigation links configured.</p>';
      return;
    }
    rows.forEach((item, i) => body.appendChild(navRow(item, i)));
  }
  function readNavItems() {
    return qa("[data-nav-row]").map((row, index) => ({
      label: asString(row.querySelector('[data-field="label"]')?.value).trim(),
      href: asString(row.querySelector('[data-field="href"]')?.value).trim(),
      order: Number(row.querySelector('[data-field="order"]')?.value || index),
      visible: Boolean(row.querySelector('[data-field="visible"]')?.checked),
    })).filter((item) => item.label || item.href);
  }

  /* ---------- Footer ---------- */
  function footerLinkRow(link = {}, index = 0) {
    const row = document.createElement("div");
    row.setAttribute("data-footer-link-row", "");
    row.className = "grid gap-4 border-t border-ink/10 pt-4 first:border-t-0 dark:border-shell/10 md:grid-cols-2";
    row.innerHTML = `
      <label class="block"><span class="fw-meta">Label</span><input data-field="label" type="text" maxlength="40" class="fw-input mt-2" value="${escapeHtml(asString(link.label))}" /></label>
      <label class="block"><span class="fw-meta">Destination</span><input data-field="href" type="text" maxlength="500" class="fw-input mt-2" value="${escapeHtml(asString(link.href))}" /></label>
      <label class="block"><span class="fw-meta">Order</span><input data-field="order" type="number" min="0" max="999" class="fw-input mt-2" value="${escapeHtml(String(Number.isFinite(Number(link.order)) ? Number(link.order) : index))}" /></label>
      <div class="flex flex-wrap items-end gap-4">
        <label class="inline-flex items-center gap-2 pb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink/65 dark:text-shell/65"><input data-field="visible" type="checkbox" class="h-4 w-4" ${link.visible !== false ? "checked" : ""} />Visible</label>
        <div class="pb-2"><button type="button" class="fw-button-ghost" data-action="remove-footer-link">Remove link</button></div>
      </div>`;
    return row;
  }

  function footerColumnBlock(column = {}, index = 0) {
    const wrap = document.createElement("div");
    wrap.setAttribute("data-footer-column", "");
    wrap.className = "border border-ink/15 bg-paper dark:border-shell/15 dark:bg-night";
    const links = Array.isArray(column.links) ? column.links : [];
    const sectionLabel = asString(column.title).trim() || `Section ${index + 1}`;
    wrap.innerHTML = `
      <div class="flex flex-col gap-4 border-b border-ink/15 px-4 py-4 dark:border-shell/15 sm:flex-row sm:items-end sm:justify-between">
        <div class="min-w-0">
          <p class="font-mono text-[9px] uppercase tracking-[0.16em] text-clay dark:text-saffron">Footer section ${index + 1}</p>
          <p class="mt-2 font-display text-2xl font-medium tracking-[-0.02em] text-ink dark:text-shell">${escapeHtml(sectionLabel)}</p>
        </div>
        <div class="flex flex-wrap gap-3">
          <button type="button" class="fw-button-ghost" data-action="add-footer-link">Add link</button>
          <button type="button" class="fw-button-ghost" data-action="remove-footer-column">Remove section</button>
        </div>
      </div>
      <div class="grid gap-4 px-4 py-4 sm:grid-cols-[1fr_120px]">
        <label class="block"><span class="fw-meta">Section title</span><input data-field="column-title" type="text" maxlength="40" class="fw-input mt-2" value="${escapeHtml(asString(column.title))}" /></label>
        <label class="block"><span class="fw-meta">Order</span><input data-field="column-order" type="number" min="0" max="999" class="fw-input mt-2" value="${escapeHtml(String(Number.isFinite(Number(column.order)) ? Number(column.order) : index))}" /></label>
      </div>
      <div class="border-t border-ink/10 px-4 py-4 dark:border-shell/10">
        <p class="fw-meta">Links</p>
        <div class="mt-3 space-y-3" data-footer-links></div>
      </div>`;
    const linksRoot = wrap.querySelector("[data-footer-links]");
    if (!links.length) {
      const empty = document.createElement("p");
      empty.setAttribute("data-footer-links-empty", "");
      empty.className = "text-sm text-ink/55 dark:text-shell/55";
      empty.textContent = "No links in this section.";
      linksRoot.appendChild(empty);
    } else {
      links.forEach((link, i) => linksRoot.appendChild(footerLinkRow(link, i)));
    }
    return wrap;
  }

  function renderFooterColumns(columns) {
    const root = $("footer-columns");
    root.innerHTML = "";
    const list = Array.isArray(columns) ? columns : [];
    if (!list.length) {
      root.innerHTML = '<p id="footer-columns-empty" class="text-sm text-ink/55 dark:text-shell/55">No footer sections configured.</p>';
      return;
    }
    list.forEach((col, i) => root.appendChild(footerColumnBlock(col, i)));
  }

  function readFooterColumns() {
    return qa("[data-footer-column]").map((col, cIndex) => {
      const title = asString(col.querySelector('[data-field="column-title"]')?.value).trim();
      const order = Number(col.querySelector('[data-field="column-order"]')?.value || cIndex);
      const links = qa("[data-footer-link-row]", col).map((row, lIndex) => ({
        label: asString(row.querySelector('[data-field="label"]')?.value).trim(),
        href: asString(row.querySelector('[data-field="href"]')?.value).trim(),
        order: Number(row.querySelector('[data-field="order"]')?.value || lIndex),
        visible: Boolean(row.querySelector('[data-field="visible"]')?.checked),
      })).filter((link) => link.label || link.href);
      return { title, order, links };
    }).filter((col) => col.title || col.links.length);
  }

  /* ---------- Social ---------- */
  function socialRow(link = {}, index = 0) {
    const row = document.createElement("div");
    row.setAttribute("data-social-row", "");
    row.className = "grid gap-4 border-t border-ink/10 px-4 py-4 first:border-t-0 dark:border-shell/10 md:grid-cols-2";
    row.innerHTML = `
      <label class="block"><span class="fw-meta">Platform</span><input data-field="platform" type="text" maxlength="40" class="fw-input mt-2" value="${escapeHtml(asString(link.platform))}" placeholder="instagram" /></label>
      <label class="block"><span class="fw-meta">Label</span><input data-field="label" type="text" maxlength="60" class="fw-input mt-2" value="${escapeHtml(asString(link.label))}" placeholder="Instagram" /></label>
      <label class="block md:col-span-2"><span class="fw-meta">URL</span><input data-field="url" type="text" maxlength="500" class="fw-input mt-2" value="${escapeHtml(asString(link.url))}" placeholder="https://..." /></label>
      <label class="block"><span class="fw-meta">Order</span><input data-field="order" type="number" min="0" max="999" class="fw-input mt-2" value="${escapeHtml(String(Number.isFinite(Number(link.order)) ? Number(link.order) : index))}" /></label>
      <div class="flex flex-wrap items-end gap-4">
        <label class="inline-flex items-center gap-2 pb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink/65 dark:text-shell/65"><input data-field="visible" type="checkbox" class="h-4 w-4" ${link.visible !== false ? "checked" : ""} />Visible</label>
        <div class="pb-2"><button type="button" class="fw-button-ghost" data-action="remove-social">Remove</button></div>
      </div>`;
    return row;
  }
  function renderSocialLinks(links) {
    const body = $("social-links-body");
    body.innerHTML = "";
    const rows = Array.isArray(links) ? links : [];
    if (!rows.length) {
      body.innerHTML = '<p id="social-empty-row" class="px-4 py-6 text-sm text-ink/55 dark:text-shell/55">No social links configured.</p>';
      return;
    }
    rows.forEach((link, i) => body.appendChild(socialRow(link, i)));
  }
  function readSocialLinks() {
    return qa("[data-social-row]").map((row, index) => ({
      platform: asString(row.querySelector('[data-field="platform"]')?.value).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40),
      label: asString(row.querySelector('[data-field="label"]')?.value).trim(),
      url: asString(row.querySelector('[data-field="url"]')?.value).trim(),
      order: Number(row.querySelector('[data-field="order"]')?.value || index),
      visible: Boolean(row.querySelector('[data-field="visible"]')?.checked),
    })).filter((item) => item.label || item.url || item.platform);
  }

  /* ---------- Form mapping ---------- */
  function getFormData() {
    return {
      general: {
        site_name: inputValue("general-site-name"),
        descriptor: inputValue("general-descriptor"),
        tagline: inputValue("general-tagline"),
        contact_email: inputValue("general-contact-email"),
      },
      navigation: {
        header_items: readNavItems(),
        cta_label: inputValue("nav-cta-label"),
        cta_href: inputValue("nav-cta-href"),
        cta_visible: checkboxValue("nav-cta-visible"),
      },
      footer: {
        description: inputValue("footer-description"),
        columns: readFooterColumns(),
        copyright_text: inputValue("footer-copyright"),
        show_year: checkboxValue("footer-show-year"),
      },
      homepage: {
        hero_kicker: inputValue("home-hero-kicker"),
        hero_title: inputValue("home-hero-title"),
        hero_description: inputValue("home-hero-description"),
        primary_cta_label: inputValue("home-primary-cta-label"),
        primary_cta_href: inputValue("home-primary-cta-href"),
        secondary_cta_label: inputValue("home-secondary-cta-label"),
        secondary_cta_href: inputValue("home-secondary-cta-href"),
        newsletter_kicker: inputValue("home-newsletter-kicker"),
        newsletter_title: inputValue("home-newsletter-title"),
        newsletter_description: inputValue("home-newsletter-description"),
      },
      newsletter: {
        enabled: $("newsletter-enabled").checked,
        headline: inputValue("newsletter-headline"),
        description: inputValue("newsletter-description"),
        cta_label: inputValue("newsletter-cta-label"),
        success_message: inputValue("newsletter-success-message"),
      },
      seo: {
        default_title: inputValue("seo-default-title"),
        title_template: inputValue("seo-title-template"),
        default_description: inputValue("seo-default-description"),
        default_og_image: inputValue("seo-default-og-image"),
      },
      social: { links: readSocialLinks() },
    };
  }

  function populateForm(settings) {
    const g = settings?.general || {};
    const nav = settings?.navigation || {};
    const footer = settings?.footer || {};
    const home = settings?.homepage || {};
    const newsletter = settings?.newsletter || {};
    const seo = settings?.seo || {};
    const social = settings?.social || {};

    setInput("general-site-name", g.site_name);
    setInput("general-descriptor", g.descriptor);
    setInput("general-tagline", g.tagline);
    setInput("general-contact-email", g.contact_email);

    renderNavItems(Array.isArray(nav.header_items) ? nav.header_items : []);
    setInput("nav-cta-label", nav.cta_label);
    setInput("nav-cta-href", nav.cta_href);
    setCheck("nav-cta-visible", nav.cta_visible !== false);

    setInput("footer-description", footer.description);
    setInput("footer-copyright", footer.copyright_text);
    setCheck("footer-show-year", footer.show_year !== false);
    renderFooterColumns(Array.isArray(footer.columns) ? footer.columns : []);

    setInput("home-hero-kicker", home.hero_kicker);
    setInput("home-hero-title", home.hero_title);
    setInput("home-hero-description", home.hero_description);
    setInput("home-primary-cta-label", home.primary_cta_label);
    setInput("home-primary-cta-href", home.primary_cta_href);
    setInput("home-secondary-cta-label", home.secondary_cta_label);
    setInput("home-secondary-cta-href", home.secondary_cta_href);
    setInput("home-newsletter-kicker", home.newsletter_kicker);
    setInput("home-newsletter-title", home.newsletter_title);
    setInput("home-newsletter-description", home.newsletter_description);

    $("newsletter-enabled").checked = newsletter.enabled !== false;
    setInput("newsletter-headline", newsletter.headline);
    setInput("newsletter-description", newsletter.description);
    setInput("newsletter-cta-label", newsletter.cta_label);
    setInput("newsletter-success-message", newsletter.success_message);

    setInput("seo-default-title", seo.default_title);
    setInput("seo-title-template", seo.title_template);
    setInput("seo-default-description", seo.default_description);
    setInput("seo-default-og-image", seo.default_og_image);

    renderSocialLinks(Array.isArray(social.links) ? social.links : []);
  }

  function pickGroups(settings) {
    const out = {};
    GROUPS.forEach((g) => { out[g] = settings?.[g] ? clone(settings[g]) : {}; });
    return out;
  }

  function normalizeForCompare(data) {
    const copy = clone(data);
    copy.navigation.header_items = (copy.navigation.header_items || []).map((item, index) => ({
      label: asString(item.label), href: asString(item.href), order: Number.isFinite(Number(item.order)) ? Number(item.order) : index, visible: Boolean(item.visible),
    }));
    copy.footer.columns = (copy.footer.columns || []).map((col, cIndex) => ({
      title: asString(col.title), order: Number.isFinite(Number(col.order)) ? Number(col.order) : cIndex,
      links: (col.links || []).map((link, lIndex) => ({
        label: asString(link.label), href: asString(link.href), order: Number.isFinite(Number(link.order)) ? Number(link.order) : lIndex, visible: Boolean(link.visible),
      })),
    }));
    copy.social.links = (copy.social.links || []).map((item, index) => ({
      platform: asString(item.platform), label: asString(item.label), url: asString(item.url), order: Number.isFinite(Number(item.order)) ? Number(item.order) : index, visible: Boolean(item.visible),
    }));
    return copy;
  }

  function syncDirty() {
    if (!state.loaded) return;
    const current = normalizeForCompare(getFormData());
    const loaded = normalizeForCompare(pickGroups(state.loaded));
    markDirty(JSON.stringify(current) !== JSON.stringify(loaded));
  }

  function validateClient(payload) {
    if (!payload.general.site_name) return "Site name is required.";
    if (payload.general.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.general.contact_email)) return "Contact email must be a valid email address.";
    if (!payload.newsletter.cta_label) return "Newsletter subscribe button label is required.";
    if (!payload.newsletter.success_message) return "Newsletter success message is required.";
    if (!payload.seo.title_template.includes("%s")) return "SEO title template must include %s.";
    for (const item of payload.navigation.header_items) {
      if (!item.label && !item.href) continue;
      if (!item.label) return "Each navigation link needs a label.";
      if (!item.href) return "Each navigation link needs a destination.";
    }
    for (const col of payload.footer.columns) {
      if (!col.title && !col.links.length) continue;
      if (!col.title) return "Each footer section needs a title.";
      for (const link of col.links) {
        if (!link.label && !link.href) continue;
        if (!link.label) return "Each footer link needs a label.";
        if (!link.href) return "Each footer link needs a destination.";
      }
    }
    for (const link of payload.social.links) {
      if (!link.label && !link.url && !link.platform) continue;
      if (!link.label) return "Each social link needs a label.";
      if (!link.url) return "Each social link needs a URL.";
    }
    return "";
  }

  async function loadSettings() {
    setFeedback("");
    setStatus("Loading settings…");
    try {
      const res = await window.adminApi.apiCall("/admin/settings");
      const data = res.data || {};
      state.loaded = pickGroups(data);
      populateForm(data);
      markDirty(false);
      setStatus("All changes saved");
    } catch (err) {
      console.error(err);
      setFeedback(err.message || "Unable to load settings.", "error");
      setStatus("Could not load settings", "error");
    }
  }

  async function saveSettings() {
    if (state.saving || !state.dirty) return;
    const payload = getFormData();
    const clientError = validateClient(payload);
    if (clientError) {
      setFeedback(clientError, "error");
      window.adminApi.showToast(clientError, "error");
      return;
    }
    state.saving = true;
    markDirty(state.dirty);
    setStatus("Saving…");
    setFeedback("");
    try {
      const res = await window.adminApi.apiCall("/admin/settings", "PUT", payload);
      const saved = res.data || {};
      state.loaded = pickGroups(saved);
      populateForm(saved);
      state.saving = false;
      markDirty(false);
      setFeedback("Settings saved.", "success");
      window.adminApi.showToast("Settings saved", "success");
    } catch (err) {
      console.error(err);
      state.saving = false;
      markDirty(true);
      const details = err.details && typeof err.details === "object" ? Object.values(err.details).flat().join(" ") : (Array.isArray(err.details) ? err.details.join(" ") : "");
      setFeedback(details || err.message || "Unable to save settings.", "error");
      window.adminApi.showToast(err.message || "Unable to save settings", "error");
    }
  }

  function discardChanges() {
    if (!state.loaded) return;
    populateForm(state.loaded);
    markDirty(false);
    setFeedback("Changes discarded.", "info");
  }

  function bindTabs() {
    const tabs = qa("[data-settings-tab]");
    const panels = qa("[data-settings-panel]");
    function activate(name) {
      tabs.forEach((tab) => {
        const active = tab.getAttribute("data-settings-tab") === name;
        tab.classList.toggle("border-clay", active);
        tab.classList.toggle("text-clay", active);
        tab.classList.toggle("dark:border-saffron", active);
        tab.classList.toggle("dark:text-saffron", active);
        tab.classList.toggle("border-transparent", !active);
        tab.classList.toggle("text-ink/55", !active);
        tab.classList.toggle("dark:text-shell/55", !active);
        tab.setAttribute("aria-selected", active ? "true" : "false");
      });
      panels.forEach((panel) => {
        const active = panel.getAttribute("data-settings-panel") === name;
        panel.classList.toggle("hidden", !active);
      });
    }
    tabs.forEach((tab) => tab.addEventListener("click", () => activate(tab.getAttribute("data-settings-tab"))));
    activate("general");
  }

  function bind() {
    $("save-settings").addEventListener("click", saveSettings);
    $("discard-settings").addEventListener("click", discardChanges);
    $("settings-form").addEventListener("input", syncDirty);
    $("settings-form").addEventListener("change", syncDirty);

    $("nav-add-item").addEventListener("click", () => {
      const body = $("nav-items-body");
      const empty = $("nav-empty-row"); if (empty) empty.remove();
      body.appendChild(navRow({ visible: true, order: body.querySelectorAll("[data-nav-row]").length }, body.querySelectorAll("[data-nav-row]").length));
      syncDirty();
    });
    $("nav-items-body").addEventListener("click", (event) => {
      const btn = event.target.closest('[data-action="remove-nav"]');
      if (!btn) return;
      btn.closest("[data-nav-row]")?.remove();
      if (!$("nav-items-body").querySelector("[data-nav-row]")) renderNavItems([]);
      syncDirty();
    });

    $("footer-add-column").addEventListener("click", () => {
      const root = $("footer-columns");
      const empty = $("footer-columns-empty"); if (empty) empty.remove();
      root.appendChild(footerColumnBlock({ title: "", order: root.querySelectorAll("[data-footer-column]").length, links: [] }, root.querySelectorAll("[data-footer-column]").length));
      syncDirty();
    });
    $("footer-columns").addEventListener("click", (event) => {
      const addLink = event.target.closest('[data-action="add-footer-link"]');
      if (addLink) {
        const col = addLink.closest("[data-footer-column]");
        const linksRoot = col.querySelector("[data-footer-links]");
        const empty = linksRoot.querySelector("[data-footer-links-empty]"); if (empty) empty.remove();
        linksRoot.appendChild(footerLinkRow({ visible: true, order: linksRoot.querySelectorAll("[data-footer-link-row]").length }, linksRoot.querySelectorAll("[data-footer-link-row]").length));
        syncDirty();
        return;
      }
      const removeLink = event.target.closest('[data-action="remove-footer-link"]');
      if (removeLink) {
        const linksRoot = removeLink.closest("[data-footer-links]");
        removeLink.closest("[data-footer-link-row]")?.remove();
        if (linksRoot && !linksRoot.querySelector("[data-footer-link-row]")) {
          const empty = document.createElement("p");
          empty.setAttribute("data-footer-links-empty", "");
          empty.className = "text-sm text-ink/55 dark:text-shell/55";
          empty.textContent = "No links in this section.";
          linksRoot.appendChild(empty);
        }
        syncDirty();
        return;
      }
      const removeCol = event.target.closest('[data-action="remove-footer-column"]');
      if (removeCol) {
        removeCol.closest("[data-footer-column]")?.remove();
        if (!$("footer-columns").querySelector("[data-footer-column]")) renderFooterColumns([]);
        syncDirty();
      }
    });

    $("social-add").addEventListener("click", () => {
      const body = $("social-links-body");
      const empty = $("social-empty-row"); if (empty) empty.remove();
      body.appendChild(socialRow({ visible: true, order: body.querySelectorAll("[data-social-row]").length }, body.querySelectorAll("[data-social-row]").length));
      syncDirty();
    });
    $("social-links-body").addEventListener("click", (event) => {
      const btn = event.target.closest('[data-action="remove-social"]');
      if (!btn) return;
      btn.closest("[data-social-row]")?.remove();
      if (!$("social-links-body").querySelector("[data-social-row]")) renderSocialLinks([]);
      syncDirty();
    });

    window.addEventListener("beforeunload", (e) => {
      if (!state.dirty) return;
      e.preventDefault();
      e.returnValue = "";
    });

    bindTabs();
  }

  document.addEventListener("DOMContentLoaded", async () => {
    bind();
    markDirty(false);
    await loadSettings();
  });
})();
