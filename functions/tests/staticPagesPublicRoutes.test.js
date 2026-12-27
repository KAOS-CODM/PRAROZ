const fs = require("fs");
const os = require("os");
const path = require("path");
const { once } = require("events");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-static-pages-public-"));

process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_EDITORIAL_DATA_DIR = tempDir;
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_PASSWORD = "test-admin-password";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const express = require("express");
const pagesRouter = require("../routes/pages");
const fallbackStore = require("../services/editorial/fallbackStore");
const staticPageService = require("../services/editorial/staticPageService");

let server;
let baseUrl;
const admin = { id: "admin-1", name: "Admin", role: "administrator" };

function reset() {
  fallbackStore.writeCollection("static_pages", []);
  fallbackStore.writeCollection("static_page_revisions", []);
  fallbackStore.writeCollection("audit_logs", []);
}

async function createPage(overrides = {}, { publish = false } = {}) {
  const created = await staticPageService.createDraft({
    title: "About FOODWAYS",
    slug: "about",
    excerpt: "About excerpt",
    seo_title: "About FOODWAYS | FOODWAYS",
    seo_description: "About description",
    social_image_url: "/images/og-about.jpg",
    content_blocks: [
      { type: "heading", level: 2, text: "Our story" },
      { type: "paragraph", text: "Food is context." },
      { type: "quote", text: "A recipe is a record.", attribution: "FOODWAYS" },
      { type: "list", items: ["History", "Culture"] },
      { type: "callout", variant: "note", label: "Note", text: "Read carefully." },
      { type: "link", label: "Explore", url: "/explore", text: "Browse recipes" },
    ],
    ...overrides,
  }, admin);
  if (!publish) return created;
  return staticPageService.publishPage(created.id, admin, { expectedRevision: created.revision });
}

test.before(async () => {
  const app = express();
  app.use("/", pagesRouter);
  server = app.listen(0);
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test.beforeEach(() => reset());

test("published CMS static page renders at canonical route with SEO and blocks", async () => {
  await createPage({ slug: "about-cms-test", title: "About CMS Test" }, { publish: true });
  const res = await fetch(`${baseUrl}/about-cms-test`);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /About CMS Test/);
  assert.match(html, /Our story/);
  assert.match(html, /Food is context\./);
  assert.match(html, /A recipe is a record\./);
  assert.match(html, /History/);
  assert.match(html, /Read carefully\./);
  assert.match(html, /href="\/explore"/);
  assert.match(html, /meta name="description" content="About description"/);
  assert.match(html, /rel="canonical" href="https?:\/\/127\.0\.0\.1:\d+\/about-cms-test"/);
  assert.match(html, /og:title/);
  assert.doesNotMatch(html, /admin-1/);
});

test("draft CMS page is not exposed publicly when no legacy file exists", async () => {
  await createPage({ slug: "draft-only-page", title: "Draft Only" }, { publish: false });
  const res = await fetch(`${baseUrl}/draft-only-page`);
  const html = await res.text();
  assert.equal(res.status, 404);
  assert.doesNotMatch(html, /Draft Only/);
});

test("draft CMS page does not override existing legacy public file", async () => {
  // privacy exists as a legacy static file; draft CMS record must not leak.
  await createPage({ slug: "privacy", title: "Draft Privacy Leak", excerpt: "DRAFT LEAK" }, { publish: false });
  const res = await fetch(`${baseUrl}/privacy`);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.doesNotMatch(html, /DRAFT LEAK/);
  assert.match(html, /Privacy Policy/);
});

test("published CMS page takes precedence over legacy static file for same slug", async () => {
  await createPage({ slug: "about", title: "About CMS Published", excerpt: "CMS ABOUT" }, { publish: true });
  const res = await fetch(`${baseUrl}/about`);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /CMS ABOUT/);
});

test("invalid slug/path falls through safely (no CMS leak, 404)", async () => {
  const res = await fetch(`${baseUrl}/does-not-exist-at-all`);
  assert.equal(res.status, 404);
});

test("unsafe block content is rendered escaped by public renderer", async () => {
  // Bypass service normalization by writing directly to fallback store to simulate bad stored data.
  fallbackStore.writeCollection("static_pages", [{
    _id: "bad1",
    title: "Unsafe",
    slug: "unsafe-page",
    excerpt: "x",
    content_blocks: [
      { type: "paragraph", text: "<script>alert('xss')</script>" },
      { type: "link", label: "Bad", url: "javascript:alert(1)", text: "click" },
    ],
    status: "published",
    published_at: new Date().toISOString(),
    seo_title: "",
    seo_description: "",
    canonical_url: "",
    social_image_url: "",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }]);
  // force cacheless service read
  const res = await fetch(`${baseUrl}/unsafe-page`);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.doesNotMatch(html, /<script>alert\('xss'\)<\/script>/);
  assert.match(html, /&lt;script&gt;alert\(&#39;xss&#39;\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /href="javascript:/);
});
