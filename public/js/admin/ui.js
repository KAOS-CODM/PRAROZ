(function () {
  function setThemeFromStorage() {
    const isDark = localStorage.getItem("theme") === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    updateThemeButton();
  }

  function updateThemeButton() {
    const btn = document.getElementById("theme-toggle");
    if (!btn) return;

    const isDark = document.documentElement.classList.contains("dark");
    btn.textContent = isDark ? "Light" : "Dark";
    btn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
    btn.setAttribute("aria-pressed", String(isDark));
  }

  function bindThemeToggle() {
    const btn = document.getElementById("theme-toggle");
    if (!btn || btn.dataset.bound === "true") return;

    btn.dataset.bound = "true";
    updateThemeButton();

    btn.addEventListener("click", () => {
      document.documentElement.classList.toggle("dark");
      localStorage.setItem(
        "theme",
        document.documentElement.classList.contains("dark") ? "dark" : "light"
      );
      updateThemeButton();
    });
  }

  function highlightActiveNav() {
    if (document.getElementById("admin-shell")) return;

    const active = document.body?.getAttribute("data-active-page");
    if (!active) return;

    document.querySelectorAll("[data-nav]").forEach((a) => {
      const isActive = a.getAttribute("data-nav") === active;
      const icon = a.querySelector("span.inline-flex");
      if (icon) {
        icon.classList.toggle("bg-emerald-600", isActive);
        icon.classList.toggle("text-white", isActive);
        icon.classList.toggle("bg-slate-100", !isActive);
        icon.classList.toggle("text-slate-600", !isActive);
      }
      a.classList.toggle("bg-slate-50", isActive);
      a.classList.toggle("text-emerald-700", isActive);
      a.classList.toggle("dark:bg-slate-800", isActive);
    });
  }

  function bindGlobalSearchDispatch() {
    const search = document.getElementById("admin-global-search");
    if (!search) return;

    search.addEventListener("input", () => {
      document.dispatchEvent(
        new CustomEvent("admin:search", { detail: search.value || "" })
      );
    });
  }

  function bindLogout() {
    const btn = document.getElementById("logout-button");
    if (!btn || btn.dataset.bound === "true") return;

    btn.dataset.bound = "true";
    btn.addEventListener("click", () => {
      if (btn.dataset.loggingOut === "true") return;
      btn.dataset.loggingOut = "true";
      btn.disabled = true;
      try {
        localStorage.removeItem("adminToken");
      } finally {
        // Full navigation to server-side logout clears HttpOnly cookie and redirects to /admin/login.
        window.location.assign("/admin/logout");
      }
    });
  }

  window.adminUi = {
    setThemeFromStorage,
    bindThemeToggle,
    highlightActiveNav,
    bindGlobalSearchDispatch,
    bindLogout,
  };
})();
