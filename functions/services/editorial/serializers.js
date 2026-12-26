const idOf = (value) => {
    if (!value) return null;
    return String(value._id || value);
};

const toIso = (value) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const seoPublic = (document) => ({
    title: document.seo_title || "",
    description: document.seo_description || "",
    canonical_url: document.canonical_url || "",
    social_image_url: document.social_image_url || "",
});

const mediaPublic = (media) => {
    if (!media) return null;

    return {
        id: idOf(media),
        url: media.secure_url || media.url || "",
        alt: media.alt || "",
        caption: media.caption || "",
        credit: media.credit || "",
        width: media.width || 0,
        height: media.height || 0,
        focal_point: media.focal_point || { x: 0.5, y: 0.5 },
    };
};

const contributorSummary = (contributor) => {
    if (!contributor) return null;
    return {
        id: idOf(contributor),
        name: contributor.name || "",
        slug: contributor.slug || "",
    };
};

const contributorPublic = (contributor, {
    articles = [],
    portraitMedia = null,
    article_count = articles.length,
} = {}) => {
    if (!contributor) return null;

    return {
        id: idOf(contributor),
        name: contributor.name || "",
        slug: contributor.slug || "",
        bio: contributor.bio || "",
        portrait: mediaPublic(portraitMedia),
        expertise: contributor.expertise || [],
        location: contributor.location || "",
        social_links: (contributor.social_links || [])
            .filter((link) => link.verified === true)
            .map((link) => ({
                platform: link.platform,
                url: link.url,
            })),
        article_count,
        articles,
    };
};

const topicSummary = (topic) => {
    if (!topic) return null;
    return {
        id: idOf(topic),
        name: topic.name || "",
        slug: topic.slug || "",
    };
};

const topicPublic = (topic, {
    parent = null,
    children = [],
    article_count = 0,
    coverMedia = null,
} = {}) => {
    if (!topic) return null;

    return {
        id: idOf(topic),
        name: topic.name || "",
        slug: topic.slug || "",
        description: topic.description || "",
        parent: topicSummary(parent),
        children: children.map(topicSummary),
        cover_image: mediaPublic(coverMedia),
        accent_color: topic.accent_color || "",
        seo: seoPublic(topic),
        article_count,
    };
};

const tagSummary = (tag) => {
    if (!tag) return null;
    return {
        id: idOf(tag),
        name: tag.name || "",
        slug: tag.slug || "",
    };
};

const tagPublic = (tag, { article_count = 0 } = {}) => {
    if (!tag) return null;
    return {
        ...tagSummary(tag),
        description: tag.description || "",
        article_count,
    };
};

const collectionSummary = (collection) => {
    if (!collection) return null;
    return {
        id: idOf(collection),
        name: collection.name || "",
        slug: collection.slug || "",
    };
};

const collectionPublic = (collection, {
    articles = [],
    recipes = [],
    coverMedia = null,
} = {}) => {
    if (!collection) return null;

    return {
        id: idOf(collection),
        name: collection.name || "",
        slug: collection.slug || "",
        description: collection.description || "",
        cover_image: mediaPublic(coverMedia),
        published_at: toIso(collection.published_at),
        seo: seoPublic(collection),
        articles,
        recipes,
        recipe_ids: Array.isArray(collection.recipe_ids) ? collection.recipe_ids.map((v) => String(v)).filter(Boolean) : [],
        article_ids: Array.isArray(collection.article_ids) ? collection.article_ids.map((v) => idOf(v)).filter(Boolean) : [],
    };
};

const blockPublic = (block, mediaById = new Map()) => {
    const media = block.media_id ? mediaById.get(String(block.media_id)) : null;

    const output = {
        type: block.type,
        order: block.order || 0,
    };

    if (block.text) output.text = block.text;
    if (block.level) output.level = block.level;
    if (block.items?.length) output.items = block.items;
    if (block.url) output.url = block.url;
    if (block.attribution) output.attribution = block.attribution;
    if (block.recipe_slug) output.recipe_slug = block.recipe_slug;
    if (block.caption) output.caption = block.caption;
    if (block.credit) output.credit = block.credit;
    if (media) output.media = mediaPublic(media);

    return output;
};

const articleSummary = (article, {
    authors = [],
    topics = [],
    tags = [],
    collections = [],
    heroMedia = null,
} = {}) => {
    if (!article) return null;

    return {
        id: idOf(article),
        title: article.title || "",
        slug: article.slug || "",
        dek: article.dek || "",
        excerpt: article.excerpt || "",
        format: article.format || "",
        published_at: toIso(article.published_at),
        updated_at: toIso(article.updated_at),
        reading_time: article.reading_time || 0,
        is_featured: article.is_featured === true,
        editorial_rank: article.editorial_rank || 0,
        hero_image: mediaPublic(heroMedia),
        authors: authors.map(contributorSummary).filter(Boolean),
        topics: topics.map(topicSummary).filter(Boolean),
        tags: tags.map(tagSummary).filter(Boolean),
        collections: collections.map(collectionSummary).filter(Boolean),
        seo: seoPublic(article),
    };
};

const articlePublic = (article, relations = {}) => {
    if (!article) return null;

    const mediaById = new Map(
        (relations.bodyMedia || []).map((media) => [String(media._id), media])
    );

    return {
        ...articleSummary(article, relations),
        body_blocks: (article.body_blocks || []).map((block) =>
            blockPublic(block, mediaById)
        ),
    };
};

module.exports = {
    idOf,
    toIso,
    seoPublic,
    mediaPublic,
    contributorSummary,
    contributorPublic,
    topicSummary,
    topicPublic,
    tagSummary,
    tagPublic,
    collectionSummary,
    collectionPublic,
    articleSummary,
    articlePublic,
};
