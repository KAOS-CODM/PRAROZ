document.addEventListener("DOMContentLoaded", () => {
    const ui = renderCommentsSection();
    
    if (!ui) return;
    
    const {
        list,
        form,
        nameInput,
        textarea,
        sendBtn,
        count
    } = ui;

    // Extract slug from URL
    const recipeSlug = window.location.pathname
        .split("/")
        .pop()
        .replace(".html", "");

    /*const nameInput = document.getElementById("comment-name");
    const textarea = document.getElementById("comment-text");
    const sendBtn = document.getElementById("send-comment");*/
    const counter =
    document.getElementById("comment-counter");
    
    textarea.addEventListener("input", () => {
    
        const length = textarea.value.length;
    
        counter.textContent = `${length}/500`;
    
        counter.classList.remove(
            "text-slate-500",
            "text-yellow-500",
            "text-red-500"
        );
    
        if (length > 450) {
    
            counter.classList.add("text-red-500");
    
        }
    
        else if (length > 350) {
    
            counter.classList.add("text-yellow-500");
    
        }
    
        else {
    
            counter.classList.add("text-slate-500");
    
        }
    
    });

    function escapeHTML(text) {
    
        const div = document.createElement("div");
    
        div.textContent = text;
    
        return div.innerHTML;
    
    }

    function showToast(message, type = "success") {
    
        let toast = document.getElementById("comment-toast");
    
        if (!toast) {
    
            toast = document.createElement("div");
    
            toast.id = "comment-toast";
    
            toast.className = `
                fixed
                right-5
                top-5
                z-[9999]
                px-5
                py-3
                font-mono
                text-[10px]
                uppercase
                tracking-[0.16em]
                text-paper
                shadow-lg
                translate-x-120
                opacity-0
                transition-all
                duration-500
            `;
    
            document.body.appendChild(toast);
        }
    
        toast.classList.remove(
            "bg-olive",
            "bg-clay",
            "translate-x-120",
            "opacity-0"
        );
    
        toast.classList.add(
            type === "success"
                ? "bg-olive"
                : "bg-clay"
        );
    
        toast.innerHTML = `
            <div class="flex items-center gap-3">
    
                <i class="fas ${
                    type === "success"
                        ? "fa-check-circle"
                        : "fa-circle-xmark"
                }"></i>
    
                <span>${message}</span>
    
            </div>
        `;
    
        requestAnimationFrame(() => {
    
            toast.classList.add(
                "translate-x-0",
                "opacity-100"
            );
    
        });
    
        setTimeout(() => {
    
            toast.classList.remove(
                "translate-x-0",
                "opacity-100"
            );
    
            toast.classList.add(
                "translate-x-120",
                "opacity-0"
            );
    
        }, 3000);
    }

    function formatTime(date) {
        const value = new Date(date);

        if (Number.isNaN(value.getTime())) return "Date unavailable";

        return new Intl.DateTimeFormat("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric"
        }).format(value);
    }

    function toDateTime(date) {
        const value = new Date(date);
        return Number.isNaN(value.getTime()) ? "" : value.toISOString();
    }

    function renderCommentsSection() {
        const container = document.getElementById("comments-section");
    
        if (!container) return null;
    
        container.innerHTML = `
            <section
                class="fw-container mt-16 border-t border-ink/15 pt-10 dark:border-shell/15"
                data-reveal="up"
            >
    
                <!-- Header -->
    
                <div class="pb-8">
    
                    <div class="hidden">
                        <i class="fas fa-comments"></i>
                    </div>
    
                    <h2 class="font-display text-4xl font-medium tracking-[-0.02em] text-ink dark:text-shell">
                        Comments
                    </h2>
    
                    <p class="mt-3 max-w-xl text-sm leading-7 text-ink/60 dark:text-shell/60">
                        Share your experience with this recipe, leave a helpful note, or tell others how yours turned out.
                    </p>
    
                    <div id="comment-count" class="mt-5 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-clay dark:text-saffron">
                        No Comments Yet
                    </div>
    
                </div>
    
                <!-- Form -->
    
                <div class="py-8">
    
                    <form
                        id="comment-form"
                        class="space-y-5"
                    >
    
                        <input
                            id="comment-name"
                            type="text"
                            placeholder="Your name"
                            required
                            class="fw-input hidden max-h-0 -translate-y-3 overflow-hidden opacity-0 transition-all duration-300"
                        >
    
                        <textarea
                            id="comment-text"
                            rows="4"
                            maxlength="500"
                            placeholder="Share your thoughts..."
                            required
                            class="fw-input min-h-32 resize-none"
                        ></textarea>
                            
                        <div class="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        
                            <span id="comment-counter" class="fw-meta">
                                0 / 500
                            </span>
    
                            <button
                                id="send-comment"
                                disabled
                                type="submit"
                                class="fw-button w-full shrink-0 disabled:pointer-events-none disabled:opacity-40 sm:w-auto"
                            >
    
                                <i class="fas fa-paper-plane"></i>
    
                                Submit Comment
    
                            </button>
    
                        </div>
    
                    </form>
    
                </div>
    
                <!-- Comments -->
    
                <div
                    id="comments-list"
                    class="border-t border-ink/15 py-8 dark:border-shell/15"
                >
    
                </div>
    
            </section>
        `;
    
        return {
            form: document.getElementById("comment-form"),
            list: document.getElementById("comments-list"),
            nameInput: document.getElementById("comment-name"),
            textarea: document.getElementById("comment-text"),
            sendBtn: document.getElementById("send-comment"),
            count: document.getElementById("comment-count")
        };
    }

    function createAvatar(name = "User") {
        const initials = String(name || "User")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(word => word[0].toUpperCase())
            .join("");
    
        return `
            <div class="flex h-10 w-10 shrink-0 items-center justify-center border border-ink/20 font-mono text-[10px] uppercase tracking-[0.08em] text-ink dark:border-shell/20 dark:text-shell">
                ${initials}
            </div>
        `;
    }

    function showSkeleton() {
    
        list.innerHTML = Array(3)
            .fill("")
            .map(() => `
                <div
                    class="
                        animate-pulse
                        rounded-3xl
                        border
                        border-slate-200
                        dark:border-slate-700
                        p-6
                        flex
                        gap-5
                    "
                >
    
                    <div
                        class="
                            w-14
                            h-14
                            rounded-full
                            bg-slate-300
                            dark:bg-slate-700
                        "
                    ></div>
    
                    <div class="flex-1">
    
                        <div
                            class="
                                h-5
                                w-40
                                rounded
                                bg-slate-300
                                dark:bg-slate-700
                                mb-4
                            "
                        ></div>
    
                        <div
                            class="
                                h-4
                                rounded
                                bg-slate-300
                                dark:bg-slate-700
                                mb-2
                            "
                        ></div>
    
                        <div
                            class="
                                h-4
                                w-4/5
                                rounded
                                bg-slate-300
                                dark:bg-slate-700
                            "
                        ></div>
    
                    </div>
    
                </div>
            `)
            .join("");
    }

    function showEmptyState() {
    
        list.innerHTML = `
            <div class="py-10">
                <p class="fw-kicker">No comments yet</p>
                <p class="mt-3 font-display text-2xl font-medium tracking-[-0.01em] text-ink dark:text-shell">
                    Be the first to share your cooking experience.
                </p>
            </div>
        `;
    }


    function loadComments() {
    
        showSkeleton();
    
        fetch(`/api/comments/${recipeSlug}`)
            .then(res => res.json())
            .then(data => {
    
                count.textContent =
                    `${data.length} ${data.length === 1 ? "Comment" : "Comments"}`;
    
                if (!data.length) {
    
                    showEmptyState();
    
                    return;
                }
    
                list.innerHTML = "";
                
                data.forEach((comment, index) => {
                
                    setTimeout(() => {
                
                        list.insertAdjacentHTML(
                            "beforeend",
                            renderComment(comment)
                        );
                
                    }, index * 120);
                
                });
    
            })
            .catch(() => {
            
                list.innerHTML = `
                    <div class="
                        py-16
                        text-center
                        text-red-500
                    ">
                        Failed to load comments.
                    </div>
                `;
            
            });
            // setTimeout(() => {
            // 
            //     list.firstElementChild?.scrollIntoView({
            //         behavior:"smooth",
            //         block:"nearest"
            //     });
            // 
            // },500);
    
    }


    function renderComment(comment) {
    
        return `
    
            <article class="border-b border-ink/10 py-6 last:border-b-0 dark:border-shell/10">
    
                <div class="flex gap-4">
    
                    ${createAvatar(comment.name)}
    
                    <div class="flex-1">
    
                        <div
                            class="
                                flex
                                flex-wrap
                                items-center
                                gap-3
                                mb-3
                            "
                        >
    
                            <h3 class="font-display text-xl font-medium text-ink dark:text-shell">
                                ${escapeHTML(comment.name)}
                            </h3>
    
                            <time class="fw-meta" datetime="${toDateTime(comment.created_at)}">
                                ${formatTime(comment.created_at)}
                            </time>
    
                        </div>
    
                        <p class="mt-2 text-sm leading-7 text-ink/70 dark:text-shell/70">
                            ${escapeHTML(comment.comment)}
                        </p>
    
                    </div>
    
                </div>
    
            </article>
    
        `;
    }

    // -------------------------
    // Show Name Input
    // -------------------------
    function showNameInput() {
    
        nameInput.classList.remove("hidden");
    
        requestAnimationFrame(() => {
    
            nameInput.classList.remove(
                "opacity-0",
                "-translate-y-3",
                "max-h-0"
            );
    
            nameInput.classList.add(
                "opacity-100",
                "translate-y-0",
                "max-h-20"
            );
    
        });
    
    }

    // -------------------------
    // Hide Name Input
    // -------------------------
    function hideNameInput() {
    
        nameInput.classList.remove(
            "opacity-100",
            "translate-y-0",
            "max-h-20"
        );
    
        nameInput.classList.add(
            "opacity-0",
            "-translate-y-3",
            "max-h-0"
        );
    
        setTimeout(() => {
    
            nameInput.classList.add("hidden");
    
        },300);
    
    }

    textarea.addEventListener("focus", showNameInput);

    textarea.addEventListener("blur", () => {
        setTimeout(() => {
            if (
                !textarea.value.trim() &&
                !nameInput.value.trim()
            ) {
                hideNameInput();
            }
        }, 200);
    });

    // -------------------------
    // Enable / Disable Send Button
    // -------------------------
    function toggleSendButton() {
        sendBtn.disabled = !(
            textarea.value.trim() &&
            nameInput.value.trim()
        );
        
    }

    textarea.addEventListener("input", toggleSendButton);
    nameInput.addEventListener("input", toggleSendButton);
    
    // Initial button state
    sendBtn.disabled = true;
    
    sendBtn.innerHTML = `
        <i class="fas fa-paper-plane"></i>
        Submit Comment
    `;
    
    // -------------------------
    // Submit Comment
    // -------------------------
    form.addEventListener("submit", e => {
        e.preventDefault();
    
        const name = nameInput.value.trim();
        const comment = textarea.value.trim();
    
        // Prevent double submissions
        sendBtn.disabled = true;
    
        sendBtn.innerHTML = `
            <i class="fas fa-spinner fa-spin"></i>
            Posting...
        `;

        textarea.disabled = true;
        nameInput.disabled = true;
    
        fetch("/api/comments", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                slug: recipeSlug,
                name,
                comment
            })
        })
        .then(res => {
            if (!res.ok) {
                throw new Error("Failed to post");
            }
            return res.json();
        })
        .then(() => {
    
            showToast(
                "🎉 Thanks for sharing your recipe experience!"
            );
    
            form.reset();
    
            hideNameInput();
    
            counter.textContent = "0 / 500";
            counter.className = "text-sm text-slate-500 dark:text-slate-400";
    
            sendBtn.innerHTML = `
                <i class="fas fa-paper-plane"></i>
                Submit Comment
            `;

            textarea.disabled = false;
            nameInput.disabled = false;
    
            sendBtn.disabled = true;
    
            loadComments();
    
            textarea.focus();
        })
        .catch(() => {
    
            showToast(
                "Unable to post comment.",
                "error"
            );
            textarea.disabled = false;
            nameInput.disabled = false;
    
            sendBtn.disabled = false;
    
            sendBtn.innerHTML = `
                <i class="fas fa-paper-plane"></i>
                Submit Comment
            `;
        });
    });
    
    loadComments();
});