document.addEventListener("DOMContentLoaded", async () => {
    const container = document.getElementById("dynamic-footer");
    if (!container) return;

    const defaults = (window.FoodwaysSiteSettings && window.FoodwaysSiteSettings.defaults) || {};
    let settings = defaults;
    try {
        if (window.FoodwaysSiteSettings && typeof window.FoodwaysSiteSettings.get === "function") {
            settings = await window.FoodwaysSiteSettings.get();
        }
    } catch (_e) {
        settings = defaults;
    }

    const escapeHtml = (value) => String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

    const year = new Date().getFullYear();
    const general = settings?.general || defaults?.general || {};
    const footer = settings?.footer || defaults?.footer || {};

    const brandName = String(general.site_name || "FOODWAYS");
    const descriptor = String(general.descriptor || "An Independent Food Journal");
    const tagline = String(general.tagline || "Stories behind what we eat.");
    const description = String(footer.description || "Stories behind what we eat. A global food journal with Nigeria at the centre of its attention.");

    const columns = (Array.isArray(footer.columns) ? footer.columns : [])
        .filter((col) => col && col.title && Array.isArray(col.links))
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
        .slice(0, 4)
        .map((col) => ({
            title: String(col.title),
            links: col.links
                .filter((link) => link && link.visible !== false && link.label && link.href)
                .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
                .map((link) => ({ label: String(link.label), href: String(link.href) }))
        }));

    const fallbackColumns = [
        { title: "Read", links: [
            { label: "Home", href: "/" }, { label: "Explore", href: "/explore" }, { label: "Discover", href: "/discover" }, { label: "Journal", href: "/articles" }, { label: "About", href: "/about" }
        ]},
        { title: "Contribute", links: [
            { label: "Submit a recipe", href: "/submit" }, { label: "Contact", href: "/contact" }, { label: "Newsletter", href: "/#newsletter" }, { label: "Sitemap", href: "/sitemap.xml" }
        ]},
        { title: "Legal", links: [
            { label: "Privacy", href: "/privacy" }, { label: "Terms", href: "/terms" }
        ]}
    ];

    const safeColumns = columns.length ? columns : fallbackColumns;

    const isSafeHttpUrl = (value) => {
        try { const u = new URL(String(value || ""), window.location.origin); return u.protocol === "http:" || u.protocol === "https:" || u.protocol === "mailto:"; } catch { return false; }
    };
    const socialLinks = (Array.isArray(settings?.social?.links) ? settings.social.links : [])
        .filter((item) => item && item.visible !== false && item.label && item.url && isSafeHttpUrl(item.url))
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
        .map((item) => ({ label: String(item.label), url: String(item.url), platform: String(item.platform || item.label || "website") }));

    const linkList = (links) => (links || [])
        .map((link) => `
            <li>
                <a href="${escapeHtml(link.href)}" class="text-sm text-ink/70 transition-colors hover:text-clay dark:text-shell/70 dark:hover:text-saffron">
                    ${escapeHtml(link.label)}
                </a>
            </li>
        `)
        .join("");

    const columnHtml = safeColumns.map((col) => `
        <div>
            <h2 class="fw-kicker">${escapeHtml(col.title)}</h2>
            <ul class="mt-4 space-y-3">
                ${linkList(col.links)}
            </ul>
        </div>
    `).join("");

    const socialHtml = socialLinks.length ? `
        <div class="mt-6">
            <h2 class="fw-kicker">Connect</h2>
            <ul class="mt-4 flex flex-wrap gap-x-5 gap-y-3">
                ${socialLinks.map((item) => {
                    const external = /^https?:/i.test(item.url);
                    const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
                    const suffix = external ? '<span class="sr-only"> (opens in new tab)</span>' : '';
                    return `
                    <li>
                        <a href="${escapeHtml(item.url)}"${attrs} class="text-sm text-ink/70 transition-colors hover:text-clay dark:text-shell/70 dark:hover:text-saffron">
                            ${escapeHtml(item.label)}${suffix}
                        </a>
                    </li>`;
                }).join("")}
            </ul>
        </div>
    ` : "";

    const copyrightBase = String(footer.copyright_text || "FOODWAYS. All rights reserved.");
    const copyright = footer.show_year === false ? copyrightBase : `© ${year} ${copyrightBase}`;

    container.innerHTML = `
        <footer class="mt-20 border-t border-ink/15 bg-paper dark:border-shell/15 dark:bg-night">
            <div class="fw-container py-12 sm:py-16">
                <div class="grid gap-10 lg:grid-cols-[1.6fr_0.8fr_0.8fr_0.5fr]">
                    <div>
                        <a href="/" class="inline-block font-display text-5xl leading-none tracking-[-0.04em] text-ink dark:text-shell">
                            ${escapeHtml(brandName)}
                        </a>
                        <p class="mt-3 font-mono text-[9px] uppercase tracking-[0.24em] text-clay dark:text-saffron">
                            ${escapeHtml(descriptor)}
                        </p>
                        <p class="mt-5 max-w-sm text-sm leading-7 text-ink/65 dark:text-shell/65">
                            ${escapeHtml(description)}
                        </p>
                        ${socialHtml}
                    </div>

                    ${columnHtml}
                </div>

                <div class="mt-12 flex flex-col gap-3 border-t border-ink/15 pt-6 sm:flex-row sm:items-center sm:justify-between dark:border-shell/15">
                    <p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">
                        ${escapeHtml(copyright)}
                    </p>
                    <p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">
                        ${escapeHtml(tagline)}
                    </p>
                </div>
            </div>
        </footer>
    `;
});
