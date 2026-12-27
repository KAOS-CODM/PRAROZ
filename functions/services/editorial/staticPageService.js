const { randomUUID } = require("crypto");
const storage = require("./editorialStorage");
const auditService = require("./auditService");
const { can, assertCan } = require("./permissions");
const { SLUG_PATTERN } = require("../../models/editorialFields");

const STATIC_PAGE_STATUSES = ["draft", "published"];
const STATIC_BLOCK_TYPES = ["paragraph", "heading", "image", "quote", "list", "callout", "link"];

const serviceError = (message, code, status = 400) => {
    const error = new Error(message);
    error.code = code;
    error.status = status;
    return error;
};

const notFound = () => serviceError("Static page not found.", "NOT_FOUND", 404);
const forbidden = () => serviceError("You do not have permission to perform this action.", "FORBIDDEN", 403);
const conflict = () => serviceError("This static page was updated by someone else. Reload before saving.", "REVISION_CONFLICT", 409);

function slugify(value = "") {
    return String(value)
        .trim()
        .toLowerCase()
        .replace(/['"]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .replace(/-{2,}/g, "-");
}

function ensureSlug(value, fallback = "") {
    const slug = slugify(value || fallback);
    if (!slug || !SLUG_PATTERN.test(slug)) {
        throw serviceError("A valid slug is required.", "INVALID_SLUG", 400);
    }
    return slug;
}

function asTrimmedString(value, { max = 500, allowEmpty = true } = {}) {
    if (value === null || value === undefined) return "";
    if (typeof value !== "string") throw serviceError("Expected a string value.", "INVALID_VALUE", 400);
    const trimmed = value.trim();
    if (!allowEmpty && !trimmed) throw serviceError("Value cannot be empty.", "INVALID_VALUE", 400);
    return trimmed.slice(0, max);
}

function asOptionalUrl(value, { max = 500 } = {}) {
    const raw = asTrimmedString(value, { max, allowEmpty: true });
    if (!raw) return "";
    if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
    try {
        const url = new URL(raw);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error("bad protocol");
        return url.toString();
    } catch {
        throw serviceError("URL must be a valid absolute URL or site path.", "INVALID_URL", 400);
    }
}

function stripUnsafeText(value, { max = 5000 } = {}) {
    const text = asTrimmedString(value, { max, allowEmpty: true });
    // No HTML/script blocks; keep plain text content.
    if (/<\s*script\b/i.test(text)) throw serviceError("Script content is not allowed.", "UNSAFE_CONTENT", 400);
    if (/\son\w+\s*=/i.test(text)) throw serviceError("Inline event handlers are not allowed.", "UNSAFE_CONTENT", 400);
    if (/javascript:/i.test(text)) throw serviceError("JavaScript URLs are not allowed.", "UNSAFE_CONTENT", 400);
    return text;
}

function normalizeBlock(input, index = 0) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw serviceError("Each content block must be an object.", "INVALID_BLOCK", 400);
    }

    const type = asTrimmedString(input.type, { max: 40, allowEmpty: false });
    if (!STATIC_BLOCK_TYPES.includes(type)) {
        throw serviceError(`Unsupported block type: ${type}`, "INVALID_BLOCK_TYPE", 400);
    }

    const base = {
        type,
        order: Number.isFinite(Number(input.order)) ? Math.max(0, Math.round(Number(input.order))) : index,
    };

    switch (type) {
        case "paragraph":
            return { ...base, text: stripUnsafeText(input.text, { max: 5000 }), level: undefined, media_id: null, caption: "", credit: "", items: [], url: "", label: "", attribution: "", variant: "" };
        case "heading": {
            const level = [2, 3, 4].includes(Number(input.level)) ? Number(input.level) : 2;
            return { ...base, text: stripUnsafeText(input.text, { max: 300 }), level, media_id: null, caption: "", credit: "", items: [], url: "", label: "", attribution: "", variant: "" };
        }
        case "image":
            if (!input.media_id || typeof input.media_id !== "string") {
                throw serviceError("Image blocks require a media reference.", "INVALID_BLOCK", 400);
            }
            return { ...base, text: "", level: undefined, media_id: String(input.media_id), caption: stripUnsafeText(input.caption, { max: 500 }), credit: stripUnsafeText(input.credit, { max: 200 }), items: [], url: "", label: "", attribution: "", variant: "" };
        case "quote":
            return { ...base, text: stripUnsafeText(input.text, { max: 2000 }), level: undefined, media_id: null, caption: "", credit: "", items: [], url: "", label: "", attribution: stripUnsafeText(input.attribution, { max: 200 }), variant: "" };
        case "list": {
            const items = Array.isArray(input.items) ? input.items : [];
            const clean = items.map((item) => stripUnsafeText(item, { max: 500 })).filter(Boolean);
            if (!clean.length) throw serviceError("List blocks require at least one item.", "INVALID_BLOCK", 400);
            return { ...base, text: "", level: undefined, media_id: null, caption: "", credit: "", items: clean.slice(0, 50), url: "", label: "", attribution: "", variant: "" };
        }
        case "callout": {
            const variant = ["note", "info", "warning", ""].includes(String(input.variant || "")) ? String(input.variant || "") : "note";
            return { ...base, text: stripUnsafeText(input.text, { max: 2000 }), level: undefined, media_id: null, caption: "", credit: "", items: [], url: "", label: asTrimmedString(input.label, { max: 120 }), attribution: "", variant };
        }
        case "link":
            return {
                ...base,
                text: stripUnsafeText(input.text, { max: 300 }),
                level: undefined,
                media_id: null,
                caption: "",
                credit: "",
                items: [],
                url: asOptionalUrl(input.url, { max: 500 }),
                label: asTrimmedString(input.label, { max: 200 }),
                attribution: "",
                variant: "",
            };
        default:
            throw serviceError(`Unsupported block type: ${type}`, "INVALID_BLOCK_TYPE", 400);
    }
}

function normalizeBlocks(value) {
    if (value === undefined) return undefined;
    if (!Array.isArray(value)) throw serviceError("content_blocks must be an array.", "INVALID_BLOCKS", 400);
    return value.map((block, index) => normalizeBlock(block, index)).map((block, index) => ({ ...block, order: index }));
}

function normalizePageInput(input = {}, { partial = false } = {}) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw serviceError("Static page payload must be an object.", "INVALID_PAYLOAD", 400);
    }

    const data = {};

    if (!partial || Object.prototype.hasOwnProperty.call(input, "title")) {
        const title = asTrimmedString(input.title, { max: 200, allowEmpty: partial });
        if (!partial && !title) throw serviceError("Title is required.", "INVALID_TITLE", 400);
        if (title || !partial) data.title = title;
    }

    if (!partial || Object.prototype.hasOwnProperty.call(input, "slug") || Object.prototype.hasOwnProperty.call(input, "title")) {
        const sourceSlug = input.slug !== undefined ? input.slug : (input.title || "");
        if (!partial || input.slug !== undefined || (!partial && input.title)) {
            data.slug = ensureSlug(sourceSlug, input.title || "");
        }
    }

    if (!partial || Object.prototype.hasOwnProperty.call(input, "excerpt")) {
        data.excerpt = stripUnsafeText(input.excerpt, { max: 500 });
    }

    if (!partial || Object.prototype.hasOwnProperty.call(input, "content_blocks")) {
        const blocks = normalizeBlocks(input.content_blocks ?? (partial ? undefined : []));
        if (blocks !== undefined) data.content_blocks = blocks;
    }

    if (!partial || Object.prototype.hasOwnProperty.call(input, "featured_media_id")) {
        const mediaId = input.featured_media_id;
        data.featured_media_id = mediaId ? String(mediaId) : null;
    }

    if (!partial || Object.prototype.hasOwnProperty.call(input, "seo_title")) data.seo_title = asTrimmedString(input.seo_title, { max: 70 });
    if (!partial || Object.prototype.hasOwnProperty.call(input, "seo_description")) data.seo_description = asTrimmedString(input.seo_description, { max: 180 });
    if (!partial || Object.prototype.hasOwnProperty.call(input, "canonical_url")) data.canonical_url = asOptionalUrl(input.canonical_url, { max: 500 });
    if (!partial || Object.prototype.hasOwnProperty.call(input, "social_image_url")) data.social_image_url = asOptionalUrl(input.social_image_url, { max: 500 });

    if (Object.prototype.hasOwnProperty.call(input, "status")) {
        const status = asTrimmedString(input.status, { max: 30 });
        if (!STATIC_PAGE_STATUSES.includes(status)) {
            throw serviceError("Status must be draft or published.", "INVALID_STATUS", 400);
        }
        data.status = status;
    }

    return data;
}

function canManage(actor) {
    return can(actor?.role, "content:edit:any") || can(actor?.role, "settings:manage");
}

function canPublish(actor) {
    return can(actor?.role, "content:publish") || can(actor?.role, "settings:manage");
}

function canReadAdmin(actor) {
    return can(actor?.role, "content:read:any") || can(actor?.role, "settings:manage");
}

function assertManage(actor) {
    if (!canManage(actor)) throw forbidden();
}
function assertPublish(actor) {
    if (!canPublish(actor)) throw forbidden();
}
function assertReadAdmin(actor) {
    if (!canReadAdmin(actor)) throw forbidden();
}

function snapshotOf(page) {
    return JSON.parse(JSON.stringify(page));
}

async function createRevision(page, actor, note = "") {
    if (!page?._id) return null;
    const revision = Number(page.revision || 0);
    if (revision < 1) return null;

    const existing = await storage.staticPageRevisions.findOne({ page_id: page._id, revision });
    if (existing) return existing;

    return storage.staticPageRevisions.create({
        page_id: page._id,
        revision,
        snapshot: snapshotOf(page),
        editor_id: String(actor?.id || "admin"),
        editor_name: actor?.name || "Administrator",
        editor_role: actor?.role || "administrator",
        note: note || "",
    });
}

function toPublicPage(page) {
    if (!page) return null;
    return {
        id: String(page._id || ""),
        title: page.title || "",
        slug: page.slug || "",
        excerpt: page.excerpt || "",
        content_blocks: Array.isArray(page.content_blocks) ? page.content_blocks : [],
        featured_media_id: page.featured_media_id ? String(page.featured_media_id) : null,
        status: page.status,
        published_at: page.published_at || null,
        seo_title: page.seo_title || "",
        seo_description: page.seo_description || "",
        canonical_url: page.canonical_url || "",
        social_image_url: page.social_image_url || "",
        created_at: page.created_at || null,
        updated_at: page.updated_at || null,
    };
}

function toAdminPage(page) {
    if (!page) return null;
    return {
        ...toPublicPage(page),
        created_by: page.created_by || "",
        updated_by: page.updated_by || "",
        revision: Number(page.revision || 0),
    };
}

async function getAdminPageById(id, actor) {
    assertReadAdmin(actor);
    const page = await storage.staticPages.findById(id);
    if (!page) throw notFound();
    return toAdminPage(page);
}

async function getPageBySlug(slug, { publishedOnly = true } = {}) {
    const safeSlug = ensureSlug(slug);
    const page = await storage.staticPages.findOne({ slug: safeSlug });
    if (!page) return null;
    if (publishedOnly && page.status !== "published") return null;
    return publishedOnly ? toPublicPage(page) : toAdminPage(page);
}

async function listPages({ page = 1, limit = 20, status, q } = {}, actor) {
    assertReadAdmin(actor);
    const filter = {};
    if (status) {
        if (!STATIC_PAGE_STATUSES.includes(status)) throw serviceError("Invalid status filter.", "INVALID_STATUS", 400);
        filter.status = status;
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const search = asTrimmedString(q, { max: 120 }).toLowerCase();

    // Manual q filtering for cross-store compatibility (fallback repository has no $regex/$or).
    if (search) {
        const all = await storage.staticPages.list({
            filter,
            page: 1,
            limit: 1000,
            sort: { updated_at: -1, created_at: -1 },
        });
        const filtered = (all.items || []).filter((row) => {
            const hay = `${row.title || ""} ${row.slug || ""} ${row.excerpt || ""}`.toLowerCase();
            return hay.includes(search);
        });
        const total = filtered.length;
        const start = (safePage - 1) * safeLimit;
        const items = filtered.slice(start, start + safeLimit).map(toAdminPage);
        return { items, total, page: safePage, limit: safeLimit };
    }

    const result = await storage.staticPages.list({
        filter,
        page: safePage,
        limit: safeLimit,
        sort: { updated_at: -1, created_at: -1 },
    });

    return { items: result.items.map(toAdminPage), total: result.total, page: safePage, limit: safeLimit };
}

async function createDraft(input, actor) {
    assertManage(actor);
    const data = normalizePageInput(input, { partial: false });
    const now = new Date().toISOString();

    const existing = await storage.staticPages.findOne({ slug: data.slug });
    if (existing) throw serviceError("A static page with this slug already exists.", "DUPLICATE_SLUG", 409);

    const created = await storage.staticPages.create({
        ...data,
        status: "draft",
        published_at: null,
        revision: 1,
        created_by: String(actor?.id || "admin"),
        updated_by: String(actor?.id || "admin"),
        created_at: now,
        updated_at: now,
    });

    await createRevision(created, actor, "Static page created");
    await auditService.recordAudit({
        actor,
        action: "static_page.created",
        entity_type: "static_page",
        entity_id: created._id,
        metadata: { slug: created.slug, status: created.status },
    });

    return toAdminPage(created);
}

async function updateDraft(id, input, actor, { expectedRevision } = {}) {
    assertManage(actor);
    const current = await storage.staticPages.findById(id);
    if (!current) throw notFound();

    if (expectedRevision !== undefined && Number(expectedRevision) !== Number(current.revision)) {
        throw conflict();
    }

    if (input && typeof input === "object" && Object.prototype.hasOwnProperty.call(input, "status")) {
        throw serviceError("Use publish/unpublish actions to change static page status.", "INVALID_STATUS_CHANGE", 400);
    }

    const data = normalizePageInput(input, { partial: true });
    if (data.slug && data.slug !== current.slug) {
        const existing = await storage.staticPages.findOne({ slug: data.slug });
        if (existing && String(existing._id) !== String(id)) {
            throw serviceError("A static page with this slug already exists.", "DUPLICATE_SLUG", 409);
        }
    }

    const next = {
        ...data,
        updated_by: String(actor?.id || "admin"),
        updated_at: new Date().toISOString(),
        revision: Number(current.revision || 0) + 1,
    };

    // Preserve published state/content lifecycle; published pages remain published unless explicitly unpublished.
    if (current.status === "published") {
        next.status = "published";
        next.published_at = current.published_at || new Date().toISOString();
    }

    const updated = await storage.staticPages.updateById(id, { $set: next });
    if (!updated) throw notFound();

    await createRevision(updated, actor, "Static page updated");
    await auditService.recordAudit({
        actor,
        action: "static_page.updated",
        entity_type: "static_page",
        entity_id: id,
        metadata: { slug: updated.slug, status: updated.status, revision: updated.revision },
    });

    return toAdminPage(updated);
}

async function publishPage(id, actor, { expectedRevision } = {}) {
    assertPublish(actor);
    const current = await storage.staticPages.findById(id);
    if (!current) throw notFound();
    if (expectedRevision !== undefined && Number(expectedRevision) !== Number(current.revision)) {
        throw conflict();
    }

    const now = new Date().toISOString();
    const updated = await storage.staticPages.updateById(id, {
        $set: {
            status: "published",
            published_at: current.published_at || now,
            updated_by: String(actor?.id || "admin"),
            updated_at: now,
            revision: Number(current.revision || 0) + 1,
        },
    });
    if (!updated) throw notFound();

    await createRevision(updated, actor, "Static page published");
    await auditService.recordAudit({
        actor,
        action: "static_page.published",
        entity_type: "static_page",
        entity_id: id,
        metadata: { slug: updated.slug, revision: updated.revision },
    });
    return toAdminPage(updated);
}

async function unpublishPage(id, actor, { expectedRevision } = {}) {
    assertPublish(actor);
    const current = await storage.staticPages.findById(id);
    if (!current) throw notFound();
    if (expectedRevision !== undefined && Number(expectedRevision) !== Number(current.revision)) {
        throw conflict();
    }

    const now = new Date().toISOString();
    const updated = await storage.staticPages.updateById(id, {
        $set: {
            status: "draft",
            updated_by: String(actor?.id || "admin"),
            updated_at: now,
            revision: Number(current.revision || 0) + 1,
        },
    });
    if (!updated) throw notFound();

    await createRevision(updated, actor, "Static page unpublished");
    await auditService.recordAudit({
        actor,
        action: "static_page.unpublished",
        entity_type: "static_page",
        entity_id: id,
        metadata: { slug: updated.slug, revision: updated.revision },
    });
    return toAdminPage(updated);
}

async function listPublishedPages({ page = 1, limit = 20 } = {}) {
    const result = await storage.staticPages.list({
        filter: { status: "published" },
        page,
        limit,
        sort: { published_at: -1, updated_at: -1 },
    });
    return { items: result.items.map(toPublicPage), total: result.total, page, limit };
}

async function listRevisions(pageId, actor, { page = 1, limit = 20 } = {}) {
    assertReadAdmin(actor);
    const result = await storage.staticPageRevisions.list({
        filter: { page_id: pageId },
        page,
        limit,
        sort: { revision: -1 },
    });
    return {
        items: result.items.map((item) => ({
            id: String(item._id),
            page_id: String(item.page_id),
            revision: item.revision,
            editor_name: item.editor_name,
            editor_role: item.editor_role,
            note: item.note,
            created_at: item.created_at,
        })),
        total: result.total,
        page,
        limit,
    };
}

module.exports = {
    STATIC_PAGE_STATUSES,
    STATIC_BLOCK_TYPES,
    slugify,
    ensureSlug,
    normalizeBlocks,
    normalizePageInput,
    getAdminPageById,
    getPageBySlug,
    listPages,
    listPublishedPages,
    createDraft,
    updateDraft,
    publishPage,
    unpublishPage,
    createRevision,
    listRevisions,
    toPublicPage,
    toAdminPage,
};
