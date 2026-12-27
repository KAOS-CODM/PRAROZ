const {
    Article,
    Contributor,
    Topic,
    Collection,
    Tag,
    Media,
    User,
    ArticleRevision,
    AuditLog,
    SiteSetting,
    StaticPage,
    StaticPageRevision,
} = require("../../models");

const { createRepository } = require("./repository");

const articles = createRepository({
    model: Article,
    collection: "articles",
    defaultSort: { published_at: -1, created_at: -1 },
});

const contributors = createRepository({
    model: Contributor,
    collection: "contributors",
    defaultSort: { name: 1 },
});

const topics = createRepository({
    model: Topic,
    collection: "topics",
    defaultSort: { name: 1 },
});

const collections = createRepository({
    model: Collection,
    collection: "collections",
    defaultSort: { published_at: -1, name: 1 },
});

const tags = createRepository({
    model: Tag,
    collection: "tags",
    defaultSort: { name: 1 },
});

const media = createRepository({
    model: Media,
    collection: "media",
    defaultSort: { created_at: -1 },
    uniqueFields: ["cloudinary_public_id"],
});

const users = createRepository({
    model: User,
    collection: "users",
    defaultSort: { name: 1 },
    uniqueFields: ["email"],
});

const revisions = createRepository({
    model: ArticleRevision,
    collection: "article_revisions",
    defaultSort: { created_at: -1 },
});

const auditLogs = createRepository({
    model: AuditLog,
    collection: "audit_logs",
    defaultSort: { created_at: -1 },
});

const siteSettings = createRepository({
    model: SiteSetting,
    collection: "site_settings",
    defaultSort: { created_at: -1 },
    uniqueFields: ["key"],
});

const staticPages = createRepository({
    model: StaticPage,
    collection: "static_pages",
    defaultSort: { updated_at: -1, created_at: -1 },
    uniqueFields: ["slug"],
});

const staticPageRevisions = createRepository({
    model: StaticPageRevision,
    collection: "static_page_revisions",
    defaultSort: { created_at: -1 },
});

module.exports = {
    articles,
    contributors,
    topics,
    collections,
    tags,
    media,
    users,
    revisions,
    auditLogs,
    siteSettings,
    staticPages,
    staticPageRevisions,
};
