const isLocal = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";

window.API_BASE_URL = isLocal
    ? `${window.location.origin}/api`
    : "https://praroz.onrender.com/api";

window.CLOUDINARY_CLOUD_NAME = "dbdtvd1qj"; 
window.CLOUDINARY_UPLOAD_PRESET = "PraRoz images"; 

// Shared public site settings loader (deduped per page load).
window.FoodwaysSiteSettings = window.FoodwaysSiteSettings || (() => {
    let promise = null;
    const defaults = {
        general: { site_name: "FOODWAYS", descriptor: "An Independent Food Journal", tagline: "Stories behind what we eat." },
        navigation: {
            header_items: [
                { label: "Home", href: "/", visible: true, order: 0 },
                { label: "Explore", href: "/explore", visible: true, order: 1 },
                { label: "Discover", href: "/discover", visible: true, order: 2 },
                { label: "Journal", href: "/articles", visible: true, order: 3 },
                { label: "About", href: "/about", visible: true, order: 4 },
                { label: "Contact", href: "/contact", visible: true, order: 5 }
            ],
            cta_label: "Submit a recipe", cta_href: "/submit", cta_visible: true
        },
        footer: {
            description: "Stories behind what we eat. A global food journal with Nigeria at the centre of its attention.",
            columns: [
                { title: "Read", order: 0, links: [
                    { label: "Home", href: "/", visible: true, order: 0 },
                    { label: "Explore", href: "/explore", visible: true, order: 1 },
                    { label: "Discover", href: "/discover", visible: true, order: 2 },
                    { label: "Journal", href: "/articles", visible: true, order: 3 },
                    { label: "About", href: "/about", visible: true, order: 4 }
                ]},
                { title: "Contribute", order: 1, links: [
                    { label: "Submit a recipe", href: "/submit", visible: true, order: 0 },
                    { label: "Contact", href: "/contact", visible: true, order: 1 },
                    { label: "Newsletter", href: "/#newsletter", visible: true, order: 2 },
                    { label: "Sitemap", href: "/sitemap.xml", visible: true, order: 3 }
                ]},
                { title: "Legal", order: 2, links: [
                    { label: "Privacy", href: "/privacy", visible: true, order: 0 },
                    { label: "Terms", href: "/terms", visible: true, order: 1 }
                ]}
            ],
            copyright_text: "FOODWAYS. All rights reserved.",
            show_year: true
        },
        homepage: {
            newsletter_kicker: "The Dispatch",
            newsletter_title: "A letter from the journal.",
            newsletter_description: "Occasional notes on food, place and the people who keep both alive."
        },
        seo: {
            default_title: "FOODWAYS | An Independent Food Journal",
            title_template: "%s | FOODWAYS",
            default_description: "Stories behind what we eat. FOODWAYS is a global food journal covering food history, culinary cultures, ingredients, people, food systems and recipes, with Nigeria at the centre of its attention.",
            default_og_image: "/images/foodways-og-image.jpg"
        },
        newsletter: {
            enabled: true,
            headline: "A letter from the journal.",
            description: "Occasional notes on food, place and the people who keep both alive.",
            cta_label: "Subscribe",
            success_message: "Successfully subscribed!"
        },
        social: { links: [] }
    };

    async function load() {
        try {
            const res = await fetch(`${window.API_BASE_URL}/public/site-settings`, { headers: { "Accept": "application/json" } });
            if (!res.ok) throw new Error(`Settings request failed (${res.status})`);
            const json = await res.json();
            if (json && json.data && typeof json.data === "object") return json.data;
            return defaults;
        } catch (_e) {
            return defaults;
        }
    }

    return {
        defaults,
        get() {
            if (!promise) promise = load();
            return promise;
        }
    };
})();

// Global image error handler for CSP compliance
// Replaces inline onerror attributes with a single listener
document.addEventListener("DOMContentLoaded", () => {
    document.addEventListener("error", (e) => {
        const target = e.target;
        if (target.tagName === "IMG" && target.dataset.fallback !== undefined) {
            target.src = "/images/foodways-fallback.svg";
            target.removeAttribute("data-fallback");
        }
    }, true);
});
