(function () {
  function setText(id, value) {
    if (typeof value !== "string" || !value.trim()) return;
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }
  function setLink(id, label, href) {
    const el = document.getElementById(id);
    if (!el) return;
    if (typeof label === "string" && label.trim()) el.textContent = label;
    if (typeof href === "string" && href.trim()) el.setAttribute("href", href);
  }

  async function apply() {
    const api = window.FoodwaysSiteSettings;
    if (!api || typeof api.get !== "function") return;
    let settings;
    try { settings = await api.get(); } catch (_e) { return; }
    const home = settings && settings.homepage;
    if (!home || typeof home !== "object") return;
    const newsletter = settings && settings.newsletter && typeof settings.newsletter === "object" ? settings.newsletter : {};

    setText("home-hero-kicker", home.hero_kicker);
    setText("home-hero-title", home.hero_title);
    setText("home-hero-description", home.hero_description);
    setLink("home-primary-cta", home.primary_cta_label, home.primary_cta_href);
    setLink("home-secondary-cta", home.secondary_cta_label, home.secondary_cta_href);
    // Canonical homepage newsletter copy: homepage.newsletter_*; fallback to newsletter headline/description for compatibility.
    setText("home-newsletter-kicker", home.newsletter_kicker);
    setText("home-newsletter-title", home.newsletter_title || newsletter.headline);
    setText("home-newsletter-description", home.newsletter_description || newsletter.description);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
  else apply();
})();
