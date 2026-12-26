(function () {
  const FALLBACK_IMAGE = "/images/download.webp";

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function slugify(name = "") {
    return String(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");
  }

  function formatDate(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function normalizeComment(comment, status, recipeSlug) {
    return {
      id: comment?.id || comment?._id || "",
      name: comment?.name || "Anonymous",
      comment: comment?.comment || "",
      created_at: comment?.created_at || comment?.createdAt || null,
      status,
      recipeSlug: recipeSlug || comment?.recipe_slug || "",
      raw: comment,
    };
  }

  function buildRecipeLookup(recipes) {
    const map = new Map();
    (Array.isArray(recipes) ? recipes : []).forEach((recipe) => {
      const name = recipe?.name || recipe?.title || "";
      const slug = slugify(name);
      if (!slug) return;
      // prefer first non-empty image/name; don't overwrite existing
      const existing = map.get(slug) || {};
      map.set(slug, {
        slug,
        name: name || existing.name || slug,
        image: recipe?.image || recipe?.imageUrl || recipe?.thumbnail || existing.image || "",
        category: recipe?.category || existing.category || "",
      });
    });
    return map;
  }

  function collectComments(grouped, status) {
    const out = [];
    Object.entries(grouped || {}).forEach(([recipeSlug, comments]) => {
      (Array.isArray(comments) ? comments : []).forEach((comment) => {
        out.push(normalizeComment(comment, status, recipeSlug));
      });
    });
    return out;
  }

  function groupComments({ pending = {}, approved = {}, recipes = [], statusFilter = "all", query = "", openKeys = new Set() }) {
    const lookup = buildRecipeLookup(recipes);
    const q = String(query || "").trim().toLowerCase();
    const includePending = statusFilter === "all" || statusFilter === "pending";
    const includeApproved = statusFilter === "all" || statusFilter === "approved";

    const items = [
      ...(includePending ? collectComments(pending, "pending") : []),
      ...(includeApproved ? collectComments(approved, "approved") : []),
    ];

    const groups = new Map();
    items.forEach((item) => {
      const slug = String(item.recipeSlug || "").trim() || "__unassigned__";
      const recipe = lookup.get(slugify(slug)) || lookup.get(slug) || null;
      const isUnassigned = slug === "__unassigned__";
      const recipeName = recipe?.name || (isUnassigned ? "Unassigned / Unknown Recipe" : slug);
      const image = recipe?.image || FALLBACK_IMAGE;
      const key = slug;

      if (!groups.has(key)) {
        groups.set(key, {
          key,
          slug,
          recipeName,
          image,
          matched: !!recipe,
          comments: [],
          pendingCount: 0,
          approvedCount: 0,
          latestAt: null,
        });
      }
      const g = groups.get(key);
      g.comments.push(item);
      if (item.status === "pending") g.pendingCount += 1;
      if (item.status === "approved") g.approvedCount += 1;
      const t = item.created_at ? new Date(item.created_at).getTime() : NaN;
      if (!Number.isNaN(t) && (g.latestAt === null || t > g.latestAt)) g.latestAt = t;
    });

    let result = Array.from(groups.values());

    if (q) {
      result = result.filter((g) => {
        const inRecipe = `${g.recipeName} ${g.slug}`.toLowerCase().includes(q);
        if (inRecipe) return true;
        g.comments = g.comments.filter((c) => `${c.name} ${c.comment} ${c.recipeSlug}`.toLowerCase().includes(q));
        // counts remain based on filtered visible comments for clarity
        g.pendingCount = g.comments.filter((c) => c.status === "pending").length;
        g.approvedCount = g.comments.filter((c) => c.status === "approved").length;
        g.latestAt = g.comments.reduce((max, c) => {
          const t = c.created_at ? new Date(c.created_at).getTime() : NaN;
          if (Number.isNaN(t)) return max;
          return max === null || t > max ? t : max;
        }, null);
        return g.comments.length > 0;
      });
    }

    // sort: pending desc, latest desc, name asc
    result.sort((a, b) => {
      if (b.pendingCount !== a.pendingCount) return b.pendingCount - a.pendingCount;
      const at = a.latestAt || 0;
      const bt = b.latestAt || 0;
      if (bt !== at) return bt - at;
      return a.recipeName.localeCompare(b.recipeName);
    });

    // sort comments inside: pending first, newest first
    result.forEach((g) => {
      g.comments.sort((a, b) => {
        if (a.status !== b.status) return a.status === "pending" ? -1 : 1;
        const at = a.created_at ? new Date(a.created_at).getTime() : 0;
        const bt = b.created_at ? new Date(b.created_at).getTime() : 0;
        return bt - at;
      });
      g.isOpen = openKeys.has(g.key);
    });

    return result;
  }

  function counts(groups) {
    return groups.reduce((acc, g) => {
      acc.groups += 1;
      acc.total += g.comments.length;
      acc.pending += g.pendingCount;
      acc.approved += g.approvedCount;
      return acc;
    }, { groups: 0, total: 0, pending: 0, approved: 0 });
  }

  function render(groups, { statusFilter = "all", emptyMessage = "No comments found." } = {}) {
    if (!groups.length) {
      return `
        <div class="border border-dashed border-ink/20 p-8 dark:border-shell/20">
          <p class="fw-kicker">Comments</p>
          <p class="mt-3 font-display text-2xl">Nothing to review.</p>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">${escapeHtml(emptyMessage)}</p>
        </div>`;
    }

    return `<div class="space-y-3">${groups.map((g) => renderGroup(g, statusFilter)).join("")}</div>`;
  }

  function renderGroup(g, statusFilter) {
    const panelId = `comment-panel-${cssSafe(g.key)}`;
    const btnId = `comment-toggle-${cssSafe(g.key)}`;
    const totalLabel = `${g.comments.length} ${g.comments.length === 1 ? "comment" : "comments"}`;
    const latest = g.latestAt ? formatDate(new Date(g.latestAt).toISOString()) : "No recent activity";
    const metaBits = [`${g.pendingCount} pending`, `${g.approvedCount} approved`];
    if (statusFilter === "pending") metaBits.splice(1, 1);
    if (statusFilter === "approved") metaBits.splice(0, 1);

    return `
      <section class="border border-ink/10 dark:border-shell/10" data-comment-group="${escapeHtml(g.key)}">
        <button
          type="button"
          id="${btnId}"
          class="flex w-full items-start gap-4 p-4 text-left transition-colors hover:bg-ink/[0.02] dark:hover:bg-shell/[0.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-clay/40"
          data-accordion-toggle="${escapeHtml(g.key)}"
          aria-expanded="${g.isOpen ? "true" : "false"}"
          aria-controls="${panelId}"
        >
          <div class="h-14 w-20 flex-none overflow-hidden border border-ink/10 bg-ink/5 dark:border-shell/10 dark:bg-shell/5 sm:h-16 sm:w-24" style="aspect-ratio:4/3;">
            <img src="${escapeHtml(g.image || FALLBACK_IMAGE)}" alt="${escapeHtml(g.recipeName)}" class="block h-full w-full object-cover" loading="lazy" data-fallback="true" />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="fw-kicker">Recipe</p>
                <h3 class="mt-1 font-display text-xl font-medium leading-tight tracking-[-0.01em] break-words text-ink dark:text-shell">${escapeHtml(g.recipeName)}</h3>
                ${!g.matched ? `<p class="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${g.slug === "__unassigned__" ? "No recipe slug was attached to this comment." : `Original slug: ${escapeHtml(g.slug)}`}</p>` : ""}
              </div>
              <div class="flex items-center gap-3">
                <span class="fw-meta">${escapeHtml(totalLabel)}</span>
                <span class="font-mono text-sm text-ink/45 dark:text-shell/45" aria-hidden="true">${g.isOpen ? "−" : "+"}</span>
              </div>
            </div>
            <div class="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/55 dark:text-shell/55">
              ${metaBits.map((m) => `<span>${escapeHtml(m)}</span>`).join("")}
              <span>Latest: ${escapeHtml(latest)}</span>
            </div>
          </div>
        </button>
        <div id="${panelId}" role="region" aria-labelledby="${btnId}" class="${g.isOpen ? "" : "hidden"} border-t border-ink/10 dark:border-shell/10">
          <div class="divide-y divide-ink/10 dark:divide-shell/10">
            ${g.comments.map((c) => renderCommentRow(c, g)).join("")}
          </div>
        </div>
      </section>`;
  }

  function renderCommentRow(c, g) {
    const statusLabel = c.status === "approved" ? "Approved" : "Pending";
    const statusClass = c.status === "approved" ? "text-olive dark:text-saffron" : "text-clay dark:text-saffron";
    const approveAction = c.status === "pending" ? "approve" : "disapprove";
    const approveLabel = c.status === "pending" ? "Approve" : "Move to pending";
    return `
      <article class="p-4" data-comment-row="${escapeHtml(String(c.id))}">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p class="font-medium text-ink dark:text-shell break-words">${escapeHtml(c.name)}</p>
              <span class="fw-meta ${statusClass}">${statusLabel}</span>
              <span class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${escapeHtml(formatDate(c.created_at))}</span>
            </div>
            <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-ink/70 dark:text-shell/70">${escapeHtml(c.comment || "No comment provided.")}</p>
          </div>
          <div class="flex flex-wrap gap-2 sm:justify-end">
            <button type="button" class="fw-button-ghost" style="padding:0.45rem 0.7rem;font-size:10px;line-height:1.2;" data-comment-action="${approveAction}" data-id="${escapeHtml(String(c.id))}" data-recipe="${escapeHtml(String(c.recipeSlug))}" data-group="${escapeHtml(String(g.key))}">${approveLabel}</button>
            <button type="button" class="fw-button-ghost text-clay" style="padding:0.45rem 0.7rem;font-size:10px;line-height:1.2;" data-comment-action="delete" data-id="${escapeHtml(String(c.id))}" data-recipe="${escapeHtml(String(c.recipeSlug))}" data-group="${escapeHtml(String(g.key))}">Delete</button>
          </div>
        </div>
      </article>`;
  }

  function cssSafe(value) {
    return String(value || "").replace(/[^a-zA-Z0-9_-]/g, "-");
  }

  function bindImageFallbacks(container) {
    if (!container) return;
    container.querySelectorAll("img[data-fallback='true']").forEach((img) => {
      const applyFallback = () => {
        if (img.dataset.fallbackApplied === "true") {
          img.style.visibility = "hidden";
          return;
        }
        img.dataset.fallbackApplied = "true";
        img.src = FALLBACK_IMAGE;
      };
      img.addEventListener("error", applyFallback);
      if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) applyFallback();
    });
  }

  function bind(container, { onToggle, onAction }) {
    if (!container) return;
    bindImageFallbacks(container);
    container.querySelectorAll("[data-accordion-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        onToggle?.(btn.getAttribute("data-accordion-toggle"));
      });
    });
    container.querySelectorAll("[data-comment-action]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (btn.disabled) return;
        onAction?.({
          action: btn.getAttribute("data-comment-action"),
          id: btn.getAttribute("data-id"),
          recipeSlug: btn.getAttribute("data-recipe"),
          button: btn,
        });
      });
    });
  }

  window.adminCommentAccordions = {
    slugify,
    buildRecipeLookup,
    groupComments,
    counts,
    render,
    bind,
  };
})();
