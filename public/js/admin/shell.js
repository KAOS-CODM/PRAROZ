(function () {
  const NAV = [
    { key: "dashboard", label: "Dashboard", href: "/admin", group: "primary", roles: ["administrator", "editor", "author", "contributor"] },
    { key: "articles", label: "Articles", href: "/admin/articles", group: "primary", roles: ["administrator", "editor", "author", "contributor"] },
    { key: "media", label: "Media", href: "/admin/media", group: "primary", roles: ["administrator", "editor", "author", "contributor"] },
    { key: "contributors", label: "Contributors", href: "/admin/contributors", group: "primary", roles: ["administrator", "editor"] },
    { key: "topics", label: "Topics", href: "/admin/topics", group: "primary", roles: ["administrator", "editor"] },
    { key: "tags", label: "Tags", href: "/admin/tags", group: "primary", roles: ["administrator", "editor"] },
    { key: "collections", label: "Collections", href: "/admin/collections", group: "primary", roles: ["administrator", "editor"] },
    { key: "static-pages", label: "Pages", href: "/admin/static-pages", group: "primary", roles: ["administrator", "editor"] },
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

  // Determine the section key from the active page
  const getSectionKey = () => {
    const active = document.body?.getAttribute("data-active-page");
    if (!active) return null;

    // Map data-active-page values to NAV keys
    const pageToSection = {
      dashboard: "dashboard",
      articles: "articles",
      contributors: "contributors",
      topics: "topics",
      tags: "tags",
      collections: "collections",
      "static-pages": "static-pages",
      settings: "settings",
      recipes: "recipes",
      comments: "comments",
      contacts: "contacts",
      users: "users",
      audit: "audit",
    };

    return pageToSection[active] || null;
  };

  // Get the group for a nav item
  const getGroup = (key) => {
    const item = NAV.find((i) => i.key === key);
    return item ? item.group : "utility";
  };

  // Get items for a specific group
  const getNavItemsByGroup = (group) => NAV.filter((item) => item.group === group);

  const linkHtml = (item, role, activeKey) => {
    if (!item.roles.includes(role)) return "";

    const active = item.key === activeKey;

    return `
      <a
        href="${item.href}"
        class="whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.16em] transition-colors ${
          active ? "text-clay dark:text-saffron" : "text-ink/55 hover:text-clay dark:text-shell/55 dark:hover:text-saffron"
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

    const primaryLinks = NAV.filter((item) => item.group === "primary")
      .map((item) => linkHtml(item, role, activeKey))
      .join("");
    const utilityLinks = NAV.filter((item) => item.group === "utility")
      .map((item) => linkHtml(item, role, activeKey))
      .join("");

    mount.innerHTML = `
      <header class="border-b border-ink/15 bg-paper dark:border-shell/15 dark:bg-night">
        <div class="fw-container py-5">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-2">
              <a href="/admin" class="font-display text-4xl font-medium leading-none tracking-[-0.04em] text-ink dark:text-shell">
                FOODWAYS
              </a>
              <span class="font-mono text-[9px] uppercase tracking-[0.2em] text-clay dark:text-saffron">
                Editorial Desk
              </span>
            </div>

            <div class="flex items-center gap-3">
              <button
                id="admin-nav-toggle"
                type="button"
                class="border border-ink/20 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink transition-colors hover:border-clay hover:text-clay dark:border-shell/20 dark:text-shell dark:hover:border-saffron dark:hover:text-saffron lg:hidden"
                aria-expanded="false"
                aria-controls="admin-nav-panel"
              >
                Menu
              </button>

              <div class="hidden flex-wrap items-center gap-4 lg:flex">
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
          </div>
        </div>
      </header>

      <div id="admin-nav-panel" class="hidden border-b border-ink/15 bg-paper dark:border-shell/15 dark:bg-night lg:block">
        <div class="fw-container py-4 lg:py-5">
          <div class="flex flex-col gap-4 border-t border-ink/10 pt-4 dark:border-shell/10 lg:hidden">
            <span class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/55 dark:text-shell/55">
              ${escapeHtml(me.name)} · ${escapeHtml(me.role)}
            </span>
            <div class="flex flex-wrap items-center gap-3">
              <button
                id="theme-toggle-mobile"
                type="button"
                class="border border-ink/20 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink dark:border-shell/20 dark:text-shell"
                aria-label="Toggle theme"
              >
                Dark
              </button>
              <button
                id="logout-button-mobile"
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

          <div class="mt-4 lg:mt-0">
            <p class="mb-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/45 dark:text-shell/45">Editorial sections</p>
            <nav class="flex max-w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-x-5 sm:gap-y-3" aria-label="Editorial sections">
              ${primaryLinks}
            </nav>
          </div>

          <div class="mt-5 border-t border-ink/15 pt-4 dark:border-shell/15">
            <p class="mb-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/45 dark:text-shell/45">Administration &amp; moderation</p>
            <nav class="flex max-w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-x-5 sm:gap-y-3" aria-label="Administration and moderation">
              ${utilityLinks}
            </nav>
          </div>
        </div>
      </div>
    `;

    window.adminUi?.setThemeFromStorage?.();
    window.adminUi?.bindThemeToggle?.();
    window.adminUi?.bindLogout?.();

    const navToggle = document.getElementById("admin-nav-toggle");
    const navPanel = document.getElementById("admin-nav-panel");
    const mobileTheme = document.getElementById("theme-toggle-mobile");
    const mobileLogout = document.getElementById("logout-button-mobile");
    const desktopTheme = document.getElementById("theme-toggle");
    const desktopLogout = document.getElementById("logout-button");

    const syncMobileThemeLabel = () => {
      if (mobileTheme && desktopTheme) mobileTheme.textContent = desktopTheme.textContent || "Dark";
    };
    syncMobileThemeLabel();

    if (mobileTheme && desktopTheme) {
      mobileTheme.addEventListener("click", () => {
        desktopTheme.click();
        syncMobileThemeLabel();
      });
    }
    if (mobileLogout && desktopLogout) {
      mobileLogout.addEventListener("click", () => desktopLogout.click());
    }

    if (navToggle && navPanel) {
      const setOpen = (open) => {
        navToggle.setAttribute("aria-expanded", open ? "true" : "false");
        navToggle.textContent = open ? "Close" : "Menu";
        navPanel.classList.toggle("hidden", !open);
        // Keep visible on large screens regardless.
        if (window.matchMedia("(min-width: 1024px)").matches) {
          navPanel.classList.remove("hidden");
          navToggle.setAttribute("aria-expanded", "false");
          navToggle.textContent = "Menu";
        }
      };

      navToggle.addEventListener("click", () => {
        const open = navToggle.getAttribute("aria-expanded") === "true";
        setOpen(!open);
      });

      navPanel.addEventListener("click", (event) => {
        const link = event.target.closest("a[href]");
        if (!link) return;
        if (window.matchMedia("(min-width: 1024px)").matches) return;
        setOpen(false);
      });

      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && navToggle.getAttribute("aria-expanded") === "true") {
          setOpen(false);
          navToggle.focus();
        }
      });

      const mq = window.matchMedia("(min-width: 1024px)");
      const handleMq = () => {
        if (mq.matches) {
          navPanel.classList.remove("hidden");
          navToggle.setAttribute("aria-expanded", "false");
          navToggle.textContent = "Menu";
        } else {
          navPanel.classList.add("hidden");
          navToggle.setAttribute("aria-expanded", "false");
          navToggle.textContent = "Menu";
        }
      };
      if (typeof mq.addEventListener === "function") mq.addEventListener("change", handleMq);
      else if (typeof mq.addListener === "function") mq.addListener(handleMq);
      handleMq();
    }

    return me;
  }

  let _ready = null;
  const ensureInit = () => {
    if (!_ready) _ready = init();
    return _ready;
  };
  window.adminShell = { init: ensureInit, NAV, ready: () => _ready };
})();