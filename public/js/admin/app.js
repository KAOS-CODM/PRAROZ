(function () {
  document.addEventListener("DOMContentLoaded", async () => {
    if (document.getElementById("admin-shell")) {
      if (!window.adminShell || typeof window.adminShell.init !== "function") {
        console.error("[admin-shell] #admin-shell mount found but window.adminShell.init is unavailable. Ensure /js/admin/shell.js is loaded before /js/admin/app.js.");
        return;
      }
      await window.adminShell.init();
      return;
    }

    window.adminUi?.setThemeFromStorage?.();
    window.adminUi?.bindThemeToggle?.();
    window.adminUi?.highlightActiveNav?.();
    window.adminUi?.bindGlobalSearchDispatch?.();
    window.adminUi?.bindLogout?.();
    window.adminAuth?.requireAdminOrRedirect?.();
  });
})();
