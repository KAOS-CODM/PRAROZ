(function () {
  document.addEventListener("DOMContentLoaded", async () => {
    if (document.getElementById("admin-shell")) {
      await window.adminShell?.init?.();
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
