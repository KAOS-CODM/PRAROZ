const fs = require("fs");
const os = require("os");
const path = require("path");
const { once } = require("events");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-site-settings-public-"));

process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_EDITORIAL_DATA_DIR = tempDir;
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_PASSWORD = "test-admin-password";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const express = require("express");
const editorialRouter = require("../routes/editorial");
const editorialAdminRouter = require("../routes/editorialAdmin");
const fallbackStore = require("../services/editorial/fallbackStore");
const { signAdminToken } = require("../services/auth");
const { invalidateSiteSettingsCache, getPublicSettings, saveSettings } = require("../services/siteSettingsService");

let server;
let baseUrl;
const adminToken = signAdminToken({ sub: "admin", role: "administrator" });

function reset() {
  fallbackStore.writeCollection("site_settings", []);
  fallbackStore.writeCollection("audit_logs", []);
  invalidateSiteSettingsCache();
}

async function request(method, route, { token, body } = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api", editorialRouter);
  app.use("/api/admin", editorialAdminRouter);
  server = app.listen(0);
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test.beforeEach(() => reset());

test("GET /api/public/site-settings returns allowlisted defaults when missing", async () => {
  const res = await request("GET", "/api/public/site-settings");
  assert.equal(res.status, 200);
  assert.equal(res.data.data.general.site_name, "FOODWAYS");
  assert.equal(res.data.data.navigation.cta_label, "Submit a recipe");
  assert.equal(Object.prototype.hasOwnProperty.call(res.data.data.general, "contact_email"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(res.data.data, "key"), false);
});

test("public site-settings endpoint never exposes private/internal fields", async () => {
  fallbackStore.writeCollection("site_settings", [{
    _id: "x1",
    key: "site_settings",
    general: { site_name: "FOODWAYS", descriptor: "D", tagline: "T", contact_email: "private@foodways.local" },
    navigation: { header_items: [], cta_label: "Go", cta_href: "/submit", cta_visible: true },
    footer: { description: "d", columns: [], copyright_text: "c", show_year: true },
    homepage: { hero_kicker: "k", hero_title: "t", hero_description: "d", primary_cta_label: "a", primary_cta_href: "/", secondary_cta_label: "b", secondary_cta_href: "/explore", newsletter_kicker: "n", newsletter_title: "nt", newsletter_description: "nd" },
    social: { links: [] },
    seo: { default_title: "t", title_template: "%s | FOODWAYS", default_description: "d", default_og_image: "/images/foodways-og-image.jpg" },
    newsletter: { enabled: true, headline: "h", description: "d", cta_label: "Subscribe", success_message: "ok", provider_api_key: "SECRET" },
    apiKey: "SECRET"
  }]);

  const res = await request("GET", "/api/public/site-settings");
  assert.equal(res.status, 200);
  const serialized = JSON.stringify(res.data);
  assert.equal(serialized.includes("private@foodways.local"), false);
  assert.equal(serialized.includes("SECRET"), false);
  assert.equal(serialized.includes("provider_api_key"), false);
});

test("public settings cache invalidates after admin save (no restart)", async () => {
  const before = await request("GET", "/api/public/site-settings");
  assert.equal(before.data.data.general.tagline, "Stories behind what we eat.");

  const save = await request("PUT", "/api/admin/settings", {
    token: adminToken,
    body: { general: { tagline: "Fresh from the kitchen." } },
  });
  assert.equal(save.status, 200);

  const after = await request("GET", "/api/public/site-settings");
  assert.equal(after.status, 200);
  assert.equal(after.data.data.general.tagline, "Fresh from the kitchen.");
});

test("malformed stored settings fail safely to defaults", async () => {
  fallbackStore.writeCollection("site_settings", [{
    _id: "bad",
    key: "site_settings",
    general: "broken",
    navigation: { header_items: "broken", cta_href: "javascript:alert(1)" },
    seo: { title_template: "nope", default_og_image: "javascript:alert(1)" }
  }]);
  invalidateSiteSettingsCache();

  const settings = await getPublicSettings();
  assert.equal(settings.general.site_name, "FOODWAYS");
  assert.equal(settings.navigation.cta_href, "/submit");
  assert.equal(settings.seo.title_template, "%s | FOODWAYS");
});
