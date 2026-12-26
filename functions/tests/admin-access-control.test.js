const fs = require("fs");
const os = require("os");
const path = require("path");
const { once } = require("events");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-access-"));

process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_EDITORIAL_DATA_DIR = tempDir;
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_PASSWORD = "test-legacy-password";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const express = require("express");
const pagesRouter = require("../routes/pages");
const editorialAdminRouter = require("../routes/editorialAdmin");
const legacyAdminRouter = require("../routes/admin");
const commentsRouter = require("../routes/comments");
const contactRouter = require("../routes/contact");
const userService = require("../services/editorial/userService");
const { signAdminToken } = require("../services/auth");

let server;
let baseUrl;
const tokens = {};
const users = {};

const request = async (route, { method = "GET", token, cookie, body, headers = {}, redirect = "manual" } = {}) => {
    const finalHeaders = { ...headers };
    if (body !== undefined) finalHeaders["Content-Type"] = "application/json";
    if (token) finalHeaders.Authorization = `Bearer ${token}`;
    if (cookie) finalHeaders.Cookie = cookie;

    const response = await fetch(`${baseUrl}${route}`, {
        method,
        headers: finalHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect,
    });

    const text = await response.text();
    let parsed = null;
    if (text) {
        try { parsed = JSON.parse(text); } catch { parsed = text; }
    }
    return { status: response.status, body: parsed, headers: response.headers, text, location: response.headers.get("location") };
};

const login = async (email, password) => {
    const result = await request("/api/admin/login", { method: "POST", body: { email, password } });
    assert.equal(result.status, 200);
    return result.body.data.token;
};

const cookieFor = (token) => `foodways_admin_token=${encodeURIComponent(token)}`;

test.before(async () => {
    users.admin = (await userService.createUser({ name: "Admin", email: "admin@example.com", role: "administrator", password: "AdminPass1234" })).user;
    users.editor = (await userService.createUser({ name: "Editor", email: "editor@example.com", role: "editor", password: "EditorPass1234" })).user;
    users.author = (await userService.createUser({ name: "Author", email: "author@example.com", role: "author", password: "AuthorPass1234" })).user;
    users.contributor = (await userService.createUser({ name: "Contributor", email: "contributor@example.com", role: "contributor", password: "ContributorPass1234" })).user;

    const app = express();
    app.use(express.json());
    app.use("/api/admin", editorialAdminRouter);
    app.use("/api", legacyAdminRouter);
    app.use("/api", commentsRouter);
    app.use("/api", contactRouter);
    app.use(pagesRouter);

    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    tokens.admin = await login("admin@example.com", "AdminPass1234");
    tokens.editor = await login("editor@example.com", "EditorPass1234");
    tokens.author = await login("author@example.com", "AuthorPass1234");
    tokens.contributor = await login("contributor@example.com", "ContributorPass1234");
    tokens.legacy = signAdminToken({ sub: "admin", role: "administrator" });
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
});

test("unauthenticated protected admin pages redirect to login", async () => {
    const routes = ["/admin", "/admin/users", "/admin/settings", "/admin/audit", "/admin/recipes", "/admin/moderation", "/admin/comments", "/admin/contacts", "/admin/media", "/admin/articles", "/admin/article-editor", "/admin/contributors", "/admin/topics", "/admin/tags", "/admin/collections", "/admin/topics/create"];
    for (const route of routes) {
        const res = await request(route);
        assert.equal(res.status, 302, route);
        assert.match(res.location || "", /^\/admin\/login/);
    }
});

test("login routes remain public (canonical serves form, alias redirects)", async () => {
    const canonical = await request("/admin/login");
    assert.equal(canonical.status, 200);
    assert.match(canonical.text, /Editorial Login/);

    const alias = await request("/adminLogin");
    assert.equal(alias.status, 302);
    assert.equal(alias.location, "/admin/login");
});

test("legacy admin cookie grants access to authorized page", async () => {
    const res = await request("/admin/users", { cookie: cookieFor(tokens.legacy) });
    assert.equal(res.status, 200);
    assert.match(res.text, /FOODWAYS \| Users/);
});

test("editor can access editorial pages but not admin-only pages", async () => {
    const allowed = ["/admin", "/admin/articles", "/admin/article-editor", "/admin/media", "/admin/contributors", "/admin/topics", "/admin/tags", "/admin/collections", "/admin/recipes", "/admin/moderation", "/admin/comments", "/admin/contacts", "/admin/audit"];
    for (const route of allowed) {
        const res = await request(route, { cookie: cookieFor(tokens.editor) });
        assert.equal(res.status, 200, route);
    }
    for (const route of ["/admin/users", "/admin/settings"]) {
        const res = await request(route, { cookie: cookieFor(tokens.editor) });
        assert.equal(res.status, 403, route);
        assert.match(res.text, /Access Restricted/);
        assert.doesNotMatch(res.text, /FOODWAYS \| Users|FOODWAYS \| Settings/);
    }
});

test("author is limited to dashboard/articles/media and blocked from management pages", async () => {
    for (const route of ["/admin", "/admin/articles", "/admin/article-editor", "/admin/media"]) {
        const res = await request(route, { cookie: cookieFor(tokens.author) });
        assert.equal(res.status, 200, route);
    }
    for (const route of ["/admin/recipes", "/admin/moderation", "/admin/comments", "/admin/contacts", "/admin/contributors", "/admin/topics", "/admin/tags", "/admin/collections", "/admin/users", "/admin/audit", "/admin/settings"]) {
        const res = await request(route, { cookie: cookieFor(tokens.author) });
        assert.equal(res.status, 403, route);
        assert.match(res.text, /Access Restricted/);
    }
});

test("contributor is limited to dashboard/articles/media and blocked from management pages", async () => {
    for (const route of ["/admin", "/admin/articles", "/admin/article-editor", "/admin/media"]) {
        const res = await request(route, { cookie: cookieFor(tokens.contributor) });
        assert.equal(res.status, 200, route);
    }
    for (const route of ["/admin/recipes", "/admin/moderation", "/admin/comments", "/admin/contacts", "/admin/users", "/admin/audit", "/admin/settings"]) {
        const res = await request(route, { cookie: cookieFor(tokens.contributor) });
        assert.equal(res.status, 403, route);
    }
});

test("nested create routes enforce same policy", async () => {
    const denied = await request("/admin/topics/create", { cookie: cookieFor(tokens.author) });
    assert.equal(denied.status, 403);
    const allowed = await request("/admin/topics/create", { cookie: cookieFor(tokens.editor) });
    assert.equal(allowed.status, 200);
});

test("unknown admin route is denied by default (no fallthrough)", async () => {
    const unauth = await request("/admin/does-not-exist");
    assert.equal(unauth.status, 302);
    assert.match(unauth.location || "", /^\/admin\/login/);

    const auth = await request("/admin/does-not-exist", { cookie: cookieFor(tokens.author) });
    assert.equal(auth.status, 403);
    assert.match(auth.text, /Access Restricted/);
});

test("invalid cookie is rejected and cleared on protected page", async () => {
    const res = await request("/admin/users", { cookie: cookieFor("not-a-real-token") });
    assert.equal(res.status, 302);
    assert.match(res.location || "", /^\/admin\/login/);
    const setCookie = res.headers.get("set-cookie") || "";
    assert.match(setCookie, /foodways_admin_token=/);
    assert.match(setCookie, /Max-Age=0/i);
});

test("expired cookie on protected page is cleared and redirected to login", async () => {
    const jwt = require("jsonwebtoken");
    const expired = jwt.sign({ sub: "admin", role: "administrator" }, process.env.ADMIN_JWT_SECRET, { expiresIn: -10, issuer: "foodways-admin" });
    const res = await request("/admin/settings", { cookie: cookieFor(expired) });
    assert.equal(res.status, 302);
    assert.match(res.location || "", /^\/admin\/login/);
    const setCookie = res.headers.get("set-cookie") || "";
    assert.match(setCookie, /Max-Age=0/i);
});

test("trailing-slash admin routes normalize then enforce auth", async () => {
    const noCookie = await request("/admin/users/");
    assert.equal(noCookie.status, 302);
    assert.equal(noCookie.location, "/admin/users");

    // after normalization, protected route still requires auth
    const normalized = await request("/admin/users");
    assert.equal(normalized.status, 302);
    assert.match(normalized.location || "", /^\/admin\/login/);
});

test("legacy alias /adminLogin redirects to canonical login", async () => {
    const res = await request("/adminLogin?next=%2Fadmin%2Fusers");
    assert.equal(res.status, 302);
    const u = new URL(res.location, "http://localhost");
    assert.equal(u.pathname, "/admin/login");
    assert.equal(u.searchParams.get("next"), "/admin/users");
});

test("logout endpoint clears auth cookie", async () => {
    const loginRes = await request("/api/admin/login", { method: "POST", body: { email: "editor@example.com", password: "EditorPass1234" } });
    assert.equal(loginRes.status, 200);
    const token = loginRes.body.data.token;
    const setCookie = loginRes.headers.get("set-cookie") || "";
    assert.match(setCookie, /foodways_admin_token=/);

    const logout = await request("/api/admin/logout", { method: "POST", token });
    assert.equal(logout.status, 204);
    const cleared = logout.headers.get("set-cookie") || "";
    assert.match(cleared, /foodways_admin_token=/);
    assert.match(cleared, /Max-Age=0/i);
});

test("legacy validate-admin sets cookie and preserves response contract", async () => {
    const res = await request("/api/validate-admin", { method: "POST", body: { password: "test-legacy-password" } });
    assert.equal(res.status, 200);
    assert.equal(res.body.valid, true);
    assert.ok(res.body.token);
    const setCookie = res.headers.get("set-cookie") || "";
    assert.match(setCookie, /foodways_admin_token=/);
});

test("unsafe next redirect is normalized and external targets rejected", async () => {
    const res = await request("/admin/users?next=https://evil.example", {});
    assert.equal(res.status, 302);
    const location = res.location || "";
    assert.match(location, /^\/admin\/login/);
    assert.doesNotMatch(location, /evil\.example/);
    const u = new URL(location, "http://localhost");
    const next = u.searchParams.get("next");
    assert.equal(next, "/admin/users"); // nested next stripped

    const protoRelative = await request("/admin/users?next=//evil.example", {});
    const loc2 = protoRelative.headers.get("location") || "";
    assert.match(loc2, /^\/admin\/login/);
    const next2 = new URL(loc2, "http://localhost").searchParams.get("next");
    assert.equal(next2, "/admin/users");
});

test("must_change_password user is redirected to login notice", async () => {
    const created = await userService.createUser({ name: "Temp", email: "temp@example.com", role: "author" });
    const tempPassword = created.temporary_password || created.temporaryPassword;
    assert.ok(tempPassword, "temporary password should be returned");
    const loginRes = await request("/api/admin/login", { method: "POST", body: { email: "temp@example.com", password: tempPassword } });
    assert.equal(loginRes.status, 200);
    const token = loginRes.body.data.token;
    const res = await request("/admin/articles", { cookie: cookieFor(token) });
    assert.equal(res.status, 302);
    assert.match(res.location || "", /notice=password-change-required/);
});

test("safe next preserves valid article-editor query params", async () => {
    const res = await request("/admin/article-editor?id=abc123", {});
    assert.equal(res.status, 302);
    const location = res.location || "";
    const next = new URL(location, "http://localhost").searchParams.get("next");
    assert.equal(next, "/admin/article-editor?id=abc123");
});

test("password change returns new token, sets cookie, and unlocks page access", async () => {
    const created = await userService.createUser({ name: "Temp2", email: "temp2@example.com", role: "author" });
    const tempPassword = created.temporary_password || created.temporaryPassword;
    const loginRes = await request("/api/admin/login", { method: "POST", body: { email: "temp2@example.com", password: tempPassword } });
    assert.equal(loginRes.status, 200);
    const token = loginRes.body.data.token;
    const blocked = await request("/admin/articles", { cookie: cookieFor(token) });
    assert.equal(blocked.status, 302);

    const change = await request("/api/admin/change-password", {
        method: "POST",
        token,
        body: { current_password: tempPassword, new_password: "NewPass12345!" },
    });
    assert.equal(change.status, 200);
    assert.ok(change.body?.data?.token);
    const setCookie = change.headers.get("set-cookie") || "";
    assert.match(setCookie, /foodways_admin_token=/);

    const newToken = change.body.data.token;
    const allowed = await request("/admin/articles", { cookie: cookieFor(newToken) });
    assert.equal(allowed.status, 200);

    // old token should no longer grant access (token version rotated)
    const oldCookieAccess = await request("/admin/articles", { cookie: cookieFor(token) });
    assert.equal(oldCookieAccess.status, 302);
});
