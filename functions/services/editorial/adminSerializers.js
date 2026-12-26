const idOf = (value) => value ? String(value) : null;

const idsOf = (values = []) => values.filter(Boolean).map(String);

const articleAdminSummary = (article) => {
    if (!article) return null;

    return {
        id: idOf(article._id),
        title: article.title || "",
        slug: article.slug || "",
        dek: article.dek || "",
        excerpt: article.excerpt || "",
        format: article.format || "",
        status: article.status || "",
        published_at: article.published_at || null,
        scheduled_at: article.scheduled_at || null,
        created_at: article.created_at || null,
        updated_at: article.updated_at || null,
        revision: article.revision || 0,
        is_featured: article.is_featured === true,
        editorial_rank: article.editorial_rank || 0,
        created_by: article.created_by || "",
        updated_by: article.updated_by || "",
        author_ids: idsOf(article.author_ids),
        topic_ids: idsOf(article.topic_ids),
        tag_ids: idsOf(article.tag_ids),
        collection_ids: idsOf(article.collection_ids),
        hero_media_id: idOf(article.hero_media_id),
        reading_time: article.reading_time || 0,
        word_count: article.word_count || 0,
    };
};

const articleAdminDetail = (article) => {
    if (!article) return null;

    return {
        ...articleAdminSummary(article),
        body_blocks: (article.body_blocks || []).map((block) => ({
            type: block.type,
            text: block.text || "",
            level: block.level,
            media_id: idOf(block.media_id),
            caption: block.caption || "",
            credit: block.credit || "",
            items: block.items || [],
            url: block.url || "",
            attribution: block.attribution || "",
            recipe_slug: block.recipe_slug || "",
            order: block.order || 0,
        })),
        seo_title: article.seo_title || "",
        seo_description: article.seo_description || "",
        canonical_url: article.canonical_url || "",
        social_image_url: article.social_image_url || "",
        editorial_notes: article.editorial_notes || "",
        review_notes: article.review_notes || "",
        reviewed_by: article.reviewed_by || "",
        reviewed_at: article.reviewed_at || null,
        archived_at: article.archived_at || null,
        scheduled_publish_error: article.scheduled_publish_error || "",
    };
};

const mediaAdmin = (media) => {
    if (!media) return null;

    return {
        id: idOf(media._id),
        cloudinary_public_id: media.cloudinary_public_id || "",
        secure_url: media.secure_url || "",
        url: media.url || "",
        resource_type: media.resource_type || "image",
        format: media.format || "",
        width: media.width || 0,
        height: media.height || 0,
        bytes: media.bytes || 0,
        alt: media.alt || "",
        caption: media.caption || "",
        credit: media.credit || "",
        focal_point: media.focal_point || { x: 0.5, y: 0.5 },
        folder: media.folder || "",
        tags: media.tags || [],
        approval_status: media.approval_status || "approved",
        source: media.source || "",
        original_filename: media.original_filename || "",
        uploaded_by: media.uploaded_by || "",
        uploaded_by_name: media.uploaded_by_name || "",
        reviewed_at: media.reviewed_at || null,
        reviewed_by: media.reviewed_by || "",
        created_at: media.created_at || null,
        updated_at: media.updated_at || null,
    };
};

const contributorAdmin = (contributor) => {
    if (!contributor) return null;

    return {
        id: idOf(contributor._id),
        name: contributor.name || "",
        slug: contributor.slug || "",
        bio: contributor.bio || "",
        portrait_media_id: idOf(contributor.portrait_media_id),
        expertise: contributor.expertise || [],
        location: contributor.location || "",
        social_links: (contributor.social_links || []).map((link) => ({
            platform: link.platform,
            url: link.url,
            verified: link.verified === true,
        })),
        publication: contributor.publication || "FOODWAYS",
        created_at: contributor.created_at || null,
        updated_at: contributor.updated_at || null,
    };
};

const topicAdmin = (topic) => {
    if (!topic) return null;

    return {
        id: idOf(topic._id),
        name: topic.name || "",
        slug: topic.slug || "",
        description: topic.description || "",
        parent_topic_id: idOf(topic.parent_topic_id),
        cover_media_id: idOf(topic.cover_media_id),
        accent_color: topic.accent_color || "",
        seo_title: topic.seo_title || "",
        seo_description: topic.seo_description || "",
        canonical_url: topic.canonical_url || "",
        social_image_url: topic.social_image_url || "",
        created_at: topic.created_at || null,
        updated_at: topic.updated_at || null,
    };
};

const tagAdmin = (tag) => {
    if (!tag) return null;

    return {
        id: idOf(tag._id),
        name: tag.name || "",
        slug: tag.slug || "",
        description: tag.description || "",
        created_at: tag.created_at || null,
        updated_at: tag.updated_at || null,
    };
};

const collectionAdmin = (collection) => {
    if (!collection) return null;

    return {
        id: idOf(collection._id),
        name: collection.name || "",
        slug: collection.slug || "",
        description: collection.description || "",
        cover_media_id: idOf(collection.cover_media_id),
        article_ids: idsOf(collection.article_ids),
        recipe_ids: Array.isArray(collection.recipe_ids) ? collection.recipe_ids.map((v) => String(v || '')).filter(Boolean) : [],
        status: collection.status || "",
        published_at: collection.published_at || null,
        scheduled_at: collection.scheduled_at || null,
        seo_title: collection.seo_title || "",
        seo_description: collection.seo_description || "",
        canonical_url: collection.canonical_url || "",
        social_image_url: collection.social_image_url || "",
        created_at: collection.created_at || null,
        updated_at: collection.updated_at || null,
    };
};

const revisionDetail = (revision) => {
    if (!revision) return null;

    return {
        id: idOf(revision._id),
        article_id: idOf(revision.article_id),
        revision: revision.revision,
        snapshot: revision.snapshot,
        editor_id: revision.editor_id,
        editor_name: revision.editor_name,
        editor_role: revision.editor_role,
        note: revision.note || "",
        created_at: revision.created_at || null,
    };
};

module.exports = {
    articleAdminSummary,
    articleAdminDetail,
    mediaAdmin,
    contributorAdmin,
    topicAdmin,
    tagAdmin,
    collectionAdmin,
    revisionDetail,
};
