const storage = require("./editorialStorage");

function snapshotOf(article) {
    return JSON.parse(JSON.stringify(article));
}

async function createRevision(article, editor, note = "") {
    if (!article?._id) return null;

    const revision = Number(article.revision || 0);
    if (revision < 1) return null;

    const existing = await storage.revisions.findOne({
        article_id: article._id,
        revision,
    });

    if (existing) return existing;

    return storage.revisions.create({
        article_id: article._id,
        revision,
        snapshot: snapshotOf(article),
        editor_id: String(editor?.id || "admin"),
        editor_name: editor?.name || "Administrator",
        editor_role: editor?.role || "administrator",
        note: note || "",
    });
}

async function listRevisions(articleId, { page = 1, limit = 20 } = {}) {
    const result = await storage.revisions.list({
        filter: { article_id: articleId },
        page,
        limit,
        sort: { revision: -1 },
    });

    return {
        items: result.items.map((item) => ({
            id: String(item._id),
            article_id: String(item.article_id),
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

async function getRevision(id) {
    return storage.revisions.findById(id);
}

module.exports = {
    createRevision,
    listRevisions,
    getRevision,
};
