document.addEventListener("DOMContentLoaded", async () => {
    const container = document.getElementById("navbar-container");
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

    const navLinks = (Array.isArray(settings?.navigation?.header_items) ? settings.navigation.header_items : defaults?.navigation?.header_items || [])
        .filter((item) => item && item.visible !== false && item.label && item.href)
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
        .map((item) => ({ label: String(item.label), href: String(item.href) }));

    const fallbackLinks = [
        { label: "Home", href: "/" },
        { label: "Explore", href: "/explore" },
        { label: "Discover", href: "/discover" },
        { label: "Journal", href: "/articles" },
        { label: "About", href: "/about" },
        { label: "Contact", href: "/contact" }
    ];
    const links = navLinks.length ? navLinks : fallbackLinks;

    const brandName = String(settings?.general?.site_name || defaults?.general?.site_name || "FOODWAYS");
    const descriptor = String(settings?.general?.descriptor || defaults?.general?.descriptor || "An Independent Food Journal");
    const tagline = String(settings?.general?.tagline || defaults?.general?.tagline || "Stories behind what we eat.");
    const cta = {
        label: String(settings?.navigation?.cta_label || defaults?.navigation?.cta_label || "Submit a recipe"),
        href: String(settings?.navigation?.cta_href || defaults?.navigation?.cta_href || "/submit"),
        visible: settings?.navigation?.cta_visible !== false,
    };

    const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";

    const isActive = (href) => {
        const path = (href || "").replace(/\/+$/, "") || "/";
        if (path === "/") return currentPath === "/";
        if (path === "/explore") {
            return currentPath === "/explore"
                || currentPath.startsWith("/recipes/")
                || /^\/category\/(appetizers|burgers|desserts|pasta|pizza|salads|desserts-baking|burgers-sandwiches|pasta-noodles|rice-grains|soups-stews|snacks-small-chops|main-dishes|breakfast|drinks)$/.test(currentPath);
        }
        if (path === "/discover") {
            return currentPath === "/discover"
                || currentPath === "/topics"
                || currentPath.startsWith("/topics/")
                || currentPath === "/contributors"
                || currentPath.startsWith("/contributors/")
                || currentPath === "/collections"
                || currentPath.startsWith("/collections/");
        }
        if (path === "/articles") {
            return currentPath === "/articles"
                || currentPath.startsWith("/articles/");
        }
        return currentPath === path;
    };

    const escapeHtml = (value) => String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

    const desktopLinks = links
        .map((link) => {
            const active = isActive(link.href);
            return `
                <li>
                    <a
                        href="${escapeHtml(link.href)}"
                        class="fw-nav-link ${active ? "text-clay dark:text-saffron" : ""}"
                        ${active ? 'aria-current="page"' : ""}
                    >
                        ${escapeHtml(link.label)}
                    </a>
                </li>
            `;
        })
        .join("");

    const sidebarLinks = links
        .map((link) => {
            const active = isActive(link.href);
            return `
            <li>
                <a
                    href="${escapeHtml(link.href)}"
                    class="flex items-center justify-between border-b border-ink/15 py-4 font-display text-2xl transition-colors hover:text-clay dark:border-shell/15 dark:hover:text-saffron ${active ? "text-clay dark:text-saffron" : "text-ink dark:text-shell"}"
                    ${active ? 'aria-current="page"' : ""}
                >
                    ${escapeHtml(link.label)}
                    <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i>
                </a>
            </li>
        `;
        })
        .join("");

    const main = document.querySelector("main");
    if (main && !main.id) main.id = "main-content";
    const mainId = main?.id || "main-content";

    container.innerHTML = `
        <a
            href="#${mainId}"
            class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:bg-ink focus:px-4 focus:py-3 focus:font-mono focus:text-[10px] focus:uppercase focus:tracking-[0.18em] focus:text-paper dark:focus:bg-shell dark:focus:text-night"
        >
            Skip to content
        </a>

        <nav class="relative z-40 bg-paper text-ink dark:bg-night dark:text-shell" aria-label="Primary navigation">
            <div class="fw-container">
                <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-4 py-5 sm:py-6">
                    <p class="hidden font-mono text-[10px] uppercase tracking-[0.18em] text-ink/60 md:block dark:text-shell/60">
                        ${escapeHtml(descriptor)}
                    </p>

                    <a href="/" class="justify-self-center text-center">
                        <span class="block font-display text-5xl font-medium leading-none tracking-[-0.04em] text-ink sm:text-6xl dark:text-shell">
                            ${escapeHtml(brandName)}
                        </span>
                        <span class="mt-2 block font-mono text-[9px] uppercase tracking-[0.24em] text-clay md:hidden dark:text-saffron">
                            ${escapeHtml(descriptor)}
                        </span>
                    </a>

                    <div class="flex items-center justify-end gap-4">
                        ${cta.visible ? `
                        <a href="${escapeHtml(cta.href)}" class="hidden fw-button-ghost md:inline-flex" aria-label="${escapeHtml(cta.label)}">
                            ${escapeHtml(cta.label)}
                        </a>` : ""}
                        <button
                            id="menuBtn"
                            type="button"
                            class="inline-flex items-center gap-2 border border-ink/25 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.18em] lg:hidden dark:border-shell/25"
                            aria-label="Open menu"
                            aria-controls="sidebar"
                            aria-expanded="false"
                        >
                            Menu
                            <i id="menuIcon" class="fa-solid fa-bars text-xs" aria-hidden="true"></i>
                        </button>
                    </div>
                </div>

                <div class="hidden items-center justify-between border-t border-ink/15 py-3 lg:flex dark:border-shell/15">
                    <ul class="flex items-center gap-8">
                        ${desktopLinks}
                    </ul>
                    <p class="font-mono text-[10px] uppercase tracking-[0.18em] text-ink/50 dark:text-shell/50">
                        ${escapeHtml(tagline)}
                    </p>
                </div>
            </div>

            <div
                id="sidebar-backdrop"
                class="fixed inset-0 z-[75] hidden bg-ink/40"
                aria-hidden="true"
            ></div>

            <aside
                id="sidebar"
                class="fw-sidebar"
                aria-label="Mobile navigation"
                aria-hidden="true"
            >
                <div class="flex items-start justify-between gap-4">
                    <div>
                        <a href="/" class="block font-display text-4xl leading-none tracking-[-0.04em]">
                            ${escapeHtml(brandName)}
                        </a>
                        <p class="mt-2 font-mono text-[9px] uppercase tracking-[0.22em] text-clay dark:text-saffron">
                            ${escapeHtml(descriptor)}
                        </p>
                    </div>

                    <button
                        id="closeMenuBtn"
                        type="button"
                        class="flex h-10 w-10 items-center justify-center border border-ink/20 dark:border-shell/20"
                        aria-label="Close menu"
                    >
                        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                    </button>
                </div>

                <nav class="mt-10" aria-label="Mobile primary navigation">
                    <ul>
                        ${sidebarLinks}
                    </ul>
                </nav>

                ${cta.visible ? `
                <a href="${escapeHtml(cta.href)}" class="fw-button mt-8 w-full">
                    ${escapeHtml(cta.label)}
                </a>` : ""}

                <p class="mt-10 font-mono text-[10px] uppercase leading-6 tracking-[0.16em] text-ink/50 dark:text-shell/50">
                    ${escapeHtml(tagline)}
                </p>
            </aside>
        </nav>
    `;

    document.dispatchEvent(new Event("navbarLoaded"));
});
