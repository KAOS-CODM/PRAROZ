(function () {
  const state = {
    contacts: [],
    searchQuery: "",
    filter: "all",
  };

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  const qs = (id) => document.getElementById(id);

  function formatDate(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function normalize(contact) {
    return {
      id: String(contact.id || contact._id || ""),
      name: contact.name || "Unknown sender",
      email: contact.email || "",
      subject: contact.subject || "No subject",
      message: contact.message || "",
      status: contact.status || "unread",
      created_at: contact.created_at || contact.createdAt || null,
    };
  }

  function visibleContacts() {
    const q = state.searchQuery.trim().toLowerCase();
    return state.contacts
      .map(normalize)
      .filter((c) => {
        if (state.filter === "read" && c.status !== "read") return false;
        if (state.filter === "unread" && c.status === "read") return false;
        if (!q) return true;
        return [c.subject, c.name, c.email, c.message].join(" ").toLowerCase().includes(q);
      });
  }

  function render() {
    const container = qs("contact-list");
    const total = qs("contacts-total");
    const items = visibleContacts();
    const unread = state.contacts.map(normalize).filter((c) => c.status !== "read").length;
    if (total) total.textContent = `${state.contacts.length} ${state.contacts.length === 1 ? "message" : "messages"} · ${unread} unread`;
    if (!container) return;

    if (!items.length) {
      container.innerHTML = `
        <div class="border-b border-ink/15 py-10 dark:border-shell/15">
          <p class="fw-kicker">No messages</p>
          <p class="mt-3 font-display text-2xl">No messages found.</p>
          <p class="mt-2 text-sm leading-7 text-ink/55 dark:text-shell/55">Try a different filter or search term.</p>
        </div>`;
      return;
    }

    container.innerHTML = items.map((c) => {
      const isRead = c.status === "read";
      const preview = c.message.length > 180 ? `${c.message.slice(0, 180)}…` : c.message;
      return `
        <article class="border-b border-ink/10 py-5 dark:border-shell/10">
          <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-3">
                <p class="fw-kicker">${isRead ? "Read" : "Unread"}</p>
                <span class="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${escapeHtml(formatDate(c.created_at))}</span>
              </div>
              <h3 class="mt-2 font-display text-2xl font-medium tracking-[-0.01em]">${escapeHtml(c.subject)}</h3>
              <p class="mt-1 text-sm text-ink/65 dark:text-shell/65">${escapeHtml(c.name)}${c.email ? ` <span class="text-ink/45 dark:text-shell/45">· ${escapeHtml(c.email)}</span>` : ""}</p>
              <p class="mt-3 max-w-3xl text-sm leading-7 text-ink/60 dark:text-shell/60">${escapeHtml(preview || "No message content.")}</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="fw-button-ghost" data-action="view" data-id="${escapeHtml(c.id)}">View</button>
              ${!isRead ? `<button type="button" class="fw-button-ghost" data-action="read" data-id="${escapeHtml(c.id)}">Mark read</button>` : ""}
              <button type="button" class="fw-button-ghost text-clay" data-action="delete" data-id="${escapeHtml(c.id)}">Delete</button>
            </div>
          </div>
        </article>`;
    }).join("");

    container.querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-id");
        const action = btn.getAttribute("data-action");
        const contact = state.contacts.map(normalize).find((c) => c.id === id);
        if (!contact) return;
        if (action === "view") openDetail(contact);
        if (action === "read") markRead(contact);
        if (action === "delete") deleteContact(contact);
      });
    });
  }

  function openDetail(contact) {
    const root = qs("modal-root");
    if (!root) return;
    root.innerHTML = `
      <div class="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 px-4 py-6 overflow-y-auto">
        <div class="my-8 w-full max-w-2xl border border-ink/20 bg-paper p-6 shadow-2xl dark:border-shell/20 dark:bg-night">
          <div class="flex items-start justify-between gap-4">
            <div>
              <p class="fw-kicker">${contact.status === "read" ? "Read message" : "Unread message"}</p>
              <h3 class="mt-3 font-display text-3xl font-medium tracking-[-0.02em]">${escapeHtml(contact.subject)}</h3>
              <p class="mt-2 text-sm text-ink/65 dark:text-shell/65">${escapeHtml(contact.name)}${contact.email ? ` · ${escapeHtml(contact.email)}` : ""}</p>
              <p class="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${escapeHtml(formatDate(contact.created_at))}</p>
            </div>
            <button type="button" id="contact-close" class="fw-button-ghost">Close</button>
          </div>
          <div class="mt-6 border-t border-ink/10 pt-5 dark:border-shell/10">
            <p class="whitespace-pre-wrap text-sm leading-7 text-ink/75 dark:text-shell/75">${escapeHtml(contact.message || "No message content.")}</p>
          </div>
          <div class="mt-6 flex justify-end gap-3">
            ${contact.status !== "read" ? `<button type="button" id="contact-mark-read" class="fw-button-ghost">Mark read</button>` : ""}
            <button type="button" id="contact-delete" class="fw-button-ghost text-clay">Delete</button>
          </div>
        </div>
      </div>`;
    const close = () => { root.innerHTML = ""; };
    qs("contact-close").addEventListener("click", close);
    root.querySelector(".modal-backdrop").addEventListener("click", (e) => { if (e.target === e.currentTarget) close(); });
    const markBtn = qs("contact-mark-read");
    if (markBtn) markBtn.addEventListener("click", async () => { close(); await markRead(contact); });
    const delBtn = qs("contact-delete");
    if (delBtn) delBtn.addEventListener("click", async () => { close(); await deleteContact(contact); });
  }

  async function markRead(contact) {
    try {
      await window.adminApi.apiCall(`/contacts/${contact.id}/read`, "PATCH");
      window.adminApi.showToast("Marked as read", "success");
      await fetchContacts();
    } catch (err) {
      window.adminApi.showToast(err.message || "Unable to mark message as read", "error");
    }
  }

  async function deleteContact(contact) {
    const confirmed = await window.adminApi.confirmModal({
      title: "Delete message",
      message: `Delete the message from ${contact.name || "this sender"}? This cannot be undone.`,
      confirmLabel: "Delete",
      confirmClass: "bg-clay text-paper dark:bg-saffron dark:text-night",
    });
    if (!confirmed) return;
    try {
      await window.adminApi.apiCall(`/contacts/${contact.id}`, "DELETE");
      window.adminApi.showToast("Message deleted", "success");
      await fetchContacts();
    } catch (err) {
      window.adminApi.showToast(err.message || "Unable to delete message", "error");
    }
  }

  async function fetchContacts() {
    const container = qs("contact-list");
    if (container) container.innerHTML = '<p class="fw-meta py-8">Loading messages...</p>';
    try {
      const payload = await window.adminApi.apiCall("/contacts");
      const items = Array.isArray(payload) ? payload : (Array.isArray(payload?.data) ? payload.data : []);
      state.contacts = items;
      render();
    } catch (err) {
      if (container) {
        container.innerHTML = `
          <div class="border-b border-ink/15 py-10 dark:border-shell/15">
            <p class="fw-kicker">Unable to load</p>
            <p class="mt-3 font-display text-2xl">${escapeHtml(err.message || "Could not load messages.")}</p>
          </div>`;
      }
      window.adminApi.showToast(err.message || "Unable to load messages", "error");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const refresh = qs("refresh-contacts");
    if (refresh) refresh.addEventListener("click", fetchContacts);
    const search = qs("contacts-search");
    if (search) search.addEventListener("input", () => { state.searchQuery = search.value; render(); });
    document.querySelectorAll("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filter = btn.getAttribute("data-filter") || "all";
        render();
      });
    });
    fetchContacts();
  });
})();
