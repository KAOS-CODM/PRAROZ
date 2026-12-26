(function () {
  const ROLES = ["administrator", "editor", "author", "contributor"];
  const STATUSES = ["active", "disabled"];

  const state = {
    items: [],
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
    search: "",
    me: null,
    loading: false,
  };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  const qs = (id) => document.getElementById(id);
  const label = (value) => String(value || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  function formatDate(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function filteredItems() {
    const q = state.search.trim().toLowerCase();
    if (!q) return state.items;
    return state.items.filter((u) => [u.name, u.email, u.role, u.status].filter(Boolean).join(" ").toLowerCase().includes(q));
  }

  function render() {
    const list = qs("users-list");
    const total = qs("users-total");
    const items = filteredItems();
    if (total) total.textContent = `${state.total} ${state.total === 1 ? "user" : "users"}${state.search ? ` · ${items.length} shown on this page` : ""}`;
    if (!list) return;

    if (!items.length) {
      list.innerHTML = `
        <div class="border-b border-ink/15 py-10 dark:border-shell/15">
          <p class="fw-kicker">${state.search ? "No matches" : "No users"}</p>
          <p class="mt-3 font-display text-2xl">${state.search ? "No users match this search." : "No users found."}</p>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">${state.search ? "Try a different search term." : "Create a user to get started."}</p>
        </div>`;
      renderPagination();
      return;
    }

    list.innerHTML = items.map((u) => {
      const isSelf = state.me && String(state.me.id) === String(u.id);
      const statusTone = u.status === "active" ? "text-olive dark:text-saffron" : "text-clay";
      return `
        <article class="border-b border-ink/10 py-5 dark:border-shell/10">
          <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-3">
                <p class="fw-kicker">${escapeHtml(label(u.role || "user"))}</p>
                <span class="font-mono text-[9px] uppercase tracking-[0.14em] ${statusTone}">${escapeHtml(label(u.status || "unknown"))}</span>
                ${isSelf ? '<span class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">You</span>' : ""}
              </div>
              <h3 class="mt-2 font-display text-2xl font-medium tracking-[-0.01em]">${escapeHtml(u.name || "Unnamed user")}</h3>
              <p class="mt-1 text-sm text-ink/65 dark:text-shell/65">${escapeHtml(u.email || "—")}</p>
              <div class="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">
                <span>Last login: ${escapeHtml(formatDate(u.last_login_at))}</span>
                <span>Created: ${escapeHtml(formatDate(u.created_at))}</span>
                ${u.must_change_password ? "<span class=\"text-clay\">Password change required</span>" : ""}
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="fw-button-ghost" data-action="role" data-id="${escapeHtml(u.id)}" ${isSelf ? "disabled" : ""}>Role</button>
              <button type="button" class="fw-button-ghost" data-action="status" data-id="${escapeHtml(u.id)}" ${isSelf ? "disabled" : ""}>${u.status === "active" ? "Disable" : "Activate"}</button>
              <button type="button" class="fw-button-ghost" data-action="reset" data-id="${escapeHtml(u.id)}">Reset password</button>
            </div>
          </div>
        </article>`;
    }).join("");

    list.querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-id");
        const action = btn.getAttribute("data-action");
        const user = state.items.find((u) => String(u.id) === String(id));
        if (!user) return;
        if (action === "role") openRoleModal(user);
        if (action === "status") toggleStatus(user);
        if (action === "reset") resetPassword(user);
      });
    });

    renderPagination();
  }

  function renderPagination() {
    const el = qs("users-pagination");
    if (!el) return;
    el.innerHTML = `
      <p class="fw-meta">Page ${state.page} / ${state.totalPages}</p>
      <div class="flex items-center gap-2">
        <button type="button" class="fw-button-ghost" id="users-prev" ${state.page <= 1 ? "disabled" : ""}>Previous</button>
        <button type="button" class="fw-button-ghost" id="users-next" ${state.page >= state.totalPages ? "disabled" : ""}>Next</button>
      </div>`;
    const prev = qs("users-prev");
    const next = qs("users-next");
    if (prev) prev.addEventListener("click", () => { if (state.page > 1) load(state.page - 1); });
    if (next) next.addEventListener("click", () => { if (state.page < state.totalPages) load(state.page + 1); });
  }

  function openCreateModal() {
    const root = qs("modal-root");
    if (!root) return;
    root.innerHTML = `
      <div class="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 px-4 py-6 overflow-y-auto">
        <div class="my-8 w-full max-w-xl border border-ink/20 bg-paper p-6 shadow-2xl dark:border-shell/20 dark:bg-night">
          <p class="fw-kicker">New user</p>
          <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em]">Create account</h3>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">Leave the password blank to generate a temporary password. If you set one now, it must be at least 12 characters and include a letter and a number.</p>
          <form id="user-create-form" class="mt-6 space-y-4" novalidate>
            <div>
              <label class="fw-meta" for="user-name">Name</label>
              <input id="user-name" class="fw-input mt-2" required maxlength="120" />
            </div>
            <div>
              <label class="fw-meta" for="user-email">Email</label>
              <input id="user-email" class="fw-input mt-2" type="email" required maxlength="254" />
            </div>
            <div>
              <label class="fw-meta" for="user-role">Role</label>
              <select id="user-role" class="fw-input mt-2">
                ${ROLES.map((r) => `<option value="${r}" ${r === "contributor" ? "selected" : ""}>${escapeHtml(label(r))}</option>`).join("")}
              </select>
            </div>
            <div>
              <label class="fw-meta" for="user-password">Password (optional)</label>
              <input id="user-password" class="fw-input mt-2" type="password" autocomplete="new-password" minlength="12" placeholder="Leave blank to generate temporary password" />
              <p class="mt-2 text-xs leading-5 text-ink/45 dark:text-shell/45">Minimum 12 characters, with at least one letter and one number.</p>
            </div>
            <p id="user-create-error" class="hidden text-sm text-clay" role="alert"></p>
            <div class="flex justify-end gap-3 pt-2">
              <button type="button" id="user-create-cancel" class="fw-button-ghost">Cancel</button>
              <button type="submit" id="user-create-submit" class="fw-button">Create user</button>
            </div>
          </form>
        </div>
      </div>`;
    const close = () => { if (root) root.innerHTML = ""; };
    qs("user-create-cancel")?.addEventListener("click", close);
    root.querySelector(".modal-backdrop")?.addEventListener("click", (e) => { if (e.target === e.currentTarget) close(); });
    qs("user-create-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = qs("user-create-error");
      const submit = qs("user-create-submit");
      if (errEl) { errEl.textContent = ""; errEl.classList.add("hidden"); }
      if (submit) { submit.disabled = true; submit.textContent = "Creating..."; }

      const name = qs("user-name")?.value.trim() || "";
      const email = qs("user-email")?.value.trim() || "";
      const role = qs("user-role")?.value || "contributor";
      const pw = qs("user-password")?.value || "";

      const showError = (message) => {
        if (errEl) { errEl.textContent = message; errEl.classList.remove("hidden"); }
        if (submit) { submit.disabled = false; submit.textContent = "Create user"; }
      };

      if (!name) return showError("Name is required.");
      if (!email) return showError("A valid email address is required.");
      if (pw) {
        if (pw.length < 12) return showError("Password must be at least 12 characters.");
        if (pw.length > 200) return showError("Password is too long.");
        if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return showError("Password must include a letter and a number.");
      }

      const payload = { name, email, role };
      if (pw) payload.password = pw;
      try {
        const res = await window.adminApi.apiCall("/admin/users", "POST", payload);
        close();
        window.adminApi.showToast("User created", "success");
        await load(1);
        const temp = res?.data?.temporary_password;
        if (temp) showTemporaryPassword("User created", temp, "Share this temporary password securely. It will not be shown again.");
      } catch (err) {
        showError(err.message || "Unable to create user.");
      }
    });
  }

  function showTemporaryPassword(title, password, note) {
    const root = qs("modal-root");
    if (!root) return;
    root.innerHTML = `
      <div class="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 px-4 py-6 overflow-y-auto">
        <div class="my-8 w-full max-w-lg border border-ink/20 bg-paper p-6 shadow-2xl dark:border-shell/20 dark:bg-night">
          <p class="fw-kicker">Sensitive</p>
          <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em]">${escapeHtml(title)}</h3>
          <p class="mt-3 text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(note)}</p>
          <div class="mt-5 border border-ink/15 bg-shell/30 p-4 dark:border-shell/15 dark:bg-night/40">
            <p class="fw-meta">Temporary password</p>
            <p id="temp-password-value" class="mt-2 break-all font-mono text-sm">${escapeHtml(password)}</p>
          </div>
          <div class="mt-6 flex justify-end gap-3">
            <button type="button" id="temp-password-copy" class="fw-button-ghost">Copy</button>
            <button type="button" id="temp-password-close" class="fw-button">Done</button>
          </div>
        </div>
      </div>`;
    const close = () => { root.innerHTML = ""; };
    qs("temp-password-close").addEventListener("click", close);
    root.querySelector(".modal-backdrop").addEventListener("click", (e) => { if (e.target === e.currentTarget) close(); });
    qs("temp-password-copy").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(password);
        window.adminApi.showToast("Password copied", "success");
      } catch (_) {
        window.adminApi.showToast("Copy failed. Select and copy it manually.", "warning");
      }
    });
  }

  function openRoleModal(user, preselectedRole = null) {
    const root = qs("modal-root");
    if (!root) return;
    const currentRole = preselectedRole || user.role;
    root.innerHTML = `
      <div class="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 px-4 py-6 overflow-y-auto">
        <div class="my-8 w-full max-w-lg border border-ink/20 bg-paper p-6 shadow-2xl dark:border-shell/20 dark:bg-night">
          <p class="fw-kicker">Change role</p>
          <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em]">${escapeHtml(user.name || "User")}</h3>
          <p class="mt-2 text-sm text-ink/60 dark:text-shell/60">${escapeHtml(user.email || "")}</p>
          <form id="user-role-form" class="mt-6 space-y-4">
            <div>
              <label class="fw-meta" for="user-role-select">Role</label>
              <select id="user-role-select" class="fw-input mt-2">
                ${ROLES.map((r) => `<option value="${r}" ${r === currentRole ? "selected" : ""}>${escapeHtml(label(r))}</option>`).join("")}
              </select>
            </div>
            <p id="user-role-error" class="hidden text-sm text-clay" role="alert"></p>
            <div class="flex justify-end gap-3 pt-2">
              <button type="button" id="user-role-cancel" class="fw-button-ghost">Cancel</button>
              <button type="submit" id="user-role-submit" class="fw-button">Save role</button>
            </div>
          </form>
        </div>
      </div>`;
    const close = () => { if (root) root.innerHTML = ""; };
    qs("user-role-cancel")?.addEventListener("click", close);
    root.querySelector(".modal-backdrop")?.addEventListener("click", (e) => { if (e.target === e.currentTarget) close(); });
    qs("user-role-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = qs("user-role-error");
      if (errEl) { errEl.textContent = ""; errEl.classList.add("hidden"); }
      const role = qs("user-role-select")?.value || "";
      if (!role) return;
      if (role === user.role) { close(); return; }

      // confirmModal uses the shared #modal-root and will replace this modal's DOM.
      // Capture values now and avoid touching modal DOM after confirmation.
      const confirmed = await window.adminApi.confirmModal({
        title: "Change role",
        message: `Change ${user.name || "this user"}'s role to ${label(role)}?`,
        confirmLabel: "Change role",
        confirmClass: "bg-clay text-paper dark:bg-saffron dark:text-night",
      });

      if (!confirmed) {
        openRoleModal(user, role);
        return;
      }

      try {
        const res = await window.adminApi.apiCall(`/admin/users/${user.id}/role`, "PATCH", { role });
        const updated = res?.data || null;
        if (updated && updated.id) {
          state.items = state.items.map((item) => String(item.id) === String(updated.id) ? { ...item, ...updated } : item);
          render();
        } else {
          await load(state.page);
        }
        window.adminApi.showToast("Role updated", "success");
      } catch (err) {
        window.adminApi.showToast(err.message || "Unable to update role", "error");
        openRoleModal(user, role);
        const postErr = qs("user-role-error");
        if (postErr) {
          postErr.textContent = err.message || "Unable to update role.";
          postErr.classList.remove("hidden");
        }
      }
    });
  }

  async function toggleStatus(user) {
    const next = user.status === "active" ? "disabled" : "active";
    const confirmed = await window.adminApi.confirmModal({
      title: next === "disabled" ? "Disable account" : "Activate account",
      message: next === "disabled"
        ? `Disable ${user.name || "this user"}? They will no longer be able to sign in.`
        : `Activate ${user.name || "this user"}?`,
      confirmLabel: next === "disabled" ? "Disable" : "Activate",
      confirmClass: next === "disabled" ? "bg-clay text-paper dark:bg-saffron dark:text-night" : "bg-olive text-paper dark:bg-saffron dark:text-night",
    });
    if (!confirmed) return;
    try {
      await window.adminApi.apiCall(`/admin/users/${user.id}/status`, "PATCH", { status: next });
      window.adminApi.showToast(next === "disabled" ? "User disabled" : "User activated", "success");
      await load(state.page);
    } catch (err) {
      window.adminApi.showToast(err.message || "Unable to update status", "error");
    }
  }

  async function resetPassword(user) {
    const confirmed = await window.adminApi.confirmModal({
      title: "Reset password",
      message: `Reset the password for ${user.name || "this user"}? A temporary password will be generated and the current sessions will be invalidated.`,
      confirmLabel: "Reset password",
      confirmClass: "bg-clay text-paper dark:bg-saffron dark:text-night",
    });
    if (!confirmed) return;
    try {
      const res = await window.adminApi.apiCall(`/admin/users/${user.id}/reset-password`, "POST", {});
      window.adminApi.showToast("Password reset", "success");
      await load(state.page);
      const temp = res?.data?.temporary_password;
      if (temp) {
        showTemporaryPassword("Password reset", temp, "Share this temporary password securely. The user will need to change it on next sign-in.");
      } else {
        window.adminApi.showToast("Password reset, but no temporary password was returned.", "warning");
      }
    } catch (err) {
      window.adminApi.showToast(err.message || "Unable to reset password", "error");
    }
  }

  async function load(page = state.page) {
    const list = qs("users-list");
    state.loading = true;
    state.page = page;
    if (list) list.innerHTML = '<p class="fw-meta py-8">Loading users...</p>';
    try {
      if (!state.me) {
        state.me = window.adminSession?.user || null;
      }
      if (!state.me && window.adminShell?.ready?.()) {
        try { await window.adminShell.ready(); } catch (_) { /* non-fatal */ }
        state.me = window.adminSession?.user || null;
      }
      if (!state.me) {
        try {
          const me = await window.adminApi.apiCall("/admin/me");
          state.me = me?.data || null;
        } catch (_) { /* non-fatal */ }
      }
      const payload = await window.adminApi.apiCall(`/admin/users?page=${state.page}&limit=${state.limit}`);
      state.items = Array.isArray(payload.data) ? payload.data : [];
      const p = payload.pagination || {};
      state.total = Number(p.total || state.items.length || 0);
      state.totalPages = Number(p.total_pages || Math.max(1, Math.ceil(state.total / state.limit)));
      state.page = Number(p.page || state.page);
      render();
    } catch (err) {
      if (list) {
        list.innerHTML = `
          <div class="border-b border-ink/15 py-10 dark:border-shell/15">
            <p class="fw-kicker">Unable to load</p>
            <p class="mt-3 font-display text-2xl">${escapeHtml(err.message || "Could not load users.")}</p>
          </div>`;
      }
      window.adminApi.showToast(err.message || "Unable to load users", "error");
    } finally {
      state.loading = false;
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const createBtn = qs("create-user-btn");
    if (createBtn) createBtn.addEventListener("click", openCreateModal);
    const search = qs("users-search");
    if (search) search.addEventListener("input", () => { state.search = search.value; render(); });
    await load(1);
  });
})();
