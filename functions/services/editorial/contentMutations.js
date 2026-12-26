const storage = require("./editorialStorage");
const {
    assertValidSlug,
    validateArticleReferences,
    validateContributorReferences,
    validateTopicReferences,
    validateCollectionReferences,
    estimateReadingTime,
} = require("./validation");

async function createArticle(data) {
    assertValidSlug(data.slug);
    await validateArticleReferences(data);

    const reading = estimateReadingTime(data.body_blocks || []);

    return storage.articles.create({
        ...data,
        word_count: data.word_count ?? reading.word_count,
        reading_time: data.reading_time ?? reading.reading_time,
    });
}

async function createContributor(data) {
    assertValidSlug(data.slug);
    await validateContributorReferences(data);
    return storage.contributors.create(data);
}

async function createTopic(data) {
    assertValidSlug(data.slug);
    await validateTopicReferences(data);
    return storage.topics.create(data);
}

async function createCollection(data) {
    assertValidSlug(data.slug);
    await validateCollectionReferences(data);
    return storage.collections.create(data);
}

async function createTag(data) {
    assertValidSlug(data.slug);
    return storage.tags.create(data);
}

async function createMedia(data) {
    return storage.media.create(data);
}

const missing = (label) => {
    const error = new Error(`${label} not found.`);
    error.code = "NOT_FOUND";
    error.status = 404;
    return error;
};

async function updateArticle(id, data, { expectedRevision } = {}) {
    const existing = await storage.articles.findById(id);
    if (!existing) throw missing("Article");

    const merged = { ...existing, ...data };
    assertValidSlug(merged.slug);
    await validateArticleReferences(merged);

    await new storage.articles.model(merged).validate();

    const reading = estimateReadingTime(merged.body_blocks || []);
    const updates = {
        ...data,
        word_count: reading.word_count,
        reading_time: reading.reading_time,
    };
    delete updates._id;
    delete updates.created_at;

    if (expectedRevision !== undefined) {
        const updated = await storage.articles.updateOne(
            { _id: id, revision: Number(expectedRevision) },
            { $set: updates, $inc: { revision: 1 } }
        );

        if (!updated) {
            const error = new Error("This article was updated by someone else. Reload before saving.");
            error.code = "REVISION_CONFLICT";
            error.status = 409;
            throw error;
        }

        return updated;
    }

    return storage.articles.updateById(id, { $set: updates });
}

async function updateContributor(id, data) {
    const existing = await storage.contributors.findById(id);
    if (!existing) throw missing("Contributor");

    const merged = { ...existing, ...data };
    assertValidSlug(merged.slug);
    await validateContributorReferences(merged);
    await new storage.contributors.model(merged).validate();

    const updates = { ...data };
    delete updates._id;
    delete updates.created_at;

    return storage.contributors.updateById(id, { $set: updates });
}

async function updateTopic(id, data) {
    const existing = await storage.topics.findById(id);
    if (!existing) throw missing("Topic");

    const merged = { ...existing, ...data };
    assertValidSlug(merged.slug);
    await validateTopicReferences(merged);
    await new storage.topics.model(merged).validate();

    const updates = { ...data };
    delete updates._id;
    delete updates.created_at;

    return storage.topics.updateById(id, { $set: updates });
}

async function updateCollection(id, data) {
    const existing = await storage.collections.findById(id);
    if (!existing) throw missing("Collection");

    const merged = { ...existing, ...data };
    assertValidSlug(merged.slug);
    await validateCollectionReferences(merged);
    await new storage.collections.model(merged).validate();

    const updates = { ...data };
    delete updates._id;
    delete updates.created_at;

    return storage.collections.updateById(id, { $set: updates });
}

async function updateTag(id, data) {
    const existing = await storage.tags.findById(id);
    if (!existing) throw missing("Tag");

    const merged = { ...existing, ...data };
    assertValidSlug(merged.slug);
    await new storage.tags.model(merged).validate();

    const updates = { ...data };
    delete updates._id;
    delete updates.created_at;

    return storage.tags.updateById(id, { $set: updates });
}

async function updateMedia(id, data) {
    const existing = await storage.media.findById(id);
    if (!existing) throw missing("Media");

    const merged = { ...existing, ...data };
    await new storage.media.model(merged).validate();

    const updates = { ...data };
    delete updates._id;
    delete updates.created_at;

    return storage.media.updateById(id, { $set: updates });
}

module.exports = {
    createArticle,
    createContributor,
    createTopic,
    createCollection,
    createTag,
    createMedia,
    updateArticle,
    updateContributor,
    updateTopic,
    updateCollection,
    updateTag,
    updateMedia,
};
