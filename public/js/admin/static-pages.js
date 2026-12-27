(function () {
  const state = { page: 1, limit: 20, q: "", status: "", total: 0, totalPages: 1, loading: false };

  const el = (id) => document.getElementById(id);
  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  function fmtDate(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  function labelStatus(status) {
    return status === "published" ? "Published" : "Draft";
  }

  function statusTone(status) {
    return status === "published"
      ? "border-olive/30 text-olive"
      : "border-ink/20 text-ink/60 dark:border-shell/20 dark:text-shell/60";
  }

  function readParams() {
    const p = new URLSearchParams(window.location.search);
    state.page = Math.max(1, Number(p.get("page")) || 1);
    state.q = p.get("q") || "";
    state.status = p.get("status") || "";
    el("sp-search").value = state.q;
    el("sp-status").value = state.status;
  }

  function writeParams() {
    const p = new URLSearchParams();
    if (state.page > 1) p.set("page", String(state.page));
    if (state.q) p.set("q", state.q);
    if (state.status) p.set("status", state.status);
    const q = p.toString();
    history.replaceState({}, "", `${window.location.pathname}${q ? `?${q}` : ""}`);
  }

  function setFeedback(msg, isError = false) {
    const node = el("sp-feedback");
    if (!node) return;
    node.textContent = msg || "";
    node.className = isError ? "text-sm text-clay" : "text-sm text-ink/60 dark:text-shell/60";
  }

  function render(items) {
    const body = el("sp-table-body");
    el("sp-total").textContent = `${state.total} ${state.total === 1 ? "page" : "pages"}`;
    el("sp-page-info").textContent = `Page ${state.page} of ${state.totalPages}`;
    el("sp-prev").disabled = state.page <= 1;
    el("sp-next").disabled = state.page >= state.totalPages;

    if (!items.length) {
      body.innerHTML = `<tr><td colspan="6" class="px-4 py-10 text-sm text-ink/55 dark:text-shell/55"><p class="fw-kicker">No pages</p><p class="mt-2 font-display text-2xl">No static pages found.</p><p class="mt-2">Create a page or clear filters.</p></td></tr>`;
      return;
    }

    const canPublish = ["administrator", "editor"].includes(window.adminSession?.user?.role);
    body.innerHTML = items.map((page) => `
      <tr>
        <td class="px-4 py-4 align-top">
          <a href="/admin/static-page-editor?id=${encodeURIComponent(page.id)}" class="font-display text-xl leading-tight tracking-[-0.01em] hover:text-clay dark:hover:text-saffron">${escapeHtml(page.title || "Untitled page")}</a>
          ${page.excerpt ? `<p class="mt-1 max-w-xl text-sm leading-6 text-ink/55 dark:text-shell/55">${escapeHtml(page.excerpt)}</p>` : ""}
        </td>
        <td class="px-4 py-4 align-top font-mono text-[10px] uppercase tracking-[0.12em] text-ink/55 dark:text-shell/55">/${escapeHtml(page.slug || "")}</td>
        <td class="px-4 py-4 align-top"><span class="inline-flex border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em] ${statusTone(page.status)}">${escapeHtml(labelStatus(page.status))}</span></td>
        <td class="px-4 py-4 align-top text-sm text-ink/60 dark:text-shell/60">${escapeHtml(fmtDate(page.updated_at))}</td>
        <td class="px-4 py-4 align-top text-sm text-ink/60 dark:text-shell/60">${escapeHtml(fmtDate(page.published_at))}</td>
        <td class="px-4 py-4 align-top">
          <div class="flex flex-wrap gap-2">
            <a href="/admin/static-page-editor?id=${encodeURIComponent(page.id)}" class="fw-button-ghost">Edit</a>
            <a href="/admin/static-page-preview?id=${encodeURIComponent(page.id)}" class="fw-button-ghost" target="_blank" rel="noopener">Preview</a>
            ${canPublish ? (page.status === "published"
              ? `<button type="button" class="fw-button-ghost" data-action="unpublish" data-id="${escapeHtml(page.id)}" data-rev="${escapeHtml(String(page.revision || 0))}" data-title="${escapeHtml(page.title || "this page")}">Unpublish</button>`
              : `<button type="button" class="fw-button-ghost" data-action="publish" data-id="${escapeHtml(page.id)}" data-rev="${escapeHtml(String(page.revision || 0))}" data-title="${escapeHtml(page.title || "this page")}">Publish</button>`) : ""}
          </div>
        </td>
      </tr>
    `).join("");
  }

  async function load() {
    state.loading = true;
    setFeedback("Loading pages…");
    try {
      const params = new URLSearchParams({ page: String(state.page), limit: String(state.limit) });
      if (state.q) params.set("q", state.q);
      if (state.status) params.set("status", state.status);
      const res = await window.adminApi.apiCall(`/admin/static-pages?${params.toString()}`);
      const items = res.data || [];
      const p = res.pagination || {};
      state.total = Number(p.total || items.length || 0);
      state.totalPages = Math.max(1, Number(p.total_pages || 1));
      state.page = Number(p.page || state.page);
      render(items);
      setFeedback("");
      writeParams();
    } catch (err) {
      console.error(err);
      setFeedback(err.message || "Unable to load pages.", true);
      el("sp-table-body").innerHTML = `<tr><td colspan="6" class="px-4 py-8 text-sm text-clay">Could not load pages.</td></tr>`;
    } finally {
      state.loading = false;
    }
  }

  async function onActionClick(event) {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    const id = btn.getAttribute("data-id");
    const expected_revision = Number(btn.getAttribute("data-rev"));
    const title = btn.getAttribute("data-title") || "this page";
    if (!id) return;

    const isPublish = action === "publish";
    const ok = await window.adminApi.confirmModal({
      title: isPublish ? "Publish page" : "Unpublish page",
      message: isPublish ? `Publish “${title}”? It will become eligible for public retrieval.` : `Unpublish “${title}”? It will no longer be publicly retrievable.`,
      confirmLabel: isPublish ? "Publish" : "Unpublish",
      cancelLabel: "Cancel",
    });
    if (!ok) return;

    try {
      await window.adminApi.apiCall(`/admin/static-pages/${encodeURIComponent(id)}/${action}`, "POST", { expected_revision });
      window.adminApi.showToast(isPublish ? "Page published" : "Page unpublished", "success");
      await load();
    } catch (err) {
      window.adminApi.showToast(err.message || "Action failed", "error");
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    readParams();
    el("sp-search").addEventListener("input", (e) => { state.q = e.target.value.trim(); state.page = 1; });
    el("sp-search").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); load(); } });
    el("sp-status").addEventListener("change", (e) => { state.status = e.target.value; state.page = 1; load(); });
    el("sp-refresh").addEventListener("click", () => load());
    el("sp-prev").addEventListener("click", () => { if (state.page > 1) { state.page -= 1; load(); } });
    el("sp-next").addEventListener("click", () => { if (state.page < state.totalPages) { state.page += 1; load(); } });
    el("sp-table-body").addEventListener("click", onActionClick);
    await load();
  });
})();
