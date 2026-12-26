document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("recipeForm");
    const submitBtn = document.getElementById("submitBtn");
    const toast = document.getElementById("toast");
    const formFeedback = document.getElementById("form-feedback");

    const ingredientsList = document.getElementById("ingredients-list");
    const instructionsList = document.getElementById("instructions-list");
    const addIngredientBtn = document.getElementById("add-ingredient-btn");
    const addStepBtn = document.getElementById("add-step-btn");

    const descriptionEl = document.getElementById("description");
    const chefTipsEl = document.getElementById("chefTips");
    const ingredientCounter = document.getElementById("ingredients-count");
    const instructionCounter = document.getElementById("steps-count");
    const descriptionCounter = document.getElementById("description-count");
    const chefTipsCounter = document.getElementById("chefTips-count");

    const progressBar = document.getElementById("progress-bar");
    const progressText = document.getElementById("progress-text");
    const progressLabel = document.getElementById("progress-label");

    const successModal = document.getElementById("success-modal");
    const closeSuccess = document.getElementById("close-success");

    const dropZone = document.getElementById("drop-zone");
    const imageInput = document.getElementById("image");
    const imagePreviewWrap = document.getElementById("image-preview-wrap");
    const previewImage = document.getElementById("preview-image");
    const imageFileName = document.getElementById("image-file-name");
    const replaceImageBtn = document.getElementById("replace-image-btn");
    const removeImageBtn = document.getElementById("remove-image-btn");
    const imageStatus = document.getElementById("image-status");

    const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

    let isSubmitting = false;

    function showToast(message, tone = "error") {
        if (!toast) return;
        const toneClass = tone === "success" ? "bg-olive" : "bg-clay";
        toast.textContent = message;
        toast.className = `fixed right-4 top-4 z-[90] max-w-[calc(100vw-2rem)] px-5 py-3 font-mono text-[10px] uppercase tracking-[0.16em] text-paper shadow-lg ${toneClass}`;
        toast.classList.remove("hidden");
        window.clearTimeout(showToast._timer);
        showToast._timer = window.setTimeout(() => toast.classList.add("hidden"), 3600);
    }

    function setFeedback(message, tone = "error") {
        if (!formFeedback) return;
        if (!message) {
            formFeedback.textContent = "";
            formFeedback.className = "mt-5 hidden border px-4 py-3 text-sm leading-6";
            return;
        }
        const toneClasses = tone === "success"
            ? "border-olive/30 bg-olive/5 text-olive dark:border-green-400/30 dark:bg-green-400/5 dark:text-green-300"
            : tone === "info"
                ? "border-ink/15 bg-shell/50 text-ink/75 dark:border-shell/15 dark:bg-white/5 dark:text-shell/75"
                : "border-clay/30 bg-clay/5 text-clay dark:border-red-400/30 dark:bg-red-400/5 dark:text-red-300";
        formFeedback.textContent = message;
        formFeedback.className = `mt-5 border px-4 py-3 text-sm leading-6 ${toneClasses}`;
    }

    function setImageStatus(message, tone = "error") {
        if (!imageStatus) return;
        if (!message) {
            imageStatus.textContent = "";
            imageStatus.className = "mt-3 hidden text-sm leading-6";
            return;
        }
        const toneClass = tone === "success"
            ? "text-olive dark:text-green-300"
            : tone === "info"
                ? "text-ink/65 dark:text-shell/65"
                : "text-clay dark:text-red-300";
        imageStatus.textContent = message;
        imageStatus.className = `mt-3 text-sm leading-6 ${toneClass}`;
    }

    function setProgress(percent, label, visible = true) {
        if (progressBar) {
            progressBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
        }
        if (progressText) progressText.textContent = label || `${percent}%`;
        if (progressLabel) progressLabel.textContent = visible ? "Submitting" : "Recipe details";
        const track = progressBar?.parentElement;
        if (track) track.setAttribute("aria-hidden", visible ? "false" : "true");
    }

    function resetProgress() {
        setProgress(0, "Ready", false);
    }

    function updateTextareaHeight(textarea) {
        textarea.style.height = "auto";
        textarea.style.height = Math.min(textarea.scrollHeight, 420) + "px";
    }

    function wireAutoResize(root = document) {
        root.querySelectorAll("textarea[data-autoresize='true']").forEach((textarea) => {
            updateTextareaHeight(textarea);
            textarea.addEventListener("input", () => updateTextareaHeight(textarea));
        });
    }

    function renumberIngredients() {
        const rows = Array.from(ingredientsList.querySelectorAll("[data-ingredient-row]"));
        rows.forEach((row, index) => {
            const label = row.querySelector("[data-row-label]");
            const input = row.querySelector("input");
            if (label) label.textContent = String(index + 1).padStart(2, "0");
            if (input) {
                input.id = `ingredient-${index + 1}`;
                input.name = "ingredients[]";
                input.setAttribute("aria-label", `Ingredient ${index + 1}`);
            }
            const removeBtn = row.querySelector("[data-remove-ingredient]");
            if (removeBtn) {
                removeBtn.disabled = rows.length === 1;
                removeBtn.classList.toggle("opacity-35", rows.length === 1);
                removeBtn.classList.toggle("cursor-not-allowed", rows.length === 1);
            }
        });
        updateCounters();
    }

    function renumberSteps() {
        const rows = Array.from(instructionsList.querySelectorAll("[data-step-row]"));
        rows.forEach((row, index) => {
            const label = row.querySelector("[data-row-label]");
            const input = row.querySelector("textarea");
            if (label) label.textContent = `Step ${index + 1}`;
            if (input) {
                input.id = `instruction-${index + 1}`;
                input.name = "instructions[]";
                input.setAttribute("aria-label", `Step ${index + 1}`);
            }
            const removeBtn = row.querySelector("[data-remove-step]");
            if (removeBtn) {
                removeBtn.disabled = rows.length === 1;
                removeBtn.classList.toggle("opacity-35", rows.length === 1);
                removeBtn.classList.toggle("cursor-not-allowed", rows.length === 1);
            }
        });
        updateCounters();
    }

    function createIngredientRow(value = "") {
        const row = document.createElement("div");
        row.className = "grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3";
        row.setAttribute("data-ingredient-row", "");

        const label = document.createElement("span");
        label.className = "pt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-ink/35 dark:text-shell/35";
        label.setAttribute("data-row-label", "");
        label.textContent = "01";

        const input = document.createElement("input");
        input.type = "text";
        input.className = "fw-input";
        input.placeholder = "e.g. 2 cups flour";
        input.value = value;
        input.maxLength = 180;
        input.addEventListener("input", updateCounters);

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "mt-2 inline-flex h-10 w-10 items-center justify-center border border-ink/15 text-ink/55 transition-colors hover:border-clay hover:text-clay dark:border-shell/15 dark:text-shell/55 dark:hover:border-saffron dark:hover:text-saffron";
        removeBtn.setAttribute("data-remove-ingredient", "");
        removeBtn.setAttribute("aria-label", "Remove ingredient");
        removeBtn.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
        removeBtn.addEventListener("click", () => {
            const rows = ingredientsList.querySelectorAll("[data-ingredient-row]");
            if (rows.length <= 1) return;
            row.remove();
            renumberIngredients();
        });

        row.append(label, input, removeBtn);
        return row;
    }

    function createStepRow(value = "") {
        const row = document.createElement("div");
        row.className = "border border-ink/10 bg-shell/20 p-4 dark:border-shell/10 dark:bg-white/[0.03]";
        row.setAttribute("data-step-row", "");

        const header = document.createElement("div");
        header.className = "mb-3 flex items-center justify-between gap-3";

        const label = document.createElement("span");
        label.className = "fw-meta";
        label.setAttribute("data-row-label", "");
        label.textContent = "Step 1";

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/45 transition-colors hover:text-clay dark:text-shell/45 dark:hover:text-saffron";
        removeBtn.setAttribute("data-remove-step", "");
        removeBtn.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i><span>Remove</span>';
        removeBtn.addEventListener("click", () => {
            const rows = instructionsList.querySelectorAll("[data-step-row]");
            if (rows.length <= 1) return;
            row.remove();
            renumberSteps();
        });

        header.append(label, removeBtn);

        const textarea = document.createElement("textarea");
        textarea.className = "fw-input resize-y min-h-[96px]";
        textarea.rows = 3;
        textarea.placeholder = "Describe this step clearly...";
        textarea.value = value;
        textarea.setAttribute("data-autoresize", "true");
        textarea.addEventListener("input", () => {
            updateTextareaHeight(textarea);
            updateCounters();
        });

        row.append(header, textarea);
        return row;
    }

    function getIngredientValues() {
        return Array.from(ingredientsList.querySelectorAll("[data-ingredient-row] input"))
            .map((input) => input.value.trim())
            .filter(Boolean);
    }

    function getInstructionValues() {
        return Array.from(instructionsList.querySelectorAll("[data-step-row] textarea"))
            .map((input) => input.value.trim())
            .filter(Boolean);
    }

    function updateCounters() {
        const ingredientTotal = getIngredientValues().length;
        if (ingredientCounter) {
            ingredientCounter.textContent = `${ingredientTotal} ingredient${ingredientTotal === 1 ? "" : "s"}`;
        }

        const stepTotal = getInstructionValues().length;
        if (instructionCounter) {
            instructionCounter.textContent = `${stepTotal} step${stepTotal === 1 ? "" : "s"}`;
        }

        if (descriptionEl && descriptionCounter) {
            const length = descriptionEl.value.length;
            descriptionCounter.textContent = `${length}/500`;
            descriptionCounter.classList.remove("text-clay", "text-saffron", "dark:text-saffron");
            if (length > 450) descriptionCounter.classList.add("text-clay", "dark:text-saffron");
        }

        if (chefTipsEl && chefTipsCounter) {
            const length = chefTipsEl.value.length;
            chefTipsCounter.textContent = `${length}/400`;
            chefTipsCounter.classList.remove("text-clay", "text-saffron", "dark:text-saffron");
            if (length > 350) chefTipsCounter.classList.add("text-clay", "dark:text-saffron");
        }
    }

    function clearImageSelection() {
        if (imageInput) imageInput.value = "";
        if (previewImage) {
            previewImage.removeAttribute("src");
        }
        if (imageFileName) imageFileName.textContent = "";
        if (imagePreviewWrap) imagePreviewWrap.classList.add("hidden");
        if (dropZone) dropZone.classList.remove("hidden");
        setImageStatus("");
    }

    function setSelectedImage(file) {
        if (!file) {
            clearImageSelection();
            return false;
        }

        if (!ALLOWED_TYPES.includes(file.type)) {
            setImageStatus("Unsupported image format. Please choose a PNG, JPG, JPEG, or WEBP file.");
            showToast("Unsupported image format.", "error");
            clearImageSelection();
            return false;
        }

        if (file.size > MAX_IMAGE_BYTES) {
            setImageStatus("This image is too large. Please use a file under 5MB.");
            showToast("Image must be under 5MB.", "error");
            clearImageSelection();
            return false;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
            if (previewImage) previewImage.src = String(event.target?.result || "");
            if (imageFileName) imageFileName.textContent = `${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`;
            if (imagePreviewWrap) imagePreviewWrap.classList.remove("hidden");
            if (dropZone) dropZone.classList.add("hidden");
            setImageStatus("Image ready to upload with your submission.", "info");
        };
        reader.readAsDataURL(file);
        return true;
    }

    function openSuccessModal() {
        if (!successModal) return;
        successModal.classList.remove("hidden");
        successModal.classList.add("flex");
        closeSuccess?.focus();
    }

    function closeSuccessModal() {
        if (!successModal) return;
        successModal.classList.add("hidden");
        successModal.classList.remove("flex");
        submitBtn?.focus();
    }

    function setSubmittingState(submitting) {
        isSubmitting = submitting;
        if (!submitBtn) return;
        submitBtn.disabled = submitting;
        submitBtn.classList.toggle("opacity-60", submitting);
        submitBtn.classList.toggle("cursor-not-allowed", submitting);
        submitBtn.innerHTML = submitting
            ? '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i><span>Submitting recipe…</span>'
            : '<i class="fa-regular fa-paper-plane" aria-hidden="true"></i><span>Submit recipe for review</span>';
    }
    function validateForm() {
        const name = document.getElementById("name")?.value.trim() || "";
        const category = document.getElementById("category")?.value.trim() || "";
        const description = descriptionEl?.value.trim() || "";
        const ingredients = getIngredientValues();
        const steps = getInstructionValues();
        const imageFile = imageInput?.files?.[0] || null;

        if (!name) return { ok: false, message: "Please add a recipe name." };
        if (!category) return { ok: false, message: "Please choose a category." };
        if (!description) return { ok: false, message: "Please add a short description." };
        if (description.length > 500) return { ok: false, message: "Description must be 500 characters or fewer." };
        if (!imageFile) return { ok: false, message: "Please select a recipe image before submitting." };
        if (!ALLOWED_TYPES.includes(imageFile.type)) return { ok: false, message: "Unsupported image format. Use PNG, JPG, JPEG, or WEBP." };
        if (imageFile.size > MAX_IMAGE_BYTES) return { ok: false, message: "Image must be under 5MB." };
        if (ingredients.length === 0) return { ok: false, message: "Please add at least one ingredient." };
        if (steps.length === 0) return { ok: false, message: "Please add at least one cooking step." };
        if ((chefTipsEl?.value || "").length > 400) return { ok: false, message: "Chef tips must be 400 characters or fewer." };

        return { ok: true };
    }

    function buildFormData() {
        const ingredients = getIngredientValues();
        const steps = getInstructionValues();

        const prepValue = document.getElementById("prepTimeValue")?.value.trim() || "";
        const prepUnit = document.getElementById("prepTimeUnit")?.value || "Minutes";
        const cookValue = document.getElementById("cookTimeValue")?.value.trim() || "";
        const cookUnit = document.getElementById("cookTimeUnit")?.value || "Minutes";
        const servingsValue = document.getElementById("servingsValue")?.value.trim() || "";
        const servingsUnit = document.getElementById("servingsUnit")?.value || "People";

        const formData = new FormData();
        formData.append("category", document.getElementById("category")?.value.trim() || "");
        formData.append("name", document.getElementById("name")?.value.trim() || "");
        formData.append("description", descriptionEl?.value.trim() || "");
        formData.append("ingredients", ingredients.join("\n"));
        formData.append("instructions", steps.join("\n"));
        formData.append("instructions_array", JSON.stringify(steps));
        formData.append("prepTime", prepValue ? `${prepValue} ${prepUnit}` : "");
        formData.append("cookTime", cookValue ? `${cookValue} ${cookUnit}` : "");
        formData.append("servings", servingsValue ? `${servingsValue} ${servingsUnit}` : "");
        formData.append("chefTips", chefTipsEl?.value.trim() || "");
        formData.append("calories", document.getElementById("calories")?.value.trim() || "");
        formData.append("protein", document.getElementById("protein")?.value.trim() || "");
        formData.append("carbs", document.getElementById("carbs")?.value.trim() || "");
        formData.append("fat", document.getElementById("fat")?.value.trim() || "");

        const imageFile = imageInput?.files?.[0];
        if (imageFile) formData.append("image", imageFile);

        return formData;
    }

    function submitRecipe(formData) {
        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open("POST", `${window.API_BASE_URL}/submit-recipe`);
            xhr.timeout = 90000; // 90s; image upload + save can take time on slow networks

            xhr.upload.onprogress = (event) => {
                if (!event.lengthComputable) {
                    setProgress(35, "Uploading image…", true);
                    return;
                }
                const ratio = event.total > 0 ? event.loaded / event.total : 0;
                const percent = Math.round(10 + ratio * 70);
                setProgress(percent, percent < 80 ? "Uploading image…" : "Saving recipe…", true);
            };

            xhr.upload.onload = () => {
                setProgress(85, "Saving recipe…", true);
            };

            xhr.onerror = () => {
                reject({ type: "network", message: "Network error while sending your recipe. Please check your connection and try again." });
            };

            xhr.ontimeout = () => {
                reject({ type: "timeout", message: "The submission took too long to complete. Your recipe may not have been saved. Please check your connection and try again." });
            };

            xhr.onabort = () => {
                reject({ type: "aborted", message: "The submission was interrupted. Please try again." });
            };

            xhr.onload = () => {
                const status = xhr.status;
                let payload = null;
                try {
                    payload = JSON.parse(xhr.responseText);
                } catch (_e) {
                    payload = null;
                }

                if (status >= 200 && status < 300 && payload?.success) {
                    resolve(payload);
                    return;
                }

                const message = payload?.message || "The recipe could not be submitted. Please try again.";
                const stage = payload?.stage || (status >= 500 ? "server" : "validation");
                reject({ type: "server", status, stage, message, payload });
            };

            setProgress(8, "Preparing submission…", true);
            xhr.send(formData);
        });
    }

    function resetFormAfterSuccess() {
        form.reset();

        ingredientsList.innerHTML = "";
        instructionsList.innerHTML = "";
        seedDefaultRows();

        clearImageSelection();
        setFeedback("");
        updateCounters();
        wireAutoResize(document);
    }

    async function handleSubmit(event) {
        event.preventDefault();
        if (isSubmitting) return;

        setFeedback("");

        const validation = validateForm();
        if (!validation.ok) {
            setFeedback(validation.message, "error");
            showToast(validation.message, "error");
            return;
        }

        const formData = buildFormData();

        try {
            setSubmittingState(true);
            const result = await submitRecipe(formData);
            setProgress(100, "Received", true);
            setFeedback(result.message || "Recipe submitted for review.", "success");
            showToast("Recipe submitted for review.", "success");
            openSuccessModal();
            resetFormAfterSuccess();
        } catch (error) {
            console.error("Submission failed:", error);

            let message = "Submission failed. Please try again.";
            if (error?.type === "network") {
                message = error.message;
            } else if (error?.type === "timeout") {
                // Ambiguous: do not auto-retry.
                message = error.message;
            } else if (error?.type === "server") {
                if (error.stage === "upload") {
                    message = error.message || "The image could not be uploaded. Your recipe was not submitted.";
                } else if (error.stage === "validation") {
                    message = error.message || "Please check the form and try again.";
                } else {
                    message = error.message || "The recipe could not be saved. Please try again.";
                }
            } else if (error?.message) {
                message = error.message;
            }

            setFeedback(message, "error");
            showToast(error?.stage === "upload" ? "Image upload failed." : "Submission failed.", "error");
        } finally {
            setSubmittingState(false);
            window.setTimeout(resetProgress, 700);
        }
    }

    function seedDefaultRows() {
        if (ingredientsList && !ingredientsList.children.length) {
            ingredientsList.appendChild(createIngredientRow(""));
            ingredientsList.appendChild(createIngredientRow(""));
            ingredientsList.appendChild(createIngredientRow(""));
            renumberIngredients();
        }
        if (instructionsList && !instructionsList.children.length) {
            instructionsList.appendChild(createStepRow(""));
            instructionsList.appendChild(createStepRow(""));
            instructionsList.appendChild(createStepRow(""));
            renumberSteps();
        }
    }
    // Wire image controls
    if (dropZone) {
        dropZone.addEventListener("dragover", (e) => {
            e.preventDefault();
            dropZone.classList.add("border-clay", "dark:border-saffron");
        });
        dropZone.addEventListener("dragleave", () => {
            dropZone.classList.remove("border-clay", "dark:border-saffron");
        });
        dropZone.addEventListener("drop", (e) => {
            e.preventDefault();
            dropZone.classList.remove("border-clay", "dark:border-saffron");
            const file = e.dataTransfer?.files?.[0];
            if (!file) return;
            // Assign dropped file to input so form submission includes it.
            const dt = new DataTransfer();
            dt.items.add(file);
            imageInput.files = dt.files;
            setSelectedImage(file);
        });
    }

    if (imageInput) {
        imageInput.addEventListener("change", () => {
            const file = imageInput.files?.[0];
            if (!file) {
                clearImageSelection();
                return;
            }
            setSelectedImage(file);
        });
    }

    if (replaceImageBtn) {
        replaceImageBtn.addEventListener("click", () => imageInput?.click());
    }

    if (removeImageBtn) {
        removeImageBtn.addEventListener("click", () => {
            clearImageSelection();
            showToast("Image removed.", "success");
        });
    }

    // Add row controls
    if (addIngredientBtn) {
        addIngredientBtn.addEventListener("click", () => {
            const row = createIngredientRow("");
            ingredientsList.appendChild(row);
            renumberIngredients();
            row.querySelector("input")?.focus();
        });
    }

    if (addStepBtn) {
        addStepBtn.addEventListener("click", () => {
            const row = createStepRow("");
            instructionsList.appendChild(row);
            renumberSteps();
            row.querySelector("textarea")?.focus();
        });
    }

    // Counters / auto-resize
    [descriptionEl, chefTipsEl].forEach((el) => {
        if (!el) return;
        el.setAttribute("data-autoresize", "true");
        el.addEventListener("input", updateCounters);
    });

    wireAutoResize(document);
    updateCounters();

    // Modal
    if (closeSuccess) closeSuccess.addEventListener("click", closeSuccessModal);
    if (successModal) {
        successModal.addEventListener("click", (e) => {
            if (e.target === successModal) closeSuccessModal();
        });
    }
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && successModal && !successModal.classList.contains("hidden")) {
            closeSuccessModal();
        }
    });

    // Form submit
    if (form) {
        form.addEventListener("submit", handleSubmit);
    }

    // Init
    seedDefaultRows();
    resetProgress();
    setFeedback("");
});
