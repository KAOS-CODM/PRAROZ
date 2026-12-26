(function () {
  const state = {
    view: "pending",
    pending: [],
    approved: [],
    searchQuery: "",
    statusFilter: "all",
    categoryFilter: "",
    me: null,
  };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  const qs = (id) => document.getElementById(id);
  const FALLBACK_RECIPE_IMAGE = "/images/download.webp";

  function getRecipeImage(recipe) {
    const src = recipe.image || recipe.imageUrl || recipe.thumbnail || FALLBACK_RECIPE_IMAGE;
    return String(src);
  }

  function bindImageFallbacks(container) {
    if (!container) return;
    container.querySelectorAll("img[data-fallback='true']").forEach((img) => {
      img.addEventListener("error", () => {
        if (img.dataset.fallbackApplied === "true") {
          img.style.visibility = "hidden";
          return;
        }
        img.dataset.fallbackApplied = "true";
        img.src = FALLBACK_RECIPE_IMAGE;
      }, { once: false });
    });
  }

  function formatList(items) {
    if (Array.isArray(items)) return items.filter(Boolean).map(String);
    if (typeof items === "string" && items.trim()) return [items.trim()];
    return [];
  }

  function recipeText(recipe) {
    const ingredients = formatList(recipe.ingredients);
    const instructions = formatList(recipe.instructions);
    return {
      description: recipe.description || "No description provided.",
      ingredients: ingredients.length ? ingredients : ["Not provided"],
      instructions: instructions.length ? instructions : ["Not provided"],
      meta: {
        prep: recipe.prepTime || recipe.prep_time || "—",
        cook: recipe.cookTime || recipe.cook_time || "—",
        servings: recipe.servings || "—",
      },
    };
  }

  function canDelete() {
    return state.me && state.me.role === "administrator";
  }

  function canManageRecipes() {
    return state.me && ["administrator", "editor", "author"].includes(state.me.role);
  }

  function canPublish() {
    return state.me && ["administrator", "editor"].includes(state.me.role);
  }

  function canArchive() {
    return state.me && ["administrator", "editor"].includes(state.me.role);
  }

  function normalizeStatus(recipe) {
    const raw = String(recipe?.status || "").trim().toLowerCase();
    if (["published", "draft", "archived", "pending_review"].includes(raw)) return raw;
    // Legacy/missing status on an approved recipe record is treated as published for visibility,
    // but we label it explicitly as "Published (legacy)" in UI only when missing.
    if (!raw) return "published_legacy";
    return raw;
  }

  function statusLabel(recipe) {
    const s = normalizeStatus(recipe);
    if (s === "published_legacy") return "Published (legacy)";
    if (s === "published") return "Published";
    if (s === "draft") return "Draft";
    if (s === "archived") return "Archived";
    if (s === "pending_review") return "Pending review";
    return s || "Unknown";
  }

  function statusBadgeClasses(recipe) {
    const s = normalizeStatus(recipe);
    if (s === "published" || s === "published_legacy") {
      return "border-olive/30 bg-olive/10 text-olive dark:border-green-400/25 dark:bg-green-400/10 dark:text-green-300";
    }
    if (s === "draft") {
      return "border-ink/20 bg-ink/5 text-ink/70 dark:border-shell/20 dark:bg-shell/5 dark:text-shell/70";
    }
    if (s === "archived") {
      return "border-clay/25 bg-clay/5 text-clay/80 dark:border-saffron/20 dark:bg-saffron/5 dark:text-saffron/80";
    }
    return "border-ink/15 bg-transparent text-ink/60 dark:border-shell/15 dark:text-shell/60";
  }

  function approvedCounts() {
    const counts = { all: state.approved.length, published: 0, draft: 0, archived: 0 };
    state.approved.forEach((recipe) => {
      const s = normalizeStatus(recipe);
      if (s === "published" || s === "published_legacy") counts.published += 1;
      else if (s === "draft") counts.draft += 1;
      else if (s === "archived") counts.archived += 1;
      else if (s === "pending_review") counts.draft += 0; // should not normally appear; leave out of published
    });
    return counts;
  }

  function matchesStatusFilter(recipe) {
    if (state.statusFilter === "all") return true;
    const s = normalizeStatus(recipe);
    if (state.statusFilter === "published") return s === "published" || s === "published_legacy";
    return s === state.statusFilter;
  }

  function currentRecipes() {
    const list = state.view === "approved" ? state.approved : state.pending;
    const q = state.searchQuery.trim().toLowerCase();
    const category = String(state.categoryFilter || "").trim().toLowerCase();
    return list.filter((recipe) => {
      if (state.view === "approved" && !matchesStatusFilter(recipe)) return false;
      if (state.view === "approved" && category) {
        const rc = String(recipe.category || "").trim().toLowerCase();
        if (rc !== category) return false;
      }
      if (!q) return true;
      const hay = [
        recipe.name, recipe.title, recipe.category, recipe.description, statusLabel(recipe),
        ...formatList(recipe.ingredients), ...formatList(recipe.instructions),
      ].filter(Boolean).join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  function renderStats() {
    const pendingEl = qs("stat-pending-recipes");
    const publishedEl = qs("stat-published-recipes");
    const draftEl = qs("stat-draft-recipes");
    const archivedEl = qs("stat-archived-recipes");
    const counts = approvedCounts();
    if (pendingEl) pendingEl.textContent = String(state.pending.length);
    if (publishedEl) publishedEl.textContent = String(counts.published);
    if (draftEl) draftEl.textContent = String(counts.draft);
    if (archivedEl) archivedEl.textContent = String(counts.archived);

    document.querySelectorAll("[data-count]").forEach((el) => {
      const key = el.getAttribute("data-count");
      if (key && Object.prototype.hasOwnProperty.call(counts, key)) el.textContent = String(counts[key]);
    });
  }

  function renderTabs() {
    document.querySelectorAll("[data-tab]").forEach((tab) => {
      const active = tab.dataset.tab === state.view;
      tab.style.borderBottom = active ? "1px solid currentColor" : "1px solid transparent";
      tab.style.opacity = active ? "1" : "0.65";
    });
    const filters = qs("approved-filters");
    if (filters) filters.classList.toggle("hidden", state.view !== "approved");
  }

  function renderStatusFilters() {
    document.querySelectorAll("[data-status-filter]").forEach((btn) => {
      const active = btn.getAttribute("data-status-filter") === state.statusFilter;
      btn.style.borderBottom = active ? "1px solid currentColor" : "1px solid transparent";
      btn.style.opacity = active ? "1" : "0.65";
    });
  }

  function renderCategoryFilter() {
    const select = qs("recipes-category-filter");
    if (!select) return;
    const current = state.categoryFilter || "";
    const categories = Array.from(new Set(state.approved.map((r) => String(r.category || "").trim().toLowerCase()).filter(Boolean))).sort();
    const options = ['<option value="">All categories</option>']
      .concat(categories.map((cat) => `<option value="${escapeHtml(cat)}" ${cat === current ? "selected" : ""}>${escapeHtml(cat.replace(/-/g, " "))}</option>`));
    select.innerHTML = options.join("");
  }

  function formatDate(value) {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function recipeMetaLine(recipe) {
    const author = recipe.author || recipe.submitter || recipe.submittedBy || recipe.createdBy || "";
    const date = formatDate(recipe.created_at || recipe.createdAt || recipe.date || recipe.updated_at || recipe.updatedAt);
    return [author, date].filter(Boolean).map(String);
  }

  function emptyStateMarkup() {
    if (state.view !== "approved") {
      return `
        <div class="border border-dashed border-ink/20 p-8 dark:border-shell/20">
          <p class="fw-kicker">Pending</p>
          <p class="mt-3 font-display text-2xl">No pending submissions found.</p>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">${state.searchQuery ? "Try a different search term." : "New public submissions will appear here for review."}</p>
        </div>`;
    }

    const filterLabel = state.statusFilter === "all" ? "" : ` with status “${escapeHtml(state.statusFilter)}”`;
    const categoryLabel = state.categoryFilter ? ` in “${escapeHtml(state.categoryFilter.replace(/-/g, " "))}”` : "";
    const searchLabel = state.searchQuery ? ` matching “${escapeHtml(state.searchQuery)}”` : "";
    return `
      <div class="border border-dashed border-ink/20 p-8 dark:border-shell/20">
        <p class="fw-kicker">Approved recipes</p>
        <p class="mt-3 font-display text-2xl">No approved recipes found.</p>
        <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">${(filterLabel || categoryLabel || searchLabel) ? `No recipes${filterLabel}${categoryLabel}${searchLabel}. Try clearing a filter or search.` : "Approved recipes will appear here once submissions are approved or recipes are created."}</p>
      </div>`;
  }

  function renderRecipes() {
    const container = qs("recipe-list");
    if (!container) return;
    renderTabs();
    renderStats();
    renderStatusFilters();
    renderCategoryFilter();

    const recipes = currentRecipes();
    if (!recipes.length) {
      container.innerHTML = emptyStateMarkup();
      return;
    }

    container.innerHTML = `
      <div class="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        ${recipes.map((recipe) => {
          const id = String(recipe.id || recipe._id || "");
          const name = recipe.name || recipe.title || "Untitled recipe";
          const text = recipeText(recipe);
          const image = getRecipeImage(recipe);
          const isApproved = state.view === "approved";
          const meta = recipeMetaLine(recipe);
          const description = String(text.description || "");
          const shortDescription = description.length > 110 ? `${description.slice(0, 107).trim()}...` : description;
          const s = normalizeStatus(recipe);
          const badge = `<span class="inline-flex max-w-full items-center border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em] ${statusBadgeClasses(recipe)} [overflow-wrap:anywhere]" aria-label="Status: ${escapeHtml(statusLabel(recipe))}">${escapeHtml(statusLabel(recipe))}</span>`;

          const pendingActions = `
            ${canPublish() ? `<button type="button" class="fw-button px-3 py-2 text-[10px]" data-action="approve-publish" data-id="${escapeHtml(id)}">Approve & publish</button>` : ""}
            ${canManageRecipes() ? `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px]" data-action="approve-draft" data-id="${escapeHtml(id)}">Approve as draft</button>` : ""}
            ${canManageRecipes() ? `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px]" data-action="edit" data-id="${escapeHtml(id)}" data-type="submission">Edit</button>` : ""}
            ${canDelete() ? `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px] text-clay" data-action="delete" data-id="${escapeHtml(id)}" data-type="submission">Delete</button>` : ""}
          `;

          const approvedActions = `
            ${canManageRecipes() ? `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px]" data-action="edit" data-id="${escapeHtml(id)}" data-type="approved">Edit</button>` : ""}
            ${s === "archived"
              ? (canArchive() ? `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px]" data-action="restore" data-id="${escapeHtml(id)}" data-type="approved">Restore</button>` : "")
              : (canArchive() ? `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px]" data-action="archive" data-id="${escapeHtml(id)}" data-type="approved">Archive</button>` : "")}
            ${canManageRecipes() ? `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px]" data-action="disapprove" data-id="${escapeHtml(id)}">Move to pending</button>` : ""}
            ${canDelete() ? `<button type="button" class="fw-button-ghost px-3 py-2 text-[10px] text-clay" data-action="delete" data-id="${escapeHtml(id)}" data-type="approved">Delete</button>` : ""}
          `;

          return `
            <article class="flex h-full min-w-0 flex-col overflow-hidden border border-ink/10 bg-paper dark:border-shell/10 dark:bg-night/20">
              <div class="aspect-[4/3] overflow-hidden bg-ink/5 dark:bg-shell/5">
                <img src="${escapeHtml(image)}" alt="${escapeHtml(name)}" class="h-full w-full object-cover" loading="lazy" data-fallback="true" />
              </div>
              <div class="flex min-w-0 flex-1 flex-col p-4">
                <div class="flex min-w-0 items-start justify-between gap-3">
                  <p class="fw-kicker min-w-0 [overflow-wrap:anywhere]">${escapeHtml(recipe.category || "Uncategorized")}</p>
                  ${isApproved ? badge : `<span class="inline-flex max-w-full items-center border border-ink/15 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/60 dark:border-shell/15 dark:text-shell/60 [overflow-wrap:anywhere]">Pending review</span>`}
                </div>
                <h3 class="mt-2 min-w-0 font-display text-xl font-medium leading-tight tracking-[-0.01em] text-ink dark:text-shell [overflow-wrap:anywhere]">${escapeHtml(name)}</h3>
                <p class="mt-2 min-w-0 text-sm leading-6 text-ink/65 dark:text-shell/65 [overflow-wrap:anywhere]">${escapeHtml(shortDescription)}</p>
                ${meta.length ? `<p class="mt-3 min-w-0 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45 [overflow-wrap:anywhere]">${escapeHtml(meta.join(" · "))}</p>` : ""}
                <div class="mt-4 flex flex-wrap gap-2 border-t border-ink/10 pt-3 dark:border-shell/10">
                  ${isApproved ? approvedActions : pendingActions}
                </div>
              </div>
            </article>`;
        }).join("")}
      </div>`;

    bindImageFallbacks(container);

    container.querySelectorAll("[data-action]").forEach((button) => {
      button.addEventListener("click", () => handleRecipeAction(button.dataset.action, button.dataset.id, button.dataset.type));
    });
  }

  async function handleRecipeAction(action, id, type) {
    if (!id) return;
    if (action === "edit") {
      const recipe = [...state.pending, ...state.approved].find((r) => String(r.id || r._id || "") === String(id));
      if (!recipe) return;
      openRecipeEditor(recipe, type === "approved" ? "approved" : "submission");
      return;
    }
    if (action === "delete" && !canDelete()) {
      window.adminApi.showToast("You do not have permission to delete recipes.", "error");
      return;
    }
    if ((action === "archive" || action === "restore") && !canArchive()) {
      window.adminApi.showToast("You do not have permission to change publication status.", "error");
      return;
    }
    if ((action === "approve-publish" || action === "approve-draft" || action === "disapprove") && !canManageRecipes()) {
      window.adminApi.showToast("You do not have permission to moderate recipes.", "error");
      return;
    }

    const recipe = [...state.pending, ...state.approved].find((r) => String(r.id || r._id || "") === String(id));
    const recipeName = (recipe && (recipe.name || recipe.title)) ? String(recipe.name || recipe.title) : "this recipe";

    const config = {
      "approve-publish": {
        title: "Approve & publish recipe",
        message: `Approve "${recipeName}" and publish it now? It will become publicly visible.`,
        confirmLabel: "Approve & publish",
        confirmClass: "bg-olive text-paper dark:bg-saffron dark:text-night",
      },
      "approve-draft": {
        title: "Approve as draft",
        message: `Approve "${recipeName}" as a draft? It will be saved in approved recipes but will not be publicly visible yet.`,
        confirmLabel: "Approve as draft",
        confirmClass: "bg-ink text-paper dark:bg-shell dark:text-night",
      },
      "disapprove": {
        title: "Move recipe to pending",
        message: `Move "${recipeName}" back to pending submissions? It will be removed from approved recipes.`,
        confirmLabel: "Move to pending",
        confirmClass: "bg-olive text-paper dark:bg-saffron dark:text-night",
      },
      "archive": {
        title: "Archive recipe",
        message: `Archive "${recipeName}"? It will no longer be publicly visible, but it can be restored later.`,
        confirmLabel: "Archive",
        confirmClass: "bg-clay text-paper dark:bg-saffron dark:text-night",
      },
      "restore": {
        title: "Restore recipe",
        message: `Restore "${recipeName}" as published? It will become publicly visible again.`,
        confirmLabel: "Restore",
        confirmClass: "bg-olive text-paper dark:bg-saffron dark:text-night",
      },
      "delete": {
        title: "Delete recipe",
        message: `Delete "${recipeName}" permanently? This cannot be undone.`,
        confirmLabel: "Delete",
        confirmClass: "bg-clay text-paper dark:bg-saffron dark:text-night",
      },
    }[action];

    if (!config) return;

    const confirmed = await window.adminApi.confirmModal(config);
    if (!confirmed) return;

    try {
      if (action === "approve-publish") {
        await window.adminApi.apiCall("/approve-recipe", "POST", { id, status: "published" });
        window.adminApi.showToast("Recipe approved and published", "success");
      } else if (action === "approve-draft") {
        await window.adminApi.apiCall("/approve-recipe", "POST", { id, status: "draft" });
        window.adminApi.showToast("Recipe approved as draft", "success");
      } else if (action === "disapprove") {
        await window.adminApi.apiCall("/disapprove-recipe", "POST", { id });
        window.adminApi.showToast("Recipe moved to pending", "success");
      } else if (action === "archive") {
        await window.adminApi.apiCall(`/admin/recipes/${encodeURIComponent(id)}/archive`, "POST", {});
        window.adminApi.showToast("Recipe archived", "success");
      } else if (action === "restore") {
        await window.adminApi.apiCall(`/admin/recipes/${encodeURIComponent(id)}/restore`, "POST", {});
        window.adminApi.showToast("Recipe restored", "success");
      } else if (action === "delete") {
        await window.adminApi.apiCall("/delete-recipe", "POST", { id, type: type || (state.view === "approved" ? "approved" : "submission") });
        window.adminApi.showToast("Recipe deleted", "success");
      }
      await fetchRecipes();
    } catch (error) {
      window.adminApi.showToast(error.message || "Unable to update recipe", "error");
    }
  }
  function openRecipeEditor(recipe = null, source = "approved") {
    if (!canManageRecipes()) { window.adminApi.showToast("You do not have permission to edit recipes.", "error"); return; }
    const isNew = !recipe;
    const r = recipe || {};
    const modal = document.createElement("div");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", isNew ? "Create recipe" : "Edit recipe");
    modal.style.cssText = "position:fixed;inset:0;z-index:50;display:flex;align-items:flex-end;justify-content:center;background:rgba(25,23,19,.45);padding:0;";
    // inject modal layout styles once (no Tailwind build dependency)
    if (!document.getElementById('fw-recipe-editor-styles')) {
      const st = document.createElement('style');
      st.id = 'fw-recipe-editor-styles';
      st.textContent = `
        .fw-re-modal-panel{display:flex;flex-direction:column;width:100%;max-width:72rem;height:100dvh;overflow:hidden;background:#F6F1E8;color:#191713;box-shadow:0 20px 60px rgba(0,0,0,.2);}
        .dark .fw-re-modal-panel{background:#191713;color:#F6F1E8;}
        .fw-re-modal-body{min-height:0;flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;}
        .fw-re-modal-footer{border-top:1px solid rgba(25,23,19,.1);background:#F6F1E8;}
        .dark .fw-re-modal-footer{border-top-color:rgba(246,241,232,.1);background:#191713;}
        .fw-re-modal-header{border-bottom:1px solid rgba(25,23,19,.1);}
        .dark .fw-re-modal-header{border-bottom-color:rgba(246,241,232,.1);}
        .fw-re-image-grid{display:grid;gap:1.25rem;}
        .fw-re-details-grid{display:grid;gap:1rem;grid-template-columns:1fr;}
        @media(min-width:640px){
          .fw-re-modal-overlay{align-items:center !important;padding:1rem !important;}
          .fw-re-modal-panel{height:auto;max-height:92vh;border:1px solid rgba(25,23,19,.1);}
          .dark .fw-re-modal-panel{border-color:rgba(246,241,232,.1);}
          .fw-re-details-grid{grid-template-columns:repeat(2,minmax(0,1fr));}
        }
        @media(min-width:1024px){
          .fw-re-image-grid{grid-template-columns:minmax(0,320px) 1fr;align-items:start;}
          .fw-re-details-grid{grid-template-columns:repeat(3,minmax(0,1fr));}
        }
      `;
      document.head.appendChild(st);
    }
    modal.classList.add('fw-re-modal-overlay');

    const catOptions = [["desserts-baking","Desserts & Baking"],["burgers-sandwiches","Burgers & Sandwiches"],["pizza","Pizza"],["pasta-noodles","Pasta & Noodles"],["rice-grains","Rice & Grains"],["soups-stews","Soups & Stews"],["snacks-small-chops","Snacks & Small Chops"],["main-dishes","Main Dishes"],["breakfast","Breakfast"],["drinks","Drinks"]].map(([v,l])=>`<option value="${v}" ${String(r.category||"").toLowerCase()===v?"selected":""}>${l}</option>`).join("");
    const rawStatus = String(r.status || "").trim().toLowerCase();
    const knownStatuses = ["draft","pending_review","published","archived"];
    const isLegacyStatus = !isNew && !knownStatuses.includes(rawStatus);
    const defaultStatus = knownStatuses.includes(rawStatus)
      ? rawStatus
      : (isNew ? "draft" : (source === "submission" ? "pending_review" : "__legacy_public__"));
    const statusChoices = isLegacyStatus
      ? [["__legacy_public__","Published (legacy visibility)"],["draft","Draft"],["published","Published"],["archived","Archived"]]
      : [["draft","Draft"],["pending_review","Pending review"],["published","Published"],["archived","Archived"]];
    const statusOptions = statusChoices.map(([v,l])=>`<option value="${v}" ${defaultStatus===v?"selected":""}>${l}</option>`).join("");

    const field = "mt-2 w-full border border-ink/15 bg-paper px-3 py-2.5 text-sm text-ink outline-none transition-colors focus:border-clay dark:border-shell/15 dark:bg-night dark:text-shell dark:focus:border-saffron";
    const label = "block font-mono text-[10px] uppercase tracking-[0.14em] text-ink/60 dark:text-shell/60";
    const section = "border border-ink/10 bg-paper/60 p-4 sm:p-5 dark:border-shell/10 dark:bg-white/[0.02]";
    const sectionTitle = "font-display text-xl font-medium tracking-[-0.01em] text-ink dark:text-shell";
    const sectionKicker = "fw-kicker";
    const sectionNote = "mt-1 text-xs leading-6 text-ink/55 dark:text-shell/55";

    modal.innerHTML = `
      <div class="fw-re-modal-panel" data-recipe-panel>
        <div class="fw-re-modal-header flex items-start justify-between gap-4 px-4 py-4 sm:px-6 sm:py-5">
          <div class="min-w-0">
            <p class="fw-kicker">${isNew ? "Create" : "Edit"} recipe</p>
            <h3 class="mt-2 font-display text-2xl font-medium tracking-[-0.02em] text-ink dark:text-shell sm:text-3xl">${isNew ? "New recipe" : escapeHtml(r.name || "Recipe")}</h3>
            <p class="mt-2 max-w-2xl text-sm leading-7 text-ink/60 dark:text-shell/60">${isNew ? "Build a new recipe record with clear details, image, and editorial notes." : "Update recipe details, image, and content. Existing values are preserved unless you change them."}</p>
          </div>
          <button type="button" class="fw-button-ghost shrink-0 px-3 py-2 text-[10px]" data-close aria-label="Close editor">Close</button>
        </div>

        <form id="recipe-editor-form" style="display:flex;min-height:0;flex:1;flex-direction:column;">
          <div class="fw-re-modal-body px-4 py-4 sm:px-6 sm:py-6">
            <div class="space-y-6">

              <section class="${section}">
                <p class="${sectionKicker}">Basic information</p>
                <h4 class="mt-2 ${sectionTitle}">Recipe identity</h4>
                <p class="${sectionNote}">The name, description, category, and status used across the archive.</p>
                <div class="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <label class="${label} md:col-span-2">Recipe name
                    <input name="name" class="${field}" value="${escapeHtml(r.name||"")}" required placeholder="e.g. Jollof Rice" />
                  </label>
                  <label class="${label} md:col-span-2">Description
                    <textarea name="description" class="${field} min-h-[110px] resize-y leading-7" rows="3" placeholder="A short, clear description of the dish.">${escapeHtml(r.description||"")}</textarea>
                  </label>
                  <label class="${label}">Category
                    <select name="category" class="${field}">${catOptions}</select>
                  </label>
                  <label class="${label}">Status
                    <select name="status" class="${field}">${statusOptions}</select>
                  </label>
                  <label class="${label} md:col-span-2">Slug (optional)
                    <input name="slug" class="${field}" value="${escapeHtml(r.slug||"")}" placeholder="auto-from-name" />
                    <span class="mt-2 block font-sans normal-case tracking-normal text-[12px] leading-6 text-ink/45 dark:text-shell/45">Leave blank to keep/generate the slug automatically.</span>
                  </label>
                </div>
              </section>

              <section class="${section}">
                <p class="${sectionKicker}">Recipe image</p>
                <h4 class="mt-2 ${sectionTitle}">Visual</h4>
                <p class="${sectionNote}">Upload a new image, choose from the media library, or remove the current image. Unrelated edits keep the existing image.</p>
                <div class="mt-5 fw-re-image-grid">
                  <div>
                    <div class="aspect-[4/3] overflow-hidden border border-ink/10 bg-shell/50 dark:border-shell/10 dark:bg-white/5">
                      <img id="recipe-image-preview" src="${escapeHtml(r.image||"")}" alt="Recipe image preview" class="h-full w-full object-cover ${r.image ? "" : "hidden"}" data-fallback="true" />
                      <div id="recipe-image-placeholder" class="flex h-full items-center justify-center px-6 text-center text-sm leading-7 text-ink/45 dark:text-shell/45 ${r.image ? "hidden" : ""}">No image selected</div>
                    </div>
                    <p class="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">Preview · 4:3</p>
                  </div>
                  <div class="min-w-0 space-y-4">
                    <div class="flex flex-wrap gap-2">
                      <label class="fw-button-ghost cursor-pointer px-3 py-2 text-[10px]">Upload new
                        <input id="recipe-image-file" type="file" accept="image/png,image/jpeg,image/webp" class="hidden" />
                      </label>
                      <button type="button" id="recipe-image-library" class="fw-button-ghost px-3 py-2 text-[10px]">Choose from library</button>
                      <button type="button" id="recipe-image-remove" class="fw-button-ghost px-3 py-2 text-[10px]">Remove image</button>
                    </div>
                    <p id="recipe-image-status" class="text-sm leading-7 text-ink/60 dark:text-shell/60" aria-live="polite">Upload a new image or select one from the media library.</p>
                    <label class="${label} block">Image URL (saved value)
                      <input id="recipe-image-url" name="image" class="${field}" value="${escapeHtml(r.image||"")}" placeholder="https://..." />
                    </label>
                    <p class="text-xs leading-6 text-ink/45 dark:text-shell/45">The URL field shows the saved image value. Use upload or library for normal workflow.</p>
                  </div>
                </div>
              </section>

              <section class="${section}">
                <p class="${sectionKicker}">Ingredients</p>
                <h4 class="mt-2 ${sectionTitle}">What goes in</h4>
                <p class="${sectionNote}">One ingredient per line. Include quantity and item together (for example: “2 cups rice”).</p>
                <label class="${label} mt-5 block">Ingredients (one per line)
                  <textarea name="ingredients" class="${field} min-h-[220px] resize-y leading-7 font-sans normal-case tracking-normal" rows="8" placeholder="1 cup flour&#10;2 tbsp sugar&#10;1 tsp salt">${escapeHtml(formatList(r.ingredients).join("\n"))}</textarea>
                </label>
              </section>

              <section class="${section}">
                <p class="${sectionKicker}">Cooking instructions</p>
                <h4 class="mt-2 ${sectionTitle}">How it's made</h4>
                <p class="${sectionNote}">One step per line. Keep each step clear and in order.</p>
                <label class="${label} mt-5 block">Instructions (one per line)
                  <textarea name="instructions" class="${field} min-h-[280px] resize-y leading-7 font-sans normal-case tracking-normal" rows="10" placeholder="Prep the ingredients and heat the pan.&#10;Cook until tender, stirring occasionally.&#10;Serve warm.">${escapeHtml(formatList(r.instructions).join("\n"))}</textarea>
                </label>
              </section>

              <section class="${section}">
                <p class="${sectionKicker}">Cooking details</p>
                <h4 class="mt-2 ${sectionTitle}">Time, servings &amp; nutrition</h4>
                <p class="${sectionNote}">Optional details that help readers plan the recipe.</p>
                <div class="mt-5 fw-re-details-grid">
                  <label class="${label}">Prep time
                    <input name="prep_time" class="${field}" value="${escapeHtml(r.prep_time||r.prepTime||"")}" placeholder="e.g. 15 mins" />
                  </label>
                  <label class="${label}">Cook time
                    <input name="cook_time" class="${field}" value="${escapeHtml(r.cook_time||r.cookTime||"")}" placeholder="e.g. 30 mins" />
                  </label>
                  <label class="${label}">Servings
                    <input name="servings" class="${field}" value="${escapeHtml(r.servings||"")}" placeholder="e.g. 4" />
                  </label>
                  <label class="${label}">Calories
                    <input name="calories" class="${field}" value="${escapeHtml(r.calories||"")}" placeholder="e.g. 320 kcal" />
                  </label>
                  <label class="${label}">Protein
                    <input name="protein" class="${field}" value="${escapeHtml(r.protein||"")}" placeholder="e.g. 12g" />
                  </label>
                  <label class="${label}">Carbohydrates
                    <input name="carbs" class="${field}" value="${escapeHtml(r.carbs||"")}" placeholder="e.g. 40g" />
                  </label>
                  <label class="${label}">Fat
                    <input name="fat" class="${field}" value="${escapeHtml(r.fat||"")}" placeholder="e.g. 10g" />
                  </label>
                </div>
              </section>

              <section class="${section}">
                <p class="${sectionKicker}">Chef tips &amp; notes</p>
                <h4 class="mt-2 ${sectionTitle}">Editorial notes</h4>
                <p class="${sectionNote}">Optional guidance, substitutions, or serving notes.</p>
                <label class="${label} mt-5 block">Chef tips
                  <textarea name="chef_tips" class="${field} min-h-[120px] resize-y leading-7 font-sans normal-case tracking-normal" rows="4" placeholder="Helpful tips, substitutions, or serving suggestions.">${escapeHtml(r.chef_tips||r.chefTips||"")}</textarea>
                </label>
              </section>

              <section class="${section}">
                <p class="${sectionKicker}">Editorial completeness</p>
                <h4 class="mt-2 ${sectionTitle}">Quality check</h4>
                <p class="${sectionNote}">Guidance only. These checks help keep recipes consistent and do not block saving.</p>
                <div id="recipe-quality-list" class="mt-4 grid gap-2 text-sm"></div>
              </section>

            </div>
          </div>

          <div class="fw-re-modal-footer px-4 py-4 sm:px-6">
            <div class="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p class="text-xs leading-6 text-ink/45 dark:text-shell/45">Changes are saved through the existing recipe workflow.</p>
              <div class="flex flex-wrap gap-2">
                <button type="button" class="fw-button-ghost px-4 py-2 text-[10px]" data-close>Cancel</button>
                <button type="submit" class="fw-button px-4 py-2 text-[10px]">${isNew ? "Create recipe" : "Save changes"}</button>
              </div>
            </div>
          </div>
        </form>
      </div>`;

    const previousOverflow = document.body.style.overflow;
    const closeModal = () => {
      modal.remove();
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        // don't close editor if media picker is open
        if (document.querySelector('[data-close-picker]')) return;
        closeModal();
      }
    };
    modal.addEventListener("click", (e) => { if (e.target === modal || e.target.closest('[data-close]')) closeModal(); });
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";

    const preview = modal.querySelector('#recipe-image-preview');
    const placeholder = modal.querySelector('#recipe-image-placeholder');
    const urlInput = modal.querySelector('#recipe-image-url');
    const statusEl = modal.querySelector('#recipe-image-status');
    const fileInput = modal.querySelector('#recipe-image-file');
    function setImage(url) {
      const v = String(url || '').trim();
      urlInput.value = v;
      if (v) { preview.src = v; preview.classList.remove('hidden'); placeholder.classList.add('hidden'); }
      else { preview.removeAttribute('src'); preview.classList.add('hidden'); placeholder.classList.remove('hidden'); }
    }
    urlInput.addEventListener('input', () => setImage(urlInput.value));
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      statusEl.textContent = 'Uploading image...';
      try {
        const formData = new FormData();
        formData.append('image', file);
        formData.append('alt', (modal.querySelector('[name="name"]')?.value || 'Recipe image').trim());
        const token = localStorage.getItem('adminToken') || localStorage.getItem('token') || '';
        const res = await fetch('/api/admin/media/upload', { method:'POST', headers: token ? { Authorization: 'Bearer '+token } : {}, body: formData });
        const body = await res.json().catch(()=>null);
        if (!res.ok) throw new Error(body?.error?.message || body?.error || 'Upload failed');
        const url = body?.data?.secure_url || body?.data?.url || body?.secure_url || body?.url;
        if (!url) throw new Error('Upload succeeded but no image URL was returned');
        setImage(url);
        statusEl.textContent = 'Image uploaded and selected.';
        window.adminApi.showToast('Image uploaded', 'success');
      } catch (err) {
        statusEl.textContent = 'Upload failed. You can try again or choose from library.';
        window.adminApi.showToast(err.message || 'Unable to upload image', 'error');
      } finally {
        fileInput.value = '';
      }
    });
    modal.querySelector('#recipe-image-remove').addEventListener('click', () => { setImage(''); statusEl.textContent = 'Image removed. Save the recipe to keep this change.'; });
    modal.querySelector('#recipe-image-library').addEventListener('click', async () => {
      statusEl.textContent = 'Loading media library...';
      try {
        const payload = await window.adminApi.apiCall('/admin/media?limit=60');
        const items = payload?.data || payload?.items || [];
        const picker = document.createElement('div');
        picker.style.cssText = "position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.5);padding:0;";
        picker.classList.add('fw-re-modal-overlay');
        picker.innerHTML = `<div class="fw-re-modal-panel" style="max-width:64rem;"><div class="fw-re-modal-header flex items-start justify-between gap-3 px-4 py-4 sm:px-5"><div><p class="fw-kicker">Media library</p><h4 class="mt-2 font-display text-2xl text-ink dark:text-shell">Select an image</h4><p class="mt-1 text-sm text-ink/55 dark:text-shell/55">Choose an existing image for this recipe.</p></div><button type="button" class="fw-button-ghost px-3 py-2 text-[10px]" data-close-picker>Close</button></div><div class="fw-re-modal-body p-4 sm:p-5"><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem;" class="sm-grid-3 lg-grid-4">${items.map(m => { const url = m.secure_url || m.url || ''; const label = m.alt || m.cloudinary_public_id || 'Media'; return `<button type="button" class="border border-ink/10 text-left transition-colors hover:border-clay dark:border-shell/10 dark:hover:border-saffron" data-pick-media="${escapeHtml(url)}"><div class="aspect-[4/3] overflow-hidden bg-ink/5 dark:bg-shell/5">${url ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(label)}" class="h-full w-full object-cover" loading="lazy">` : ''}</div><p class="truncate p-2 text-[11px] text-ink/70 dark:text-shell/70">${escapeHtml(label)}</p></button>`; }).join('') || '<p class="text-sm text-ink/55 dark:text-shell/55">No media found.</p>'}</div></div></div>`;
        const closePicker = () => picker.remove();
        picker.addEventListener('click', (e) => { if (e.target === picker || e.target.closest('[data-close-picker]')) closePicker(); });
        picker.querySelectorAll('[data-pick-media]').forEach(btn => btn.addEventListener('click', () => { setImage(btn.getAttribute('data-pick-media')); statusEl.textContent = 'Image selected from media library.'; closePicker(); }));
        document.body.appendChild(picker);
        statusEl.textContent = 'Select an image from the library.';
      } catch (err) {
        statusEl.textContent = 'Could not load media library.';
        window.adminApi.showToast(err.message || 'Unable to load media library', 'error');
      }
    });

    modal.querySelector("#recipe-editor-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const selectedStatus = String(fd.get("status")||"draft").trim();
      const payload = {
        name: String(fd.get("name")||"").trim(),
        category: String(fd.get("category")||"").trim(),
        description: String(fd.get("description")||"").trim(),
        image: String(fd.get("image")||"").trim(),
        slug: String(fd.get("slug")||"").trim(),
        prep_time: String(fd.get("prep_time")||"").trim(),
        cook_time: String(fd.get("cook_time")||"").trim(),
        servings: String(fd.get("servings")||"").trim(),
        calories: String(fd.get("calories")||"").trim(),
        protein: String(fd.get("protein")||"").trim(),
        carbs: String(fd.get("carbs")||"").trim(),
        fat: String(fd.get("fat")||"").trim(),
        ingredients: String(fd.get("ingredients")||"").split(/\n+/).map(s=>s.trim()).filter(Boolean),
        instructions: String(fd.get("instructions")||"").split(/\n+/).map(s=>s.trim()).filter(Boolean),
        chef_tips: String(fd.get("chef_tips")||"").trim(),
      };
      // Preserve legacy/missing status unless editor explicitly chooses a real status.
      if (selectedStatus !== "__legacy_public__") {
        payload.status = selectedStatus;
      }
      try {
        if (isNew) {
          await window.adminApi.apiCall("/admin/recipes", "POST", payload);
          window.adminApi.showToast("Recipe created", "success");
        } else if (source === "submission") {
          await window.adminApi.apiCall(`/admin/recipe-submissions/${encodeURIComponent(r.id)}`, "PATCH", payload);
          window.adminApi.showToast("Submission updated", "success");
        } else {
          await window.adminApi.apiCall(`/admin/recipes/${encodeURIComponent(r.id)}`, "PATCH", payload);
          window.adminApi.showToast("Recipe updated", "success");
        }
        closeModal();
        await fetchRecipes();
      } catch (err) {
        window.adminApi.showToast(err.message || "Unable to save recipe", "error");
      }
    });
    const qualityEl = modal.querySelector('#recipe-quality-list');
    function renderQuality() {
      if (!qualityEl) return;
      const fd = new FormData(modal.querySelector('#recipe-editor-form'));
      const name = String(fd.get('name')||'').trim();
      const description = String(fd.get('description')||'').trim();
      const image = String(fd.get('image')||'').trim();
      const ingredients = String(fd.get('ingredients')||'').split(/\n+/).map(s=>s.trim()).filter(Boolean);
      const instructions = String(fd.get('instructions')||'').split(/\n+/).map(s=>s.trim()).filter(Boolean);
      const prep = String(fd.get('prep_time')||'').trim();
      const cook = String(fd.get('cook_time')||'').trim();
      const servings = String(fd.get('servings')||'').trim();
      const chefTips = String(fd.get('chef_tips')||'').trim();
      const hasQuantities = ingredients.some(i => /\d|\b(cup|cups|tbsp|tsp|g|kg|ml|l|oz|lb|clove|slice|pinch)\b/i.test(i));

      const checks = [
        { ok: !!name, label: 'Recipe name present' },
        { ok: description.length >= 20, label: 'Clear description (at least 20 characters)' },
        { ok: !!image, label: 'Recipe image selected' },
        { ok: ingredients.length >= 3, label: 'Ingredients listed (3+ items)' },
        { ok: hasQuantities || ingredients.length === 0, label: 'Ingredients include quantities/units where possible' },
        { ok: instructions.length >= 2, label: 'Cooking instructions included (2+ steps)' },
        { ok: !!prep, label: 'Prep time provided' },
        { ok: !!cook, label: 'Cook time provided' },
        { ok: !!servings, label: 'Servings provided' },
        { ok: !!chefTips, label: 'Chef tips / editorial note added (optional but helpful)' },
      ];
      const done = checks.filter(c => c.ok).length;
      qualityEl.innerHTML = `
        <p class="font-mono text-[10px] uppercase tracking-[0.14em] text-ink/55 dark:text-shell/55">${done}/${checks.length} checks met</p>
        <div class="mt-2 grid gap-2 sm:grid-cols-2">
          ${checks.map(c => `
            <div class="flex items-start gap-2 ${c.ok ? 'text-olive dark:text-green-300' : 'text-ink/55 dark:text-shell/55'}">
              <span class="mt-0.5 font-mono text-[10px]">${c.ok ? '✓' : '○'}</span>
              <span class="[overflow-wrap:anywhere]">${c.label}</span>
            </div>`).join('')}
        </div>`;
    }
    modal.querySelector('#recipe-editor-form').addEventListener('input', renderQuality);
    modal.querySelector('#recipe-editor-form').addEventListener('change', renderQuality);
    renderQuality();

    document.body.appendChild(modal);
    // Move focus to name field for keyboard users
    const first = modal.querySelector('input[name="name"]');
    if (first) first.focus({ preventScroll: true });
  }



  async function fetchRecipes() {
    const container = qs("recipe-list");
    if (container) {
      container.innerHTML = `
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-hidden="true">
          ${Array.from({ length: 8 }).map(() => `
            <div class="border border-ink/10 dark:border-shell/10">
              <div class="aspect-[4/3] bg-ink/5 dark:bg-shell/5"></div>
              <div class="space-y-3 p-4">
                <div class="h-2 w-16 bg-ink/10 dark:bg-shell/10"></div>
                <div class="h-5 w-3/4 bg-ink/10 dark:bg-shell/10"></div>
                <div class="h-3 w-full bg-ink/10 dark:bg-shell/10"></div>
                <div class="h-3 w-2/3 bg-ink/10 dark:bg-shell/10"></div>
              </div>
            </div>`).join("")}
        </div>`;
    }
    try {
      const [pending, approved] = await Promise.all([
        window.adminApi.apiCall("/unapproved-recipes").catch(() => []),
        window.adminApi.apiCall("/approved-recipes").catch(() => []),
      ]);
      state.pending = Array.isArray(pending) ? pending : [];
      state.approved = Array.isArray(approved) ? approved : [];
      renderRecipes();
    } catch (error) {
      if (container) container.innerHTML = `<p class="text-sm text-clay">${escapeHtml(error.message || "Unable to load recipes")}</p>`;
      window.adminApi.showToast(error.message || "Unable to load recipes", "error");
    }
  }

  async function init() {
    document.querySelectorAll("[data-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        state.view = tab.dataset.tab === "approved" ? "approved" : "pending";
        renderRecipes();
      });
    });

    document.querySelectorAll("[data-status-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.statusFilter = btn.getAttribute("data-status-filter") || "all";
        renderRecipes();
      });
    });

    const categoryFilter = qs("recipes-category-filter");
    if (categoryFilter) categoryFilter.addEventListener("change", () => {
      state.categoryFilter = categoryFilter.value || "";
      renderRecipes();
    });

    const search = qs("recipes-search");
    if (search) search.addEventListener("input", () => { state.searchQuery = search.value; renderRecipes(); });

    const refresh = qs("refresh-recipes");
    if (refresh) refresh.addEventListener("click", fetchRecipes);

    // Inject "New recipe" button if not present
    if (!qs("new-recipe-btn") && refresh && refresh.parentElement) {
      const btn = document.createElement("button");
      btn.id = "new-recipe-btn";
      btn.type = "button";
      btn.className = "fw-button px-3 py-2 text-[10px]";
      btn.textContent = "New recipe";
      btn.addEventListener("click", () => openRecipeEditor(null, "approved"));
      refresh.parentElement.insertBefore(btn, refresh);
    }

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

    await fetchRecipes();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
