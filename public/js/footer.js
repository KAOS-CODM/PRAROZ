document.addEventListener("DOMContentLoaded", () => {
    const container = document.getElementById("dynamic-footer");

    if (!container) return;

    const year = new Date().getFullYear();

    const readLinks = [
        { label: "Home", href: "/" },
        { label: "Explore", href: "/explore" },
        { label: "Discover", href: "/discover" },
        { label: "Journal", href: "/articles" },
        { label: "About", href: "/about" }
    ];

    const contributeLinks = [
        { label: "Submit a recipe", href: "/submit" },
        { label: "Contact", href: "/contact" },
        { label: "Newsletter", href: "/#newsletter" },
        { label: "Sitemap", href: "/sitemap.xml" }
    ];

    const legalLinks = [
        { label: "Privacy", href: "/privacy" },
        { label: "Terms", href: "/terms" }
    ];

    const linkList = (links) => links
        .map((link) => `
            <li>
                <a href="${link.href}" class="text-sm text-ink/70 transition-colors hover:text-clay dark:text-shell/70 dark:hover:text-saffron">
                    ${link.label}
                </a>
            </li>
        `)
        .join("");

    container.innerHTML = `
        <footer class="mt-20 border-t border-ink/15 bg-paper dark:border-shell/15 dark:bg-night">
            <div class="fw-container py-12 sm:py-16">
                <div class="grid gap-10 lg:grid-cols-[1.6fr_0.8fr_0.8fr_0.5fr]">
                    <div>
                        <a href="/" class="inline-block font-display text-5xl leading-none tracking-[-0.04em] text-ink dark:text-shell">
                            FOODWAYS
                        </a>
                        <p class="mt-3 font-mono text-[9px] uppercase tracking-[0.24em] text-clay dark:text-saffron">
                            An Independent Food Journal
                        </p>
                        <p class="mt-5 max-w-sm text-sm leading-7 text-ink/65 dark:text-shell/65">
                            Stories behind what we eat. A global food journal with Nigeria at the centre of its attention.
                        </p>
                    </div>

                    <div>
                        <h2 class="fw-kicker">Read</h2>
                        <ul class="mt-4 space-y-3">
                            ${linkList(readLinks)}
                        </ul>
                    </div>

                    <div>
                        <h2 class="fw-kicker">Contribute</h2>
                        <ul class="mt-4 space-y-3">
                            ${linkList(contributeLinks)}
                        </ul>
                    </div>

                    <div>
                        <h2 class="fw-kicker">Legal</h2>
                        <ul class="mt-4 space-y-3">
                            ${linkList(legalLinks)}
                        </ul>
                    </div>
                </div>

                <div class="mt-12 flex flex-col gap-3 border-t border-ink/15 pt-6 sm:flex-row sm:items-center sm:justify-between dark:border-shell/15">
                    <p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">
                        &copy; ${year} FOODWAYS. All rights reserved.
                    </p>
                    <p class="font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 dark:text-shell/50">
                        Stories behind what we eat.
                    </p>
                </div>
            </div>
        </footer>
    `;
});
