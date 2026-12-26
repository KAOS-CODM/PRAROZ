const fs = require("fs");
const os = require("os");
const path = require("path");
const { once } = require("events");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-admin-"));

// Test-only environment values. The project's .env is never read here.
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_EDITORIAL_DATA_DIR = tempDir;
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_PASSWORD = "test-legacy-password";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const express = require("express");
const jwt = require("jsonwebtoken");

const adminRouter = require("../routes/editorialAdmin");
const editorialRouter = require("../routes/editorial");
const legacyAdminRouter = require("../routes/admin");
const recipesRouter = require("../routes/recipes");
const userService = require("../services/editorial/userService");
const storage = require("../services/editorial/editorialStorage");
const { signAdminToken, resolveAdminToken } = require("../services/auth");
const { publishDueArticles } = require("../services/editorial/scheduler");
const { isPubliclyVisible } = require("../services/editorial/publishing");

let server;
let baseUrl;
const state = {
    users: {},
    tokens: {},
};

const request = async (route, { method = "GET", token, body } = {}) => {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${baseUrl}${route}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
    });

    const text = await response.text();
    let parsed = null;
    if (text) {
        try { parsed = JSON.parse(text); } catch { parsed = text; }
    }

    return { status: response.status, body: parsed };
};

const login = async (email, password) => {
    const result = await request("/api/admin/login", {
        method: "POST",
        body: { email, password },
    });
    assert.equal(result.status, 200, `login failed for ${email}`);
    return result.body.data.token;
};

test.before(async () => {
    const admin = await userService.createUser({ name: "Admin User", email: "admin@example.com", role: "administrator", password: "AdminPass1234" });
    const editor = await userService.createUser({ name: "Editor User", email: "editor@example.com", role: "editor", password: "EditorPass1234" });
    const author = await userService.createUser({ name: "Author User", email: "author@example.com", role: "author", password: "AuthorPass1234" });
    const author2 = await userService.createUser({ name: "Second Author", email: "author2@example.com", role: "author", password: "AuthorPass1234" });
    const contributor = await userService.createUser({ name: "Contributor User", email: "contributor@example.com", role: "contributor", password: "ContribPass1234" });

    state.users = {
        admin: admin.user,
        editor: editor.user,
        author: author.user,
        author2: author2.user,
        contributor: contributor.user,
    };

    const app = express();
    app.use(express.json());
    app.use("/api/admin", adminRouter);
    app.use("/api", editorialRouter);
    app.use("/api", legacyAdminRouter);
    app.use("/api", recipesRouter);

    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    state.tokens.admin = await login("admin@example.com", "AdminPass1234");
    state.tokens.editor = await login("editor@example.com", "EditorPass1234");
    state.tokens.author = await login("author@example.com", "AuthorPass1234");
    state.tokens.author2 = await login("author2@example.com", "AuthorPass1234");
    state.tokens.contributor = await login("contributor@example.com", "ContribPass1234");
    state.tokens.legacy = signAdminToken({ sub: "admin", role: "administrator" });
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
});

test("Legacy admin login and new user login both remain compatible", async () => {
    const legacy = await request("/api/validate-admin", {
        method: "POST",
        body: { password: process.env.ADMIN_PASSWORD },
    });

    assert.equal(legacy.status, 200);
    assert.equal(legacy.body.valid, true);
    assert.ok(legacy.body.token);

    const legacyState = await resolveAdminToken(legacy.body.token);
    assert.equal(legacyState.role, "administrator");
    assert.equal(legacyState.legacy, true);

    const me = await request("/api/admin/me", { token: state.tokens.admin });
    assert.equal(me.status, 200);
    assert.equal(me.body.data.role, "administrator");
    assert.equal(me.body.data.password_hash, undefined);
});

test("Editorial resources are created through protected routes", async () => {
    const media = await request("/api/admin/media", {
        method: "POST",
        token: state.tokens.editor,
        body: {
            cloudinary_public_id: "foodways/tests/hero",
            secure_url: "https://res.cloudinary.com/example/image/upload/hero.jpg",
            alt: "A bowl of rice",
            credit: "FOODWAYS",
            width: 1600,
            height: 1067,
        },
    });
    assert.equal(media.status, 201);
    state.mediaId = media.body.data.id;

    const contributor = await request("/api/admin/contributors", {
        method: "POST",
        token: state.tokens.editor,
        body: {
            name: "Test Contributor",
            slug: "test-contributor",
            bio: "A contributor for tests.",
            portrait_media_id: state.mediaId,
            expertise: ["Food history"],
            social_links: [
                { platform: "instagram", url: "https://instagram.com/example", verified: true },
                { platform: "x", url: "https://x.com/example", verified: false },
            ],
        },
    });
    assert.equal(contributor.status, 201);
    state.contributorId = contributor.body.data.id;

    const topic = await request("/api/admin/topics", {
        method: "POST",
        token: state.tokens.editor,
        body: { name: "Nigeria", slug: "nigeria", description: "Nigerian foodways." },
    });
    assert.equal(topic.status, 201);
    state.topicId = topic.body.data.id;

    const tag = await request("/api/admin/tags", {
        method: "POST",
        token: state.tokens.editor,
        body: { name: "Rice", slug: "rice" },
    });
    assert.equal(tag.status, 201);
    state.tagId = tag.body.data.id;

    const collection = await request("/api/admin/collections", {
        method: "POST",
        token: state.tokens.editor,
        body: { name: "Test Series", slug: "test-series" },
    });
    assert.equal(collection.status, 201);
    assert.equal(collection.body.data.status, "draft");
    state.collectionId = collection.body.data.id;
});

test("Roles, ownership and privilege escalation are enforced server-side", async () => {
    const usersAsAuthor = await request("/api/admin/users", { token: state.tokens.author });
    assert.equal(usersAsAuthor.status, 403);

    const roleChangeAsAuthor = await request(`/api/admin/users/${state.users.admin.id}/role`, {
        method: "PATCH",
        token: state.tokens.author,
        body: { role: "administrator" },
    });
    assert.equal(roleChangeAsAuthor.status, 403);

    const article = await request("/api/admin/articles", {
        method: "POST",
        token: state.tokens.author,
        body: {
            title: "First Article",
            slug: "first-article",
            dek: "A first test article.",
            excerpt: "A first test excerpt.",
            format: "feature",
            body_blocks: [{ type: "paragraph", text: "A paragraph." }],
            author_ids: [state.contributorId],
            topic_ids: [state.topicId],
            tag_ids: [state.tagId],
            hero_media_id: state.mediaId,
        },
    });

    assert.equal(article.status, 201);
    assert.equal(article.body.data.status, "draft");
    assert.equal(article.body.data.revision, 1);
    assert.equal(article.body.data.created_by, state.users.author.id);
    state.articleId = article.body.data.id;

    const editByContributor = await request(`/api/admin/articles/${state.articleId}`, {
        method: "PATCH",
        token: state.tokens.contributor,
        body: { title: "Contributor edit", expected_revision: 1 },
    });
    assert.equal(editByContributor.status, 403);

    const editByOtherAuthor = await request(`/api/admin/articles/${state.articleId}`, {
        method: "PATCH",
        token: state.tokens.author2,
        body: { title: "Other author edit", expected_revision: 1 },
    });
    assert.equal(editByOtherAuthor.status, 403);
});

test("Draft updates use optimistic concurrency and revisions can be restored", async () => {
    const updated = await request(`/api/admin/articles/${state.articleId}`, {
        method: "PATCH",
        token: state.tokens.author,
        body: { title: "First Article Revised", expected_revision: 1, note: "Title pass" },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.revision, 2);

    const stale = await request(`/api/admin/articles/${state.articleId}`, {
        method: "PATCH",
        token: state.tokens.author,
        body: { title: "Stale edit", expected_revision: 1 },
    });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error.code, "REVISION_CONFLICT");

    const revisions = await request(`/api/admin/articles/${state.articleId}/revisions`, {
        token: state.tokens.author,
    });
    assert.equal(revisions.status, 200);
    assert.equal(revisions.body.pagination.total, 2);

    const oldest = revisions.body.data.find((revision) => revision.revision === 1);
    const revisionDetail = await request(`/api/admin/articles/${state.articleId}/revisions/${oldest.id}`, {
        token: state.tokens.author,
    });
    assert.equal(revisionDetail.status, 200);
    assert.equal(revisionDetail.body.data.snapshot.title, "First Article");

    const restored = await request(`/api/admin/articles/${state.articleId}/revisions/${oldest.id}/restore`, {
        method: "POST",
        token: state.tokens.author,
        body: { expected_revision: 2 },
    });
    assert.equal(restored.status, 200);
    assert.equal(restored.body.data.article.revision, 3);
    assert.equal(restored.body.data.article.title, "First Article");
});

test("Review, approval and publication transitions enforce roles", async () => {
    const submitted = await request(`/api/admin/articles/${state.articleId}/submit-review`, {
        method: "POST",
        token: state.tokens.author,
        body: { expected_revision: 3 },
    });
    assert.equal(submitted.status, 200);
    assert.equal(submitted.body.data.status, "in_review");

    const publicBefore = await request("/api/articles/first-article");
    assert.equal(publicBefore.status, 404);

    const authorPublish = await request(`/api/admin/articles/${state.articleId}/publish`, {
        method: "POST",
        token: state.tokens.author,
        body: { expected_revision: 4 },
    });
    assert.equal(authorPublish.status, 403);

    const approved = await request(`/api/admin/articles/${state.articleId}/review`, {
        method: "POST",
        token: state.tokens.editor,
        body: { decision: "approve", notes: "Ready.", expected_revision: 4 },
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.data.status, "published");
    assert.ok(approved.body.data.published_at);

    const publicAfter = await request("/api/articles/first-article");
    assert.equal(publicAfter.status, 200);
    assert.equal(publicAfter.body.data.slug, "first-article");

    const unpublished = await request(`/api/admin/articles/${state.articleId}/unpublish`, {
        method: "POST",
        token: state.tokens.editor,
        body: { expected_revision: 5 },
    });
    assert.equal(unpublished.status, 200);
    assert.equal(unpublished.body.data.status, "draft");

    const publicAfterUnpublish = await request("/api/articles/first-article");
    assert.equal(publicAfterUnpublish.status, 404);
});

test("Rejected review returns an article to draft with private notes", async () => {
    const created = await request("/api/admin/articles", {
        method: "POST",
        token: state.tokens.author,
        body: { title: "Rejected Article", slug: "rejected-article", format: "essay" },
    });
    assert.equal(created.status, 201);

    await request(`/api/admin/articles/${created.body.data.id}/submit-review`, {
        method: "POST",
        token: state.tokens.author,
        body: { expected_revision: 1 },
    });

    const rejected = await request(`/api/admin/articles/${created.body.data.id}/review`, {
        method: "POST",
        token: state.tokens.editor,
        body: { decision: "reject", notes: "Needs more work.", expected_revision: 2 },
    });

    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.data.status, "draft");
    assert.equal(rejected.body.data.review_notes, "Needs more work.");
});

test("Scheduled publication is idempotent and recoverable after failure", async () => {
    const created = await request("/api/admin/articles", {
        method: "POST",
        token: state.tokens.editor,
        body: { title: "Scheduled Article", slug: "scheduled-article", format: "feature" },
    });
    assert.equal(created.status, 201);
    const id = created.body.data.id;

    const scheduledAt = new Date(Date.now() + 3600000).toISOString();
    const scheduled = await request(`/api/admin/articles/${id}/schedule`, {
        method: "POST",
        token: state.tokens.editor,
        body: { scheduled_at: scheduledAt, expected_revision: 1 },
    });
    assert.equal(scheduled.status, 200);
    assert.equal(scheduled.body.data.status, "scheduled");

    const before = await publishDueArticles({ now: new Date() });
    assert.equal(before.published.length, 0);

    const dueNow = new Date(Date.now() + 7200000);
    const firstRun = await publishDueArticles({ now: dueNow });
    assert.equal(firstRun.published.length, 1);

    const secondRun = await publishDueArticles({ now: dueNow });
    assert.equal(secondRun.published.length, 0);

    const stored = await storage.articles.findById(id);
    assert.equal(stored.status, "published");
    assert.equal(isPubliclyVisible(stored, dueNow), true);
    assert.equal(isPubliclyVisible(stored, new Date()), false);

    const retryArticle = await request("/api/admin/articles", {
        method: "POST",
        token: state.tokens.editor,
        body: { title: "Retry Article", slug: "retry-article", format: "feature" },
    });
    const retryId = retryArticle.body.data.id;
    const retryAt = new Date(Date.now() + 3600000).toISOString();

    await request(`/api/admin/articles/${retryId}/schedule`, {
        method: "POST",
        token: state.tokens.editor,
        body: { scheduled_at: retryAt, expected_revision: 1 },
    });

    const originalUpdateOne = storage.articles.updateOne;
    let failedOnce = false;

    storage.articles.updateOne = async (...args) => {
        if (!failedOnce) {
            failedOnce = true;
            throw new Error("Simulated scheduled publication failure");
        }
        return originalUpdateOne.apply(storage.articles, args);
    };

    let failedRun;
    try {
        failedRun = await publishDueArticles({ now: dueNow });
    } finally {
        storage.articles.updateOne = originalUpdateOne;
    }

    assert.equal(failedRun.failed.length, 1);

    const failedStored = await storage.articles.findById(retryId);
    assert.equal(failedStored.status, "scheduled");
    assert.match(failedStored.scheduled_publish_error, /Simulated/);

    const retryRun = await publishDueArticles({ now: dueNow });
    assert.equal(retryRun.published.length, 1);
});

test("Collection membership is synchronised in both directions", async () => {
    const second = await request("/api/admin/articles", {
        method: "POST",
        token: state.tokens.author,
        body: { title: "Second Article", slug: "second-article", format: "essay" },
    });
    const secondId = second.body.data.id;

    const setMembers = await request(`/api/admin/collections/${state.collectionId}/articles`, {
        method: "PUT",
        token: state.tokens.editor,
        body: { article_ids: [state.articleId, secondId] },
    });
    assert.equal(setMembers.status, 200);
    assert.deepEqual(setMembers.body.data.article_ids, [state.articleId, secondId]);

    const firstArticle = await request(`/api/admin/articles/${state.articleId}`, { token: state.tokens.editor });
    const secondArticle = await request(`/api/admin/articles/${secondId}`, { token: state.tokens.editor });
    assert.ok(firstArticle.body.data.collection_ids.includes(state.collectionId));
    assert.ok(secondArticle.body.data.collection_ids.includes(state.collectionId));

    await request(`/api/admin/collections/${state.collectionId}/articles`, {
        method: "PUT",
        token: state.tokens.editor,
        body: { article_ids: [secondId] },
    });

    const firstAfter = await request(`/api/admin/articles/${state.articleId}`, { token: state.tokens.editor });
    const secondAfter = await request(`/api/admin/articles/${secondId}`, { token: state.tokens.editor });
    assert.equal(firstAfter.body.data.collection_ids.includes(state.collectionId), false);
    assert.ok(secondAfter.body.data.collection_ids.includes(state.collectionId));
});

test("Media references are validated", async () => {
    const invalid = await request("/api/admin/articles", {
        method: "POST",
        token: state.tokens.editor,
        body: {
            title: "Bad Media",
            slug: "bad-media",
            format: "feature",
            hero_media_id: "000000000000000000000000",
        },
    });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, "INVALID_REFERENCE");
});

test("User provisioning, role protection and token invalidation work", async () => {
    const created = await request("/api/admin/users", {
        method: "POST",
        token: state.tokens.admin,
        body: { name: "New User", email: "new@example.com", role: "author" },
    });

    assert.equal(created.status, 201);
    assert.ok(created.body.data.temporary_password);
    assert.equal(created.body.data.user.must_change_password, true);
    assert.equal(created.body.data.user.password_hash, undefined);

    const tempLogin = await request("/api/admin/login", {
        method: "POST",
        body: { email: "new@example.com", password: created.body.data.temporary_password },
    });
    assert.equal(tempLogin.status, 200);
    const tempToken = tempLogin.body.data.token;

    const blocked = await request("/api/admin/articles", { token: tempToken });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.error.code, "PASSWORD_CHANGE_REQUIRED");

    const changed = await request("/api/admin/change-password", {
        method: "POST",
        token: tempToken,
        body: { new_password: "ChangedPass1234" },
    });
    assert.equal(changed.status, 200);
    const changedToken = changed.body.data.token;

    const allowed = await request("/api/admin/articles", { token: changedToken });
    assert.equal(allowed.status, 200);

    const demoteLastAdmin = await request(`/api/admin/users/${state.users.admin.id}/role`, {
        method: "PATCH",
        token: state.tokens.legacy,
        body: { role: "editor" },
    });
    assert.equal(demoteLastAdmin.status, 409);
    assert.equal(demoteLastAdmin.body.error.code, "LAST_ADMINISTRATOR");

    const createdUserId = created.body.data.user.id;
    const disabled = await request(`/api/admin/users/${createdUserId}/status`, {
        method: "PATCH",
        token: state.tokens.admin,
        body: { status: "disabled" },
    });
    assert.equal(disabled.status, 200);

    const afterDisable = await request("/api/admin/me", { token: changedToken });
    assert.equal(afterDisable.status, 401);
});

test("Existing recipe API remains compatible", async () => {
    const recipes = await request("/api/recipes");
    assert.equal(recipes.status, 200);
    assert.ok(Array.isArray(recipes.body.recipes));
    assert.ok(recipes.body.pagination);
});
