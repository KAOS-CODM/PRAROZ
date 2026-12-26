(function () {
  const NAV = [
    { key: "dashboard", label: "Dashboard", href: "/admin", group: "primary", roles: ["administrator", "editor", "author", "contributor"] },
    { key: "articles", label: "Articles", href: "/admin/articles", group: "primary", roles: ["administrator", "editor", "author", "contributor"] },
    { key: "media", label: "Media", href: "/admin/media", group: "primary", roles: ["administrator", "editor", "author", "contributor"] },
    { key: "contributors", label: "Contributors", href: "/admin/contributors", group: "primary", roles: ["administrator", "editor"] },
    { key: "topics", label: "Topics", href: "/admin/topics", group: "primary", roles: ["administrator", "editor"] },
    { key: "tags", label: "Tags", href: "/admin/tags", group: "primary", roles: ["administrator", "editor"] },
    { key: "collections", label: "Collections", href: "/admin/collections", group: "primary", roles: ["administrator", "editor"] },
    { key: "moderation", label: "Moderation", href: "/admin/moderation", group: "utility", roles: ["administrator", "editor"] },
    { key: "recipes", label: "Recipe moderation", href: "/admin/recipes", group: "utility", roles: ["administrator", "editor"] },
    { key: "comments", label: "Comments", href: "/admin/comments", group: "utility", roles: ["administrator", "editor"] },
    { key: "contacts", label: "Inbox", href: "/admin/contacts", group: "utility", roles: ["administrator", "editor"] },
    { key: "users", label: "Users", href: "/admin/users", group: "utility", roles: ["administrator"] },
    { key: "audit", label: "Audit", href: "/admin/audit", group: "utility", roles: ["administrator", "editor"] },
    { key: "settings", label: "Settings", href: "/admin/settings", group: "utility", roles: ["administrator"] },
  ];

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  const linkHtml = (item, role, activeKey) => {
    if (!item.roles.includes(role)) return "";
    const active = item.key === activeKey;

    return `
      <a
        href="${item.href}"
        class="whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.16em] transition-colors ${
          active
            ? "text-clay dark:text-saffron"
            : "text-ink/55 hover:text-clay dark:text-shell/55 dark:hover:text-saffron"
        }"
        ${active ? 'aria-current="page"' : ""}
      >
        ${item.label}
      </a>
    `;
  };

  async function init() {
    const mount = document.getElementById("admin-shell");
    if (!mount) return null;

    const token = localStorage.getItem("adminToken");
    if (!token) {
      window.location.href = "/adminLogin";
      return null;
    }

    let me;
    try {
      me = await window.adminApi.apiCall("/admin/me");
      me = me.data;
    } catch (error) {
      localStorage.removeItem("adminToken");
      window.location.href = "/adminLogin";
      return null;
    }

    window.adminSession = { user: me };
    const activeKey = document.body.getAttribute("data-active-page") || "dashboard";
    const role = me.role;

    mount.innerHTML = `
      <header class="border-b border-ink/15 bg-paper dark:border-shell/15 dark:bg-night">
        <div class="fw-container py-5">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="flex flex-wrap items-baseline gap-x-4 gap-y-2">
              <a href="/admin" class="font-display text-4xl font-medium leading-none tracking-[-0.04em] text-ink dark:text-shell">
                FOODWAYS
              </a>
              <span class="font-mono text-[9px] uppercase tracking-[0.2em] text-clay dark:text-saffron">
                Editorial Desk
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-4">
              <span class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/55 dark:text-shell/55">
                ${escapeHtml(me.name)} · ${escapeHtml(me.role)}
              </span>

              <button
                id="theme-toggle"
                type="button"
                class="border border-ink/20 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink dark:border-shell/20 dark:text-shell"
                aria-label="Toggle theme"
              >
                Dark
              </button>

              <button
                id="logout-button"
                type="button"
                class="border border-ink/20 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink transition-colors hover:border-clay hover:text-clay dark:border-shell/20 dark:text-shell dark:hover:border-saffron dark:hover:text-saffron"
              >
                Log out
              </button>

              <a
                href="/"
                class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/55 underline decoration-ink/20 underline-offset-4 hover:text-clay dark:text-shell/55 dark:hover:text-saffron"
              >
                View site
              </a>
            </div>
          </div>

          <nav class="mt-5 flex max-w-full flex-wrap gap-x-5 gap-y-3 border-t border-ink/15 pt-3 dark:border-shell/15" aria-label="Editorial sections">
            ${NAV.filter((item) => item.group === "primary").map((item) => linkHtml(item, role, activeKey)).join("")}
          </nav>

          <nav class="mt-3 flex max-w-full flex-wrap gap-x-5 gap-y-3 border-t border-ink/15 pt-3 dark:border-shell/15" aria-label="Administration and moderation">
            ${NAV.filter((item) => item.group === "utility").map((item) => linkHtml(item, role, activeKey)).join("")}
          </nav>
        </div>
      </header>
    `;

    window.adminUi?.setThemeFromStorage?.();
    window.adminUi?.bindThemeToggle?.();
    window.adminUi?.bindLogout?.();

    return me;
  }

  let _ready = null;
  const ensureInit = () => {
    if (!_ready) _ready = init();
    return _ready;
  };
  window.adminShell = { init: ensureInit, NAV, ready: () => _ready };
})();
