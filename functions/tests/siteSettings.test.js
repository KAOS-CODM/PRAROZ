const fs = require("fs");
const os = require("os");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-site-settings-"));

// Test-only values. Nothing here is read from the project's .env file.
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_EDITORIAL_DATA_DIR = tempDir;
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_PASSWORD = "test-admin-password";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const fallbackStore = require("../services/editorial/fallbackStore");
const storage = require("../services/editorial/editorialStorage");
const {
    SETTINGS_KEY,
    getDefaultSettings,
    getSettings,
    saveSettings,
    getPublicSettings,
    normalizeSettings,
    validateSettingsPayload,
    serializePublicSettings,
    invalidateSiteSettingsCache,
} = require("../services/siteSettingsService");

const adminActor = { id: "admin-1", name: "Admin", role: "administrator" };
const editorActor = { id: "editor-1", name: "Editor", role: "editor" };

function reset() {
    fallbackStore.writeCollection("site_settings", []);
    fallbackStore.writeCollection("audit_logs", []);
    invalidateSiteSettingsCache();
}

test.beforeEach(() => {
    reset();
});

test("returns default settings when no stored settings exist", async () => {
    const settings = await getSettings();
    const defaults = getDefaultSettings();

    assert.equal(settings.key, SETTINGS_KEY);
    assert.equal(settings.source, "defaults");
    assert.deepEqual(settings.general, defaults.general);
    assert.deepEqual(settings.navigation, defaults.navigation);
    assert.deepEqual(settings.footer, defaults.footer);
    assert.deepEqual(settings.homepage, defaults.homepage);
    assert.deepEqual(settings.social, defaults.social);
    assert.deepEqual(settings.seo, defaults.seo);
    assert.deepEqual(settings.newsletter, defaults.newsletter);
});

test("malformed stored settings fall back to defaults gracefully", async () => {
    fallbackStore.writeCollection("site_settings", [
        {
            _id: "broken-1",
            key: SETTINGS_KEY,
            general: "not-an-object",
            navigation: { header_items: "bad", cta_href: "javascript:alert(1)" },
            footer: { columns: [{ title: "Read", links: [{ label: "Bad", href: "javascript:alert(1)" }] }] },
            seo: { title_template: "no placeholder", default_og_image: "javascript:alert(1)" },
            newsletter: { enabled: "maybe" },
        },
    ]);

    const settings = await getSettings();
    const defaults = getDefaultSettings();

    assert.equal(settings.source, "database");
    assert.equal(settings.general.site_name, defaults.general.site_name);
    assert.equal(settings.navigation.cta_href, defaults.navigation.cta_href);
    assert.equal(settings.seo.title_template, defaults.seo.title_template);
    assert.equal(settings.seo.default_og_image, defaults.seo.default_og_image);
    assert.equal(settings.newsletter.enabled, defaults.newsletter.enabled);
    // bad link should fall back to default column links for that column
    assert.equal(settings.footer.columns[0].links[0].href, defaults.footer.columns[0].links[0].href);
});

test("normalizes partial input against defaults/base", () => {
    const normalized = normalizeSettings({
        general: { site_name: "  FOODWAYS  ", tagline: "  Fresh stories.  " },
        seo: { title_template: "%s | FOODWAYS" },
    }, { partial: false });

    assert.equal(normalized.general.site_name, "FOODWAYS");
    assert.equal(normalized.general.tagline, "Fresh stories.");
    assert.equal(normalized.general.descriptor, "An Independent Food Journal");
    assert.equal(normalized.seo.title_template, "%s | FOODWAYS");
    assert.equal(normalized.navigation.cta_label, "Submit a recipe");
});

test("validation rejects unknown groups and invalid values", () => {
    assert.throws(() => validateSettingsPayload({ nope: {} }), /Unknown settings group/);
    assert.throws(() => validateSettingsPayload({ general: [] }), /must be an object/);
    assert.throws(() => validateSettingsPayload({ general: { contact_email: "not-an-email" } }), /valid email/);
    assert.throws(() => validateSettingsPayload({ seo: { title_template: "FOODWAYS" } }), /must include %s/);
    assert.throws(() => validateSettingsPayload({ navigation: { cta_href: "javascript:alert(1)" } }), /valid URL or site path/);
    assert.throws(() => validateSettingsPayload({ seo: { default_og_image: "javascript:alert(1)" } }), /valid URL or site path/);
});

test("saveSettings persists through storage abstraction and returns normalized settings", async () => {
    const saved = await saveSettings({
        general: {
            site_name: "FOODWAYS",
            descriptor: "A Food Journal",
            tagline: "Stories behind every meal.",
            contact_email: "editor@foodways.local",
        },
    }, { actor: adminActor, partial: true });

    assert.equal(saved.general.descriptor, "A Food Journal");
    assert.equal(saved.general.tagline, "Stories behind every meal.");
    assert.equal(saved.general.contact_email, "editor@foodways.local");
    assert.deepEqual(saved.changed_groups, ["general"]);

    const stored = await storage.siteSettings.findOne({ key: SETTINGS_KEY });
    assert.ok(stored);
    assert.equal(stored.general.descriptor, "A Food Journal");

    const loaded = await getSettings();
    assert.equal(loaded.source, "database");
    assert.equal(loaded.general.tagline, "Stories behind every meal.");
    assert.equal(loaded.navigation.cta_label, "Submit a recipe");
});

test("saveSettings updates existing singleton instead of creating duplicates", async () => {
    await saveSettings({ general: { tagline: "First" } }, { actor: adminActor });
    await saveSettings({ general: { tagline: "Second" } }, { actor: adminActor });

    const items = fallbackStore.readCollection("site_settings");
    assert.equal(items.length, 1);
    assert.equal(items[0].general.tagline, "Second");
});

test("public serializer is allowlist-based and excludes secrets/internal fields", async () => {
    await saveSettings({
        general: {
            site_name: "FOODWAYS",
            descriptor: "Desc",
            tagline: "Tag",
            contact_email: "private@foodways.local",
        },
    }, { actor: adminActor });

    const raw = await storage.siteSettings.findOne({ key: SETTINGS_KEY });
    raw.apiKey = "SECRET";
    raw.newsletter.provider_api_key = "SECRET";
    raw.internalOnly = { token: "SECRET" };

    const pub = serializePublicSettings(raw);

    assert.equal(pub.general.site_name, "FOODWAYS");
    assert.equal(Object.prototype.hasOwnProperty.call(pub.general, "contact_email"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(pub, "apiKey"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(pub, "internalOnly"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(pub.newsletter, "provider_api_key"), false);
    assert.deepEqual(Object.keys(pub).sort(), ["footer", "general", "homepage", "navigation", "newsletter", "seo", "social"].sort());
});

test("getPublicSettings returns safe defaults when no settings exist", async () => {
    const pub = await getPublicSettings();
    assert.equal(pub.general.site_name, "FOODWAYS");
    assert.equal(Object.prototype.hasOwnProperty.call(pub.general, "contact_email"), false);
    assert.equal(Array.isArray(pub.navigation.header_items), true);
});

test("permission enforcement rejects non-admin settings updates", async () => {
    await assert.rejects(
        () => saveSettings({ general: { tagline: "Nope" } }, { actor: editorActor }),
        (error) => {
            assert.equal(error.status, 403);
            assert.equal(error.code, "FORBIDDEN");
            return true;
        }
    );

    const stored = await storage.siteSettings.findOne({ key: SETTINGS_KEY });
    assert.equal(stored, null);
});

test("saveSettings requires authenticated actor", async () => {
    await assert.rejects(
        () => saveSettings({ general: { tagline: "Nope" } }, {}),
        (error) => {
            assert.equal(error.status, 401);
            return true;
        }
    );
});

test("audit logging records changed groups without sensitive values", async () => {
    await saveSettings({
        general: { tagline: "A", contact_email: "editor@foodways.local" },
        seo: { default_title: "FOODWAYS" },
    }, { actor: adminActor });

    const audits = fallbackStore.readCollection("audit_logs");
    assert.equal(audits.length, 1);
    assert.equal(audits[0].action, "settings.updated");
    assert.equal(audits[0].entity_type, "site_settings");
    assert.equal(audits[0].entity_id, SETTINGS_KEY);
    assert.equal(audits[0].actor_id, adminActor.id);
    assert.deepEqual(audits[0].metadata.changed_groups, ["general", "seo"]);

    const serialized = JSON.stringify(audits[0]);
    assert.equal(serialized.includes("editor@foodways.local"), false);
    assert.equal(serialized.includes("A new tagline"), false);
});

test("no audit log is written when nothing changes", async () => {
    const defaults = getDefaultSettings();
    await saveSettings(defaults, { actor: adminActor });
    // saving same normalized values
    await saveSettings(defaults, { actor: adminActor });
    const audits = fallbackStore.readCollection("audit_logs");
    assert.equal(audits.length, 0);
});

test("newsletter group is editable, normalized, and publicly serialized (Phase 8.8)", async () => {
    const defaults = getDefaultSettings();
    const saved = await saveSettings({
        newsletter: {
            enabled: false,
            headline: "Fallback headline",
            description: "Fallback description",
            cta_label: "Join now",
            success_message: "You are in.",
        },
    }, { actor: adminActor, partial: true });

    assert.equal(saved.newsletter.enabled, false);
    assert.equal(saved.newsletter.headline, "Fallback headline");
    assert.equal(saved.newsletter.description, "Fallback description");
    assert.equal(saved.newsletter.cta_label, "Join now");
    assert.equal(saved.newsletter.success_message, "You are in.");

    const reloaded = await getSettings();
    assert.equal(reloaded.newsletter.enabled, false);
    assert.equal(reloaded.newsletter.cta_label, "Join now");

    const pub = await getPublicSettings({ forceRefresh: true });
    assert.equal(pub.newsletter.enabled, false);
    assert.equal(pub.newsletter.cta_label, "Join now");
    assert.equal(pub.newsletter.success_message, "You are in.");
    assert.equal(pub.newsletter.headline, "Fallback headline");
    assert.equal(pub.newsletter.description, "Fallback description");
    assert.equal(Object.prototype.hasOwnProperty.call(pub.newsletter, "provider_api_key"), false);
    // homepage newsletter copy remains independent canonical homepage block copy
    assert.equal(pub.homepage.newsletter_title, defaults.homepage.newsletter_title);
});

test("seo default OG image is consistent with established asset", () => {
    const defaults = getDefaultSettings();
    assert.equal(defaults.seo.default_og_image, "/images/foodways-og-image.jpg");
    const normalized = normalizeSettings({ seo: { default_og_image: "/images/foodways-og-image.jpg" } }, { partial: false });
    assert.equal(normalized.seo.default_og_image, "/images/foodways-og-image.jpg");
});
