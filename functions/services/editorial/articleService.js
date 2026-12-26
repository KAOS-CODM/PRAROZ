const storage = require("./editorialStorage");
const mutations = require("./contentMutations");
const { can, assertCan } = require("./permissions");
const revisionService = require("./revisionService");
const auditService = require("./auditService");
const { reconcileCollectionsForArticle } = require("./collectionMembership");

const serviceError = (message, code, status = 400) => {
    const error = new Error(message);
    error.code = code;
    error.status = status;
    return error;
};

const notFound = () => serviceError("Article not found.", "NOT_FOUND", 404);
const forbidden = () => serviceError("You do not have permission to perform this action.", "FORBIDDEN", 403);
const conflict = (message = "This article was updated by someone else. Reload before saving.") =>
    serviceError(message, "REVISION_CONFLICT", 409);

const CONTENT_FIELDS = [
    "title", "slug", "dek", "excerpt", "body_blocks", "hero_media_id",
    "author_ids", "topic_ids", "tag_ids", "collection_ids", "format",
    "seo_title", "seo_description", "canonical_url", "social_image_url",
    "is_featured", "editorial_rank"
];

const pickContent = (data, actor) => {
    const output = {};
    for (const field of CONTENT_FIELDS) {
        if (data[field] !== undefined) output[field] = data[field];
    }
    if (can(actor.role, "content:edit:any") && data.editorial_notes !== undefined) {
        output.editorial_notes = data.editorial_notes;
    }
    return output;
};

const canReadArticle = (actor, article) =>
    can(actor.role, "content:read:any") || String(article.created_by) === String(actor.id);

const canEditArticle = (actor, article) => {
    if (can(actor.role, "content:edit:any")) return true;
    return can(actor.role, "content:edit:own") &&
        String(article.created_by) === String(actor.id) &&
        article.status === "draft";
};

async function getAdminArticle(id, actor = null, { allowMissingActor = false } = {}) {
    const article = await storage.articles.findById(id, {
        select: "+editorial_notes +review_notes",
    });

    if (!article) throw notFound();

    if (actor && !allowMissingActor && !canReadArticle(actor, article)) {
        throw notFound();
    }

    return article;
}

async function listAdminArticles({
    page = 1,
    limit = 20,
    status,
    format,
    author,
    topic,
    q,
} = {}, actor) {
    const filter = {};

    if (!can(actor.role, "content:read:any")) {
        filter.created_by = String(actor.id);
    }

    if (status) filter.status = status;
    if (format) filter.format = format;

    if (author) {
        const contributor = await storage.contributors.findOne({ slug: author });
        if (!contributor) return { items: [], total: 0, page, limit };
        filter.author_ids = contributor._id;
    }

    if (topic) {
        const topicDocument = await storage.topics.findOne({ slug: topic });
        if (!topicDocument) return { items: [], total: 0, page, limit };
        filter.topic_ids = topicDocument._id;
    }

    if (q) {
        const pattern = String(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.$or = [
            { title: { $regex: pattern, $options: "i" } },
            { slug: { $regex: pattern, $options: "i" } },
            { dek: { $regex: pattern, $options: "i" } },
            { excerpt: { $regex: pattern, $options: "i" } },
        ];
    }

    const result = await storage.articles.list({
        filter,
        page,
        limit,
        sort: { updated_at: -1, created_at: -1 },
    });

    return { items: result.items, total: result.total, page, limit };
}

async function createArticle(data, actor) {
    assertCan(actor.role, "content:create");

    const content = pickContent(data, actor);

    const article = await mutations.createArticle({
        ...content,
        status: "draft",
        published_at: null,
        scheduled_at: null,
        revision: 1,
        created_by: String(actor.id),
        updated_by: String(actor.id),
        review_notes: "",
    });

    await reconcileCollectionsForArticle(article._id);
    await revisionService.createRevision(article, actor, "Article created");
    await auditService.recordAudit({
        actor,
        action: "article.created",
        entity_type: "article",
        entity_id: article._id,
        metadata: { title: article.title, slug: article.slug },
    });

    return article;
}

async function updateArticle(id, data, actor, { expectedRevision, note = "" } = {}) {
    const article = await getAdminArticle(id, actor, { allowMissingActor: true });

    if (!canEditArticle(actor, article)) throw forbidden();

    if (expectedRevision !== undefined && Number(expectedRevision) !== Number(article.revision)) {
        throw conflict();
    }

    const content = pickContent(data, actor);
    const updated = await mutations.updateArticle(
        id,
        { ...content, updated_by: String(actor.id) },
        { expectedRevision: expectedRevision ?? article.revision }
    );

    await reconcileCollectionsForArticle(id);

    const fresh = await getAdminArticle(id, actor, { allowMissingActor: true });
    await revisionService.createRevision(fresh, actor, note || "Article updated");
    await auditService.recordAudit({
        actor,
        action: "article.updated",
        entity_type: "article",
        entity_id: id,
        metadata: {
            fields: Object.keys(content),
            revision: fresh.revision,
        },
    });

    return fresh || updated;
}

async function applyStatusChange({
    id,
    actor,
    expectedRevision,
    filter,
    set,
    action,
    note,
    metadata = {},
}) {
    const article = await getAdminArticle(id, actor, { allowMissingActor: true });

    if (expectedRevision !== undefined && Number(expectedRevision) !== Number(article.revision)) {
        throw conflict();
    }

    const updated = await storage.articles.updateOne(
        { _id: id, revision: article.revision, ...filter },
        {
            $set: { ...set, updated_by: String(actor.id) },
            $inc: { revision: 1 },
        }
    );

    if (!updated) throw conflict();

    const fresh = await getAdminArticle(id, actor, { allowMissingActor: true });
    await revisionService.createRevision(fresh, actor, note);
    await auditService.recordAudit({
        actor,
        action,
        entity_type: "article",
        entity_id: id,
        metadata: { ...metadata, status: fresh.status, revision: fresh.revision },
    });

    return fresh;
}

async function submitForReview(id, actor, { expectedRevision, note = "" } = {}) {
    const article = await getAdminArticle(id, actor, { allowMissingActor: true });

    if (!canEditArticle(actor, article)) throw forbidden();
    if (article.status !== "draft") {
        throw serviceError("Only draft articles can be submitted for review.", "INVALID_STATUS", 409);
    }

    return applyStatusChange({
        id,
        actor,
        expectedRevision,
        filter: { status: "draft" },
        set: { status: "in_review" },
        action: "article.submitted",
        note: note || "Submitted for review",
        metadata: { previous_status: "draft" },
    });
}

async function reviewArticle(id, actor, { decision, notes = "", expectedRevision } = {}) {
    assertCan(actor.role, "content:review");

    const article = await getAdminArticle(id, actor, { allowMissingActor: true });

    if (article.status !== "in_review") {
        throw serviceError("Only articles in review can be reviewed.", "INVALID_STATUS", 409);
    }

    if (decision === "reject") {
        return applyStatusChange({
            id,
            actor,
            expectedRevision,
            filter: { status: "in_review" },
            set: {
                status: "draft",
                review_notes: notes,
                reviewed_by: String(actor.id),
                reviewed_at: new Date().toISOString(),
            },
            action: "article.rejected",
            note: notes || "Review rejected",
            metadata: { decision: "reject" },
        });
    }

    if (decision === "approve") {
        return publishArticle(id, actor, {
            expectedRevision,
            fromReview: true,
            notes: notes || "Review approved and published",
        });
    }

    throw serviceError("Decision must be approve or reject.", "INVALID_DECISION");
}

async function publishArticle(id, actor, {
    expectedRevision,
    fromReview = false,
    notes = "",
    allowEarlySchedule = false,
} = {}) {
    assertCan(actor.role, "content:publish");

    const article = await getAdminArticle(id, actor, { allowMissingActor: true });
    const now = new Date();

    if (!["draft", "in_review", "scheduled"].includes(article.status)) {
        throw serviceError("This article cannot be published from its current state.", "INVALID_STATUS", 409);
    }

    if (
        article.status === "scheduled" &&
        article.scheduled_at &&
        new Date(article.scheduled_at).getTime() > now.getTime() &&
        !allowEarlySchedule
    ) {
        throw serviceError(
            "Cancel or wait for the schedule before publishing early.",
            "SCHEDULE_ACTIVE",
            409
        );
    }

    const publishedAt = article.status === "scheduled" && article.scheduled_at
        ? article.scheduled_at
        : now.toISOString();

    return applyStatusChange({
        id,
        actor,
        expectedRevision,
        filter: { status: { $in: ["draft", "in_review", "scheduled"] } },
        set: {
            status: "published",
            published_at: publishedAt,
            scheduled_at: null,
            scheduled_publish_error: "",
            reviewed_by: String(actor.id),
            reviewed_at: now.toISOString(),
        },
        action: fromReview ? "article.approved" : "article.published",
        note: notes || "Published",
        metadata: { from_review: fromReview },
    });
}

async function scheduleArticle(id, actor, { scheduledAt, expectedRevision } = {}) {
    assertCan(actor.role, "content:publish");

    const date = new Date(scheduledAt);
    if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
        throw serviceError("A future scheduled date is required.", "INVALID_SCHEDULE");
    }

    const article = await getAdminArticle(id, actor, { allowMissingActor: true });

    if (!["draft", "in_review"].includes(article.status)) {
        throw serviceError("Only draft or in-review articles can be scheduled.", "INVALID_STATUS", 409);
    }

    return applyStatusChange({
        id,
        actor,
        expectedRevision,
        filter: { status: { $in: ["draft", "in_review"] } },
        set: {
            status: "scheduled",
            scheduled_at: date.toISOString(),
            published_at: null,
            scheduled_publish_error: "",
        },
        action: "article.scheduled",
        note: `Scheduled for ${date.toISOString()}`,
        metadata: { scheduled_at: date.toISOString() },
    });
}

async function cancelSchedule(id, actor, { expectedRevision } = {}) {
    assertCan(actor.role, "content:publish");

    return applyStatusChange({
        id,
        actor,
        expectedRevision,
        filter: { status: "scheduled" },
        set: { status: "draft", scheduled_at: null },
        action: "article.schedule_cancelled",
        note: "Schedule cancelled",
    });
}

async function unpublishArticle(id, actor, { expectedRevision } = {}) {
    assertCan(actor.role, "content:publish");

    return applyStatusChange({
        id,
        actor,
        expectedRevision,
        filter: { status: "published" },
        set: { status: "draft", published_at: null },
        action: "article.unpublished",
        note: "Unpublished",
    });
}

async function archiveArticle(id, actor, { expectedRevision } = {}) {
    assertCan(actor.role, "content:archive");

    return applyStatusChange({
        id,
        actor,
        expectedRevision,
        filter: { status: "published" },
        set: { status: "archived", archived_at: new Date().toISOString() },
        action: "article.archived",
        note: "Archived",
    });
}

async function restoreArticle(id, actor, { expectedRevision } = {}) {
    assertCan(actor.role, "content:archive");

    return applyStatusChange({
        id,
        actor,
        expectedRevision,
        filter: { status: "archived" },
        set: { status: "draft", archived_at: null },
        action: "article.restored",
        note: "Restored from archive",
    });
}

async function restoreRevision(id, revisionId, actor, { expectedRevision, note = "" } = {}) {
    const article = await getAdminArticle(id, actor, { allowMissingActor: true });
    if (!canEditArticle(actor, article)) throw forbidden();

    const revision = await revisionService.getRevision(revisionId);
    if (!revision || String(revision.article_id) !== String(id)) {
        throw serviceError("Revision not found for this article.", "NOT_FOUND", 404);
    }

    const snapshot = revision.snapshot || {};
    const content = pickContent(snapshot, actor);

    const updated = await mutations.updateArticle(
        id,
        { ...content, updated_by: String(actor.id) },
        { expectedRevision: expectedRevision ?? article.revision }
    );

    await reconcileCollectionsForArticle(id);

    const fresh = await getAdminArticle(id, actor, { allowMissingActor: true });
    await revisionService.createRevision(
        fresh,
        actor,
        note || `Restored revision ${revision.revision}`
    );
    await auditService.recordAudit({
        actor,
        action: "revision.restored",
        entity_type: "article",
        entity_id: id,
        metadata: { restored_revision: revision.revision, revision: fresh.revision },
    });

    return { article: fresh, restored_from: revision.revision, previous: updated };
}

async function listRevisions(id, actor, pagination = {}) {
    await getAdminArticle(id, actor);
    return revisionService.listRevisions(id, pagination);
}

module.exports = {
    getAdminArticle,
    listAdminArticles,
    createArticle,
    updateArticle,
    submitForReview,
    reviewArticle,
    publishArticle,
    scheduleArticle,
    cancelSchedule,
    unpublishArticle,
    archiveArticle,
    restoreArticle,
    restoreRevision,
    listRevisions,
};
