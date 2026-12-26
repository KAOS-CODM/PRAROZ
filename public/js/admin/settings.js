(function () {
  function formatTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Recently";
    return date.toLocaleString();
  }

  document.addEventListener("DOMContentLoaded", () => {
    // Theme toggle buttons
    const themeLight = document.getElementById("theme-light");
    const themeDark = document.getElementById("theme-dark");

    if (themeLight && themeDark) {
      // Check current system preference
      const prefersDark = window.matchMedia(
        "(prefers-color-scheme: dark)"
      ).matches;

      if (prefersDark) {
        themeDark.classList.add("bg-saffron", "dark:bg-saffron/80");
        themeDark.classList.remove("border-shell/30");
        themeLight.classList.add("border-shell/30", "dark:border-shell/30");
        themeLight.classList.remove("bg-saffron", "dark:bg-saffron/80");
      } else {
        themeLight.classList.add("bg-saffron", "dark:bg-saffron/80");
        themeLight.classList.remove("border-shell/30");
        themeDark.classList.add("border-shell/30", "dark:border-shell/30");
        themeDark.classList.remove("bg-saffron", "dark:bg-saffron/80");
      }

      // Button click handlers
      themeLight.addEventListener("click", () => {
        themeLight.classList.add("bg-saffron", "dark:bg-saffron/80");
        themeLight.classList.remove("border-shell/30");
        themeDark.classList.add("border-shell/30", "dark:border-shell/30");
        themeDark.classList.remove("bg-saffron", "dark:bg-saffron/80");
        window.adminApi.showToast("Switched to light theme", "success");
      });

      themeDark.addEventListener("click", () => {
        themeDark.classList.add("bg-saffron", "dark:bg-saffron/80");
        themeDark.classList.remove("border-shell/30");
        themeLight.classList.add("border-shell/30", "dark:border-shell/30");
        themeLight.classList.remove("bg-saffron", "dark:bg-saffron/80");
        window.adminApi.showToast("Switched to dark theme", "success");
      });
    }

    // Refresh button
    const refreshBtn = document.getElementById("refresh-settings");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => {
        window.adminApi.showToast("Settings refreshed", "success");
      });
    }

    // Initialize dark mode via shared script if available
    if (window.darkmode) {
      window.darkmode.init();
    }
  });
})();