(function () {
  const form = document.getElementById("login-form");
  const email = document.getElementById("email");
  const password = document.getElementById("password");
  const toggle = document.getElementById("togglePassword");
  const status = document.getElementById("login-status");
  const button = document.getElementById("loginBtn");

  const pwForm = document.getElementById("password-change-form");
  const currentPassword = document.getElementById("current-password");
  const newPassword = document.getElementById("new-password");
  const confirmPassword = document.getElementById("confirm-password");
  const pwStatus = document.getElementById("password-change-status");
  const pwButton = document.getElementById("passwordChangeBtn");

  if (!form || !password || !button) return;

  toggle?.addEventListener("click", () => {
    const visible = password.type === "text";
    password.type = visible ? "password" : "text";
    toggle.textContent = visible ? "Show" : "Hide";
    toggle.setAttribute("aria-label", visible ? "Show password" : "Hide password");
  });

  const setStatus = (message, success = false) => {
    if (!status) return;
    status.textContent = message;
    status.className = success
      ? "min-h-5 text-sm text-olive dark:text-green-300"
      : "min-h-5 text-sm text-clay dark:text-red-300";
  };

  const setPwStatus = (message, success = false) => {
    if (!pwStatus) return;
    pwStatus.textContent = message;
    pwStatus.className = success
      ? "min-h-5 text-sm text-olive dark:text-green-300"
      : "min-h-5 text-sm text-clay dark:text-red-300";
  };

  function safeNextPath() {
    const params = new URLSearchParams(window.location.search);
    const value = params.get("next");
    if (typeof value !== "string") return "/admin";
    const trimmed = value.trim();
    if (!trimmed.startsWith("/admin")) return "/admin";
    if (trimmed.startsWith("//")) return "/admin";
    if (trimmed.includes("\\")) return "/admin";
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return "/admin";
    try {
      const parsed = new URL(trimmed, window.location.origin);
      if (parsed.origin !== window.location.origin) return "/admin";
      const pathname = parsed.pathname || "";
      if (!pathname.startsWith("/admin")) return "/admin";
      if (pathname === "/admin/login" || pathname === "/adminLogin" || pathname === "/admin/logout") return "/admin";
      parsed.searchParams.delete("next");
      parsed.searchParams.delete("notice");
      const search = parsed.searchParams.toString();
      return pathname + (search ? `?${search}` : "");
    } catch {
      return "/admin";
    }
  }

  function showPasswordChangeMode() {
    form.classList.add("hidden");
    pwForm?.classList.remove("hidden");
    setPwStatus("");
    currentPassword?.focus();
  }

  function showLoginMode() {
    pwForm?.classList.add("hidden");
    form.classList.remove("hidden");
  }

  const notice = new URLSearchParams(window.location.search).get("notice");
  if (notice === "password-change-required") {
    const token = localStorage.getItem("adminToken");
    if (token && pwForm) {
      showPasswordChangeMode();
      setPwStatus("Your password must be changed before continuing.");
    } else {
      setStatus("Your password must be changed before continuing.");
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Signing in...';
    setStatus("");

    try {
      const usingEditorialAccount = email?.value.trim().length > 0;
      const endpoint = usingEditorialAccount
        ? `${window.API_BASE_URL}/admin/login`
        : `${window.API_BASE_URL}/validate-admin`;

      const body = usingEditorialAccount
        ? { email: email.value.trim(), password: password.value }
        : { password: password.value };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await response.json().catch(() => ({}));
      const token = data?.data?.token || data?.token;
      const user = data?.data?.user || null;

      if (!response.ok || !token) {
        throw new Error(
          data?.error?.message ||
          data?.message ||
          "Unable to sign in with those details."
        );
      }

      localStorage.setItem("adminToken", token);

      if (user?.must_change_password) {
        // keep current password value available for the change form convenience? no, do not copy.
        if (currentPassword) currentPassword.value = "";
        showPasswordChangeMode();
        setPwStatus("Your temporary password must be changed before continuing.");
        return;
      }

      window.location.href = safeNextPath();
    } catch (error) {
      setStatus(error.message || "Unable to sign in.");
    } finally {
      button.disabled = false;
      button.innerHTML = original;
    }
  });

  pwForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!pwButton) return;

    const token = localStorage.getItem("adminToken");
    if (!token) {
      setPwStatus("Your session is missing. Please sign in again.");
      showLoginMode();
      return;
    }

    const current = currentPassword?.value || "";
    const next = newPassword?.value || "";
    const confirm = confirmPassword?.value || "";

    if (!current || !next || !confirm) {
      setPwStatus("Complete all password fields.");
      return;
    }
    if (next.length < 12) {
      setPwStatus("Password must be at least 12 characters.");
      return;
    }
    if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) {
      setPwStatus("Password must include a letter and a number.");
      return;
    }
    if (next !== confirm) {
      setPwStatus("New password and confirmation do not match.");
      return;
    }

    const original = pwButton.innerHTML;
    pwButton.disabled = true;
    pwButton.innerHTML = "Updating password...";
    setPwStatus("");

    try {
      const response = await fetch(`${window.API_BASE_URL}/admin/change-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify({
          current_password: current,
          new_password: next,
        }),
      });

      const data = await response.json().catch(() => ({}));
      const newToken = data?.data?.token || data?.token;

      if (!response.ok || !newToken) {
        throw new Error(
          data?.error?.message ||
          data?.message ||
          "Unable to update password."
        );
      }

      localStorage.setItem("adminToken", newToken);
      setPwStatus("Password updated. Redirecting...", true);
      window.location.href = safeNextPath();
    } catch (error) {
      setPwStatus(error.message || "Unable to update password.");
    } finally {
      pwButton.disabled = false;
      pwButton.innerHTML = original;
    }
  });
})();
