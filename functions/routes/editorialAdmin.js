const express = require("express");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const streamifier = require("streamifier");
const mongoose = require("mongoose");

const Article = require("../models/Article");
const {
    requireAdmin,
    requirePermission,
    requirePasswordChanged,
    signAdminToken,
    setAdminAuthCookie,
    clearAdminAuthCookie,
} = require("../services/auth");
const storage = require("../services/editorial/editorialStorage");
const userService = require("../services/editorial/userService");
const articleService = require("../services/editorial/articleService");
const collectionService = require("../services/editorial/collectionService");
const mutations = require("../services/editorial/contentMutations");
const admin = require("../services/editorial/adminSerializers");
const auditService = require("../services/editorial/auditService");
const { can } = require("../services/editorial/permissions");
const revisionService = require("../services/editorial/revisionService");
const { setCollectionArticles } = require("../services/editorial/collectionMembership");
const { publishDueArticles } = require("../services/editorial/scheduler");
const { buildPublicFilter } = require("../services/editorial/publishing");
const { cloudinary, cloudinaryHttpsAgent } = require("../services/cloudinaryTransport");
const deletionService = require("../services/editorial/deletionService");
const siteSettingsService = require("../services/siteSettingsService");
const staticPageService = require("../services/editorial/staticPageService");

const router = express.Router();

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (_req, file, callback) => {
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.mimetype)) {
            return callback(new Error("Unsupported image type."));
        }
        return callback(null, true);
    },
});

const asyncRoute = (handler) => (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);

const errorBody = (code, message) => ({ error: { code, message } });

const notFound = (res, label = "Record") =>
    res.status(404).json(errorBody("NOT_FOUND", `${label} not found.`));

const badRequest = (res, message) =>
    res.status(400).json(errorBody("BAD_REQUEST", message));

const parsePagination = (req, { defaultLimit = 20, maxLimit = 100 } = {}) => {
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const limit = req.query.limit === undefined ? defaultLimit : Number(req.query.limit);

    if (!Number.isInteger(page) || page < 1) {
        return { error: "page must be a positive integer." };
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
        return { error: `limit must be an integer between 1 and ${maxLimit}.` };
    }

    return { page, limit };
};

const listResponse = (res, { items, total, page, limit }) => {
    const total_pages = Math.max(1, Math.ceil(total / limit));

    return res.json({
        data: items,
        pagination: {
            page,
            limit,
            total,
            total_pages,
            has_prev: page > 1,
            has_next: page < total_pages,
        },
    });
};

const validObjectId = (value) => mongoose.isValidObjectId(value);

const requireObjectId = (req, res, label = "Record") => {
    if (!validObjectId(req.params.id)) {
        badRequest(res, `Invalid ${label} id.`);
        return false;
    }
    return true;
};

const meResponse = (adminUser) => ({
    id: adminUser.id,
    name: adminUser.name,
    email: adminUser.email || "",
    role: adminUser.role,
    must_change_password: adminUser.must_change_password === true,
    legacy: adminUser.legacy === true,
});

/* =========================
   AUTH
========================= */

router.post("/login", loginLimiter, asyncRoute(async (req, res) => {
    const { email, password } = req.body || {};

    const result = await userService.authenticateUser(email, password);
    if (!result) {
        return res.status(401).json(
            errorBody("INVALID_CREDENTIALS", "Invalid email or password.")
        );
    }

    const token = signAdminToken({
        sub: result.user.id,
        role: result.user.role,
        token_version: result.token_version,
        must_change_password: result.user.must_change_password,
    });

    setAdminAuthCookie(req, res, token);

    return res.json({
        data: {
            token,
            user: result.user,
        },
    });
}));

router.get("/me", requireAdmin, (req, res) => {
    res.json({ data: meResponse(req.admin) });
});

router.post("/logout", requireAdmin, (req, res) => {
    clearAdminAuthCookie(req, res);
    res.status(204).end();
});

router.post("/change-password", requireAdmin, asyncRoute(async (req, res) => {
    if (req.admin.legacy) {
        return badRequest(res, "The legacy administrator password is managed by environment configuration.");
    }

    const { current_password, new_password } = req.body || {};
    await userService.changePassword(req.admin.id, {
        currentPassword: current_password,
        newPassword: new_password,
    });

    const authState = await userService.getAuthState(req.admin.id);
    const token = signAdminToken({
        sub: authState.id,
        role: authState.role,
        token_version: authState.token_version,
        must_change_password: authState.must_change_password,
    });

    setAdminAuthCookie(req, res, token);

    return res.json({ data: { token, user: userService.sanitizeUser(authState) } });
}));

router.use(requireAdmin, requirePasswordChanged);

/* =========================
   OVERVIEW
========================= */

router.get("/overview", requirePermission("content:read:own"), asyncRoute(async (_req, res) => {
    const now = new Date();

    const [draft, inReview, scheduled, published, archived, due, audit] = await Promise.all([
        storage.articles.count({ status: "draft" }),
        storage.articles.count({ status: "in_review" }),
        storage.articles.count({ status: "scheduled" }),
        storage.articles.count({ status: "published" }),
        storage.articles.count({ status: "archived" }),
        storage.articles.count({ status: "scheduled", scheduled_at: { $lte: now } }),
        auditService.listAudit({ page: 1, limit: 8 }),
    ]);

    res.json({
        data: {
            counts: { draft, in_review: inReview, scheduled, published, archived },
            scheduled_due: due,
            recent_activity: audit.items,
        },
    });
}));

/* =========================
   ARTICLES
========================= */

router.get("/articles", requirePermission("content:read:own"), asyncRoute(async (req, res) => {
    const pagination = parsePagination(req);
    if (pagination.error) return badRequest(res, pagination.error);

    if (req.query.format && !Article.CONTENT_FORMATS.includes(req.query.format)) {
        return badRequest(res, "Unknown article format.");
    }

    const statuses = Article.schema.path("status").enumValues;
    if (req.query.status && !statuses.includes(req.query.status)) {
        return badRequest(res, "Unknown article status.");
    }

    const result = await articleService.listAdminArticles({
        ...pagination,
        status: req.query.status,
        format: req.query.format,
        author: req.query.author,
        topic: req.query.topic,
        q: req.query.q,
    }, req.admin);

    return listResponse(res, {
        ...result,
        items: result.items.map(admin.articleAdminSummary),
    });
}));

router.post("/articles", requirePermission("content:create"), asyncRoute(async (req, res) => {
    const article = await articleService.createArticle(req.body || {}, req.admin);
    res.status(201).json({ data: admin.articleAdminDetail(article) });
}));

router.get("/articles/:id", requirePermission("content:read:own"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;
    const article = await articleService.getAdminArticle(req.params.id, req.admin);
    res.json({ data: admin.articleAdminDetail(article) });
}));

router.patch("/articles/:id", requirePermission("content:edit:own"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;

    const article = await articleService.updateArticle(
        req.params.id,
        req.body || {},
        req.admin,
        {
            expectedRevision: req.body?.expected_revision,
            note: req.body?.note,
        }
    );

    res.json({ data: admin.articleAdminDetail(article) });
}));

router.post("/articles/:id/submit-review", requirePermission("content:submit"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;

    const article = await articleService.submitForReview(req.params.id, req.admin, {
        expectedRevision: req.body?.expected_revision,
        note: req.body?.note,
    });

    res.json({ data: admin.articleAdminDetail(article) });
}));

router.post("/articles/:id/review", requirePermission("content:review"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;

    const article = await articleService.reviewArticle(req.params.id, req.admin, {
        decision: req.body?.decision,
        notes: req.body?.notes,
        expectedRevision: req.body?.expected_revision,
    });

    res.json({ data: admin.articleAdminDetail(article) });
}));

router.post("/articles/:id/publish", requirePermission("content:publish"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;

    const article = await articleService.publishArticle(req.params.id, req.admin, {
        expectedRevision: req.body?.expected_revision,
        notes: req.body?.notes,
    });

    res.json({ data: admin.articleAdminDetail(article) });
}));

router.post("/articles/:id/schedule", requirePermission("content:publish"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;

    const article = await articleService.scheduleArticle(req.params.id, req.admin, {
        scheduledAt: req.body?.scheduled_at,
        expectedRevision: req.body?.expected_revision,
    });

    res.json({ data: admin.articleAdminDetail(article) });
}));

router.post("/articles/:id/cancel-schedule", requirePermission("content:publish"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;
    const article = await articleService.cancelSchedule(req.params.id, req.admin, {
        expectedRevision: req.body?.expected_revision,
    });
    res.json({ data: admin.articleAdminDetail(article) });
}));

router.post("/articles/:id/unpublish", requirePermission("content:publish"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;
    const article = await articleService.unpublishArticle(req.params.id, req.admin, {
        expectedRevision: req.body?.expected_revision,
    });
    res.json({ data: admin.articleAdminDetail(article) });
}));

router.post("/articles/:id/archive", requirePermission("content:archive"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;
    const article = await articleService.archiveArticle(req.params.id, req.admin, {
        expectedRevision: req.body?.expected_revision,
    });
    res.json({ data: admin.articleAdminDetail(article) });
}));

router.post("/articles/:id/restore", requirePermission("content:archive"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;
    const article = await articleService.restoreArticle(req.params.id, req.admin, {
        expectedRevision: req.body?.expected_revision,
    });
    res.json({ data: admin.articleAdminDetail(article) });
}));

router.delete("/articles/:id", requirePermission("content:archive"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;
    if (req.body?.confirm !== true && String(req.query.confirm || '') !== 'true') {
        return badRequest(res, 'Permanent deletion requires explicit confirmation.');
    }
    const result = await deletionService.deleteArticle(req.params.id, req.admin);
    res.json({ data: { deleted: true, id: req.params.id, removedFromCollections: result.removedFromCollections || 0 } });
}));

router.get("/articles/:id/revisions", requirePermission("content:read:own"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;
    const pagination = parsePagination(req);
    if (pagination.error) return badRequest(res, pagination.error);

    const result = await articleService.listRevisions(req.params.id, req.admin, pagination);

    return listResponse(res, {
        items: result.items,
        total: result.total,
        page: result.page,
        limit: result.limit,
    });
}));

router.get("/articles/:id/revisions/:revisionId", requirePermission("content:read:own"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;
    if (!validObjectId(req.params.revisionId)) return badRequest(res, "Invalid revision id.");

    const article = await articleService.getAdminArticle(req.params.id, req.admin);
    const revision = await revisionService.getRevision(req.params.revisionId);

    if (!revision || String(revision.article_id) !== String(article._id)) {
        return notFound(res, "Revision");
    }

    res.json({ data: admin.revisionDetail(revision) });
}));

router.post("/articles/:id/revisions/:revisionId/restore", requirePermission("content:edit:own"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "article")) return;
    if (!validObjectId(req.params.revisionId)) return badRequest(res, "Invalid revision id.");

    const result = await articleService.restoreRevision(
        req.params.id,
        req.params.revisionId,
        req.admin,
        {
            expectedRevision: req.body?.expected_revision,
            note: req.body?.note,
        }
    );

    res.json({
        data: {
            article: admin.articleAdminDetail(result.article),
            restored_from: result.restored_from,
        },
    });
}));

/* =========================
   CONTRIBUTORS
========================= */

router.get("/contributors", requirePermission("content:read:own"), asyncRoute(async (req, res) => {
    const pagination = parsePagination(req);
    if (pagination.error) return badRequest(res, pagination.error);

    const result = await storage.contributors.list({ ...pagination, sort: { name: 1 } });

    const items = await Promise.all(result.items.map(async (contributor) => ({
        ...admin.contributorAdmin(contributor),
        article_count: await storage.articles.count({ author_ids: contributor._id }),
        published_count: await storage.articles.count({
            ...buildPublicFilter(),
            author_ids: contributor._id,
        }),
    })));

    return listResponse(res, { items, total: result.total, page: pagination.page, limit: pagination.limit });
}));

router.post("/contributors", requirePermission("contributor:manage"), asyncRoute(async (req, res) => {
    const contributor = await mutations.createContributor(req.body || {});
    await auditService.recordAudit({
        actor: req.admin,
        action: "contributor.created",
        entity_type: "contributor",
        entity_id: contributor._id,
        metadata: { name: contributor.name, slug: contributor.slug },
    });
    res.status(201).json({ data: admin.contributorAdmin(contributor) });
}));

router.patch("/contributors/:id", requirePermission("contributor:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "contributor")) return;

    const contributor = await mutations.updateContributor(req.params.id, req.body || {});
    await auditService.recordAudit({
        actor: req.admin,
        action: "contributor.updated",
        entity_type: "contributor",
        entity_id: contributor._id,
        metadata: { name: contributor.name, slug: contributor.slug },
    });
    res.json({ data: admin.contributorAdmin(contributor) });
}));

router.delete("/contributors/:id", requirePermission("contributor:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "contributor")) return;
    const reassignTo = String(req.query.reassign_to || req.body?.reassign_to || '').trim();
    const result = await deletionService.deleteContributor(req.params.id, req.admin, { reassignTo });
    res.json({ data: { deleted: true, id: req.params.id, reassignedArticles: result.reassignedArticles || 0, reassignedTo: result.reassignedTo || null } });
}));

/* =========================
   TOPICS
========================= */

router.get("/topics", requirePermission("content:read:own"), asyncRoute(async (req, res) => {
    const pagination = parsePagination(req);
    if (pagination.error) return badRequest(res, pagination.error);

    const result = await storage.topics.list({ ...pagination, sort: { name: 1 } });

    const items = await Promise.all(result.items.map(async (topic) => ({
        ...admin.topicAdmin(topic),
        article_count: await storage.articles.count({ topic_ids: topic._id }),
        published_count: await storage.articles.count({
            ...buildPublicFilter(),
            topic_ids: topic._id,
        }),
    })));

    return listResponse(res, { items, total: result.total, page: pagination.page, limit: pagination.limit });
}));

router.post("/topics", requirePermission("taxonomy:manage"), asyncRoute(async (req, res) => {
    const topic = await mutations.createTopic(req.body || {});
    await auditService.recordAudit({
        actor: req.admin,
        action: "topic.created",
        entity_type: "topic",
        entity_id: topic._id,
        metadata: { name: topic.name, slug: topic.slug },
    });
    res.status(201).json({ data: admin.topicAdmin(topic) });
}));

router.patch("/topics/:id", requirePermission("taxonomy:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "topic")) return;

    const topic = await mutations.updateTopic(req.params.id, req.body || {});
    await auditService.recordAudit({
        actor: req.admin,
        action: "topic.updated",
        entity_type: "topic",
        entity_id: topic._id,
        metadata: { name: topic.name, slug: topic.slug },
    });
    res.json({ data: admin.topicAdmin(topic) });
}));

router.delete("/topics/:id", requirePermission("taxonomy:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "topic")) return;
    const result = await deletionService.deleteTopic(req.params.id, req.admin);
    res.json({ data: { deleted: true, id: req.params.id, affectedArticles: result.affectedArticles, detachedChildren: result.detachedChildren } });
}));

/* =========================
   TAGS
========================= */

router.get("/tags", requirePermission("content:read:own"), asyncRoute(async (req, res) => {
    const pagination = parsePagination(req, { defaultLimit: 50 });
    if (pagination.error) return badRequest(res, pagination.error);

    const result = await storage.tags.list({ ...pagination, sort: { name: 1 } });

    const items = await Promise.all(result.items.map(async (tag) => ({
        ...admin.tagAdmin(tag),
        article_count: await storage.articles.count({ tag_ids: tag._id }),
        published_count: await storage.articles.count({
            ...buildPublicFilter(),
            tag_ids: tag._id,
        }),
    })));

    return listResponse(res, { items, total: result.total, page: pagination.page, limit: pagination.limit });
}));

router.post("/tags", requirePermission("taxonomy:manage"), asyncRoute(async (req, res) => {
    const tag = await mutations.createTag(req.body || {});
    await auditService.recordAudit({
        actor: req.admin,
        action: "tag.created",
        entity_type: "tag",
        entity_id: tag._id,
        metadata: { name: tag.name, slug: tag.slug },
    });
    res.status(201).json({ data: admin.tagAdmin(tag) });
}));

router.patch("/tags/:id", requirePermission("taxonomy:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "tag")) return;

    const tag = await mutations.updateTag(req.params.id, req.body || {});
    await auditService.recordAudit({
        actor: req.admin,
        action: "tag.updated",
        entity_type: "tag",
        entity_id: tag._id,
        metadata: { name: tag.name, slug: tag.slug },
    });
    res.json({ data: admin.tagAdmin(tag) });
}));

router.delete("/tags/:id", requirePermission("taxonomy:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "tag")) return;
    const result = await deletionService.deleteTag(req.params.id, req.admin);
    res.json({ data: { deleted: true, id: req.params.id, affectedArticles: result.affectedArticles } });
}));

/* =========================
   COLLECTIONS
========================= */

router.get("/collections", requirePermission("content:read:own"), asyncRoute(async (req, res) => {
    const pagination = parsePagination(req);
    if (pagination.error) return badRequest(res, pagination.error);

    const result = await storage.collections.list({ ...pagination, sort: { updated_at: -1 } });

    return listResponse(res, {
        items: result.items.map(admin.collectionAdmin),
        total: result.total,
        page: pagination.page,
        limit: pagination.limit,
    });
}));

router.post("/collections", requirePermission("collection:manage"), asyncRoute(async (req, res) => {
    const collection = await collectionService.createCollection(req.body || {}, req.admin);
    res.status(201).json({ data: admin.collectionAdmin(collection) });
}));

router.patch("/collections/:id", requirePermission("collection:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "collection")) return;
    const collection = await collectionService.updateCollection(req.params.id, req.body || {}, req.admin);
    res.json({ data: admin.collectionAdmin(collection) });
}));

router.post("/collections/:id/publish", requirePermission("collection:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "collection")) return;
    const collection = await collectionService.publishCollection(req.params.id, req.admin);
    res.json({ data: admin.collectionAdmin(collection) });
}));

router.post("/collections/:id/schedule", requirePermission("collection:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "collection")) return;
    const collection = await collectionService.scheduleCollection(req.params.id, req.admin, {
        scheduledAt: req.body?.scheduled_at,
    });
    res.json({ data: admin.collectionAdmin(collection) });
}));

router.post("/collections/:id/unpublish", requirePermission("collection:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "collection")) return;
    const collection = await collectionService.unpublishCollection(req.params.id, req.admin);
    res.json({ data: admin.collectionAdmin(collection) });
}));

router.post("/collections/:id/archive", requirePermission("collection:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "collection")) return;
    const collection = await collectionService.archiveCollection(req.params.id, req.admin);
    res.json({ data: admin.collectionAdmin(collection) });
}));

router.post("/collections/:id/restore", requirePermission("collection:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "collection")) return;
    const collection = await collectionService.restoreCollection(req.params.id, req.admin);
    res.json({ data: admin.collectionAdmin(collection) });
}));

router.delete("/collections/:id", requirePermission("collection:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "collection")) return;
    const result = await deletionService.deleteCollection(req.params.id, req.admin);
    res.json({ data: { deleted: true, id: req.params.id } });
}));

router.put("/collections/:id/articles", requirePermission("collection:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "collection")) return;

    const articleIds = Array.isArray(req.body?.article_ids) ? req.body.article_ids : null;
    if (!articleIds) return badRequest(res, "article_ids must be an array.");

    const collection = await setCollectionArticles(req.params.id, articleIds);

    await auditService.recordAudit({
        actor: req.admin,
        action: "collection.membership_updated",
        entity_type: "collection",
        entity_id: collection._id,
        metadata: { count: articleIds.length },
    });

    res.json({ data: admin.collectionAdmin(collection) });
}));

/* =========================
   MEDIA
========================= */

const buildMediaListFilter = (req) => {
    const requested = String(req.query.approval_status || req.query.status || "").trim().toLowerCase();
    let base;
    if (requested === "pending") base = { approval_status: "pending" };
    else if (requested === "rejected") base = { approval_status: "rejected" };
    else if (requested === "all") base = {};
    else {
        // Default: approved library + legacy records with no approval_status.
        base = {
            $or: [
                { approval_status: "approved" },
                { approval_status: { $exists: false } },
                { approval_status: null },
                { approval_status: "" },
            ],
        };
    }

    const and = [];
    if (Object.keys(base).length) and.push(base);

    const q = String(req.query.q || req.query.search || "").trim();
    if (q) {
        const safe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const rx = new RegExp(safe, "i");
        and.push({
            $or: [
                { alt: rx },
                { caption: rx },
                { credit: rx },
                { cloudinary_public_id: rx },
                { original_filename: rx },
                { source: rx },
                { folder: rx },
                { format: rx },
                { tags: rx },
            ],
        });
    }

    const source = String(req.query.source || "").trim();
    if (source) and.push({ source });

    if (!and.length) return {};
    if (and.length === 1) return and[0];
    return { $and: and };
};

const buildMediaSort = (req) => {
    const sort = String(req.query.sort || "").trim().toLowerCase();
    if (sort === "oldest" || sort === "created_asc") return { created_at: 1 };
    if (sort === "name_asc" || sort === "name") return { original_filename: 1, alt: 1, created_at: -1 };
    if (sort === "name_desc") return { original_filename: -1, alt: -1, created_at: -1 };
    return { created_at: -1 }; // newest default
};

async function findOrCreateMediaRecord(payload) {
    const publicId = String(payload?.cloudinary_public_id || "").trim();
    if (publicId) {
        const existing = await storage.media.findOne({ cloudinary_public_id: publicId });
        if (existing) return { media: existing, created: false };
    }
    try {
        const media = await mutations.createMedia(payload);
        return { media, created: true };
    } catch (err) {
        // Retry-safe duplicate handling (unique cloudinary_public_id)
        if (publicId && (err?.code === 11000 || /duplicate/i.test(String(err?.message || "")))) {
            const existing = await storage.media.findOne({ cloudinary_public_id: publicId });
            if (existing) return { media: existing, created: false };
        }
        throw err;
    }
}

router.get("/media", requirePermission("content:read:own"), asyncRoute(async (req, res) => {
    const pagination = parsePagination(req, { defaultLimit: 30 });
    if (pagination.error) return badRequest(res, pagination.error);

    const filter = buildMediaListFilter(req);
    const sort = buildMediaSort(req);
    const result = await storage.media.list({ ...pagination, filter, sort });

    return listResponse(res, {
        items: result.items.map(admin.mediaAdmin),
        total: result.total,
        page: pagination.page,
        limit: pagination.limit,
    });
}));

router.post("/media", requirePermission("media:manage"), asyncRoute(async (req, res) => {
    const payload = {
        ...req.body,
        approval_status: ["pending", "approved", "rejected"].includes(String(req.body?.approval_status || "").toLowerCase())
            ? String(req.body.approval_status).toLowerCase()
            : "approved",
        source: String(req.body?.source || "admin_manual").trim() || "admin_manual",
    };
    const { media, created } = await findOrCreateMediaRecord(payload);
    await auditService.recordAudit({
        actor: req.admin,
        action: created ? "media.registered" : "media.registered_duplicate",
        entity_type: "media",
        entity_id: media._id,
        metadata: { cloudinary_public_id: media.cloudinary_public_id, source: media.source, approval_status: media.approval_status },
    });
    res.status(created ? 201 : 200).json({ data: admin.mediaAdmin(media) });
}));

router.post("/media/upload", requirePermission("media:manage"), upload.single("image"), asyncRoute(async (req, res) => {
    if (!req.file) return badRequest(res, "An image is required.");

    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
        return res.status(503).json(errorBody("MEDIA_UNAVAILABLE", "Cloudinary is not configured."));
    }

    const result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            {
                folder: "foodways/editorial",
                resource_type: "image",
                agent: cloudinaryHttpsAgent,
            },
            (error, uploaded) => error ? reject(error) : resolve(uploaded)
        );
        streamifier.createReadStream(req.file.buffer).pipe(stream);
    });

    const { media, created } = await findOrCreateMediaRecord({
        cloudinary_public_id: result.public_id,
        secure_url: result.secure_url,
        url: result.url,
        resource_type: result.resource_type,
        format: result.format,
        width: result.width,
        height: result.height,
        bytes: result.bytes,
        folder: result.folder || "foodways/editorial",
        alt: req.body?.alt || "",
        caption: req.body?.caption || "",
        credit: req.body?.credit || "",
        original_filename: req.file.originalname || "",
        source: String(req.body?.source || "admin_upload").trim() || "admin_upload",
        uploaded_by: String(req.admin?.id || ""),
        uploaded_by_name: String(req.admin?.name || req.admin?.email || ""),
        approval_status: "pending",
    });

    await auditService.recordAudit({
        actor: req.admin,
        action: created ? "media.uploaded" : "media.uploaded_duplicate",
        entity_type: "media",
        entity_id: media._id,
        metadata: { cloudinary_public_id: media.cloudinary_public_id, source: media.source, approval_status: media.approval_status },
    });

    res.status(created ? 201 : 200).json({ data: admin.mediaAdmin(media), duplicate: !created });
}));

router.patch("/media/:id", requirePermission("media:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "media")) return;

    const media = await mutations.updateMedia(req.params.id, req.body || {});
    await auditService.recordAudit({
        actor: req.admin,
        action: "media.updated",
        entity_type: "media",
        entity_id: media._id,
        metadata: { cloudinary_public_id: media.cloudinary_public_id },
    });
    res.json({ data: admin.mediaAdmin(media) });
}));

router.post("/media/:id/approve", requirePermission("media:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "media")) return;
    const existing = await storage.media.findById(req.params.id);
    if (!existing) return notFound(res, "Media not found.");
    const media = await storage.media.updateById(req.params.id, {
        $set: {
            approval_status: "approved",
            reviewed_at: new Date(),
            reviewed_by: String(req.admin?.id || ""),
        },
    });
    await auditService.recordAudit({
        actor: req.admin,
        action: "media.approved",
        entity_type: "media",
        entity_id: media._id,
        metadata: { cloudinary_public_id: media.cloudinary_public_id },
    });
    res.json({ data: admin.mediaAdmin(media) });
}));

router.post("/media/:id/reject", requirePermission("media:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "media")) return;
    const existing = await storage.media.findById(req.params.id);
    if (!existing) return notFound(res, "Media not found.");
    const media = await storage.media.updateById(req.params.id, {
        $set: {
            approval_status: "rejected",
            reviewed_at: new Date(),
            reviewed_by: String(req.admin?.id || ""),
        },
    });
    await auditService.recordAudit({
        actor: req.admin,
        action: "media.rejected",
        entity_type: "media",
        entity_id: media._id,
        metadata: { cloudinary_public_id: media.cloudinary_public_id },
    });
    res.json({ data: admin.mediaAdmin(media) });
}));

/* =========================
   USERS
========================= */

router.get("/users", requirePermission("user:manage"), asyncRoute(async (req, res) => {
    const pagination = parsePagination(req);
    if (pagination.error) return badRequest(res, pagination.error);

    const result = await userService.listUsers(pagination);
    return listResponse(res, result);
}));

router.post("/users", requirePermission("user:manage"), asyncRoute(async (req, res) => {
    const result = await userService.createUser(req.body || {});

    await auditService.recordAudit({
        actor: req.admin,
        action: "user.created",
        entity_type: "user",
        entity_id: result.user.id,
        metadata: { role: result.user.role },
    });

    res.status(201).json({
        data: {
            user: result.user,
            temporary_password: result.temporary_password,
        },
    });
}));

router.patch("/users/:id/role", requirePermission("user:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "user")) return;
    if (String(req.params.id) === String(req.admin.id)) {
        return badRequest(res, "You cannot change your own role.");
    }

    const user = await userService.updateUserRole(req.params.id, req.body?.role);

    await auditService.recordAudit({
        actor: req.admin,
        action: "user.role_changed",
        entity_type: "user",
        entity_id: user.id,
        metadata: { role: user.role },
    });

    res.json({ data: user });
}));

router.patch("/users/:id/status", requirePermission("user:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "user")) return;
    if (String(req.params.id) === String(req.admin.id)) {
        return badRequest(res, "You cannot disable your own account.");
    }

    const user = await userService.updateUserStatus(req.params.id, req.body?.status);

    await auditService.recordAudit({
        actor: req.admin,
        action: "user.status_changed",
        entity_type: "user",
        entity_id: user.id,
        metadata: { status: user.status },
    });

    res.json({ data: user });
}));

router.post("/users/:id/reset-password", requirePermission("user:manage"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "user")) return;

    const result = await userService.resetUserPassword(req.params.id, req.body?.new_password || null);

    await auditService.recordAudit({
        actor: req.admin,
        action: "user.password_reset",
        entity_type: "user",
        entity_id: req.params.id,
        metadata: {},
    });

    res.json({ data: result });
}));

/* =========================
   AUDIT + SCHEDULER
========================= */

router.get("/audit", requirePermission("audit:read"), asyncRoute(async (req, res) => {
    const pagination = parsePagination(req, { defaultLimit: 50 });
    if (pagination.error) return badRequest(res, pagination.error);

    const result = await auditService.listAudit({
        ...pagination,
        action: req.query.action,
        entity_type: req.query.entity_type,
        entity_id: req.query.entity_id,
    });

    return listResponse(res, result);
}));

router.post("/schedule/run", requirePermission("content:publish"), asyncRoute(async (req, res) => {
    const result = await publishDueArticles();

    await auditService.recordAudit({
        actor: req.admin,
        action: "schedule.manual_run",
        entity_type: "system",
        entity_id: "scheduler",
        metadata: {
            published: result.published.length,
            failed: result.failed.length,
        },
    });

    res.json({ data: result });
}));

/* =========================
   RECIPE MANAGEMENT (admin)
========================= */
const recipeStorage = require("../services/storage");

const ALLOWED_RECIPE_CATEGORIES = [
    "desserts-baking",
    "burgers-sandwiches",
    "pizza",
    "pasta-noodles",
    "rice-grains",
    "soups-stews",
    "snacks-small-chops",
    "main-dishes",
    "breakfast",
    "drinks",
];
const LEGACY_CATEGORY_MAP = {
    "desserts": "desserts-baking",
    "burgers": "burgers-sandwiches",
    "pasta": "pasta-noodles",
    "pizza": "pizza",
    "salads": "salads", // legacy only; not active for new/edited published recipes
    "appetizers": "appetizers", // legacy only
};

function normalizeRecipeCategory(value) {
    const raw = String(value || "").trim().toLowerCase();
    if (!raw) return "";
    if (ALLOWED_RECIPE_CATEGORIES.includes(raw)) return raw;
    return LEGACY_CATEGORY_MAP[raw] || raw;
}

function isAllowedRecipeCategory(value) {
    return ALLOWED_RECIPE_CATEGORIES.includes(normalizeRecipeCategory(value));
}

function pickRecipeFields(body, { allowStatus = false } = {}) {
    const out = {};
    const set = (key, val) => { if (val !== undefined) out[key] = val; };
    if (body.name !== undefined) set("name", String(body.name || "").trim());
    if (body.category !== undefined) set("category", normalizeRecipeCategory(body.category));
    if (body.description !== undefined) set("description", String(body.description || "").trim());
    if (body.image !== undefined) set("image", String(body.image || "").trim());
    if (body.ingredients !== undefined) set("ingredients", Array.isArray(body.ingredients) ? body.ingredients.map(v => String(v).trim()).filter(Boolean) : []);
    if (body.instructions !== undefined) set("instructions", Array.isArray(body.instructions) ? body.instructions.map(v => String(v).trim()).filter(Boolean) : []);
    if (body.prep_time !== undefined || body.prepTime !== undefined) set("prep_time", String(body.prep_time ?? body.prepTime ?? "").trim());
    if (body.cook_time !== undefined || body.cookTime !== undefined) set("cook_time", String(body.cook_time ?? body.cookTime ?? "").trim());
    if (body.servings !== undefined) set("servings", String(body.servings || "").trim());
    if (body.calories !== undefined) set("calories", String(body.calories || "").trim());
    if (body.protein !== undefined) set("protein", String(body.protein || "").trim());
    if (body.carbs !== undefined) set("carbs", String(body.carbs || "").trim());
    if (body.fat !== undefined) set("fat", String(body.fat || "").trim());
    if (body.chef_tips !== undefined || body.chefTips !== undefined) set("chef_tips", String(body.chef_tips ?? body.chefTips ?? "").trim());
    if (body.slug !== undefined) set("slug", String(body.slug || "").trim().toLowerCase());
    if (allowStatus && body.status !== undefined) set("status", String(body.status || "").trim().toLowerCase());
    return out;
}

function validateRecipePayload(data, { partial = false } = {}) {
    const errors = [];
    if (!partial || data.name !== undefined) { if (!data.name) errors.push("name is required"); }
    if (!partial || data.category !== undefined) {
        if (!data.category) errors.push("category is required");
        else if (!isAllowedRecipeCategory(data.category)) errors.push("category must be one of: " + ALLOWED_RECIPE_CATEGORIES.join(", "));
    }
    if (!partial || data.ingredients !== undefined) { if (!Array.isArray(data.ingredients) || data.ingredients.length === 0) errors.push("ingredients must be a non-empty array"); }
    if (!partial || data.instructions !== undefined) { if (!Array.isArray(data.instructions) || data.instructions.length === 0) errors.push("instructions must be a non-empty array"); }
    if (data.slug !== undefined && data.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug)) errors.push("slug must be lowercase kebab-case");
    return errors;
}

function slugifyRecipeName(name = "") {
    return String(name).toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

router.get("/recipes", requirePermission("content:read:any"), asyncRoute(async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const status = String(req.query.status || "").trim().toLowerCase();
    const result = await recipeStorage.getRecipes({ filter: {}, page, limit });
    let recipes = result.recipes || [];
    if (status) recipes = recipes.filter(r => String(r.status || "published").toLowerCase() === status);
    res.json({ data: { ...result, recipes } });
}));

/* =========================
   STATIC PAGES (Phase 8.5)
========================= */

router.get("/static-pages", requirePermission("content:read:any"), asyncRoute(async (req, res) => {
    const pagination = parsePagination(req);
    if (pagination.error) return badRequest(res, pagination.error);
    const status = req.query.status ? String(req.query.status) : undefined;
    const q = req.query.q ? String(req.query.q) : undefined;
    const result = await staticPageService.listPages({ ...pagination, status, q }, req.admin);
    return listResponse(res, result);
}));

router.post("/static-pages", requirePermission("content:edit:any"), asyncRoute(async (req, res) => {
    const page = await staticPageService.createDraft(req.body || {}, req.admin);
    return res.status(201).json({ data: page });
}));

router.get("/static-pages/:id", requirePermission("content:read:any"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "static page")) return;
    const page = await staticPageService.getAdminPageById(req.params.id, req.admin);
    return res.json({ data: page });
}));

router.put("/static-pages/:id", requirePermission("content:edit:any"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "static page")) return;
    const page = await staticPageService.updateDraft(req.params.id, req.body || {}, req.admin, {
        expectedRevision: req.body?.expected_revision,
    });
    return res.json({ data: page });
}));

router.post("/static-pages/:id/publish", requirePermission("content:publish"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "static page")) return;
    const page = await staticPageService.publishPage(req.params.id, req.admin, {
        expectedRevision: req.body?.expected_revision,
    });
    return res.json({ data: page });
}));

router.post("/static-pages/:id/unpublish", requirePermission("content:publish"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "static page")) return;
    const page = await staticPageService.unpublishPage(req.params.id, req.admin, {
        expectedRevision: req.body?.expected_revision,
    });
    return res.json({ data: page });
}));

router.get("/static-pages/:id/revisions", requirePermission("content:read:any"), asyncRoute(async (req, res) => {
    if (!requireObjectId(req, res, "static page")) return;
    const pagination = parsePagination(req);
    if (pagination.error) return badRequest(res, pagination.error);
    const result = await staticPageService.listRevisions(req.params.id, req.admin, pagination);
    return listResponse(res, result);
}));

/* =========================
   SITE SETTINGS (Phase 8.2)
========================= */

router.get("/settings", requirePermission("settings:manage"), asyncRoute(async (_req, res) => {
    const settings = await siteSettingsService.getSettings();
    res.json({ data: settings });
}));

router.put("/settings", requirePermission("settings:manage"), asyncRoute(async (req, res) => {
    const payload = req.body && typeof req.body === "object" ? req.body : {};
    const settings = await siteSettingsService.saveSettings(payload, {
        actor: req.admin,
        partial: true,
    });
    res.json({ data: settings });
}));

router.get("/recipe-submissions", requirePermission("content:review"), asyncRoute(async (_req, res) => {
    const submissions = await recipeStorage.getSubmissions();
    res.json({ data: Array.isArray(submissions) ? submissions : [] });
}));

router.post("/recipes", requirePermission("content:create"), asyncRoute(async (req, res) => {
    const data = pickRecipeFields(req.body, { allowStatus: true });
    if (!data.slug && data.name) data.slug = slugifyRecipeName(data.name);
    const errors = validateRecipePayload(data, { partial: false });
    if (errors.length) return badRequest(res, errors.join("; "));
    const status = ["draft", "pending_review", "published", "archived"].includes(data.status) ? data.status : "draft";
    if (status === "published" && !can(req.admin?.role, "content:publish")) return res.status(403).json(errorBody("FORBIDDEN", "Forbidden"));
    const recipe = { id: require("crypto").randomUUID(), ...data, status, created_at: new Date().toISOString() };
    const created = await recipeStorage.createRecipe(recipe);
    await auditService.recordAudit({ actor: req.admin, action: "recipe.created", entity_type: "recipe", entity_id: recipe.id, metadata: { status, category: recipe.category } });
    res.status(201).json({ data: created });
}));

router.patch("/recipes/:id", requirePermission("content:edit:any"), asyncRoute(async (req, res) => {
    const id = String(req.params.id || "").trim();
    if (!id) return badRequest(res, "Recipe id is required.");
    const data = pickRecipeFields(req.body, { allowStatus: true });
    const errors = validateRecipePayload(data, { partial: true });
    if (errors.length) return badRequest(res, errors.join("; "));
    if (data.status && ["published", "archived"].includes(data.status) && !can(req.admin?.role, "content:publish")) return res.status(403).json(errorBody("FORBIDDEN", "Forbidden"));
    const updated = await recipeStorage.updateRecipe(id, data);
    if (!updated) return notFound(res, "Recipe not found.");
    await auditService.recordAudit({ actor: req.admin, action: "recipe.updated", entity_type: "recipe", entity_id: id, metadata: { fields: Object.keys(data) } });
    res.json({ data: updated });
}));

router.patch("/recipe-submissions/:id", requirePermission("content:review"), asyncRoute(async (req, res) => {
    const id = String(req.params.id || "").trim();
    if (!id) return badRequest(res, "Submission id is required.");
    const data = pickRecipeFields(req.body, { allowStatus: false });
    const errors = validateRecipePayload(data, { partial: true });
    if (errors.length) return badRequest(res, errors.join("; "));
    const updated = await recipeStorage.updateSubmission(id, data);
    if (!updated) return notFound(res, "Submission not found.");
    await auditService.recordAudit({ actor: req.admin, action: "recipe_submission.updated", entity_type: "recipe_submission", entity_id: id, metadata: { fields: Object.keys(data) } });
    res.json({ data: updated });
}));

router.post("/recipes/:id/archive", requirePermission("content:archive"), asyncRoute(async (req, res) => {
    const id = String(req.params.id || "").trim();
    const updated = await recipeStorage.updateRecipe(id, { status: "archived" });
    if (!updated) return notFound(res, "Recipe not found.");
    await auditService.recordAudit({ actor: req.admin, action: "recipe.archived", entity_type: "recipe", entity_id: id });
    res.json({ data: updated });
}));

router.post("/recipes/:id/restore", requirePermission("content:archive"), asyncRoute(async (req, res) => {
    const id = String(req.params.id || "").trim();
    const updated = await recipeStorage.updateRecipe(id, { status: "published" });
    if (!updated) return notFound(res, "Recipe not found.");
    await auditService.recordAudit({ actor: req.admin, action: "recipe.restored", entity_type: "recipe", entity_id: id });
    res.json({ data: updated });
}));

router.use((error, _req, res, _next) => {
    console.error("Editorial admin API error:", error);

    if (error.name === "ValidationError") {
        return res.status(400).json(errorBody("VALIDATION_ERROR", error.message));
    }

    if (error.code === "LIMIT_FILE_SIZE") {
        return badRequest(res, "Image must be 8MB or smaller.");
    }

    if (error.status) {
        const body = errorBody(error.code || "REQUEST_FAILED", error.message);
        if (error.details) body.error.details = error.details;
        return res.status(error.status).json(body);
    }

    return res.status(500).json(errorBody("INTERNAL_ERROR", "Internal server error."));
});

module.exports = router;
