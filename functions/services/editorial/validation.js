const storage = require("./editorialStorage");
const { SLUG_PATTERN } = require("../../models/editorialFields");

const invalidReference = (label) => {
    const error = new Error(`Invalid reference: ${label}.`);
    error.code = "INVALID_REFERENCE";
    error.status = 400;
    return error;
};

function assertValidSlug(slug) {
    if (!SLUG_PATTERN.test(String(slug || ""))) {
        const error = new Error("Slug must use lowercase letters, numbers and single hyphens.");
        error.code = "INVALID_SLUG";
        error.status = 400;
        throw error;
    }
}

async function assertReferenceExists(repository, id, label) {
    if (!id) return;

    try {
        const documents = await repository.findByIds([id]);
        if (!documents.length) throw invalidReference(label);
    } catch (error) {
        if (error.code === "INVALID_REFERENCE") throw error;
        throw invalidReference(label);
    }
}

async function assertReferencesExist(repository, ids, label) {
    if (!ids?.length) return;

    const unique = [...new Set(ids.map(String))];

    try {
        const documents = await repository.findByIds(unique);

        if (documents.length !== unique.length) {
            throw invalidReference(label);
        }
    } catch (error) {
        if (error.code === "INVALID_REFERENCE") throw error;
        throw invalidReference(label);
    }
}

async function validateArticleReferences(data = {}) {
    await Promise.all([
        assertReferencesExist(storage.contributors, data.author_ids, "author_ids"),
        assertReferencesExist(storage.topics, data.topic_ids, "topic_ids"),
        assertReferencesExist(storage.tags, data.tag_ids, "tag_ids"),
        assertReferencesExist(storage.collections, data.collection_ids, "collection_ids"),
        assertReferenceExists(storage.media, data.hero_media_id, "hero_media_id"),
    ]);
}

async function validateContributorReferences(data = {}) {
    await assertReferenceExists(storage.media, data.portrait_media_id, "portrait_media_id");
}

async function validateTopicReferences(data = {}) {
    if (data.parent_topic_id) {
        await assertReferenceExists(storage.topics, data.parent_topic_id, "parent_topic_id");
    }
    await assertReferenceExists(storage.media, data.cover_media_id, "cover_media_id");
}

async function validateCollectionReferences(data = {}) {
    await assertReferencesExist(storage.articles, data.article_ids, "article_ids");
    await assertReferenceExists(storage.media, data.cover_media_id, "cover_media_id");
}

function estimateReadingTime(blocks = []) {
    const text = blocks
        .flatMap((block) => [
            block.text,
            ...(block.items || []),
            block.caption,
            block.attribution,
        ])
        .filter(Boolean)
        .join(" ")
        .trim();

    const word_count = text ? text.split(/\s+/).length : 0;

    return {
        word_count,
        reading_time: word_count ? Math.max(1, Math.ceil(word_count / 200)) : 0,
    };
}

module.exports = {
    assertValidSlug,
    validateArticleReferences,
    validateContributorReferences,
    validateTopicReferences,
    validateCollectionReferences,
    estimateReadingTime,
};
