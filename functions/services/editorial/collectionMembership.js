const storage = require("./editorialStorage");
const mutations = require("./contentMutations");

const invalidReference = (label) => {
    const error = new Error(`Invalid reference: ${label}.`);
    error.code = "INVALID_REFERENCE";
    error.status = 400;
    return error;
};

const uniqueIds = (ids = []) => [...new Set(ids.filter(Boolean).map(String))];

async function reconcileCollectionsForArticle(articleId) {
    const article = await storage.articles.findById(articleId);
    if (!article) return;

    const desired = new Set((article.collection_ids || []).map(String));

    for (const id of desired) {
        await storage.collections.updateById(id, {
            $addToSet: { article_ids: article._id },
        });
    }

    const containing = await storage.collections.list({
        filter: { article_ids: article._id },
        page: 1,
        limit: 1000,
    });

    for (const collection of containing.items) {
        if (!desired.has(String(collection._id))) {
            await storage.collections.updateById(collection._id, {
                $pull: { article_ids: article._id },
            });
        }
    }
}

async function reconcileArticlesForCollection(collectionId) {
    const collection = await storage.collections.findById(collectionId);
    if (!collection) return;

    const desired = new Set((collection.article_ids || []).map(String));

    for (const id of desired) {
        await storage.articles.updateById(id, {
            $addToSet: { collection_ids: collection._id },
        });
    }

    const containing = await storage.articles.list({
        filter: { collection_ids: collection._id },
        page: 1,
        limit: 1000,
    });

    for (const article of containing.items) {
        if (!desired.has(String(article._id))) {
            await storage.articles.updateById(article._id, {
                $pull: { collection_ids: collection._id },
            });
        }
    }
}

async function setCollectionArticles(collectionId, articleIds) {
    const collection = await storage.collections.findById(collectionId);
    if (!collection) {
        const error = new Error("Collection not found.");
        error.code = "NOT_FOUND";
        error.status = 404;
        throw error;
    }

    const desired = uniqueIds(articleIds);
    const existing = await storage.articles.findByIds(desired);
    if (existing.length !== desired.length) throw invalidReference("article_ids");

    const updated = await mutations.updateCollection(collectionId, {
        article_ids: desired,
    });

    await reconcileArticlesForCollection(collectionId);

    return updated;
}

module.exports = {
    reconcileCollectionsForArticle,
    reconcileArticlesForCollection,
    setCollectionArticles,
};
