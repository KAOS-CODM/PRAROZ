const fs = require("fs");
const os = require("os");
const path = require("path");
const { once } = require("events");
const test = require("node:test");
const assert = require("node:assert/strict");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodways-editorial-"));

// Test-only values. Nothing here is read from the project's .env file.
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
process.env.FOODWAYS_EDITORIAL_DATA_DIR = tempDir;
process.env.FOODWAYS_ALLOW_JSON_FALLBACK = "true";
process.env.ADMIN_PASSWORD = "test-admin-password";
process.env.ADMIN_JWT_SECRET = "test-admin-jwt-secret";

const express = require("express");
const jwt = require("jsonwebtoken");
const { Types } = require("mongoose");

const { Article, Contributor, Topic, Collection, Tag, Media } = require("../models");
const editorialRouter = require("../routes/editorial");
const recipesRouter = require("../routes/recipes");
const { requireAdmin, adminValidateRoute } = require("../services/auth");
const { isMongoConnected } = require("../database");
const fallbackStore = require("../services/editorial/fallbackStore");
const { buildPublicFilter, isPubliclyVisible } = require("../services/editorial/publishing");
const { articlePublic } = require("../services/editorial/serializers");
const mutations = require("../services/editorial/contentMutations");
const { estimateReadingTime } = require("../services/editorial/validation");

let server;
let baseUrl;

const ids = {
    contributor: new Types.ObjectId().toString(),
    topic: new Types.ObjectId().toString(),
    childTopic: new Types.ObjectId().toString(),
    tag: new Types.ObjectId().toString(),
    media: new Types.ObjectId().toString(),
    collection: new Types.ObjectId().toString(),
    draftCollection: new Types.ObjectId().toString(),
    publishedOne: new Types.ObjectId().toString(),
    publishedTwo: new Types.ObjectId().toString(),
    draft: new Types.ObjectId().toString(),
    scheduled: new Types.ObjectId().toString(),
    archived: new Types.ObjectId().toString(),
    review: new Types.ObjectId().toString(),
    future: new Types.ObjectId().toString(),
};

const past = (days) => new Date(Date.now() - days * 86400000).toISOString();
const future = (days) => new Date(Date.now() + days * 86400000).toISOString();

const baseArticle = {
    dek: "A test dek.",
    excerpt: "A test excerpt.",
    author_ids: [ids.contributor],
    topic_ids: [ids.topic],
    tag_ids: [ids.tag],
    collection_ids: [ids.collection],
    hero_media_id: ids.media,
    reading_time: 2,
    word_count: 320,
    is_featured: false,
    editorial_rank: 0,
    seo_title: "",
    seo_description: "",
    canonical_url: "",
    social_image_url: "",
    editorial_notes: "Internal note that must not be public.",
    created_at: past(10),
    updated_at: past(1),
    body_blocks: [
        { type: "paragraph", text: "A public paragraph.", order: 0 },
        { type: "image", media_id: ids.media, caption: "A test image.", credit: "FOODWAYS", order: 1 },
    ],
};

const seedFixtures = () => {
    fallbackStore.writeCollection("media", [{
        _id: ids.media,
        cloudinary_public_id: "foodways/test/hero",
        secure_url: "https://res.cloudinary.com/example/image/upload/hero.jpg",
        url: "http://res.cloudinary.com/example/image/upload/hero.jpg",
        resource_type: "image",
        width: 1600,
        height: 1067,
        alt: "A bowl of rice",
        caption: "Rice in a bowl.",
        credit: "FOODWAYS",
        focal_point: { x: 0.5, y: 0.5 },
        folder: "foodways/test",
        tags: ["rice"],
        created_at: past(20),
        updated_at: past(20),
    }]);

    fallbackStore.writeCollection("contributors", [{
        _id: ids.contributor,
        name: "Ada Test",
        slug: "ada-test",
        bio: "A test contributor.",
        portrait_media_id: ids.media,
        expertise: ["Food history"],
        location: "Lagos, Nigeria",
        social_links: [
            { platform: "instagram", url: "https://instagram.com/example", verified: true },
            { platform: "x", url: "https://x.com/example", verified: false },
        ],
        publication: "FOODWAYS",
        created_at: past(20),
        updated_at: past(20),
    }]);

    fallbackStore.writeCollection("topics", [
        {
            _id: ids.topic,
            name: "Nigeria",
            slug: "nigeria",
            description: "Nigerian foodways.",
            parent_topic_id: null,
            cover_media_id: ids.media,
            accent_color: "#A64B2A",
            seo_title: "",
            seo_description: "",
            canonical_url: "",
            social_image_url: "",
            created_at: past(20),
            updated_at: past(20),
        },
        {
            _id: ids.childTopic,
            name: "Jollof",
            slug: "jollof",
            description: "Jollof rice.",
            parent_topic_id: ids.topic,
            cover_media_id: null,
            accent_color: "",
            seo_title: "",
            seo_description: "",
            canonical_url: "",
            social_image_url: "",
            created_at: past(20),
            updated_at: past(20),
        },
    ]);

    fallbackStore.writeCollection("tags", [{
        _id: ids.tag,
        name: "Rice",
        slug: "rice",
        description: "Rice dishes.",
        created_at: past(20),
        updated_at: past(20),
    }]);

    fallbackStore.writeCollection("collections", [
        {
            _id: ids.collection,
            name: "Test Collection",
            slug: "test-collection",
            description: "A test collection.",
            cover_media_id: ids.media,
            article_ids: [ids.publishedTwo, ids.draft, ids.scheduled, ids.publishedOne],
            status: "published",
            published_at: past(3),
            scheduled_at: null,
            seo_title: "",
            seo_description: "",
            canonical_url: "",
            social_image_url: "",
            created_at: past(20),
            updated_at: past(1),
        },
        {
            _id: ids.draftCollection,
            name: "Draft Collection",
            slug: "draft-collection",
            description: "Not public.",
            cover_media_id: null,
            article_ids: [],
            status: "draft",
            published_at: null,
            scheduled_at: null,
            seo_title: "",
            seo_description: "",
            canonical_url: "",
            social_image_url: "",
            created_at: past(20),
            updated_at: past(1),
        },
    ]);

    fallbackStore.writeCollection("articles", [
        {
            ...baseArticle,
            _id: ids.publishedOne,
            title: "Published One",
            slug: "published-one",
            format: "feature",
            status: "published",
            published_at: past(2),
            scheduled_at: null,
            is_featured: true,
            collection_ids: [ids.collection, ids.draftCollection],
        },
        {
            ...baseArticle,
            _id: ids.publishedTwo,
            title: "Published Two",
            slug: "published-two",
            format: "essay",
            status: "published",
            published_at: past(1),
            scheduled_at: null,
            is_featured: false,
        },
        {
            ...baseArticle,
            _id: ids.draft,
            title: "Draft Article",
            slug: "draft-article",
            format: "explainer",
            status: "draft",
            published_at: null,
            scheduled_at: null,
        },
        {
            ...baseArticle,
            _id: ids.scheduled,
            title: "Scheduled Article",
            slug: "scheduled-article",
            format: "feature",
            status: "scheduled",
            published_at: null,
            scheduled_at: future(2),
        },
        {
            ...baseArticle,
            _id: ids.archived,
            title: "Archived Article",
            slug: "archived-article",
            format: "feature",
            status: "archived",
            published_at: past(30),
            scheduled_at: null,
        },
        {
            ...baseArticle,
            _id: ids.review,
            title: "Review Article",
            slug: "review-article",
            format: "feature",
            status: "in_review",
            published_at: null,
            scheduled_at: null,
        },
        {
            ...baseArticle,
            _id: ids.future,
            title: "Future Published Article",
            slug: "future-published-article",
            format: "feature",
            status: "published",
            published_at: future(1),
            scheduled_at: null,
        },
    ]);
};

test.before(async () => {
    seedFixtures();

    const app = express();
    app.use(express.json());
    app.use("/api", editorialRouter);
    app.use("/api", recipesRouter);

    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
});

const getJson = async (route) => {
    const response = await fetch(`${baseUrl}${route}`);
    const body = await response.json();
    return { response, body };
};

test("Mongoose models validate required editorial fields and slugs", async () => {
    const valid = new Article({
        title: "A valid article",
        slug: "a-valid-article",
        format: "feature",
        status: "draft",
        body_blocks: [{ type: "paragraph", text: "Hello." }],
    });
    await valid.validate();

    const badSlug = new Article({ title: "Bad", slug: "Bad Slug", format: "feature" });
    assert.ok(badSlug.validateSync().errors.slug);

    const badStatus = new Article({ title: "Bad", slug: "bad-status", format: "feature", status: "live" });
    assert.ok(badStatus.validateSync().errors.status);

    const emptyParagraph = new Article({
        title: "Bad block",
        slug: "bad-block",
        format: "feature",
        body_blocks: [{ type: "paragraph" }],
    });
    await assert.rejects(() => emptyParagraph.validate(), /paragraph blocks require text/i);

    const imageWithoutMedia = new Article({
        title: "Bad image",
        slug: "bad-image",
        format: "feature",
        body_blocks: [{ type: "image" }],
    });
    await assert.rejects(() => imageWithoutMedia.validate(), /image blocks require a media reference/i);

    const publishedWithoutDate = new Article({
        title: "Bad publish",
        slug: "bad-publish",
        format: "feature",
        status: "published",
    });
    await assert.rejects(() => publishedWithoutDate.validate(), /published_at/i);

    const scheduledWithoutDate = new Article({
        title: "Bad schedule",
        slug: "bad-schedule",
        format: "feature",
        status: "scheduled",
    });
    await assert.rejects(() => scheduledWithoutDate.validate(), /scheduled_at/i);

    const badSocial = new Contributor({
        name: "Bad Social",
        slug: "bad-social",
        social_links: [{ platform: "x", url: "not-a-url", verified: true }],
    });
    assert.ok(badSocial.validateSync().errors["social_links.0.url"]);
});

test("Slug fields declare unique indexes", () => {
    for (const model of [Article, Contributor, Topic, Collection, Tag]) {
        const indexes = model.schema.indexes();
        assert.ok(
            indexes.some(([fields, options]) => fields.slug === 1 && options.unique === true),
            `${model.modelName} should have a unique slug index`
        );
    }

    const mediaIndexes = Media.schema.indexes();
    assert.ok(mediaIndexes.some(([fields, options]) => fields.cloudinary_public_id === 1 && options.unique === true));
});

test("Publication filtering exposes only published, past-dated content", () => {
    const now = new Date("2026-01-01T00:00:00.000Z");

    assert.deepEqual(buildPublicFilter(now), {
        status: "published",
        published_at: { $lte: now },
    });

    assert.equal(isPubliclyVisible({ status: "published", published_at: "2025-12-31T00:00:00.000Z" }, now), true);
    assert.equal(isPubliclyVisible({ status: "draft", published_at: "2025-12-31T00:00:00.000Z" }, now), false);
    assert.equal(isPubliclyVisible({ status: "scheduled", scheduled_at: "2025-12-31T00:00:00.000Z" }, now), false);
    assert.equal(isPubliclyVisible({ status: "archived", published_at: "2025-12-31T00:00:00.000Z" }, now), false);
    assert.equal(isPubliclyVisible({ status: "published", published_at: "2026-01-02T00:00:00.000Z" }, now), false);
});

test("Public article serialization removes editorial-only fields", () => {
    const article = fallbackStore.readCollection("articles").find((item) => item.slug === "published-one");
    const contributor = fallbackStore.readCollection("contributors")[0];
    const topic = fallbackStore.readCollection("topics")[0];
    const tag = fallbackStore.readCollection("tags")[0];
    const collection = fallbackStore.readCollection("collections")[0];
    const media = fallbackStore.readCollection("media")[0];

    const serialized = articlePublic(article, {
        authors: [contributor],
        topics: [topic],
        tags: [tag],
        collections: [collection],
        heroMedia: media,
        bodyMedia: [media],
    });

    assert.equal(serialized.editorial_notes, undefined);
    assert.equal(serialized.status, undefined);
    assert.equal(serialized.scheduled_at, undefined);
    assert.equal(serialized.author_ids, undefined);
    assert.equal(serialized.authors[0].slug, "ada-test");
    assert.equal(serialized.body_blocks[1].media.cloudinary_public_id, undefined);
    assert.equal(serialized.body_blocks[1].media.alt, "A bowl of rice");
});

test("JSON fallback enforces duplicate and reference rules", async () => {
    assert.equal(isMongoConnected(), false);
    assert.equal(fallbackStore.getDataDir(), path.resolve(tempDir));

    await mutations.createTag({ name: "Unique Tag", slug: "unique-tag" });

    await assert.rejects(
        () => mutations.createTag({ name: "Unique Tag Again", slug: "unique-tag" }),
        (error) => error.code === "DUPLICATE_VALUE"
    );

    await assert.rejects(
        () => mutations.createArticle({
            title: "Bad reference",
            slug: "bad-reference",
            format: "feature",
            status: "draft",
            author_ids: ["000000000000000000000000"],
        }),
        (error) => error.code === "INVALID_REFERENCE"
    );
});

test("Reading time is derived from block text", () => {
    const blocks = [{ type: "paragraph", text: Array.from({ length: 250 }, (_, index) => `word${index}`).join(" ") }];
    assert.deepEqual(estimateReadingTime(blocks), { word_count: 250, reading_time: 2 });
    assert.deepEqual(estimateReadingTime([]), { word_count: 0, reading_time: 0 });
});

test("Editorial API paginates and never exposes unpublished articles", async () => {
    const list = await getJson("/api/articles");
    assert.equal(list.response.status, 200);
    assert.equal(list.body.data.length, 2);
    assert.equal(list.body.pagination.total, 2);
    assert.equal(list.body.pagination.has_next, false);
    assert.ok(list.body.data.every((article) => article.slug !== "draft-article"));

    const first = await getJson("/api/articles?limit=1&page=1");
    assert.equal(first.body.data.length, 1);
    assert.equal(first.body.pagination.total_pages, 2);
    assert.equal(first.body.pagination.has_next, true);

    const second = await getJson("/api/articles?limit=1&page=2");
    assert.equal(second.body.pagination.has_prev, true);
});

test("Article detail resolves relations but hides private fields", async () => {
    const { response, body } = await getJson("/api/articles/published-one");
    assert.equal(response.status, 200);
    assert.equal(body.data.slug, "published-one");
    assert.equal(body.data.authors[0].slug, "ada-test");
    assert.equal(body.data.topics[0].slug, "nigeria");
    assert.equal(body.data.tags[0].slug, "rice");
    assert.equal(body.data.collections.length, 1);
    assert.equal(body.data.collections[0].slug, "test-collection");
    assert.equal(body.data.hero_image.alt, "A bowl of rice");
    assert.equal(body.data.body_blocks.length, 2);
    assert.equal(body.data.editorial_notes, undefined);
    assert.equal(body.data.status, undefined);
});

test("Draft, scheduled, archived, review and future articles return 404", async () => {
    for (const slug of [
        "draft-article",
        "scheduled-article",
        "archived-article",
        "review-article",
        "future-published-article",
    ]) {
        const { response, body } = await getJson(`/api/articles/${slug}`);
        assert.equal(response.status, 404, slug);
        assert.equal(body.error.code, "NOT_FOUND");
    }
});

test("Article filters use only public records", async () => {
    assert.equal((await getJson("/api/articles?topic=nigeria")).body.pagination.total, 2);
    assert.equal((await getJson("/api/articles?tag=rice")).body.pagination.total, 2);
    assert.equal((await getJson("/api/articles?collection=test-collection")).body.pagination.total, 2);
    assert.equal((await getJson("/api/articles?format=feature")).body.pagination.total, 1);
    assert.equal((await getJson("/api/articles?featured=true")).body.pagination.total, 1);
    assert.equal((await getJson("/api/articles?featured=false")).body.pagination.total, 1);
    assert.equal((await getJson("/api/articles?topic=missing-topic")).body.pagination.total, 0);
});

test("Invalid API parameters return 400", async () => {
    for (const route of [
        "/api/articles?page=0",
        "/api/articles?limit=0",
        "/api/articles?limit=51",
        "/api/articles?format=unknown",
        "/api/articles?topic=Bad Slug",
        "/api/articles?featured=yes",
    ]) {
        const { response, body } = await getJson(route);
        assert.equal(response.status, 400, route);
        assert.equal(body.error.code, "BAD_REQUEST");
    }
});

test("Topic, contributor, collection and tag endpoints respect visibility", async () => {
    const topics = await getJson("/api/topics");
    assert.equal(topics.body.data.length, 2);
    const nigeria = topics.body.data.find((topic) => topic.slug === "nigeria");
    assert.equal(nigeria.article_count, 2);

    const topic = await getJson("/api/topics/nigeria");
    assert.equal(topic.body.data.children[0].slug, "jollof");
    assert.equal(topic.body.data.article_count, 2);
    assert.equal(topic.body.data.parent, null);

    const contributors = await getJson("/api/contributors");
    assert.equal(contributors.body.data[0].social_links.length, 1);
    assert.equal(contributors.body.data[0].social_links[0].platform, "instagram");
    assert.equal(contributors.body.data[0].article_count, 2);

    const contributor = await getJson("/api/contributors/ada-test");
    assert.equal(contributor.body.data.articles.length, 2);
    assert.ok(contributor.body.data.articles.every((article) => article.slug !== "draft-article"));

    const collection = await getJson("/api/collections/test-collection");
    assert.deepEqual(
        collection.body.data.articles.map((article) => article.slug),
        ["published-two", "published-one"]
    );

    const draftCollection = await getJson("/api/collections/draft-collection");
    assert.equal(draftCollection.response.status, 404);

    const tags = await getJson("/api/tags");
    assert.equal(tags.body.data[0].article_count, 2);
});

test("Existing recipe API remains compatible", async () => {
    const recipes = await getJson("/api/recipes");
    assert.equal(recipes.response.status, 200);
    assert.ok(Array.isArray(recipes.body.recipes));
    assert.ok(recipes.body.pagination);
    assert.equal(typeof recipes.body.pagination.page, "number");
    assert.equal(typeof recipes.body.pagination.totalRecipes, "number");

    const categories = await getJson("/api/recipes/categories");
    assert.equal(categories.response.status, 200);
    assert.ok(Array.isArray(categories.body));
});

test("Existing admin authentication remains compatible", async () => {
    const token = jwt.sign({ sub: "admin" }, process.env.ADMIN_JWT_SECRET, { expiresIn: "1h" });

    let nextCalled = false;
    await requireAdmin(
        { headers: { authorization: `Bearer ${token}` } },
        { status() { return this; }, json() { return this; } },
        () => { nextCalled = true; }
    );
    assert.equal(nextCalled, true);

    let statusCode;
    await requireAdmin(
        { headers: { authorization: "Bearer invalid" } },
        { status(code) { statusCode = code; return this; }, json() { return this; } },
        () => {}
    );
    assert.equal(statusCode, 401);

    let payload;
    adminValidateRoute(
        { body: { password: process.env.ADMIN_PASSWORD } },
        { status() { return this; }, json(body) { payload = body; return this; } }
    );

    assert.equal(payload.valid, true);
    assert.equal(jwt.verify(payload.token, process.env.ADMIN_JWT_SECRET).sub, "admin");
});
