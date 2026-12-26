document.addEventListener("navbarLoaded", () => {
    const menuBtn = document.getElementById("menuBtn");
    const closeBtn = document.getElementById("closeMenuBtn");
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");
    const menuIcon = document.getElementById("menuIcon");

    if (!menuBtn || !sidebar) return;

    let isOpen = false;

    const setOpen = (open, { focus = true } = {}) => {
        isOpen = open;

        sidebar.classList.toggle("open", open);
        sidebar.setAttribute("aria-hidden", String(!open));
        sidebar.inert = !open;

        menuBtn.setAttribute("aria-expanded", String(open));
        menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");

        if (backdrop) backdrop.classList.toggle("hidden", !open);

        document.body.classList.toggle("overflow-hidden", open);

        if (menuIcon) {
            menuIcon.classList.toggle("fa-bars", !open);
            menuIcon.classList.toggle("fa-xmark", open);
        }

        if (open) {
            const firstLink = sidebar.querySelector("a, button");
            firstLink?.focus();
        } else if (focus) {
            menuBtn.focus();
        }
    };

    setOpen(false, { focus: false });

    menuBtn.addEventListener("click", () => setOpen(!isOpen));
    closeBtn?.addEventListener("click", () => setOpen(false));
    backdrop?.addEventListener("click", () => setOpen(false));

    sidebar.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => setOpen(false));
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && isOpen) {
            setOpen(false);
        }
    });
});
