(function () {
  const state = {
    items: [],
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 1,
    filters: { action: "", entity_type: "", entity_id: "" },
  };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  const qs = (id) => document.getElementById(id);

  function formatDate(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  function label(value) {
    return String(value || "").replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function render() {
    const list = qs("audit-list");
    const total = qs("audit-total");
    if (total) total.textContent = `${state.total} ${state.total === 1 ? "event" : "events"}`;
    if (!list) return;

    if (!state.items.length) {
      list.innerHTML = `
        <div class="border-b border-ink/15 py-10 dark:border-shell/15">
          <p class="fw-kicker">No events</p>
          <p class="mt-3 font-display text-2xl">No audit events found.</p>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">Try clearing filters or check back after activity occurs.</p>
        </div>`;
      renderPagination();
      return;
    }

    list.innerHTML = state.items.map((event) => {
      const actor = event.actor_name || event.actor_id || "System";
      const role = event.actor_role ? ` · ${label(event.actor_role)}` : "";
      const entity = [event.entity_type, event.entity_id].filter(Boolean).join(" · ");
      return `
        <article class="border-b border-ink/10 py-5 dark:border-shell/10">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div class="min-w-0">
              <p class="fw-kicker">${escapeHtml(label(event.action || "event"))}</p>
              <p class="mt-2 text-sm text-ink/75 dark:text-shell/75">${escapeHtml(actor)}<span class="text-ink/45 dark:text-shell/45">${escapeHtml(role)}</span></p>
              <p class="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${escapeHtml(entity || "No entity")}</p>
            </div>
            <div class="flex items-start gap-3 sm:text-right">
              <div>
                <p class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${escapeHtml(formatDate(event.created_at))}</p>
                <button type="button" class="fw-button-ghost mt-3" data-view="${escapeHtml(event.id || event._id || "")}">Details</button>
              </div>
            </div>
          </div>
        </article>`;
    }).join("");

    list.querySelectorAll("[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-view");
        const event = state.items.find((e) => String(e.id || e._id) === String(id));
        if (event) openDetails(event);
      });
    });

    renderPagination();
  }

  function renderPagination() {
    const el = qs("audit-pagination");
    if (!el) return;
    el.innerHTML = `
      <p class="fw-meta">Page ${state.page} / ${state.totalPages}</p>
      <div class="flex items-center gap-2">
        <button type="button" class="fw-button-ghost" id="audit-prev" ${state.page <= 1 ? "disabled" : ""}>Previous</button>
        <button type="button" class="fw-button-ghost" id="audit-next" ${state.page >= state.totalPages ? "disabled" : ""}>Next</button>
      </div>`;
    const prev = qs("audit-prev");
    const next = qs("audit-next");
    if (prev) prev.addEventListener("click", () => { if (state.page > 1) load(state.page - 1); });
    if (next) next.addEventListener("click", () => { if (state.page < state.totalPages) load(state.page + 1); });
  }

  function openDetails(event) {
    const root = qs("modal-root");
    if (!root) return;
    const metadata = event.metadata && typeof event.metadata === "object" ? event.metadata : {};
    const metadataText = JSON.stringify(metadata, null, 2);
    root.innerHTML = `
      <div class="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 px-4 py-6 overflow-y-auto">
        <div class="my-8 w-full max-w-2xl border border-ink/20 bg-paper p-6 shadow-2xl dark:border-shell/20 dark:bg-night">
          <div class="flex items-start justify-between gap-4">
            <div>
              <p class="fw-kicker">Audit event</p>
              <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em]">${escapeHtml(label(event.action || "Event"))}</h3>
            </div>
            <button type="button" id="audit-close" class="fw-button-ghost">Close</button>
          </div>
          <dl class="mt-6 grid gap-4 sm:grid-cols-2 text-sm">
            <div><dt class="fw-meta">Actor</dt><dd class="mt-1 text-ink/75 dark:text-shell/75">${escapeHtml(event.actor_name || event.actor_id || "System")}</dd></div>
            <div><dt class="fw-meta">Role</dt><dd class="mt-1 text-ink/75 dark:text-shell/75">${escapeHtml(event.actor_role || "—")}</dd></div>
            <div><dt class="fw-meta">Entity type</dt><dd class="mt-1 text-ink/75 dark:text-shell/75">${escapeHtml(event.entity_type || "—")}</dd></div>
            <div><dt class="fw-meta">Entity ID</dt><dd class="mt-1 break-all font-mono text-xs text-ink/75 dark:text-shell/75">${escapeHtml(event.entity_id || "—")}</dd></div>
            <div class="sm:col-span-2"><dt class="fw-meta">Timestamp</dt><dd class="mt-1 text-ink/75 dark:text-shell/75">${escapeHtml(formatDate(event.created_at))}</dd></div>
          </dl>
          <div class="mt-6">
            <p class="fw-meta">Metadata</p>
            <pre class="mt-2 overflow-x-auto border border-ink/10 bg-shell/20 p-4 text-xs leading-6 text-ink/75 dark:border-shell/10 dark:bg-night/40 dark:text-shell/75">${escapeHtml(metadataText)}</pre>
          </div>
        </div>
      </div>`;
    const close = () => { root.innerHTML = ""; };
    qs("audit-close").addEventListener("click", close);
    root.querySelector(".modal-backdrop").addEventListener("click", (e) => { if (e.target === e.currentTarget) close(); });
  }

  async function load(page = state.page) {
    const list = qs("audit-list");
    if (list) list.innerHTML = '<p class="fw-meta py-8">Loading audit log...</p>';
    state.page = page;
    const params = new URLSearchParams();
    params.set("page", String(state.page));
    params.set("limit", String(state.limit));
    if (state.filters.action) params.set("action", state.filters.action);
    if (state.filters.entity_type) params.set("entity_type", state.filters.entity_type);
    if (state.filters.entity_id) params.set("entity_id", state.filters.entity_id);
    try {
      const payload = await window.adminApi.apiCall(`/admin/audit?${params.toString()}`);
      state.items = Array.isArray(payload.data) ? payload.data : [];
      const p = payload.pagination || {};
      state.total = Number(p.total || 0);
      state.totalPages = Number(p.total_pages || Math.max(1, Math.ceil(state.total / state.limit)));
      state.page = Number(p.page || state.page);
      render();
    } catch (err) {
      if (list) {
        list.innerHTML = `
          <div class="border-b border-ink/15 py-10 dark:border-shell/15">
            <p class="fw-kicker">Unable to load</p>
            <p class="mt-3 font-display text-2xl">${escapeHtml(err.message || "Could not load audit log.")}</p>
          </div>`;
      }
      window.adminApi.showToast(err.message || "Unable to load audit log", "error");
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const form = qs("audit-filters");
    if (form) form.addEventListener("submit", (e) => {
      e.preventDefault();
      state.filters.action = qs("audit-action").value.trim();
      state.filters.entity_type = qs("audit-entity-type").value.trim();
      state.filters.entity_id = qs("audit-entity-id").value.trim();
      load(1);
    });
    const reset = qs("audit-reset");
    if (reset) reset.addEventListener("click", () => {
      qs("audit-action").value = "";
      qs("audit-entity-type").value = "";
      qs("audit-entity-id").value = "";
      state.filters = { action: "", entity_type: "", entity_id: "" };
      load(1);
    });
    await load(1);
  });
})();
