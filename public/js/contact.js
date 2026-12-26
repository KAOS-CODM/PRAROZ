document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("contact-form");
    if (!form) return;

    const button = document.getElementById("sendBtn");
    const status = document.getElementById("form-status");

    const fields = ["name", "email", "subject", "message"]
        .map((id) => document.getElementById(id));

    function validate() {
        button.disabled = !fields.every((field) => field && field.value.trim());
    }

    fields.forEach((field) => field?.addEventListener("input", validate));
    validate();

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (button.disabled) return;

        button.disabled = true;

        const originalButton = button.innerHTML;
        button.innerHTML = `
            <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
            Sending...
        `;

        status.textContent = "";
        status.className = "text-sm";

        const payload = {
            name: fields[0].value.trim(),
            email: fields[1].value.trim(),
            subject: fields[2].value.trim(),
            message: fields[3].value.trim()
        };

        try {
            const response = await fetch("/api/contact", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(data.message || "Unable to send message.");
            }

            status.textContent = data.message || "Message sent.";
            status.className = "text-sm text-olive dark:text-green-300";

            form.reset();
        } catch (error) {
            status.textContent = error.message || "Something went wrong. Please try again.";
            status.className = "text-sm text-clay dark:text-red-300";
        } finally {
            button.innerHTML = originalButton;
            validate();
        }
    });
});
