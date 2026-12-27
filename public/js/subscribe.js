document.addEventListener("DOMContentLoaded", () => {
    // Presentation/behavior binding only (no subscription/provider logic changes).
    // Canonical ownership: homepage block copy (kicker/title/description) is rendered by homepage-settings.js.
    // This script owns newsletter behavior: enabled visibility, CTA label, success message.
    (async () => {
        try {
            const settings = window.FoodwaysSiteSettings?.get ? await window.FoodwaysSiteSettings.get() : null;
            const newsletter = settings?.newsletter || window.FoodwaysSiteSettings?.defaults?.newsletter;
            if (!newsletter) return;
            const section = document.getElementById("newsletter");
            if (section) {
                if (newsletter.enabled === false) {
                    section.style.display = "none";
                    section.setAttribute("aria-hidden", "true");
                    return;
                }
                section.style.removeProperty("display");
                section.removeAttribute("aria-hidden");
            }
            document.querySelectorAll("#newsletter-form button[type='submit']").forEach((btn) => {
                if (newsletter.cta_label && typeof newsletter.cta_label === "string") {
                    if (!btn.querySelector("i")) btn.textContent = String(newsletter.cta_label);
                    btn.dataset.defaultLabel = btn.innerHTML;
                }
            });
            // Expose success message for the existing submit handler (presentation only).
            window.__FOODWAYS_NEWSLETTER_SUCCESS__ = String(newsletter.success_message || "Successfully subscribed!");
        } catch (_e) {
            // Safe fallback: keep hardcoded content.
        }
    })();

    const forms = document.querySelectorAll("#newsletter-form");

    forms.forEach(form => {
        const emailInput = form.querySelector("#newsletter-email");
        const submitBtn = form.querySelector('button[type="submit"]');
        const messageEl = form.querySelector("#newsletter-message");

        // Store original button HTML to restore after submission
        const originalBtnHtml = submitBtn.innerHTML;

        form.addEventListener("submit", async (e) => {
            e.preventDefault();

            const email = emailInput.value.trim();

            // Validate email before sending
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                showMessage(messageEl, "Please enter a valid email address.", false);
                return;
            }

            // Prevent duplicate clicks while submitting
            submitBtn.disabled = true;
            submitBtn.innerHTML = `
                <i class="fas fa-spinner fa-spin"></i>
                Subscribing...
            `;

            try {
                const response = await fetch("/api/subscribe", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ email }),
                });

                const data = await response.json();

                if (response.ok) {
                    showMessage(messageEl, data.message || window.__FOODWAYS_NEWSLETTER_SUCCESS__ || "Successfully subscribed!", true);
                    form.reset();
                } else if (response.status === 409) {
                    showMessage(messageEl, data.error || "You're already subscribed.", false);
                } else {
                    showMessage(messageEl, data.error || "Unable to subscribe right now.", false);
                }
            } catch (err) {
                showMessage(messageEl, "Unable to subscribe right now.", false);
            } finally {
                // Re-enable button and restore original/configured text
                submitBtn.disabled = false;
                submitBtn.innerHTML = submitBtn.dataset.defaultLabel || originalBtnHtml;
            }
        });
    });

    function showMessage(el, message, success) {
        if (!el) return;

        el.textContent = message;
        el.classList.remove("hidden", "text-green-600", "text-red-600", "dark:text-green-400", "dark:text-red-400");

        if (success) {
            el.classList.add("text-green-600", "dark:text-green-400");
        } else {
            el.classList.add("text-red-600", "dark:text-red-400");
        }
    }
});

