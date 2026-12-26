const fs = require("fs");
const os = require("os");
const path = require("path");
const { once } = require("events");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-login-session-"));

process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_EDITORIAL_DATA_DIR = tempDir;
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_PASSWORD = "test-legacy-password";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const express = require("express");
const jwt = require("jsonwebtoken");
const pagesRouter = require("../routes/pages");
const editorialAdminRouter = require("../routes/editorialAdmin");
const legacyAdminRouter = require("../routes/admin");
const userService = require("../services/editorial/userService");
const storage = require("../services/editorial/editorialStorage");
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
    if (text) { try { parsed = JSON.parse(text); } catch { parsed = text; } }
    return { status: response.status, body: parsed, headers: response.headers, text, location: response.headers.get("location") };
};

const cookieFor = (token) => `foodways_admin_token=${encodeURIComponent(token)}`;
const setCookieFrom = (res) => res.headers.get("set-cookie") || "";

const login = async (email, password) => {
    const result = await request("/api/admin/login", { method: "POST", body: { email, password } });
    assert.equal(result.status, 200);
    return { token: result.body.data.token, user: result.body.data.user, setCookie: setCookieFrom(result) };
};

test.before(async () => {
    users.admin = (await userService.createUser({ name: "Admin", email: "admin@example.com", role: "administrator", password: "AdminPass1234" })).user;
    users.editor = (await userService.createUser({ name: "Editor", email: "editor@example.com", role: "editor", password: "EditorPass1234" })).user;
    users.author = (await userService.createUser({ name: "Author", email: "author@example.com", role: "author", password: "AuthorPass1234" })).user;
    users.contributor = (await userService.createUser({ name: "Contributor", email: "contributor@example.com", role: "contributor", password: "ContributorPass1234" })).user;

    const app = express();
    app.use(express.json());
    app.use("/api/admin", editorialAdminRouter);
    app.use("/api", legacyAdminRouter);
    app.use(pagesRouter);

    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    tokens.admin = (await login("admin@example.com", "AdminPass1234")).token;
    tokens.editor = (await login("editor@example.com", "EditorPass1234")).token;
    tokens.author = (await login("author@example.com", "AuthorPass1234")).token;
    tokens.contributor = (await login("contributor@example.com", "ContributorPass1234")).token;
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
});

test("no cookie shows normal login form on canonical login route", async () => {
    const res = await request("/admin/login");
    assert.equal(res.status, 200);
    assert.match(res.text, /Editorial Login/);
    assert.match(res.text, /id="login-form"/);
});

test("GET /adminLogin without cookie redirects to canonical /admin/login", async () => {
    const res = await request("/adminLogin");
    assert.equal(res.status, 302);
    assert.equal(res.location, "/admin/login");
});

test("GET /adminLogin preserves valid safe next and notice", async () => {
    const res = await request("/adminLogin?next=%2Fadmin%2Farticle-editor%3Fid%3Dabc123&notice=password-change-required");
    assert.equal(res.status, 302);
    const location = res.location || "";
    assert.match(location, /^\/admin\/login\?/);
    const u = new URL(location, "http://localhost");
    assert.equal(u.searchParams.get("next"), "/admin/article-editor?id=abc123");
    assert.equal(u.searchParams.get("notice"), "password-change-required");
});

test("GET /adminLogin strips unsafe next values", async () => {
    const res = await request("/adminLogin?next=https://evil.example");
    assert.equal(res.status, 302);
    const location = res.location || "";
    assert.match(location, /^\/admin\/login/);
    assert.doesNotMatch(location, /evil\.example/);
    const u = new URL(location, "http://localhost");
    assert.equal(u.searchParams.get("next"), null);
});

test("valid administrator session redirects from canonical login page to dashboard", async () => {
    const res = await request("/admin/login", { cookie: cookieFor(tokens.admin) });
    assert.equal(res.status, 302);
    assert.equal(res.location, "/admin/dashboard");
});

test("valid editor session redirects to dashboard", async () => {
    const res = await request("/admin/login", { cookie: cookieFor(tokens.editor) });
    assert.equal(res.status, 302);
    assert.equal(res.location, "/admin/dashboard");
});

test("valid author session redirects to own-content workspace", async () => {
    const res = await request("/admin/login", { cookie: cookieFor(tokens.author) });
    assert.equal(res.status, 302);
    assert.equal(res.location, "/admin/articles");
});

test("valid contributor session redirects to own-content workspace", async () => {
    const res = await request("/admin/login", { cookie: cookieFor(tokens.contributor) });
    assert.equal(res.status, 302);
    assert.equal(res.location, "/admin/articles");
});

test("valid session uses permitted next destination", async () => {
    const res = await request("/admin/login?next=%2Fadmin%2Farticle-editor%3Fid%3Dabc123", { cookie: cookieFor(tokens.author) });
    assert.equal(res.status, 302);
    assert.equal(res.location, "/admin/article-editor?id=abc123");
});

test("valid session rejects unauthorized next destination and falls back to role default", async () => {
    const res = await request("/admin/login?next=%2Fadmin%2Fusers", { cookie: cookieFor(tokens.author) });
    assert.equal(res.status, 302);
    assert.equal(res.location, "/admin/articles");
});

test("valid session rejects external next destination", async () => {
    const res = await request("/admin/login?next=https://evil.example", { cookie: cookieFor(tokens.admin) });
    assert.equal(res.status, 302);
    assert.equal(res.location, "/admin/dashboard");
});

test("expired cookie is cleared and login form rendered", async () => {
    const expired = jwt.sign({ sub: users.admin.id, role: "administrator", token_version: 0 }, process.env.ADMIN_JWT_SECRET, { expiresIn: -10, issuer: "foodways-admin" });
    const res = await request("/admin/login", { cookie: cookieFor(expired) });
    assert.equal(res.status, 200);
    assert.match(res.text, /Editorial Login/);
    assert.match(setCookieFrom(res), /foodways_admin_token=/);
    assert.match(setCookieFrom(res), /Max-Age=0/i);
});

test("malformed cookie is cleared and login form rendered", async () => {
    const res = await request("/admin/login", { cookie: cookieFor("not-a-jwt") });
    assert.equal(res.status, 200);
    assert.match(res.text, /Editorial Login/);
    assert.match(setCookieFrom(res), /Max-Age=0/i);
});

test("invalid signature cookie is rejected and cleared", async () => {
    const bad = jwt.sign({ sub: users.admin.id, role: "administrator", token_version: 0 }, "wrong-secret", { expiresIn: "1d", issuer: "foodways-admin" });
    const res = await request("/admin/login", { cookie: cookieFor(bad) });
    assert.equal(res.status, 200);
    assert.match(res.text, /Editorial Login/);
    assert.match(setCookieFrom(res), /Max-Age=0/i);
});

test("inactive account session is rejected and cookie cleared", async () => {
    const inactive = (await userService.createUser({ name: "Inactive", email: "inactive@example.com", role: "editor", password: "InactivePass1234" })).user;
    const token = (await login("inactive@example.com", "InactivePass1234")).token;
    await storage.users.updateById(inactive.id, { $set: { status: "disabled" } });
    const res = await request("/admin/login", { cookie: cookieFor(token) });
    assert.equal(res.status, 200);
    assert.match(res.text, /Editorial Login/);
    assert.match(setCookieFrom(res), /Max-Age=0/i);
});

test("revoked token version is rejected and cookie cleared", async () => {
    const revoked = (await userService.createUser({ name: "Revoked", email: "revoked@example.com", role: "editor", password: "RevokedPass1234" })).user;
    const token = (await login("revoked@example.com", "RevokedPass1234")).token;
    await storage.users.updateById(revoked.id, { $set: { token_version: 99 } });
    const res = await request("/admin/login", { cookie: cookieFor(token) });
    assert.equal(res.status, 200);
    assert.match(res.text, /Editorial Login/);
    assert.match(setCookieFrom(res), /Max-Age=0/i);
});

test("valid legacy administrator cookie redirects to dashboard", async () => {
    const legacy = signAdminToken({ sub: "admin", role: "administrator" });
    const res = await request("/admin/login", { cookie: cookieFor(legacy) });
    assert.equal(res.status, 302);
    assert.equal(res.location, "/admin/dashboard");
});

test("must_change_password session redirects to password-change flow", async () => {
    const created = await userService.createUser({ name: "Temp", email: "temp-login@example.com", role: "author" });
    const tempPassword = created.temporary_password || created.temporaryPassword;
    const token = (await login("temp-login@example.com", tempPassword)).token;
    const res = await request("/admin/login?next=%2Fadmin%2Farticles", { cookie: cookieFor(token) });
    assert.equal(res.status, 302);
    const location = res.location || "";
    assert.match(location, /^\/admin\/login\?notice=password-change-required/);
    assert.match(location, /next=%2Fadmin%2Farticles/);
});

test("must_change_password session already on notice serves login page (no redirect loop)", async () => {
    const created = await userService.createUser({ name: "Temp2", email: "temp-login2@example.com", role: "author" });
    const tempPassword = created.temporary_password || created.temporaryPassword;
    const token = (await login("temp-login2@example.com", tempPassword)).token;
    const res = await request("/admin/login?notice=password-change-required&next=%2Fadmin%2Farticles", { cookie: cookieFor(token) });
    assert.equal(res.status, 200);
    assert.match(res.text, /Editorial Login/);
});

test("adminLogin alias redirects then canonical login redirects valid session to role destination", async () => {
    // Simulates browser following redirect: /adminLogin -> /admin/login (cookie sent on /admin/login)
    const alias = await request("/adminLogin?next=%2Fadmin%2Farticles");
    assert.equal(alias.status, 302);
    assert.match(alias.location || "", /^\/admin\/login\?/);
    const canonical = await request(alias.location, { cookie: cookieFor(tokens.author) });
    assert.equal(canonical.status, 302);
    assert.equal(canonical.location, "/admin/articles");
});

test("invalid session cookie is cleared on canonical login after alias redirect", async () => {
    const alias = await request("/adminLogin");
    assert.equal(alias.status, 302);
    const canonical = await request(alias.location, { cookie: cookieFor("not-a-jwt") });
    assert.equal(canonical.status, 200);
    assert.match(canonical.text, /Editorial Login/);
    assert.match(setCookieFrom(canonical), /Max-Age=0/i);
});

test("legacy POST login endpoints remain intact", async () => {
    const editorial = await request("/api/admin/login", { method: "POST", body: { email: "admin@example.com", password: "AdminPass1234" } });
    assert.equal(editorial.status, 200);
    assert.ok(editorial.body?.data?.token);

    const legacy = await request("/api/validate-admin", { method: "POST", body: { password: "test-legacy-password" } });
    assert.equal(legacy.status, 200);
    assert.equal(legacy.body?.valid, true);
    assert.ok(legacy.body?.token);
});

test("logout clears cookie and subsequent login-page visit shows login form", async () => {
    const loginRes = await request("/api/admin/login", { method: "POST", body: { email: "editor@example.com", password: "EditorPass1234" } });
    assert.equal(loginRes.status, 200);
    const token = loginRes.body.data.token;
    const cookie = cookieFor(token);

    const before = await request("/admin/login", { cookie });
    assert.equal(before.status, 302);
    assert.equal(before.location, "/admin/dashboard");

    const logout = await request("/api/admin/logout", { method: "POST", token });
    assert.equal(logout.status, 204);
    assert.match(setCookieFrom(logout), /Max-Age=0/i);

    // Simulate browser after logout: no cookie / cleared cookie.
    const after = await request("/admin/login");
    assert.equal(after.status, 200);
    assert.match(after.text, /Editorial Login/);
});
