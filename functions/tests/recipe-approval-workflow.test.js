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
        { name: "Admin", email: "admin-approve@example.com", role: "administrator", password: "AdminPass1234" },
        { name: "Editor", email: "editor-approve@example.com", role: "editor", password: "EditorPass1234" },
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

    tokens.admin = await login("admin-approve@example.com", "AdminPass1234");
    tokens.editor = await login("editor-approve@example.com", "EditorPass1234");

    original.getSubmission = storage.getSubmission;
    original.createRecipe = storage.createRecipe;
    original.deleteSubmission = storage.deleteSubmission;
    original.getRecipes = storage.getRecipes;
    original.createSubmission = storage.createSubmission;
    original.deleteRecipe = storage.deleteRecipe;
});

test.after(async () => {
    storage.getSubmission = original.getSubmission;
    storage.createRecipe = original.createRecipe;
    storage.deleteSubmission = original.deleteSubmission;
    storage.getRecipes = original.getRecipes;
    storage.createSubmission = original.createSubmission;
    storage.deleteRecipe = original.deleteRecipe;
    if (server) await new Promise((resolve) => server.close(resolve));
});

test("approve-recipe defaults to published when no status is provided", async () => {
    let created = null;
    let deletedId = null;
    storage.getSubmission = async (id) => ({ id, name: "Puff Puff", category: "snacks-small-chops", status: "pending_review", ingredients: ["flour"], instructions: ["fry"] });
    storage.createRecipe = async (recipe) => { created = recipe; return recipe; };
    storage.deleteSubmission = async (id) => { deletedId = id; return { deletedCount: 1 }; };

    const res = await request("/api/approve-recipe", {
        method: "POST",
        token: tokens.editor,
        body: { id: "sub-1" },
    });

    assert.equal(res.status, 200);
    assert.equal(created.status, "published");
    assert.equal(created.id, "sub-1");
    assert.equal(created.name, "Puff Puff");
    assert.equal(deletedId, "sub-1");
    assert.match(String(res.body.message || ""), /published/i);
});

test("approve-recipe can approve as draft when requested", async () => {
    let created = null;
    storage.getSubmission = async (id) => ({ id, name: "Draft Recipe", category: "desserts-baking", status: "pending_review", ingredients: ["x"], instructions: ["y"] });
    storage.createRecipe = async (recipe) => { created = recipe; return recipe; };
    storage.deleteSubmission = async () => ({ deletedCount: 1 });

    const res = await request("/api/approve-recipe", {
        method: "POST",
        token: tokens.admin,
        body: { id: "sub-2", status: "draft" },
    });

    assert.equal(res.status, 200);
    assert.equal(created.status, "draft");
    assert.match(String(res.body.message || ""), /draft/i);
});

test("disapprove-recipe preserves existing move-to-pending behavior", async () => {
    let createdSubmission = null;
    let deletedRecipeId = null;
    storage.getRecipes = async () => ({ recipes: [{ id: "recipe-1", name: "Jollof", status: "published" }] });
    storage.createSubmission = async (recipe) => { createdSubmission = recipe; return recipe; };
    storage.deleteRecipe = async (id) => { deletedRecipeId = id; return { deletedCount: 1 }; };

    const res = await request("/api/disapprove-recipe", {
        method: "POST",
        token: tokens.editor,
        body: { id: "recipe-1" },
    });

    assert.equal(res.status, 200);
    assert.equal(createdSubmission.id, "recipe-1");
    assert.equal(deletedRecipeId, "recipe-1");
});
