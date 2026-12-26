const storage = require("./editorialStorage");
const { buildPublicFilter, isPubliclyVisible } = require("./publishing");
const {
    articleSummary,
    articlePublic,
    contributorPublic,
    topicPublic,
    tagPublic,
    collectionPublic,
} = require("./serializers");

const uniqueIds = (values = []) => [...new Set(values.filter(Boolean).map(String))];

const idsFrom = (documents, field) => uniqueIds(
    documents.flatMap((document) => {
        const value = document?.[field];
        if (!value) return [];
        return Array.isArray(value) ? value : [value];
    })
);

const mediaIdsFrom = (documents, { includeBody = false } = {}) => {
    const ids = documents.map((document) => document.hero_media_id).filter(Boolean);

    if (includeBody) {
        for (const document of documents) {
            for (const block of document.body_blocks || []) {
                if (block.media_id) ids.push(block.media_id);
            }
        }
    }

    return uniqueIds(ids);
};

const toMap = (items = []) => new Map(items.map((item) => [String(item._id), item]));

async function hydrateArticles(documents, { includeBody = false, now = new Date() } = {}) {
    if (!documents.length) return [];

    const [authors, topics, tags, collections, media] = await Promise.all([
        storage.contributors.findByIds(idsFrom(documents, "author_ids")),
        storage.topics.findByIds(idsFrom(documents, "topic_ids")),
        storage.tags.findByIds(idsFrom(documents, "tag_ids")),
        storage.collections.findByIds(idsFrom(documents, "collection_ids")),
        storage.media.findByIds(mediaIdsFrom(documents, { includeBody })),
    ]);

    const authorMap = toMap(authors);
    const topicMap = toMap(topics);
    const tagMap = toMap(tags);
    const collectionMap = toMap(collections.filter((item) => isPubliclyVisible(item, now)));
    const mediaMap = toMap(media);

    return documents.map((document) => {
        const relations = {
            authors: (document.author_ids || []).map((id) => authorMap.get(String(id))).filter(Boolean),
            topics: (document.topic_ids || []).map((id) => topicMap.get(String(id))).filter(Boolean),
            tags: (document.tag_ids || []).map((id) => tagMap.get(String(id))).filter(Boolean),
            collections: (document.collection_ids || []).map((id) => collectionMap.get(String(id))).filter(Boolean),
            heroMedia: mediaMap.get(String(document.hero_media_id)) || null,
            bodyMedia: includeBody
                ? (document.body_blocks || [])
                    .map((block) => mediaMap.get(String(block.media_id)))
                    .filter(Boolean)
                : [],
        };

        return includeBody ? articlePublic(document, relations) : articleSummary(document, relations);
    });
}

async function resolveSlugFilter(repository, slug, field, filter) {
    if (!slug) return true;

    const document = await repository.findOne({ slug });
    if (!document) return false;

    filter[field] = document._id;
    return true;
}

async function listArticles({
    page = 1,
    limit = 10,
    topic,
    tag,
    collection,
    format,
    featured,
    now = new Date(),
} = {}) {
    const filter = buildPublicFilter(now);

    if (format) filter.format = format;
    if (featured !== undefined) filter.is_featured = featured;

    const resolvers = [
        resolveSlugFilter(storage.topics, topic, "topic_ids", filter),
        resolveSlugFilter(storage.tags, tag, "tag_ids", filter),
        resolveSlugFilter(storage.collections, collection, "collection_ids", filter),
    ];

    const resolved = await Promise.all(resolvers);
    if (resolved.includes(false)) {
        return { items: [], total: 0, page, limit };
    }

    const result = await storage.articles.list({
        filter,
        page,
        limit,
        sort: { published_at: -1, created_at: -1 },
    });

    return {
        items: await hydrateArticles(result.items, { now }),
        total: result.total,
        page,
        limit,
    };
}

async function getArticleBySlug(slug, { now = new Date() } = {}) {
    const article = await storage.articles.findOne({
        slug,
        ...buildPublicFilter(now),
    });

    if (!article) return null;

    const [hydrated] = await hydrateArticles([article], { includeBody: true, now });
    return hydrated || null;
}

async function listTopics({ page = 1, limit = 20, now = new Date() } = {}) {
    const result = await storage.topics.list({ page, limit, sort: { name: 1 } });
    const mediaMap = toMap(await storage.media.findByIds(uniqueIds(result.items.map((item) => item.cover_media_id))));

    const items = await Promise.all(result.items.map(async (topic) => {
        const article_count = await storage.articles.count({
            ...buildPublicFilter(now),
            topic_ids: topic._id,
        });

        return topicPublic(topic, {
            article_count,
            coverMedia: mediaMap.get(String(topic.cover_media_id)) || null,
        });
    }));

    return { items, total: result.total, page, limit };
}

async function getTopicBySlug(slug, { now = new Date() } = {}) {
    const topic = await storage.topics.findOne({ slug });
    if (!topic) return null;

    const [parent, childrenResult, article_count, mediaItems] = await Promise.all([
        topic.parent_topic_id ? storage.topics.findOne({ _id: topic.parent_topic_id }) : null,
        storage.topics.list({
            filter: { parent_topic_id: topic._id },
            page: 1,
            limit: 100,
            sort: { name: 1 },
        }),
        storage.articles.count({
            ...buildPublicFilter(now),
            topic_ids: topic._id,
        }),
        storage.media.findByIds(topic.cover_media_id ? [topic.cover_media_id] : []),
    ]);

    return topicPublic(topic, {
        parent,
        children: childrenResult.items,
        article_count,
        coverMedia: mediaItems[0] || null,
    });
}

async function listContributors({ page = 1, limit = 20, now = new Date() } = {}) {
    const result = await storage.contributors.list({ page, limit, sort: { name: 1 } });
    const mediaMap = toMap(await storage.media.findByIds(uniqueIds(result.items.map((item) => item.portrait_media_id))));

    const items = await Promise.all(result.items.map(async (contributor) => {
        const article_count = await storage.articles.count({
            ...buildPublicFilter(now),
            author_ids: contributor._id,
        });

        return contributorPublic(contributor, {
            portraitMedia: mediaMap.get(String(contributor.portrait_media_id)) || null,
            article_count,
        });
    }));

    return { items, total: result.total, page, limit };
}

async function getContributorBySlug(slug, { now = new Date() } = {}) {
    const contributor = await storage.contributors.findOne({ slug });
    if (!contributor) return null;

    const [articleResult, mediaItems] = await Promise.all([
        storage.articles.list({
            filter: {
                ...buildPublicFilter(now),
                author_ids: contributor._id,
            },
            page: 1,
            limit: 50,
            sort: { published_at: -1, created_at: -1 },
        }),
        storage.media.findByIds(contributor.portrait_media_id ? [contributor.portrait_media_id] : []),
    ]);

    const articles = await hydrateArticles(articleResult.items, { now });

    return contributorPublic(contributor, {
        articles,
        article_count: articleResult.total,
        portraitMedia: mediaItems[0] || null,
    });
}

async function listCollections({ page = 1, limit = 20, now = new Date() } = {}) {
    const result = await storage.collections.list({
        filter: buildPublicFilter(now),
        page,
        limit,
        sort: { published_at: -1, name: 1 },
    });

    const mediaMap = toMap(await storage.media.findByIds(uniqueIds(result.items.map((item) => item.cover_media_id))));

    return {
        items: result.items.map((collection) => collectionPublic(collection, {
            coverMedia: mediaMap.get(String(collection.cover_media_id)) || null,
        })),
        total: result.total,
        page,
        limit,
    };
}

async function getCollectionBySlug(slug, { now = new Date() } = {}) {
    const collection = await storage.collections.findOne({
        slug,
        ...buildPublicFilter(now),
    });

    if (!collection) return null;

    const recipeIds = Array.isArray(collection.recipe_ids) ? collection.recipe_ids.map((v) => String(v || '').trim()).filter(Boolean) : [];
    const [articleDocuments, mediaItems] = await Promise.all([
        storage.articles.findByIds(collection.article_ids || []),
        storage.media.findByIds(collection.cover_media_id ? [collection.cover_media_id] : []),
    ]);

    const articleMap = toMap(articleDocuments);

    const publicArticles = (collection.article_ids || [])
        .map((id) => articleMap.get(String(id)))
        .filter((article) => article && isPubliclyVisible(article, now));

    let publicRecipes = [];
    if (recipeIds.length) {
        try {
            const storageService = require('../storage');
            const seen = new Set();
            for (const ref of recipeIds) {
                const key = String(ref || '').trim();
                if (!key || seen.has(key)) continue;
                seen.add(key);
                let recipe = null;
                try { recipe = await storageService.getRecipeBySlug(key); } catch (_e) { recipe = null; }
                if (!recipe) {
                    // try by id via storageService.getRecipe fallback not available; try category/slug split not present
                    try { recipe = await storageService.getRecipeById(key); } catch (_e) { recipe = null; }
                }
                if (!recipe) continue;
                const status = String(recipe.status || '').toLowerCase();
                if (status && status !== 'published') continue;
                publicRecipes.push({
                    slug: recipe.slug || '',
                    name: recipe.name || '',
                    description: recipe.description || '',
                    image: recipe.image || '',
                    category: recipe.category || '',
                    prep_time: recipe.prep_time || '',
                    cook_time: recipe.cook_time || '',
                    servings: recipe.servings || '',
                });
            }
        } catch (_e) {
            publicRecipes = [];
        }
    }

    return collectionPublic(collection, {
        articles: await hydrateArticles(publicArticles, { now }),
        recipes: publicRecipes,
        coverMedia: mediaItems[0] || null,
    });
}

async function listTags({ page = 1, limit = 50, now = new Date() } = {}) {
    const result = await storage.tags.list({ page, limit, sort: { name: 1 } });

    const items = await Promise.all(result.items.map(async (tag) => {
        const article_count = await storage.articles.count({
            ...buildPublicFilter(now),
            tag_ids: tag._id,
        });

        return tagPublic(tag, { article_count });
    }));

    return { items, total: result.total, page, limit };
}

module.exports = {
    listArticles,
    getArticleBySlug,
    listTopics,
    getTopicBySlug,
    listContributors,
    getContributorBySlug,
    listCollections,
    getCollectionBySlug,
    listTags,
    hydrateArticles,
};
