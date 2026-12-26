document.addEventListener("DOMContentLoaded", function () {
    const popupContainer = document.getElementById("popupContainer");
    if (!popupContainer) return;

    popupContainer.innerHTML = `
        <div
            id="popupForm"
            class="fixed inset-0 z-[9999] hidden items-center justify-center bg-ink/50 px-5"
        >
            <div class="relative w-full max-w-md border border-ink/20 bg-paper p-8 dark:border-shell/20 dark:bg-night">
                <button
                    type="button"
                    class="close-btn absolute right-4 top-4 flex h-9 w-9 items-center justify-center border border-ink/15 font-mono text-lg text-ink/60 transition-colors hover:border-clay hover:text-clay dark:border-shell/15 dark:text-shell/60 dark:hover:border-saffron dark:hover:text-saffron"
                    aria-label="Close verification"
                >
                    &times;
                </button>

                <div class="mb-5">
                    <i class="fa-solid fa-shield-halved text-4xl text-clay dark:text-saffron" aria-hidden="true"></i>
                </div>

                <h2 class="font-display text-3xl font-medium tracking-[-0.02em] text-ink dark:text-shell">
                    A quick check
                </h2>

                <p class="mt-3 max-w-sm text-sm leading-7 text-ink/65 dark:text-shell/65">
                    Please complete the verification below to continue browsing FOODWAYS.
                </p>

                <div class="mt-7">
                    <div
                        id="g-recaptcha"
                        class="g-recaptcha"
                        data-sitekey="6LcU5_wqAAAAAN2OhinShvAfOcNAZRzBduC8kqbY"
                        data-callback="onHumanVerified">
                    </div>
                </div>

                <p class="mt-6 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/40 dark:text-shell/40">
                    This check helps limit automated traffic.
                </p>
            </div>
        </div>
    `;

    const popup = document.getElementById("popupForm");
    const closeBtn = popup.querySelector(".close-btn");
    const popupDelay = 5000;

    const hidePopup = () => {
        popup.classList.add("hidden");
        popup.classList.remove("flex");
    };

    const showPopup = () => {
        popup.classList.remove("hidden");
        popup.classList.add("flex");
    };

    window.onHumanVerified = function () {
        sessionStorage.setItem("humanVerified", "true");
        hidePopup();
    };

    if (!sessionStorage.getItem("humanVerified")) {
        setTimeout(showPopup, popupDelay);
    }

    closeBtn.addEventListener("click", hidePopup);

    window.addEventListener("click", (event) => {
        if (event.target === popup) hidePopup();
    });
});
