const fs = require("fs");
const os = require("os");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-static-pages-"));

process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_EDITORIAL_DATA_DIR = tempDir;
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_PASSWORD = "test-admin-password";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const fallbackStore = require("../services/editorial/fallbackStore");
const storage = require("../services/editorial/editorialStorage");
const { StaticPage } = require("../models");
const service = require("../services/editorial/staticPageService");

const admin = { id: "admin-1", name: "Admin", role: "administrator" };
const editor = { id: "editor-1", name: "Editor", role: "editor" };
const author = { id: "author-1", name: "Author", role: "author" };

function reset() {
  fallbackStore.writeCollection("static_pages", []);
  fallbackStore.writeCollection("static_page_revisions", []);
  fallbackStore.writeCollection("audit_logs", []);
}

test.beforeEach(() => reset());

test("model validation: strict slug and publication rules", async () => {
  const page = new StaticPage({
    title: "About FOODWAYS",
    slug: "about-foodways",
    content_blocks: [{ type: "paragraph", text: "Hello" }],
    status: "draft",
  });
  await page.validate();
  assert.equal(page.slug, "about-foodways");
  assert.equal(page.status, "draft");

  const badSlug = new StaticPage({ title: "Bad", slug: "About FOODWAYS!!", status: "draft" });
  await assert.rejects(() => badSlug.validate(), /Slug must use lowercase/);

  const bad = new StaticPage({ title: "Bad", slug: "ok", status: "published" });
  await assert.rejects(() => bad.validate(), /published_at/);
});

test("createDraft normalizes slug, stores draft, creates revision and audit", async () => {
  const created = await service.createDraft({
    title: "About FOODWAYS",
    slug: "About FOODWAYS",
    excerpt: "About page",
    content_blocks: [
      { type: "heading", level: 2, text: "Our story" },
      { type: "paragraph", text: "FOODWAYS is an independent food journal." },
    ],
  }, admin);

  assert.equal(created.slug, "about-foodways");
  assert.equal(created.status, "draft");
  assert.equal(created.revision, 1);
  assert.equal(created.content_blocks.length, 2);

  const stored = await storage.staticPages.findOne({ slug: "about-foodways" });
  assert.ok(stored);
  assert.equal(stored.status, "draft");

  const revisions = fallbackStore.readCollection("static_page_revisions");
  assert.equal(revisions.length, 1);
  assert.equal(revisions[0].note, "Static page created");

  const audits = fallbackStore.readCollection("audit_logs");
  assert.equal(audits.some((a) => a.action === "static_page.created"), true);
});

test("slug uniqueness is enforced", async () => {
  await service.createDraft({ title: "About", slug: "about", content_blocks: [] }, admin);
  await assert.rejects(
    () => service.createDraft({ title: "About again", slug: "about", content_blocks: [] }, admin),
    (err) => err.code === "DUPLICATE_SLUG" || err.code === "DUPLICATE_VALUE"
  );
});

test("updateDraft increments revision and preserves previous content via revisions", async () => {
  const created = await service.createDraft({
    title: "About",
    slug: "about",
    content_blocks: [{ type: "paragraph", text: "v1" }],
  }, admin);

  const updated = await service.updateDraft(created.id, {
    content_blocks: [{ type: "paragraph", text: "v2" }],
    excerpt: "Updated excerpt",
  }, admin, { expectedRevision: created.revision });

  assert.equal(updated.revision, 2);
  assert.equal(updated.excerpt, "Updated excerpt");
  assert.equal(updated.content_blocks[0].text, "v2");

  const revisions = fallbackStore.readCollection("static_page_revisions");
  assert.equal(revisions.length, 2);
  const v1 = revisions.find((r) => r.revision === 1);
  const v2 = revisions.find((r) => r.revision === 2);
  assert.equal(v1.snapshot.content_blocks[0].text, "v1");
  assert.equal(v2.snapshot.content_blocks[0].text, "v2");
});

test("publish and unpublish workflow", async () => {
  const created = await service.createDraft({
    title: "Terms",
    slug: "terms",
    content_blocks: [{ type: "paragraph", text: "Terms body" }],
  }, admin);

  const published = await service.publishPage(created.id, admin, { expectedRevision: 1 });
  assert.equal(published.status, "published");
  assert.ok(published.published_at);
  assert.equal(published.revision, 2);

  const unpublished = await service.unpublishPage(created.id, admin, { expectedRevision: 2 });
  assert.equal(unpublished.status, "draft");
  assert.equal(unpublished.revision, 3);
});

test("public retrieval returns only published pages and excludes drafts", async () => {
  const draft = await service.createDraft({ title: "Draft", slug: "draft-page", content_blocks: [] }, admin);
  const toPublish = await service.createDraft({ title: "About", slug: "about", content_blocks: [] }, admin);
  await service.publishPage(toPublish.id, admin, { expectedRevision: 1 });

  const publicBySlug = await service.getPageBySlug("about", { publishedOnly: true });
  assert.equal(publicBySlug.slug, "about");
  assert.equal(publicBySlug.status, "published");

  const draftPublic = await service.getPageBySlug("draft-page", { publishedOnly: true });
  assert.equal(draftPublic, null);

  const list = await service.listPublishedPages({ page: 1, limit: 10 });
  assert.equal(list.total, 1);
  assert.equal(list.items[0].slug, "about");
  assert.equal(Object.prototype.hasOwnProperty.call(list.items[0], "created_by"), false);
});

test("listPages supports pagination and status filtering", async () => {
  for (const name of ["a", "b", "c"]) {
    const p = await service.createDraft({ title: name, slug: name, content_blocks: [] }, admin);
    if (name !== "b") await service.publishPage(p.id, admin, { expectedRevision: 1 });
  }

  const published = await service.listPages({ page: 1, limit: 10, status: "published" }, admin);
  assert.equal(published.total, 2);

  const page1 = await service.listPages({ page: 1, limit: 2 }, admin);
  assert.equal(page1.items.length, 2);
  assert.equal(page1.total, 3);
});

test("content block validation accepts supported blocks and rejects invalid ones", async () => {
  const created = await service.createDraft({
    title: "Blocks",
    slug: "blocks",
    content_blocks: [
      { type: "paragraph", text: "Paragraph" },
      { type: "heading", level: 3, text: "Heading" },
      { type: "quote", text: "Quote", attribution: "Someone" },
      { type: "list", items: ["One", "Two"] },
      { type: "callout", variant: "note", text: "Callout" },
      { type: "link", label: "Read more", url: "/about", text: "About us" },
    ],
  }, admin);
  assert.equal(created.content_blocks.length, 6);

  await assert.rejects(() => service.createDraft({
    title: "Bad",
    slug: "bad-block",
    content_blocks: [{ type: "embed", url: "https://evil.example" }],
  }, admin), /Unsupported block type/);

  await assert.rejects(() => service.createDraft({
    title: "Bad list",
    slug: "bad-list",
    content_blocks: [{ type: "list", items: [] }],
  }, admin), /List blocks require/);
});

test("unsafe content is rejected", async () => {
  await assert.rejects(() => service.createDraft({
    title: "XSS",
    slug: "xss",
    content_blocks: [{ type: "paragraph", text: "Hello <script>alert(1)</script>" }],
  }, admin), /Script content is not allowed/);

  await assert.rejects(() => service.createDraft({
    title: "JS URL",
    slug: "js-url",
    content_blocks: [{ type: "link", label: "Bad", url: "javascript:alert(1)" }],
  }, admin), /URL must be a valid/);
});

test("permission enforcement blocks unauthorized actors", async () => {
  await assert.rejects(() => service.createDraft({ title: "Nope", slug: "nope", content_blocks: [] }, author), (err) => err.status === 403);
  const created = await service.createDraft({ title: "Ok", slug: "ok", content_blocks: [] }, admin);
  await assert.rejects(() => service.publishPage(created.id, author, { expectedRevision: 1 }), (err) => err.status === 403);
});

test("fallback storage behavior works through storage abstraction", async () => {
  const created = await service.createDraft({ title: "Fallback", slug: "fallback", content_blocks: [] }, admin);
  const found = await storage.staticPages.findById(created.id);
  assert.ok(found);
  assert.equal(found.slug, "fallback");
});

test("updateDraft rejects status changes (must use publish/unpublish)", async () => {
  const created = await service.createDraft({ title: "Status", slug: "status", content_blocks: [] }, admin);
  await assert.rejects(() => service.updateDraft(created.id, { status: "published" }, admin), /publish\/unpublish/);
});
