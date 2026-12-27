const fs = require("fs");
const os = require("os");
const path = require("path");
const { once } = require("events");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-static-pages-api-"));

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
const editorToken = signAdminToken({ sub: "editor-1", role: "editor" });
const authorToken = signAdminToken({ sub: "author-1", role: "author" });

function reset() {
  fallbackStore.writeCollection("static_pages", []);
  fallbackStore.writeCollection("static_page_revisions", []);
  fallbackStore.writeCollection("audit_logs", []);
  fallbackStore.writeCollection("users", [
    {
      _id: "editor-1",
      name: "Editor",
      email: "editor@foodways.local",
      role: "editor",
      status: "active",
      token_version: 0,
      password_hash: "x",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      _id: "author-1",
      name: "Author",
      email: "author@foodways.local",
      role: "author",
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

test("GET /api/admin/static-pages requires auth", async () => {
  const res = await request("GET", "/api/admin/static-pages");
  assert.equal(res.status, 401);
});

test("author cannot list/create/publish static pages (permission enforcement)", async () => {
  const list = await request("GET", "/api/admin/static-pages", { token: authorToken });
  assert.equal(list.status, 403);

  const create = await request("POST", "/api/admin/static-pages", { token: authorToken, body: { title: "Nope", slug: "nope" } });
  assert.equal(create.status, 403);
});

test("admin can create, list, update, publish, unpublish static page", async () => {
  const created = await request("POST", "/api/admin/static-pages", {
    token: adminToken,
    body: {
      title: "About FOODWAYS",
      slug: "About FOODWAYS",
      excerpt: "Intro",
      content_blocks: [{ type: "paragraph", text: "Hello" }],
      seo_title: "About",
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.data.slug, "about-foodways");
  assert.equal(created.data.data.status, "draft");

  const list = await request("GET", "/api/admin/static-pages?q=about&status=draft", { token: adminToken });
  assert.equal(list.status, 200);
  assert.equal(list.data.pagination.total, 1);

  const updated = await request("PUT", `/api/admin/static-pages/${created.data.data.id}`, {
    token: adminToken,
    body: { excerpt: "Updated", expected_revision: 1, content_blocks: [{ type: "heading", level: 2, text: "Title" }] },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.data.excerpt, "Updated");
  assert.equal(updated.data.data.revision, 2);

  const published = await request("POST", `/api/admin/static-pages/${created.data.data.id}/publish`, {
    token: adminToken,
    body: { expected_revision: 2 },
  });
  assert.equal(published.status, 200);
  assert.equal(published.data.data.status, "published");

  const unpublished = await request("POST", `/api/admin/static-pages/${created.data.data.id}/unpublish`, {
    token: adminToken,
    body: { expected_revision: 3 },
  });
  assert.equal(unpublished.status, 200);
  assert.equal(unpublished.data.data.status, "draft");
});

test("editor can edit but author cannot; publish requires publish permission", async () => {
  const created = await request("POST", "/api/admin/static-pages", {
    token: adminToken,
    body: { title: "Editor page", slug: "editor-page", content_blocks: [] },
  });
  const id = created.data.data.id;

  const editorUpdate = await request("PUT", `/api/admin/static-pages/${id}`, {
    token: editorToken,
    body: { excerpt: "Editor edit", expected_revision: 1 },
  });
  assert.equal(editorUpdate.status, 200);

  const authorUpdate = await request("PUT", `/api/admin/static-pages/${id}`, {
    token: authorToken,
    body: { excerpt: "No", expected_revision: 2 },
  });
  assert.equal(authorUpdate.status, 403);

  const authorPublish = await request("POST", `/api/admin/static-pages/${id}/publish`, {
    token: authorToken,
    body: { expected_revision: 2 },
  });
  assert.equal(authorPublish.status, 403);
});

test("validation errors and unsafe content are rejected by API", async () => {
  const bad = await request("POST", "/api/admin/static-pages", {
    token: adminToken,
    body: { title: "Bad", slug: "bad", content_blocks: [{ type: "paragraph", text: "<script>alert(1)</script>" }] },
  });
  assert.equal(bad.status, 400);

  const badUrl = await request("POST", "/api/admin/static-pages", {
    token: adminToken,
    body: { title: "Bad URL", slug: "bad-url", content_blocks: [{ type: "link", label: "x", url: "javascript:alert(1)" }] },
  });
  assert.equal(badUrl.status, 400);
});

test("revisions endpoint returns history for authorized admin", async () => {
  const created = await request("POST", "/api/admin/static-pages", {
    token: adminToken,
    body: { title: "History", slug: "history", content_blocks: [{ type: "paragraph", text: "v1" }] },
  });
  const id = created.data.data.id;
  await request("PUT", `/api/admin/static-pages/${id}`, { token: adminToken, body: { expected_revision: 1, content_blocks: [{ type: "paragraph", text: "v2" }] } });

  const revisions = await request("GET", `/api/admin/static-pages/${id}/revisions`, { token: adminToken });
  assert.equal(revisions.status, 200);
  assert.equal(revisions.data.data.length >= 2, true);

  const denied = await request("GET", `/api/admin/static-pages/${id}/revisions`, { token: authorToken });
  assert.equal(denied.status, 403);
});

test("regression: admin list returns all records across statuses with pagination/search (same storage backend)", async () => {
  const slugs = ["about","contact","privacy","terms","editorial-standards","corrections-policy","write-for-us","advertising-partnerships","faq"];
  for (const slug of slugs) {
    const created = await request("POST", "/api/admin/static-pages", {
      token: adminToken,
      body: { title: slug, slug, content_blocks: [{ type: "paragraph", text: `${slug} body` }] },
    });
    assert.equal(created.status, 201);
    if (slug === "about" || slug === "contact") {
      const published = await request("POST", `/api/admin/static-pages/${created.data.data.id}/publish`, {
        token: adminToken,
        body: { expected_revision: 1 },
      });
      assert.equal(published.status, 200);
    }
  }

  const all = await request("GET", "/api/admin/static-pages?limit=100", { token: adminToken });
  assert.equal(all.status, 200);
  assert.equal(all.data.pagination.total, 9);
  assert.equal(all.data.data.length, 9);

  const published = await request("GET", "/api/admin/static-pages?status=published&limit=100", { token: adminToken });
  assert.equal(published.status, 200);
  assert.equal(published.data.pagination.total, 2);
  assert.deepEqual(published.data.data.map((p) => p.slug).sort(), ["about", "contact"]);

  const drafts = await request("GET", "/api/admin/static-pages?status=draft&limit=100", { token: adminToken });
  assert.equal(drafts.status, 200);
  assert.equal(drafts.data.pagination.total, 7);

  const search = await request("GET", "/api/admin/static-pages?q=privacy&limit=100", { token: adminToken });
  assert.equal(search.status, 200);
  assert.equal(search.data.pagination.total, 1);
  assert.equal(search.data.data[0].slug, "privacy");

  const page1 = await request("GET", "/api/admin/static-pages?page=1&limit=2", { token: adminToken });
  assert.equal(page1.status, 200);
  assert.equal(page1.data.data.length, 2);
  assert.equal(page1.data.pagination.total_pages, 5);
});
