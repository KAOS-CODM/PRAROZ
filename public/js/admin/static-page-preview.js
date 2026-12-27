(function () {
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  function renderBlock(block) {
    const t = block?.type;
    if (t === "paragraph") return `<p>${esc(block.text || "")}</p>`;
    if (t === "heading") {
      const level = [2,3,4].includes(Number(block.level)) ? Number(block.level) : 2;
      const tag = `h${level}`;
      const cls = level === 2 ? "font-display text-4xl font-medium tracking-[-0.02em] mt-10" : "font-display text-2xl font-medium tracking-[-0.01em] mt-8";
      return `<${tag} class="${cls}">${esc(block.text || "")}</${tag}>`;
    }
    if (t === "image") {
      return `<figure class="my-8"><div class="border border-ink/15 bg-shell/30 px-4 py-6 text-sm text-ink/60 dark:border-shell/15 dark:bg-white/5 dark:text-shell/60">Image block (media ID: ${esc(block.media_id || "")})${block.caption ? `<p class="mt-2">${esc(block.caption)}</p>` : ""}${block.credit ? `<p class="mt-1 font-mono text-[9px] uppercase tracking-[0.14em]">${esc(block.credit)}</p>` : ""}</div></figure>`;
    }
    if (t === "quote") return `<blockquote class="my-8 border-l-2 border-clay pl-5 font-display text-2xl leading-tight text-ink/85 dark:border-saffron dark:text-shell/85"><p>${esc(block.text || "")}</p>${block.attribution ? `<footer class="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/50 dark:text-shell/50">${esc(block.attribution)}</footer>` : ""}</blockquote>`;
    if (t === "list") {
      const items = Array.isArray(block.items) ? block.items : [];
      return `<ul class="my-6 list-disc space-y-2 pl-6">${items.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`;
    }
    if (t === "callout") return `<aside class="my-8 border border-ink/15 bg-shell/30 px-5 py-5 dark:border-shell/15 dark:bg-white/5">${block.label ? `<p class="fw-kicker mb-2">${esc(block.label)}</p>` : ""}<p class="text-sm leading-7">${esc(block.text || "")}</p></aside>`;
    if (t === "link") {
      const href = String(block.url || "");
      const safeHref = /^(https?:\/\/|\/|mailto:)/i.test(href) ? href : "#";
      return `<p class="my-6"><a class="fw-link" href="${esc(safeHref)}" target="_blank" rel="noopener">${esc(block.label || block.text || safeHref)}</a>${block.text && block.label ? `<span class="ml-2 text-sm text-ink/60 dark:text-shell/60">${esc(block.text)}</span>` : ""}</p>`;
    }
    return "";
  }

  async function load() {
    const id = new URLSearchParams(window.location.search).get("id");
    const root = document.getElementById("preview-root");
    const meta = document.getElementById("preview-meta");
    const edit = document.getElementById("preview-edit-link");
    if (!id) { root.innerHTML = '<p class="text-clay">Missing page id.</p>'; return; }
    edit.href = `/admin/static-page-editor?id=${encodeURIComponent(id)}`;

    const res = await window.adminApi.apiCall(`/admin/static-pages/${encodeURIComponent(id)}`);
    const page = res.data || {};
    meta.textContent = `${page.status || "draft"} · /${page.slug || ""} · revision ${page.revision || 0} · preview is admin-only`;

    const blocks = Array.isArray(page.content_blocks) ? page.content_blocks : [];
    root.innerHTML = `
      <header class="max-w-3xl border-b border-ink/15 pb-8 dark:border-shell/15">
        <p class="fw-kicker">Static page preview</p>
        <h1 class="mt-4 font-display text-5xl font-medium leading-[0.95] tracking-[-0.03em] sm:text-6xl">${esc(page.title || "Untitled page")}</h1>
        ${page.excerpt ? `<p class="mt-6 text-lg leading-8 text-ink/70 dark:text-shell/70">${esc(page.excerpt)}</p>` : ""}
      </header>
      <article class="fw-prose mt-10 max-w-3xl">
        ${blocks.map(renderBlock).join("") || '<p class="text-ink/55 dark:text-shell/55">No content blocks yet.</p>'}
      </article>
    `;
  }

  document.addEventListener("DOMContentLoaded", () => {
    load().catch((err) => {
      console.error(err);
      const root = document.getElementById("preview-root");
      root.innerHTML = `<p class="text-clay">${esc(err.message || "Unable to load preview.")}</p>`;
      document.getElementById("preview-meta").textContent = "Preview failed";
    });
  });
})();
