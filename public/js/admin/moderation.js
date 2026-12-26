(function () {
  const state = {
    view: "pending-recipes",
    pendingRecipes: [],
    approvedRecipes: [],
    pendingComments: {},
    approvedComments: {},
    commentFilter: "pending",
    commentOpenKeys: new Set(),
    me: null,
  };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  const qs = (id) => document.getElementById(id);
  const FALLBACK_RECIPE_IMAGE = "/images/download.webp";

  function bindImageFallbacks(container) {
    if (!container) return;
    container.querySelectorAll("img[data-fallback='true']").forEach((img) => {
      const applyFallback = () => {
        if (img.dataset.fallbackApplied === "true") {
          img.style.visibility = "hidden";
          return;
        }
        img.dataset.fallbackApplied = "true";
        img.src = FALLBACK_RECIPE_IMAGE;
      };
      img.addEventListener("error", applyFallback);
      // Handle images that already failed before listener attached.
      if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) {
        applyFallback();
      }
    });
  }

  function formatDate(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function formatList(items) {
    if (Array.isArray(items)) return items.filter(Boolean).map(String);
    if (typeof items === "string" && items.trim()) return [items.trim()];
    return [];
  }

  function canDelete() {
    return state.me && state.me.role === "administrator";
  }

  function setView(view) {
    state.view = view;
    ["pending-recipes", "approved-recipes", "comments"].forEach((name) => {
      const panel = qs(`moderation-${name}`);
      if (panel) panel.classList.toggle("hidden", name !== view);
    });
    document.querySelectorAll("[data-view]").forEach((btn) => {
      const active = btn.getAttribute("data-view") === view;
      btn.style.borderBottom = active ? "1px solid currentColor" : "1px solid transparent";
      btn.style.opacity = active ? "1" : "0.65";
    });
  }

  function recipeCard(recipe, type) {
    const id = String(recipe.id || recipe._id || "");
    const name = recipe.name || recipe.title || "Untitled recipe";
    const image = recipe.image || recipe.imageUrl || recipe.thumbnail || FALLBACK_RECIPE_IMAGE;
    const description = recipe.description || "No description provided.";
    const category = recipe.category || "Uncategorized";
    const isApproved = type === "approved";
    return `
      <article class="flex min-w-0 flex-col border border-ink/10 bg-paper/40 dark:border-shell/10 dark:bg-night/20">
        <div class="w-full overflow-hidden bg-ink/5 dark:bg-shell/5" style="aspect-ratio:4/3;">
          <img src="${escapeHtml(String(image))}" alt="${escapeHtml(name)}" class="block h-full w-full object-cover" loading="lazy" data-fallback="true" />
        </div>
        <div class="flex min-w-0 flex-1 flex-col p-4">
          <div class="flex items-start justify-between gap-2">
            <p class="fw-kicker min-w-0 break-words">${escapeHtml(category)}</p>
            <span class="fw-meta shrink-0">${isApproved ? "Approved" : "Pending"}</span>
          </div>
          <h3 class="mt-2 font-display text-lg font-medium leading-tight tracking-[-0.01em] break-words text-ink dark:text-shell">${escapeHtml(name)}</h3>
          <p class="mt-2 text-sm leading-6 text-ink/65 dark:text-shell/65 break-words" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(description)}</p>
          <div class="mt-auto flex flex-wrap gap-2 pt-4">
            ${isApproved
              ? `<button type="button" class="fw-button-ghost" style="padding:0.45rem 0.7rem;font-size:10px;line-height:1.2;" data-recipe-action="disapprove" data-id="${escapeHtml(id)}">Move to pending</button>`
              : `<button type="button" class="fw-button" style="padding:0.45rem 0.7rem;font-size:10px;line-height:1.2;" data-recipe-action="approve" data-id="${escapeHtml(id)}">Approve</button>`}
            ${canDelete() ? `<button type="button" class="fw-button-ghost text-clay" style="padding:0.45rem 0.7rem;font-size:10px;line-height:1.2;" data-recipe-action="delete" data-id="${escapeHtml(id)}" data-type="${isApproved ? "approved" : "submission"}">Delete</button>` : ""}
          </div>
        </div>
      </article>`;
  }

  function renderRecipes() {
    const pending = qs("moderation-pending-recipes");
    const approved = qs("moderation-approved-recipes");
    const gridClass = "moderation-recipe-grid";
    if (pending) {
      pending.innerHTML = state.pendingRecipes.length
        ? `<div class="${gridClass}">${state.pendingRecipes.map((r) => recipeCard(r, "pending")).join("")}</div>`
        : `<div class="border border-dashed border-ink/20 p-8 dark:border-shell/20"><p class="fw-kicker">Pending</p><p class="mt-3 font-display text-2xl">No pending recipes.</p></div>`;
    }
    if (approved) {
      approved.innerHTML = state.approvedRecipes.length
        ? `<div class="${gridClass}">${state.approvedRecipes.map((r) => recipeCard(r, "approved")).join("")}</div>`
        : `<div class="border border-dashed border-ink/20 p-8 dark:border-shell/20"><p class="fw-kicker">Approved</p><p class="mt-3 font-display text-2xl">No approved recipes.</p></div>`;
    }

    bindImageFallbacks(pending);
    bindImageFallbacks(approved);

    document.querySelectorAll("[data-recipe-action]").forEach((btn) => {
      btn.addEventListener("click", () => handleRecipeAction(btn.dataset.recipeAction, btn.dataset.id, btn.dataset.type));
    });
  }

  function getCommentGroups() {
    const recipes = [...(state.pendingRecipes || []), ...(state.approvedRecipes || [])];
    return window.adminCommentAccordions.groupComments({
      pending: state.pendingComments,
      approved: state.approvedComments,
      recipes,
      statusFilter: state.commentFilter,
      query: "",
      openKeys: state.commentOpenKeys,
    });
  }

  function renderComments() {
    // global counts (all comments) for summary
    const allGroups = window.adminCommentAccordions.groupComments({
      pending: state.pendingComments,
      approved: state.approvedComments,
      recipes: [...(state.pendingRecipes || []), ...(state.approvedRecipes || [])],
      statusFilter: "all",
      query: "",
      openKeys: new Set(),
    });
    const allCounts = window.adminCommentAccordions.counts(allGroups);
    const pendingCountEl = qs("moderation-pending-comments-count");
    const approvedCountEl = qs("moderation-approved-comments-count");
    if (pendingCountEl) pendingCountEl.textContent = String(allCounts.pending);
    if (approvedCountEl) approvedCountEl.textContent = String(allCounts.approved);

    const groups = getCommentGroups();
    const container = qs("moderation-comments-list");
    if (!container) return;
    const emptyMessage = state.commentFilter === "pending"
      ? "No pending comments. New reader comments will appear here for review."
      : state.commentFilter === "approved"
        ? "No approved comments."
        : "No comments found.";
    container.innerHTML = window.adminCommentAccordions.render(groups, {
      statusFilter: state.commentFilter,
      emptyMessage,
    });
    window.adminCommentAccordions.bind(container, {
      onToggle: (key) => {
        if (!key) return;
        if (state.commentOpenKeys.has(key)) state.commentOpenKeys.delete(key);
        else state.commentOpenKeys.add(key);
        renderComments();
      },
      onAction: handleCommentAction,
    });
  }

  function renderSummary() {
    const allGroups = window.adminCommentAccordions.groupComments({
      pending: state.pendingComments,
      approved: state.approvedComments,
      recipes: [...(state.pendingRecipes || []), ...(state.approvedRecipes || [])],
      statusFilter: "all",
      query: "",
      openKeys: new Set(),
    });
    const c = window.adminCommentAccordions.counts(allGroups);
    const el = qs("moderation-summary");
    if (el) el.textContent = `${state.pendingRecipes.length} pending recipes · ${state.approvedRecipes.length} approved recipes · ${c.pending} pending comments · ${c.approved} approved comments`;
  }

  async function handleRecipeAction(action, id, type) {
    if (!id) return;
    if (action === "delete" && !canDelete()) {
      window.adminApi.showToast("You do not have permission to delete recipes.", "error");
      return;
    }
    const recipe = [...state.pendingRecipes, ...state.approvedRecipes].find((r) => String(r.id || r._id || "") === String(id));
    const recipeName = (recipe && (recipe.name || recipe.title)) ? String(recipe.name || recipe.title) : "this recipe";
    const confirmed = await window.adminApi.confirmModal({
      title: action === "approve" ? "Approve recipe" : action === "disapprove" ? "Move recipe to pending" : "Delete recipe",
      message:
        action === "approve" ? "Approve this recipe? It will be moved to approved recipes." :
        action === "disapprove" ? "Move this recipe back to pending submissions?" :
        `Delete "${recipeName}" permanently? This cannot be undone.`,
      confirmLabel: action === "delete" ? "Delete" : action === "disapprove" ? "Move to pending" : "Approve",
      confirmClass: action === "delete" ? "bg-clay text-paper dark:bg-saffron dark:text-night" : "bg-olive text-paper dark:bg-saffron dark:text-night",
    });
    if (!confirmed) return;
    try {
      if (action === "approve") {
        await window.adminApi.apiCall("/approve-recipe", "POST", { id });
        window.adminApi.showToast("Recipe approved", "success");
      } else if (action === "disapprove") {
        await window.adminApi.apiCall("/disapprove-recipe", "POST", { id });
        window.adminApi.showToast("Recipe moved to pending", "success");
      } else {
        await window.adminApi.apiCall("/delete-recipe", "POST", { id, type: type || "submission" });
        window.adminApi.showToast("Recipe deleted", "success");
      }
      await load();
    } catch (err) {
      window.adminApi.showToast(err.message || "Unable to update recipe", "error");
    }
  }

  async function handleCommentAction({ action, id, recipeSlug, button }) {
    if (!id || !recipeSlug) {
      window.adminApi.showToast("Missing comment information.", "error");
      return;
    }
    const confirmed = await window.adminApi.confirmModal({
      title: action === "approve" ? "Approve comment" : action === "disapprove" ? "Move comment to pending" : "Delete comment",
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
      await load();
    } catch (err) {
      window.adminApi.showToast(err.message || "Unable to update comment", "error");
      if (button) button.disabled = false;
    }
  }

  async function load() {
    const summary = qs("moderation-summary");
    if (summary) summary.textContent = "Loading moderation data...";
    try {
      const [pendingRecipes, approvedRecipes, pendingComments, approvedComments] = await Promise.all([
        window.adminApi.apiCall("/unapproved-recipes").catch(() => []),
        window.adminApi.apiCall("/approved-recipes").catch(() => []),
        window.adminApi.apiCall("/comments-pending").catch(() => ({})),
        window.adminApi.apiCall("/comments-approved").catch(() => ({})),
      ]);
      state.pendingRecipes = Array.isArray(pendingRecipes) ? pendingRecipes : [];
      state.approvedRecipes = Array.isArray(approvedRecipes) ? approvedRecipes : [];
      state.pendingComments = pendingComments && typeof pendingComments === "object" ? pendingComments : {};
      state.approvedComments = approvedComments && typeof approvedComments === "object" ? approvedComments : {};
      renderRecipes();
      renderComments();
      renderSummary();
    } catch (err) {
      if (summary) summary.textContent = err.message || "Unable to load moderation data.";
      window.adminApi.showToast(err.message || "Unable to load moderation data", "error");
    }
  }

  function setCommentFilter(filter) {
    state.commentFilter = filter || "pending";
    document.querySelectorAll("#moderation-comments [data-comment-filter]").forEach((btn) => {
      const active = btn.getAttribute("data-comment-filter") === state.commentFilter;
      btn.setAttribute("aria-pressed", String(active));
      btn.className = active ? "fw-button" : "fw-button-ghost";
      btn.style.padding = "0.45rem 0.7rem";
      btn.style.fontSize = "10px";
      btn.style.lineHeight = "1.2";
    });
    renderComments();
  }

  async function init() {
    try {
      state.me = window.adminSession?.user || null;
      if (!state.me && window.adminShell?.ready?.()) {
        try { await window.adminShell.ready(); } catch (_) { /* non-fatal */ }
        state.me = window.adminSession?.user || null;
      }
      if (!state.me) {
        const me = await window.adminApi.apiCall("/admin/me");
        state.me = me?.data || null;
      }
    } catch (_) { state.me = state.me || null; }

    document.querySelectorAll("[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => setView(btn.getAttribute("data-view")));
    });
    document.querySelectorAll("#moderation-comments [data-comment-filter]").forEach((btn) => {
      btn.addEventListener("click", () => setCommentFilter(btn.getAttribute("data-comment-filter")));
    });
    const refresh = qs("refresh-moderation");
    if (refresh) refresh.addEventListener("click", load);
    setView("pending-recipes");
    setCommentFilter("pending");
    await load();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
