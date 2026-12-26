const { once } = require("events");
const test = require("node:test");
const assert = require("node:assert/strict");

process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const express = require("express");
const recipesRouter = require("../routes/recipes");
const storage = require("../services/storage");

let server;
let baseUrl;
const original = {};

const request = async (route, { method = "GET", body } = {}) => {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(`${baseUrl}${route}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let parsed = null;
    if (text) { try { parsed = JSON.parse(text); } catch { parsed = text; } }
    return { status: response.status, body: parsed };
};

test.before(async () => {
    const app = express();
    app.use(express.json());
    app.use("/api", recipesRouter);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    original.updateSubmission = storage.updateSubmission;
});

test.after(async () => {
    storage.updateSubmission = original.updateSubmission;
    if (server) await new Promise((resolve) => server.close(resolve));
});

test("public PUT /api/update-recipe is rejected and does not mutate submissions", async () => {
    let called = false;
    storage.updateSubmission = async () => { called = true; return { id: "sub-1" }; };

    const res = await request("/api/update-recipe", {
        method: "PUT",
        body: { id: "sub-1", name: "Hacked", category: "desserts" },
    });

    assert.equal(res.status, 403);
    assert.equal(called, false);
    assert.equal(res.body?.success, false);
    assert.equal(res.body?.error?.code, "FORBIDDEN");
});

test("public POST /api/submit-recipe remains available (validation path)", async () => {
    // No image/multipart here; this verifies the route is still mounted and responds.
    const res = await request("/api/submit-recipe", {
        method: "POST",
        body: {},
    });
    // multer/json boundary means body parsing differs; endpoint should still be reachable (400/500 not 404)
    assert.notEqual(res.status, 404);
});
