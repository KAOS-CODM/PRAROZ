(function () {
  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  const formatDate = (value) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
    }).format(date);
  };

  const labelFor = (action) => String(action || "")
    .replace(/[._]/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

  function renderActivity(items) {
    const container = document.getElementById("recent-activity");
    if (!container) return;

    if (!items.length) {
      container.innerHTML = `
        <div class="border-t border-ink/15 py-8 dark:border-shell/15">
          <p class="font-display text-2xl">No editorial activity yet.</p>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">Actions on articles, users and collections will appear here.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = items.map((item) => `
      <div class="flex flex-col gap-2 border-t border-ink/10 py-4 sm:flex-row sm:items-baseline sm:justify-between dark:border-shell/10">
        <div>
          <p class="font-display text-xl">${escapeHtml(labelFor(item.action))}</p>
          <p class="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">
            ${escapeHtml(item.entity_type || "")}${item.entity_id ? " · " + escapeHtml(String(item.entity_id).slice(0, 10)) : ""}
          </p>
        </div>
        <p class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">
          ${escapeHtml(formatDate(item.created_at))}
        </p>
      </div>
    `).join("");
  }

  async function loadOverview() {
    try {
      const payload = await window.adminApi.apiCall("/admin/overview");
      const data = payload.data || {};
      const counts = data.counts || {};

      const set = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(value ?? 0);
      };

      set("stat-draft", counts.draft);
      set("stat-review", counts.in_review);
      set("stat-scheduled", counts.scheduled);
      set("stat-published", counts.published);
      set("stat-archived", counts.archived);
      set("stat-due", data.scheduled_due);

      renderActivity(Array.isArray(data.recent_activity) ? data.recent_activity : []);
    } catch (error) {
      window.adminApi.showToast(error.message || "Unable to load the editorial overview.", "error");
    }
  }

  document.addEventListener("DOMContentLoaded", loadOverview);
})();
