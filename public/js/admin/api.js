(function () {
  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  function getAuthHeaders(isFormData = false) {
    const token = localStorage.getItem("adminToken");
    return {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  async function apiCall(endpoint, method = "GET", body = null) {
    const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
    const options = {
      method,
      headers: getAuthHeaders(isFormData),
    };

    if (body !== null && body !== undefined) {
      options.body = isFormData ? body : JSON.stringify(body);
    }

    const response = await fetch(`${window.API_BASE_URL}${endpoint}`, options);

    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : await response.text().catch(() => null);

    if (response.status === 401) {
      localStorage.removeItem("adminToken");
      if (window.location.pathname.startsWith("/admin")) {
        window.location.href = "/adminLogin";
      }
    }

    if (!response.ok) {
      const message =
        (data && typeof data === "object" && data.error && data.error.message) ||
        (data && typeof data === "object" && data.message) ||
        (typeof data === "string" && data) ||
        `Request failed with status ${response.status}`;
      const error = new Error(message);
      error.status = response.status;
      error.code = data?.error?.code;
      error.details = data?.error?.details;
      throw error;
    }

    return data;
  }

  function showLoader(target) {
    const container =
      typeof target === "string" ? document.getElementById(target) : target;
    if (!container) return;

    container.innerHTML = `
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        ${Array.from({ length: 3 }, () => `
          <div class="animate-pulse rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <div class="h-40 rounded-xl bg-slate-200 dark:bg-slate-700"></div>
            <div class="mt-4 h-4 w-24 rounded bg-slate-200 dark:bg-slate-700"></div>
            <div class="mt-3 h-4 w-full rounded bg-slate-200 dark:bg-slate-700"></div>
            <div class="mt-2 h-4 w-5/6 rounded bg-slate-200 dark:bg-slate-700"></div>
            <div class="mt-6 flex gap-3">
              <div class="h-10 flex-1 rounded-lg bg-slate-200 dark:bg-slate-700"></div>
              <div class="h-10 flex-1 rounded-lg bg-slate-200 dark:bg-slate-700"></div>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  function hideLoader(target) {
    const container =
      typeof target === "string" ? document.getElementById(target) : target;
    if (container) container.innerHTML = "";
  }

  function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const toneMap = {
      success: { classes: "border-olive bg-olive text-paper" },
      error: { classes: "border-clay bg-clay text-paper" },
      warning: { classes: "border-saffron bg-saffron text-ink" },
      info: {
        classes:
          "border-ink/20 bg-paper text-ink dark:border-shell/20 dark:bg-night dark:text-shell",
      },
    };

    const tone = toneMap[type] || toneMap.info;

    const toast = document.createElement("div");
    toast.className = `pointer-events-auto border px-4 py-3 shadow-lg ${tone.classes}`;
    toast.innerHTML = `
      <p class="font-mono text-[10px] uppercase leading-5 tracking-[0.14em]">
        ${escapeHtml(message)}
      </p>
    `;

    container.appendChild(toast);
    setTimeout(() => {
      toast.classList.add("opacity-0", "translate-y-2");
      setTimeout(() => toast.remove(), 220);
    }, 3600);
  }

  function confirmModal({
    title = "Confirm action",
    message = "Are you sure you want to continue?",
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    confirmClass =
      "bg-slate-900 text-white hover:bg-slate-700 dark:bg-emerald-500 dark:hover:bg-emerald-400",
  }) {
    return new Promise((resolve) => {
      const root = document.getElementById("modal-root");
      if (!root) return resolve(false);

      const backdrop = document.createElement("div");
      backdrop.className =
        "modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 px-4 py-6";
      backdrop.innerHTML = `
        <div class="w-full max-w-md border border-ink/20 bg-paper p-6 shadow-2xl dark:border-shell/20 dark:bg-night">
          <p class="fw-kicker">Confirm</p>
          <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell">${escapeHtml(title)}</h3>
          <p class="mt-3 text-sm leading-7 text-ink/65 dark:text-shell/65">${escapeHtml(message)}</p>
          <div class="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" class="cancel-btn fw-button-ghost">${escapeHtml(cancelLabel)}</button>
            <button type="button" class="confirm-btn fw-button">${escapeHtml(confirmLabel)}</button>
          </div>
        </div>
      `;

      root.innerHTML = "";
      root.appendChild(backdrop);

      const cleanup = () => {
        backdrop.remove();
        root.innerHTML = "";
      };

      backdrop.querySelector(".cancel-btn").addEventListener("click", () => {
        cleanup();
        resolve(false);
      });

      backdrop.querySelector(".confirm-btn").addEventListener("click", () => {
        cleanup();
        resolve(true);
      });
    });
  }

  window.adminApi = {
    apiCall,
    showLoader,
    hideLoader,
    showToast,
    confirmModal,
  };
})();

