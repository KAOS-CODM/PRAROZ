const fs = require("fs");
const os = require("os");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-collection-workflow-"));

process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_EDITORIAL_DATA_DIR = tempDir;
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const { Types } = require("mongoose");
const fallbackStore = require("../services/editorial/fallbackStore");
const collectionService = require("../services/editorial/collectionService");
const storage = require("../services/editorial/editorialStorage");
const { buildPublicFilter, isPubliclyVisible } = require("../services/editorial/publishing");

const actor = { id: "admin-1", name: "Admin", role: "administrator" };
const writer = { id: "writer-1", name: "Writer", role: "contributor" };

function resetCollections() {
    fallbackStore.writeCollection("collections", []);
    fallbackStore.writeCollection("audit_logs", []);
}

function futureIso(minutes = 60) {
    return new Date(Date.now() + minutes * 60 * 1000).toISOString();
}

function pastIso(minutes = 60) {
    return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

test("create draft collection defaults to draft with no publication dates", async () => {
    resetCollections();
    const created = await collectionService.createCollection({
        name: "Draft Shelf",
        slug: "draft-shelf",
        description: "A draft collection",
    }, actor);

    assert.equal(created.status, "draft");
    assert.equal(created.published_at, null);
    assert.equal(created.scheduled_at, null);
});

test("generic create rejects workflow status fields", async () => {
    resetCollections();
    await assert.rejects(
        () => collectionService.createCollection({
            name: "Bad Published",
            slug: "bad-published",
            status: "published",
        }, actor),
        (error) => error.code === "WORKFLOW_FIELD_NOT_ALLOWED" && error.status === 400
    );
});

test("publish draft collection assigns published_at and clears scheduled_at", async () => {
    resetCollections();
    const created = await collectionService.createCollection({ name: "To Publish", slug: "to-publish" }, actor);
    const published = await collectionService.publishCollection(created._id, actor);

    assert.equal(published.status, "published");
    assert.ok(published.published_at);
    assert.equal(published.scheduled_at, null);
    assert.ok(isPubliclyVisible(published, new Date()));
});

test("generic update rejects arbitrary status mutation", async () => {
    resetCollections();
    const created = await collectionService.createCollection({ name: "No Status", slug: "no-status" }, actor);
    await assert.rejects(
        () => collectionService.updateCollection(created._id, { status: "published" }, actor),
        (error) => error.code === "WORKFLOW_FIELD_NOT_ALLOWED"
    );
});

test("schedule collection requires valid future date and sets scheduled_at", async () => {
    resetCollections();
    const created = await collectionService.createCollection({ name: "Sched", slug: "sched" }, actor);
    const scheduledAt = futureIso(120);
    const scheduled = await collectionService.scheduleCollection(created._id, actor, { scheduledAt });

    assert.equal(scheduled.status, "scheduled");
    assert.equal(new Date(scheduled.scheduled_at).toISOString(), new Date(scheduledAt).toISOString());
    assert.equal(scheduled.published_at, null);
});

test("schedule rejects missing scheduled_at", async () => {
    resetCollections();
    const created = await collectionService.createCollection({ name: "Sched Missing", slug: "sched-missing" }, actor);
    await assert.rejects(
        () => collectionService.scheduleCollection(created._id, actor, {}),
        (error) => error.code === "INVALID_SCHEDULE"
    );
});

test("schedule rejects invalid past date", async () => {
    resetCollections();
    const created = await collectionService.createCollection({ name: "Sched Past", slug: "sched-past" }, actor);
    await assert.rejects(
        () => collectionService.scheduleCollection(created._id, actor, { scheduledAt: pastIso(10) }),
        (error) => error.code === "INVALID_SCHEDULE"
    );
});

test("unpublish clears publication and scheduling metadata", async () => {
    resetCollections();
    const created = await collectionService.createCollection({ name: "Unpub", slug: "unpub" }, actor);
    await collectionService.publishCollection(created._id, actor);
    const unpublished = await collectionService.unpublishCollection(created._id, actor);

    assert.equal(unpublished.status, "draft");
    assert.equal(unpublished.published_at, null);
    assert.equal(unpublished.scheduled_at, null);
});

test("archive and restore transitions are consistent", async () => {
    resetCollections();
    const created = await collectionService.createCollection({ name: "Arch", slug: "arch" }, actor);
    await collectionService.publishCollection(created._id, actor);
    const archived = await collectionService.archiveCollection(created._id, actor);

    assert.equal(archived.status, "archived");
    assert.equal(archived.scheduled_at, null);
    assert.equal(isPubliclyVisible(archived, new Date()), false);

    const restored = await collectionService.restoreCollection(created._id, actor);
    assert.equal(restored.status, "draft");
    assert.equal(restored.published_at, null);
    assert.equal(restored.scheduled_at, null);
});

test("ordinary metadata edit preserves publication metadata", async () => {
    resetCollections();
    const created = await collectionService.createCollection({ name: "Keep Meta", slug: "keep-meta" }, actor);
    const published = await collectionService.publishCollection(created._id, actor);
    const updated = await collectionService.updateCollection(created._id, {
        name: "Keep Meta Updated",
        description: "Updated description",
    }, actor);

    assert.equal(updated.status, "published");
    assert.equal(new Date(updated.published_at).toISOString(), new Date(published.published_at).toISOString());
    assert.equal(updated.scheduled_at, null);
    assert.equal(updated.name, "Keep Meta Updated");
});

test("permission enforcement blocks unauthorized collection workflow", async () => {
    resetCollections();
    const created = await collectionService.createCollection({ name: "Perms", slug: "perms" }, actor);
    await assert.rejects(
        () => collectionService.publishCollection(created._id, writer),
        (error) => error.code === "FORBIDDEN"
    );
});

test("audit logging records collection workflow actions", async () => {
    resetCollections();
    const created = await collectionService.createCollection({ name: "Audit", slug: "audit" }, actor);
    await collectionService.publishCollection(created._id, actor);
    const logs = fallbackStore.readCollection("audit_logs");
    const actions = logs.map((l) => l.action);
    assert.ok(actions.includes("collection.created"));
    assert.ok(actions.includes("collection.published"));
});

test("public visibility includes only published collections with published_at", async () => {
    resetCollections();
    const draft = await collectionService.createCollection({ name: "Draft", slug: "draft-vis" }, actor);
    const pub = await collectionService.createCollection({ name: "Pub", slug: "pub-vis" }, actor);
    await collectionService.publishCollection(pub._id, actor);
    const scheduled = await collectionService.createCollection({ name: "Sched", slug: "sched-vis" }, actor);
    await collectionService.scheduleCollection(scheduled._id, actor, { scheduledAt: futureIso(60) });

    const filter = buildPublicFilter(new Date());
    const result = await storage.collections.list({ filter, page: 1, limit: 20, sort: { name: 1 } });

    assert.equal(result.total, 1);
    assert.equal(String(result.items[0]._id), String(pub._id));
    assert.equal(isPubliclyVisible(draft, new Date()), false);
    assert.equal(isPubliclyVisible(scheduled, new Date()), false);
});

test("repeated publish is idempotent and does not change published_at", async () => {
    resetCollections();
    const created = await collectionService.createCollection({ name: "Idempotent", slug: "idempotent" }, actor);
    const first = await collectionService.publishCollection(created._id, actor);
    const second = await collectionService.publishCollection(created._id, actor);

    assert.equal(second.status, "published");
    assert.equal(new Date(second.published_at).toISOString(), new Date(first.published_at).toISOString());
    const logs = fallbackStore.readCollection("audit_logs").filter((l) => l.action === "collection.published");
    assert.equal(logs.length, 1);
});
