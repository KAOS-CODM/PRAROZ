(function () {
  const state = {
    page: 1,
    limit: 20,
    filters: {},
    contributors: [],
    topics: [],
    total: 0,
    totalPages: 1,
  };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  const label = (value) => String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

  const formatDate = (value) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Unknown date";
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(date);
  };

  const nameFor = (items, id) => items.find((item) => String(item.id) === String(id))?.name || "";

  function readUrl() {
    const params = new URLSearchParams(window.location.search);
    state.page = Math.max(1, Number(params.get("page")) || 1);
    state.filters = {
      q: params.get("q") || "",
      status: params.get("status") || "",
      format: params.get("format") || "",
      author: params.get("author") || "",
      topic: params.get("topic") || "",
    };
  }

  function writeUrl() {
    const params = new URLSearchParams();
    if (state.page > 1) params.set("page", state.page);
    for (const [key, value] of Object.entries(state.filters)) {
      if (value) params.set(key, value);
    }
    const query = params.toString();
    history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }

  function syncForm() {
    document.getElementById("filter-q").value = state.filters.q || "";
    document.getElementById("filter-status").value = state.filters.status || "";
    document.getElementById("filter-format").value = state.filters.format || "";
    document.getElementById("filter-author").value = state.filters.author || "";
    document.getElementById("filter-topic").value = state.filters.topic || "";
  }

  function renderOptions(select, items) {
    if (!select) return;
    select.innerHTML = '<option value="">All</option>' + items.map((item) => `
      <option value="${escapeHtml(item.slug)}">${escapeHtml(item.name)}</option>
    `).join("");
  }

  async function loadFilterOptions() {
    try {
      const [contributors, topics] = await Promise.all([
        window.adminApi.apiCall("/admin/contributors?limit=100"),
        window.adminApi.apiCall("/admin/topics?limit=100"),
      ]);

      state.contributors = contributors.data || [];
      state.topics = topics.data || [];

      renderOptions(document.getElementById("filter-author"), state.contributors);
      renderOptions(document.getElementById("filter-topic"), state.topics);
    } catch (error) {
      window.adminApi.showToast(error.message || "Unable to load filters.", "error");
    }
  }

  function renderArticles(items) {
    const container = document.getElementById("articles-list");
    const total = document.getElementById("articles-total");
    if (total) total.textContent = `${state.total} ${state.total === 1 ? "article" : "articles"}`;

    if (!items.length) {
      container.innerHTML = `
        <div class="border-b border-ink/15 py-10 dark:border-shell/15">
          <p class="fw-kicker">No results</p>
          <p class="mt-3 font-display text-2xl">No articles match these filters.</p>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">Clear the filters or start a new article.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = items.map((article) => {
      const authors = (article.author_ids || []).map((id) => nameFor(state.contributors, id)).filter(Boolean);
      const topics = (article.topic_ids || []).map((id) => nameFor(state.topics, id)).filter(Boolean);

      return `
        <a href="/admin/article-editor?id=${encodeURIComponent(article.id)}" class="group grid gap-3 border-b border-ink/10 py-6 transition-colors hover:bg-shell/40 sm:grid-cols-[1fr_auto] sm:items-start dark:border-shell/10 dark:hover:bg-white/5">
          <div>
            <p class="fw-kicker">${escapeHtml(label(article.status))} · ${escapeHtml(label(article.format))}</p>
            <h3 class="mt-2 font-display text-2xl font-medium leading-tight tracking-[-0.01em] transition-colors group-hover:text-clay dark:group-hover:text-saffron">
              ${escapeHtml(article.title || "Untitled article")}
            </h3>
            <p class="mt-1 line-clamp-2 max-w-3xl text-sm leading-7 text-ink/55 dark:text-shell/55">
              ${escapeHtml(article.dek || article.excerpt || "No dek yet.")}
            </p>
            <p class="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">
              ${authors.length ? escapeHtml(authors.join(", ")) : "Unassigned author"}
              ${topics.length ? " · " + escapeHtml(topics.join(", ")) : ""}
              · Updated ${escapeHtml(formatDate(article.updated_at))}
            </p>
          </div>

          <span class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/40 dark:text-shell/40">
            Rev ${article.revision} →
          </span>
        </a>
      `;
    }).join("");
  }

  function renderPagination() {
    const container = document.getElementById("articles-pagination");
    if (!container) return;

    if (state.totalPages <= 1) {
      container.innerHTML = "";
      return;
    }

    container.innerHTML = `
      <div class="flex items-center justify-between gap-4 border-t border-ink/15 pt-4 dark:border-shell/15">
        <button type="button" data-page="${state.page - 1}" class="fw-button-ghost" ${state.page <= 1 ? "disabled" : ""}>Previous</button>
        <span class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/50 dark:text-shell/50">
          Page ${state.page} of ${state.totalPages}
        </span>
        <button type="button" data-page="${state.page + 1}" class="fw-button-ghost" ${state.page >= state.totalPages ? "disabled" : ""}>Next</button>
      </div>
    `;

    container.querySelectorAll("button[data-page]").forEach((button) => {
      button.addEventListener("click", () => {
        const page = Number(button.getAttribute("data-page"));
        if (!page || page < 1 || page > state.totalPages) return;
        state.page = page;
        loadArticles();
      });
    });
  }

  async function loadArticles() {
    const container = document.getElementById("articles-list");
    container.innerHTML = '<p class="fw-meta py-8">Loading articles...</p>';

    const params = new URLSearchParams({
      page: String(state.page),
      limit: String(state.limit),
    });

    for (const [key, value] of Object.entries(state.filters)) {
      if (value) params.set(key, value);
    }

    writeUrl();

    try {
      const payload = await window.adminApi.apiCall(`/admin/articles?${params.toString()}`);
      const pagination = payload.pagination || {};
      state.total = pagination.total || 0;
      state.totalPages = pagination.total_pages || 1;
      renderArticles(payload.data || []);
      renderPagination();
    } catch (error) {
      container.innerHTML = `
        <div class="border-b border-ink/15 py-10 dark:border-shell/15">
          <p class="fw-kicker">Unable to load</p>
          <p class="mt-3 font-display text-2xl">${escapeHtml(error.message || "The article list could not be loaded.")}</p>
        </div>
      `;
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    readUrl();
    syncForm();
    await loadFilterOptions();
    syncForm();
    await loadArticles();

    document.getElementById("article-filters").addEventListener("submit", (event) => {
      event.preventDefault();
      state.page = 1;
      state.filters = {
        q: document.getElementById("filter-q").value.trim(),
        status: document.getElementById("filter-status").value,
        format: document.getElementById("filter-format").value,
        author: document.getElementById("filter-author").value,
        topic: document.getElementById("filter-topic").value,
      };
      loadArticles();
    });

    document.getElementById("clear-filters").addEventListener("click", () => {
      state.page = 1;
      state.filters = {};
      syncForm();
      loadArticles();
    });
  });
})();
