const storage = require("./editorialStorage");
const mutations = require("./contentMutations");
const { assertCan } = require("./permissions");
const auditService = require("./auditService");

const serviceError = (message, code, status = 400) => {
    const error = new Error(message);
    error.code = code;
    error.status = status;
    return error;
};

const notFound = () => serviceError("Collection not found.", "NOT_FOUND", 404);

const WORKFLOW_FIELDS = new Set(["status", "published_at", "scheduled_at"]);
const EDITABLE_FIELDS = [
    "name",
    "slug",
    "description",
    "cover_media_id",
    "article_ids",
    "recipe_ids",
    "seo_title",
    "seo_description",
    "canonical_url",
    "social_image_url",
];

function normalizeIdList(value) {
    if (value == null) return undefined;
    const arr = Array.isArray(value) ? value : String(value).split(',');
    const out = [];
    const seen = new Set();
    for (const item of arr) {
        const id = String(item || '').trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push(id);
    }
    return out;
}

function pickEditable(data = {}) {
    const output = {};
    for (const field of EDITABLE_FIELDS) {
        if (data[field] !== undefined) output[field] = data[field];
    }
    if (output.recipe_ids !== undefined) output.recipe_ids = normalizeIdList(output.recipe_ids) || [];
    if (output.article_ids !== undefined && !Array.isArray(output.article_ids)) {
        output.article_ids = normalizeIdList(output.article_ids) || [];
    }
    return output;
}

function assertNoWorkflowFields(data = {}) {
    const present = Object.keys(data || {}).filter((key) => WORKFLOW_FIELDS.has(key));
    if (present.length) {
        throw serviceError(
            "Collection publication status is managed through workflow actions.",
            "WORKFLOW_FIELD_NOT_ALLOWED",
            400
        );
    }
}

async function getCollectionOrThrow(id) {
    const collection = await storage.collections.findById(id);
    if (!collection) throw notFound();
    return collection;
}

function normalizeScheduleDate(scheduledAt) {
    const date = new Date(scheduledAt);
    if (!scheduledAt || Number.isNaN(date.getTime())) {
        throw serviceError("A valid scheduled date is required.", "INVALID_SCHEDULE", 400);
    }
    if (date.getTime() <= Date.now()) {
        throw serviceError("A future scheduled date is required.", "INVALID_SCHEDULE", 400);
    }
    return date.toISOString();
}

async function writeCollection(id, set, actor, action, metadata = {}) {
    const updated = await storage.collections.updateById(id, { $set: set });
    if (!updated) throw notFound();

    const fresh = await storage.collections.findById(id);
    await auditService.recordAudit({
        actor,
        action,
        entity_type: "collection",
        entity_id: id,
        metadata,
    });

    return fresh;
}

async function createCollection(data = {}, actor) {
    assertCan(actor?.role, "collection:manage");
    assertNoWorkflowFields(data);

    const payload = {
        ...pickEditable(data),
        status: "draft",
        published_at: null,
        scheduled_at: null,
    };

    const created = await mutations.createCollection(payload);
    await auditService.recordAudit({
        actor,
        action: "collection.created",
        entity_type: "collection",
        entity_id: created._id,
    });
    return created;
}

async function updateCollection(id, data = {}, actor) {
    assertCan(actor?.role, "collection:manage");
    assertNoWorkflowFields(data);

    const updated = await mutations.updateCollection(id, pickEditable(data));
    await auditService.recordAudit({
        actor,
        action: "collection.updated",
        entity_type: "collection",
        entity_id: updated._id,
    });
    return updated;
}

async function publishCollection(id, actor) {
    assertCan(actor?.role, "collection:manage");
    const collection = await getCollectionOrThrow(id);

    if (collection.status === "published") {
        return collection;
    }

    if (!["draft", "in_review", "scheduled"].includes(collection.status)) {
        throw serviceError("This collection cannot be published from its current state.", "INVALID_STATUS", 409);
    }

    const now = new Date().toISOString();
    const publishedAt = collection.status === "scheduled" && collection.scheduled_at
        ? new Date(collection.scheduled_at).toISOString()
        : now;

    return writeCollection(
        id,
        {
            status: "published",
            published_at: publishedAt,
            scheduled_at: null,
        },
        actor,
        "collection.published",
        { previous_status: collection.status }
    );
}

async function scheduleCollection(id, actor, { scheduledAt } = {}) {
    assertCan(actor?.role, "collection:manage");
    const collection = await getCollectionOrThrow(id);

    if (!["draft", "in_review"].includes(collection.status)) {
        throw serviceError("Only draft or in-review collections can be scheduled.", "INVALID_STATUS", 409);
    }

    const scheduledIso = normalizeScheduleDate(scheduledAt);

    return writeCollection(
        id,
        {
            status: "scheduled",
            scheduled_at: scheduledIso,
            published_at: null,
        },
        actor,
        "collection.scheduled",
        { scheduled_at: scheduledIso }
    );
}

async function unpublishCollection(id, actor) {
    assertCan(actor?.role, "collection:manage");
    const collection = await getCollectionOrThrow(id);

    if (collection.status !== "published") {
        throw serviceError("Only published collections can be unpublished.", "INVALID_STATUS", 409);
    }

    return writeCollection(
        id,
        {
            status: "draft",
            published_at: null,
            scheduled_at: null,
        },
        actor,
        "collection.unpublished",
        { previous_status: collection.status }
    );
}

async function archiveCollection(id, actor) {
    assertCan(actor?.role, "collection:manage");
    const collection = await getCollectionOrThrow(id);

    if (collection.status === "archived") {
        return collection;
    }

    return writeCollection(
        id,
        {
            status: "archived",
            scheduled_at: null,
        },
        actor,
        "collection.archived",
        { previous_status: collection.status }
    );
}

async function restoreCollection(id, actor) {
    assertCan(actor?.role, "collection:manage");
    const collection = await getCollectionOrThrow(id);

    if (collection.status !== "archived") {
        throw serviceError("Only archived collections can be restored.", "INVALID_STATUS", 409);
    }

    return writeCollection(
        id,
        {
            status: "draft",
            scheduled_at: null,
            published_at: null,
        },
        actor,
        "collection.restored",
        { previous_status: collection.status }
    );
}

module.exports = {
    createCollection,
    updateCollection,
    publishCollection,
    scheduleCollection,
    unpublishCollection,
    archiveCollection,
    restoreCollection,
};
