const fs = require("fs");
const os = require("os");
const path = require("path");
const { once } = require("events");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-site-settings-api-"));

// Test-only values. Nothing here is read from the project's .env file.
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_EDITORIAL_DATA_DIR = tempDir;
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_PASSWORD = "test-admin-password";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const express = require("express");
const editorialAdminRouter = require("../routes/editorialAdmin");
const fallbackStore = require("../services/editorial/fallbackStore");
const { signAdminToken } = require("../services/auth");

let server;
let baseUrl;

const adminToken = signAdminToken({ sub: "admin", role: "administrator" });
const editorToken = signAdminToken({ sub: "editor-user", role: "editor" });

function reset() {
  fallbackStore.writeCollection("site_settings", []);
  fallbackStore.writeCollection("audit_logs", []);
  fallbackStore.writeCollection("users", [
    {
      _id: "editor-user",
      name: "Editor",
      email: "editor@foodways.local",
      role: "editor",
      status: "active",
      token_version: 0,
      password_hash: "x",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ]);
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
  return { status: res.status, data };
}

test.before(async () => {
  const app = express();
  app.use(express.json());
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

test("GET /api/admin/settings returns defaults for authorized admin", async () => {
  const res = await request("GET", "/api/admin/settings", { token: adminToken });
  assert.equal(res.status, 200);
  assert.equal(res.data.data.general.site_name, "FOODWAYS");
  assert.equal(res.data.data.source, "defaults");
  assert.equal(res.data.data.general.contact_email, "");
});

test("GET /api/admin/settings rejects unauthenticated and unauthorized roles", async () => {
  const noAuth = await request("GET", "/api/admin/settings");
  assert.equal(noAuth.status, 401);

  const editor = await request("GET", "/api/admin/settings", { token: editorToken });
  assert.equal(editor.status, 403);
});

test("PUT /api/admin/settings saves settings for authorized admin", async () => {
  const res = await request("PUT", "/api/admin/settings", {
    token: adminToken,
    body: {
      general: {
        site_name: "FOODWAYS",
        descriptor: "Independent Food Journal",
        tagline: "Stories behind every meal.",
        contact_email: "editor@foodways.local",
      },
      seo: {
        default_title: "FOODWAYS",
        title_template: "%s | FOODWAYS",
        default_description: "Desc",
        default_og_image: "/images/foodways-og-image.jpg",
      },
    },
  });

  assert.equal(res.status, 200);
  assert.equal(res.data.data.general.tagline, "Stories behind every meal.");
  assert.deepEqual(res.data.data.changed_groups.sort(), ["general", "seo"].sort());

  const after = await request("GET", "/api/admin/settings", { token: adminToken });
  assert.equal(after.status, 200);
  assert.equal(after.data.data.source, "database");
  assert.equal(after.data.data.general.tagline, "Stories behind every meal.");
  assert.equal(after.data.data.general.contact_email, "editor@foodways.local");
});

test("PUT /api/admin/settings rejects unauthorized role", async () => {
  const res = await request("PUT", "/api/admin/settings", {
    token: editorToken,
    body: { general: { tagline: "Nope" } },
  });
  assert.equal(res.status, 403);

  const stored = fallbackStore.readCollection("site_settings");
  assert.equal(stored.length, 0);
});

test("PUT /api/admin/settings validates payload and does not persist invalid changes", async () => {
  const bad = await request("PUT", "/api/admin/settings", {
    token: adminToken,
    body: { seo: { title_template: "missing token" } },
  });
  assert.equal(bad.status, 400);
  assert.match(String(bad.data?.error?.message || ""), /%s/);

  const stored = fallbackStore.readCollection("site_settings");
  assert.equal(stored.length, 0);
});

test("PUT /api/admin/settings records audit log without sensitive values", async () => {
  const res = await request("PUT", "/api/admin/settings", {
    token: adminToken,
    body: { general: { contact_email: "editor@foodways.local", tagline: "Hello" } },
  });
  assert.equal(res.status, 200);

  const audits = fallbackStore.readCollection("audit_logs");
  assert.equal(audits.length, 1);
  assert.equal(audits[0].action, "settings.updated");
  assert.deepEqual(audits[0].metadata.changed_groups, ["general"]);
  const serialized = JSON.stringify(audits[0]);
  assert.equal(serialized.includes("editor@foodways.local"), false);
});
