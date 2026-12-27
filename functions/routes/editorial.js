const express = require("express");
const Article = require("../models/Article");
const { SLUG_PATTERN } = require("../models/editorialFields");
const queries = require("../services/editorial/contentQueries");
const siteSettingsService = require("../services/siteSettingsService");

const router = express.Router();

const asyncRoute = (handler) => (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);

const errorBody = (code, message) => ({
    error: { code, message },
});

const badRequest = (res, message) =>
    res.status(400).json(errorBody("BAD_REQUEST", message));

const notFound = (res, label = "Content") =>
    res.status(404).json(errorBody("NOT_FOUND", `${label} not found.`));

const parsePagination = (req, { maxLimit = 50, defaultLimit = 10 } = {}) => {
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

const optionalSlug = (value) => {
    if (value === undefined) return { value: undefined };
    if (typeof value !== "string" || !SLUG_PATTERN.test(value)) {
        return { error: "Slug filters must use lowercase letters, numbers and single hyphens." };
    }
    return { value };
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

router.get("/articles", asyncRoute(async (req, res) => {
    const pagination = parsePagination(req);
    if (pagination.error) return badRequest(res, pagination.error);

    const topic = optionalSlug(req.query.topic);
    const tag = optionalSlug(req.query.tag);
    const collection = optionalSlug(req.query.collection);

    for (const value of [topic, tag, collection]) {
        if (value.error) return badRequest(res, value.error);
    }

    const format = req.query.format;
    if (format && !Article.CONTENT_FORMATS.includes(format)) {
        return badRequest(res, "Unknown article format.");
    }

    let featured;
    if (req.query.featured !== undefined) {
        if (!["true", "false"].includes(req.query.featured)) {
            return badRequest(res, "featured must be true or false.");
        }
        featured = req.query.featured === "true";
    }

    const result = await queries.listArticles({
        page: pagination.page,
        limit: pagination.limit,
        topic: topic.value,
        tag: tag.value,
        collection: collection.value,
        format,
        featured,
    });

    return listResponse(res, result);
}));

router.get("/articles/:slug", asyncRoute(async (req, res) => {
    if (!SLUG_PATTERN.test(req.params.slug)) return badRequest(res, "Invalid article slug.");

    const article = await queries.getArticleBySlug(req.params.slug);
    if (!article) return notFound(res, "Article");

    return res.json({ data: article });
}));

router.get("/topics", asyncRoute(async (req, res) => {
    const pagination = parsePagination(req, { maxLimit: 100 });
    if (pagination.error) return badRequest(res, pagination.error);

    const result = await queries.listTopics(pagination);
    return listResponse(res, result);
}));

router.get("/topics/:slug", asyncRoute(async (req, res) => {
    if (!SLUG_PATTERN.test(req.params.slug)) return badRequest(res, "Invalid topic slug.");

    const topic = await queries.getTopicBySlug(req.params.slug);
    if (!topic) return notFound(res, "Topic");

    return res.json({ data: topic });
}));

router.get("/contributors", asyncRoute(async (req, res) => {
    const pagination = parsePagination(req, { maxLimit: 100 });
    if (pagination.error) return badRequest(res, pagination.error);

    const result = await queries.listContributors(pagination);
    return listResponse(res, result);
}));

router.get("/contributors/:slug", asyncRoute(async (req, res) => {
    if (!SLUG_PATTERN.test(req.params.slug)) return badRequest(res, "Invalid contributor slug.");

    const contributor = await queries.getContributorBySlug(req.params.slug);
    if (!contributor) return notFound(res, "Contributor");

    return res.json({ data: contributor });
}));

router.get("/collections", asyncRoute(async (req, res) => {
    const pagination = parsePagination(req, { maxLimit: 100 });
    if (pagination.error) return badRequest(res, pagination.error);

    const result = await queries.listCollections(pagination);
    return listResponse(res, result);
}));

router.get("/collections/:slug", asyncRoute(async (req, res) => {
    if (!SLUG_PATTERN.test(req.params.slug)) return badRequest(res, "Invalid collection slug.");

    const collection = await queries.getCollectionBySlug(req.params.slug);
    if (!collection) return notFound(res, "Collection");

    return res.json({ data: collection });
}));

router.get("/tags", asyncRoute(async (req, res) => {
    const pagination = parsePagination(req, { maxLimit: 100, defaultLimit: 50 });
    if (pagination.error) return badRequest(res, pagination.error);

    const result = await queries.listTags(pagination);
    return listResponse(res, result);
}));

/* =========================
   PUBLIC SITE SETTINGS
========================= */

router.get("/public/site-settings", asyncRoute(async (_req, res) => {
    const settings = await siteSettingsService.getPublicSettings();
    res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    return res.json({ data: settings });
}));

router.use((error, _req, res, _next) => {
    console.error("Editorial API error:", error);

    if (error.status && error.status < 500) {
        return res.status(error.status).json(errorBody(error.code || "BAD_REQUEST", error.message));
    }

    return res.status(500).json(errorBody("INTERNAL_ERROR", "Internal server error."));
});

module.exports = router;
