const { once } = require("events");
const test = require("node:test");
const assert = require("node:assert/strict");

process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const express = require("express");
const legacyAdminRouter = require("../routes/admin");
const editorialAdminRouter = require("../routes/editorialAdmin");
const storage = require("../services/storage");
const userService = require("../services/editorial/userService");

let server;
let baseUrl;
const tokens = {};
const original = {};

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
    const result = await request("/api/admin/login", { method: "POST", body: { email, password } });
    assert.equal(result.status, 200);
    return result.body.data.token;
};

test.before(async () => {
    for (const u of [
        { name: "Admin", email: "admin-delete@example.com", role: "administrator", password: "AdminPass1234" },
        { name: "Editor", email: "editor-delete@example.com", role: "editor", password: "EditorPass1234" },
    ]) {
        try { await userService.createUser(u); } catch (err) { if (err.code !== "DUPLICATE_VALUE") throw err; }
    }

    const app = express();
    app.use(express.json());
    app.use("/api/admin", editorialAdminRouter);
    app.use("/api", legacyAdminRouter);

    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    tokens.admin = await login("admin-delete@example.com", "AdminPass1234");
    tokens.editor = await login("editor-delete@example.com", "EditorPass1234");

    original.getRecipes = storage.getRecipes;
    original.getSubmission = storage.getSubmission;
    original.deleteRecipe = storage.deleteRecipe;
    original.deleteSubmission = storage.deleteSubmission;
});

test.after(async () => {
    storage.getRecipes = original.getRecipes;
    storage.getSubmission = original.getSubmission;
    storage.deleteRecipe = original.deleteRecipe;
    storage.deleteSubmission = original.deleteSubmission;
    if (server) await new Promise((resolve) => server.close(resolve));
});

test("authorized admin can delete an approved recipe", async () => {
    let deletedId = null;
    storage.getRecipes = async () => ({ recipes: [{ id: "recipe-approved-1", name: "R" }] });
    storage.deleteRecipe = async (id) => { deletedId = id; return { deletedCount: 1 }; };

    const res = await request("/api/delete-recipe", {
        method: "POST",
        token: tokens.admin,
        body: { id: "recipe-approved-1", type: "approved" },
    });
    assert.equal(res.status, 200);
    assert.equal(deletedId, "recipe-approved-1");
});

test("authorized admin can delete a pending submission", async () => {
    let deletedId = null;
    storage.getSubmission = async (id) => ({ id, name: "S" });
    storage.deleteSubmission = async (id) => { deletedId = id; return { deletedCount: 1 }; };

    const res = await request("/api/delete-recipe", {
        method: "POST",
        token: tokens.admin,
        body: { id: "submission-1", type: "submission" },
    });
    assert.equal(res.status, 200);
    assert.equal(deletedId, "submission-1");
});

test("unauthorized role cannot delete recipe", async () => {
    let called = false;
    storage.getRecipes = async () => ({ recipes: [{ id: "recipe-approved-2" }] });
    storage.deleteRecipe = async () => { called = true; return { deletedCount: 1 }; };

    const res = await request("/api/delete-recipe", {
        method: "POST",
        token: tokens.editor,
        body: { id: "recipe-approved-2", type: "approved" },
    });
    assert.equal(res.status, 403);
    assert.equal(called, false);
});

test("invalid deletion type is rejected", async () => {
    const res = await request("/api/delete-recipe", {
        method: "POST",
        token: tokens.admin,
        body: { id: "x", type: "banana" },
    });
    assert.equal(res.status, 400);
});

test("missing/invalid id is rejected", async () => {
    const res = await request("/api/delete-recipe", {
        method: "POST",
        token: tokens.admin,
        body: { id: "", type: "approved" },
    });
    assert.equal(res.status, 400);
});

test("missing approved record returns 404 and does not delete", async () => {
    let called = false;
    storage.getRecipes = async () => ({ recipes: [] });
    storage.deleteRecipe = async () => { called = true; return { deletedCount: 0 }; };

    const res = await request("/api/delete-recipe", {
        method: "POST",
        token: tokens.admin,
        body: { id: "missing", type: "approved" },
    });
    assert.equal(res.status, 404);
    assert.equal(called, false);
});

test("missing submission returns 404 and does not delete", async () => {
    let called = false;
    storage.getSubmission = async () => null;
    storage.deleteSubmission = async () => { called = true; return { deletedCount: 0 }; };

    const res = await request("/api/delete-recipe", {
        method: "POST",
        token: tokens.admin,
        body: { id: "missing", type: "submission" },
    });
    assert.equal(res.status, 404);
    assert.equal(called, false);
});

test("approved deletion targets approved storage only", async () => {
    let recipeDeleted = false;
    let submissionDeleted = false;
    storage.getRecipes = async () => ({ recipes: [{ id: "r1" }] });
    storage.deleteRecipe = async () => { recipeDeleted = true; return { deletedCount: 1 }; };
    storage.deleteSubmission = async () => { submissionDeleted = true; return { deletedCount: 1 }; };

    const res = await request("/api/delete-recipe", {
        method: "POST",
        token: tokens.admin,
        body: { id: "r1", type: "approved" },
    });
    assert.equal(res.status, 200);
    assert.equal(recipeDeleted, true);
    assert.equal(submissionDeleted, false);
});

test("failed deletion does not return false success", async () => {
    storage.getRecipes = async () => ({ recipes: [{ id: "r2" }] });
    storage.deleteRecipe = async () => { throw new Error("db down"); };

    const res = await request("/api/delete-recipe", {
        method: "POST",
        token: tokens.admin,
        body: { id: "r2", type: "approved" },
    });
    assert.equal(res.status, 500);
    assert.notEqual(res.body?.message, "Recipe deleted successfully.");
});
