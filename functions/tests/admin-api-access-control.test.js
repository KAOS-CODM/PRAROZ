const fs = require("fs");
const os = require("os");
const path = require("path");
const { once } = require("events");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-api-access-"));

process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_EDITORIAL_DATA_DIR = tempDir;
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const express = require("express");
const editorialAdminRouter = require("../routes/editorialAdmin");
const legacyAdminRouter = require("../routes/admin");
const commentsRouter = require("../routes/comments");
const contactRouter = require("../routes/contact");
const userService = require("../services/editorial/userService");

let server;
let baseUrl;
const tokens = {};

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
    if (text) { try { parsed = JSON.parse(text); } catch { parsed = text; } }
    return { status: response.status, body: parsed, text };
};

const login = async (email, password) => {
    const result = await request("/api/admin/login", { method: "POST", body: { email, password } });
    assert.equal(result.status, 200);
    return result.body.data.token;
};

test.before(async () => {
    await userService.createUser({ name: "Admin", email: "admin@example.com", role: "administrator", password: "AdminPass1234" });
    await userService.createUser({ name: "Editor", email: "editor@example.com", role: "editor", password: "EditorPass1234" });
    await userService.createUser({ name: "Author", email: "author@example.com", role: "author", password: "AuthorPass1234" });
    await userService.createUser({ name: "Contributor", email: "contributor@example.com", role: "contributor", password: "ContributorPass1234" });

    const app = express();
    app.use(express.json());
    app.use("/api/admin", editorialAdminRouter);
    app.use("/api", legacyAdminRouter);
    app.use("/api", commentsRouter);
    app.use("/api", contactRouter);

    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    tokens.admin = await login("admin@example.com", "AdminPass1234");
    tokens.editor = await login("editor@example.com", "EditorPass1234");
    tokens.author = await login("author@example.com", "AuthorPass1234");
    tokens.contributor = await login("contributor@example.com", "ContributorPass1234");
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
});

test("author/contributor cannot access recipe moderation endpoints", async () => {
    for (const token of [tokens.author, tokens.contributor]) {
        for (const route of ["/api/approved-recipes", "/api/unapproved-recipes"]) {
            const res = await request(route, { token });
            assert.equal(res.status, 403, route);
        }
        for (const route of ["/api/approve-recipe", "/api/disapprove-recipe"]) {
            const res = await request(route, { method: "POST", token, body: { id: "x" } });
            assert.equal(res.status, 403, route);
        }
    }
});

test("author/contributor cannot access comment moderation endpoints", async () => {
    for (const token of [tokens.author, tokens.contributor]) {
        for (const route of ["/api/comments-pending", "/api/comments-approved"]) {
            const res = await request(route, { token });
            assert.equal(res.status, 403, route);
        }
        for (const route of ["/api/approve-comment", "/api/disapprove-comment", "/api/delete-comment"]) {
            const res = await request(route, { method: "POST", token, body: { id: "x", recipeSlug: "r" } });
            assert.equal(res.status, 403, route);
        }
    }
});

test("author/contributor cannot access contacts inbox endpoints", async () => {
    for (const token of [tokens.author, tokens.contributor]) {
        const list = await request("/api/contacts", { token });
        assert.equal(list.status, 403);
        const del = await request("/api/contacts/abc", { method: "DELETE", token });
        assert.equal(del.status, 403);
    }
});

test("editor can access moderation endpoints (permission content:review)", async () => {
    const pending = await request("/api/comments-pending", { token: tokens.editor });
    assert.equal(pending.status, 200);
    const approved = await request("/api/approved-recipes", { token: tokens.editor });
    assert.equal(approved.status, 200);
    const contacts = await request("/api/contacts", { token: tokens.editor });
    assert.equal(contacts.status, 200);
});

test("admin can still access moderation endpoints", async () => {
    const pending = await request("/api/unapproved-recipes", { token: tokens.admin });
    assert.equal(pending.status, 200);
    const comments = await request("/api/comments-approved", { token: tokens.admin });
    assert.equal(comments.status, 200);
});

test("public comment and contact submission remain functional", async () => {
    const contact = await request("/api/contact", { method: "POST", body: { name: "A", email: "a@example.com", subject: "S", message: "M" } });
    assert.notEqual(contact.status, 401);
    assert.notEqual(contact.status, 403);
    // comment creation remains public endpoint (may fail validation without real recipe but not 401/403 auth)
    const comment = await request("/api/comments", { method: "POST", body: { slug: "nope", name: "N", comment: "C" } });
    assert.notEqual(comment.status, 401);
    assert.notEqual(comment.status, 403);
});

test("recipe deletion remains administrator-only", async () => {
    const res = await request("/api/delete-recipe", { method: "POST", token: tokens.editor, body: { id: "x", type: "approved" } });
    assert.equal(res.status, 403);
});
