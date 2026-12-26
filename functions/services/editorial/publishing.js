const PUBLIC_STATUS = "published";

function buildPublicFilter(now = new Date()) {
    return {
        status: PUBLIC_STATUS,
        published_at: { $lte: now },
    };
}

function isPubliclyVisible(document, now = new Date()) {
    if (!document) return false;
    if (document.status !== PUBLIC_STATUS) return false;
    if (!document.published_at) return false;

    const published = new Date(document.published_at);
    if (Number.isNaN(published.getTime())) return false;

    return published.getTime() <= new Date(now).getTime();
}

module.exports = {
    PUBLIC_STATUS,
    buildPublicFilter,
    isPubliclyVisible,
};
