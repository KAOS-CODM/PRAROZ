const fs = require("fs");
const os = require("os");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-site-settings-88-"));
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_EDITORIAL_DATA_DIR = tempDir;
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_PASSWORD = "test-admin-password";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const fallbackStore = require("../services/editorial/fallbackStore");
const {
  getDefaultSettings,
  saveSettings,
  getPublicSettings,
  invalidateSiteSettingsCache,
} = require("../services/siteSettingsService");

const adminActor = { id: "admin-1", name: "Admin", role: "administrator" };

test.beforeEach(() => {
  fallbackStore.writeCollection("site_settings", []);
  fallbackStore.writeCollection("audit_logs", []);
  invalidateSiteSettingsCache();
});

test("newsletter disabled state and CTA/success are persisted and exposed publicly", async () => {
  await saveSettings({
    newsletter: { enabled: false, cta_label: "Join", success_message: "Done." },
  }, { actor: adminActor, partial: true });
  const pub = await getPublicSettings({ forceRefresh: true });
  assert.equal(pub.newsletter.enabled, false);
  assert.equal(pub.newsletter.cta_label, "Join");
  assert.equal(pub.newsletter.success_message, "Done.");
  // canonical homepage newsletter copy remains separate
  assert.equal(pub.homepage.newsletter_title, getDefaultSettings().homepage.newsletter_title);
});

test("newsletter fallback copy fields remain supported for backward compatibility", async () => {
  await saveSettings({
    newsletter: { headline: "Legacy headline", description: "Legacy description" },
  }, { actor: adminActor, partial: true });
  const pub = await getPublicSettings({ forceRefresh: true });
  assert.equal(pub.newsletter.headline, "Legacy headline");
  assert.equal(pub.newsletter.description, "Legacy description");
});

test("config.js public defaults stay aligned with service defaults for SEO/newsletter/social", () => {
  const defaults = getDefaultSettings();
  const configJs = fs.readFileSync(path.join(__dirname, "../../public/js/config.js"), "utf8");
  assert.match(configJs, /default_og_image:\s*"\/images\/foodways-og-image\.jpg"/);
  assert.equal(defaults.seo.default_og_image, "/images/foodways-og-image.jpg");
  assert.match(configJs, /cta_label:\s*"Subscribe"/);
  assert.match(configJs, /success_message:\s*"Successfully subscribed!"/);
  assert.match(configJs, /enabled:\s*true/);
});

test("footer renders social links only for valid visible links (static rendering contract)", () => {
  const footerJs = fs.readFileSync(path.join(__dirname, "../../public/js/footer.js"), "utf8");
  assert.match(footerJs, /settings\?\.social\?\.links/);
  assert.match(footerJs, /noopener noreferrer/);
  assert.match(footerJs, /opens in new tab/);
  assert.match(footerJs, /isSafeHttpUrl/);
});

test("newsletter behavior ownership is split: homepage-settings owns copy, subscribe owns behavior", () => {
  const homeJs = fs.readFileSync(path.join(__dirname, "../../public/js/homepage-settings.js"), "utf8");
  const subJs = fs.readFileSync(path.join(__dirname, "../../public/js/subscribe.js"), "utf8");
  assert.match(homeJs, /newsletter_title \|\| newsletter\.headline/);
  assert.match(homeJs, /newsletter_description \|\| newsletter\.description/);
  assert.doesNotMatch(subJs, /settings\.homepage\?\.newsletter_title\s*\|\|/);
  assert.match(subJs, /newsletter\.enabled === false/);
  assert.match(subJs, /__FOODWAYS_NEWSLETTER_SUCCESS__/);
});
