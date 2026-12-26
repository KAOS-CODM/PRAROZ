(function () {
  const state = {
    pending: {},
    approved: {},
    recipes: [],
    searchQuery: "",
    statusFilter: "pending",
    openKeys: new Set(),
    loading: false,
  };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  const qs = (id) => document.getElementById(id);

  function getGroups() {
    return window.adminCommentAccordions.groupComments({
      pending: state.pending,
      approved: state.approved,
      recipes: state.recipes,
      statusFilter: state.statusFilter,
      query: state.searchQuery,
      openKeys: state.openKeys,
    });
  }

  function updateStats(allGroups) {
    const c = window.adminCommentAccordions.counts(allGroups);
    const pendingEl = qs("stat-pending-comments");
    const approvedEl = qs("stat-approved-comments");
    const totalEl = qs("stat-total-comments");
    if (pendingEl) pendingEl.textContent = String(c.pending);
    if (approvedEl) approvedEl.textContent = String(c.approved);
    if (totalEl) totalEl.textContent = String(c.total);
  }

  function emptyMessage() {
    const q = state.searchQuery.trim();
    if (q) return `No comments match "${q}" for the selected filter.`;
    if (state.statusFilter === "pending") return "New pending comments will appear here for review.";
    if (state.statusFilter === "approved") return "Approved comments will appear here.";
    return "No comments found.";
  }

  function renderComments() {
    // Stats reflect current filter? Better show global counts from all loaded data.
    const allGroups = window.adminCommentAccordions.groupComments({
      pending: state.pending,
      approved: state.approved,
      recipes: state.recipes,
      statusFilter: "all",
      query: "",
      openKeys: new Set(),
    });
    updateStats(allGroups);

    const groups = getGroups();
    const container = qs("comments-accordion-container");
    if (!container) return;
    container.innerHTML = window.adminCommentAccordions.render(groups, {
      statusFilter: state.statusFilter,
      emptyMessage: emptyMessage(),
    });
    window.adminCommentAccordions.bind(container, {
      onToggle: (key) => {
        if (!key) return;
        if (state.openKeys.has(key)) state.openKeys.delete(key);
        else state.openKeys.add(key);
        renderComments();
      },
      onAction: handleCommentAction,
    });
  }

  function setStatusFilter(filter) {
    state.statusFilter = filter;
    document.querySelectorAll("[data-comment-filter]").forEach((btn) => {
      const active = btn.getAttribute("data-comment-filter") === filter;
      btn.setAttribute("aria-pressed", String(active));
      btn.className = active
        ? "fw-button px-3 py-2 text-[10px]"
        : "fw-button-ghost px-3 py-2 text-[10px]";
      btn.style.padding = "0.45rem 0.7rem";
      btn.style.fontSize = "10px";
      btn.style.lineHeight = "1.2";
    });
    renderComments();
  }

  async function handleCommentAction({ action, id, recipeSlug, button }) {
    if (!id || !recipeSlug) {
      window.adminApi.showToast("Missing comment information.", "error");
      return;
    }
    const confirmed = await window.adminApi.confirmModal({
      title:
        action === "approve" ? "Approve comment" :
        action === "disapprove" ? "Move comment to pending" : "Delete comment",
      message:
        action === "approve" ? `Approve this comment on "${recipeSlug}"?` :
        action === "disapprove" ? `Move this comment on "${recipeSlug}" back to pending?` :
        `Delete this comment on "${recipeSlug}" permanently? This cannot be undone.`,
      confirmLabel: action === "delete" ? "Delete" : action === "approve" ? "Approve" : "Move to pending",
      confirmClass: action === "delete" ? "bg-clay text-paper dark:bg-saffron dark:text-night" : "bg-olive text-paper dark:bg-saffron dark:text-night",
    });
    if (!confirmed) return;
    if (button) button.disabled = true;

    try {
      if (action === "approve") {
        await window.adminApi.apiCall("/approve-comment", "POST", { id, recipeSlug });
      } else if (action === "disapprove") {
        await window.adminApi.apiCall("/disapprove-comment", "POST", { id, recipeSlug });
      } else {
        await window.adminApi.apiCall("/delete-comment", "POST", { id, recipeSlug });
      }
      window.adminApi.showToast("Comment updated", "success");
      await fetchComments();
    } catch (error) {
      window.adminApi.showToast(error.message || "Unable to update comment", "error");
      if (button) button.disabled = false;
    }
  }

  async function fetchComments() {
    const container = qs("comments-accordion-container");
    if (container) container.innerHTML = '<p class="fw-meta py-6">Loading comments...</p>';
    try {
      const [pending, approved, approvedRecipes, unapprovedRecipes] = await Promise.all([
        window.adminApi.apiCall("/comments-pending"),
        window.adminApi.apiCall("/comments-approved"),
        window.adminApi.apiCall("/approved-recipes").catch(() => []),
        window.adminApi.apiCall("/unapproved-recipes").catch(() => []),
      ]);
      state.pending = pending && typeof pending === "object" ? pending : {};
      state.approved = approved && typeof approved === "object" ? approved : {};
      const a = Array.isArray(approvedRecipes) ? approvedRecipes : [];
      const u = Array.isArray(unapprovedRecipes) ? unapprovedRecipes : [];
      state.recipes = [...a, ...u];
      renderComments();
    } catch (error) {
      const msg = error.message || "Unable to load comments";
      if (container) container.innerHTML = `<p class="text-sm text-clay">${escapeHtml(msg)}</p>`;
      window.adminApi.showToast(msg, "error");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const search = qs("comments-search");
    if (search) search.addEventListener("input", () => { state.searchQuery = search.value; renderComments(); });
    document.addEventListener("admin:search", (event) => {
      state.searchQuery = event.detail || "";
      if (search) search.value = state.searchQuery;
      renderComments();
    });

    document.querySelectorAll("[data-comment-filter]").forEach((btn) => {
      btn.addEventListener("click", () => setStatusFilter(btn.getAttribute("data-comment-filter") || "pending"));
    });

    const refresh = qs("refresh-comments");
    if (refresh) refresh.addEventListener("click", fetchComments);

    setStatusFilter("pending");
    fetchComments();
  });
})();
