const mongoose = require("mongoose");
const {
    slugField,
    seoFields,
    publicationStatusField,
    mediaRef,
    timestamps,
} = require("./editorialFields");

const CONTENT_FORMATS = [
    "feature",
    "food_history",
    "cultural_feature",
    "ingredient_guide",
    "interview",
    "explainer",
    "essay",
    "recipe_story",
    "photo_essay",
    "news",
    "opinion",
];

const BLOCK_TYPES = [
    "paragraph",
    "heading",
    "image",
    "pull_quote",
    "list",
    "quote",
    "embed",
    "recipe_link",
    "footnote",
    "divider",
];

const blockSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: BLOCK_TYPES,
            required: true,
        },
        text: {
            type: String,
            trim: true,
            default: "",
        },
        level: {
            type: Number,
            enum: [2, 3, 4],
            default: undefined,
        },
        media_id: mediaRef,
        caption: {
            type: String,
            trim: true,
            maxlength: 500,
            default: "",
        },
        credit: {
            type: String,
            trim: true,
            maxlength: 200,
            default: "",
        },
        items: {
            type: [String],
            default: [],
        },
        url: {
            type: String,
            trim: true,
            default: "",
        },
        attribution: {
            type: String,
            trim: true,
            maxlength: 200,
            default: "",
        },
        recipe_slug: {
            type: String,
            trim: true,
            lowercase: true,
            default: "",
        },
        order: {
            type: Number,
            default: 0,
        },
    },
    { _id: false }
);

blockSchema.pre("validate", function (next) {
    const textTypes = ["paragraph", "heading", "pull_quote", "quote", "footnote"];

    if (textTypes.includes(this.type) && !String(this.text || "").trim()) {
        return next(new Error(`${this.type} blocks require text.`));
    }

    if (this.type === "heading" && !this.level) {
        this.level = 2;
    }

    if (this.type === "image" && !this.media_id) {
        return next(new Error("Image blocks require a media reference."));
    }

    if (this.type === "list" && !(this.items || []).length) {
        return next(new Error("List blocks require at least one item."));
    }

    if (this.type === "embed" && !String(this.url || "").trim()) {
        return next(new Error("Embed blocks require a URL."));
    }

    if (this.type === "recipe_link" && !String(this.recipe_slug || "").trim()) {
        return next(new Error("Recipe link blocks require a recipe slug."));
    }

    next();
});

const articleSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200,
        },
        slug: slugField,
        dek: {
            type: String,
            trim: true,
            maxlength: 300,
            default: "",
        },
        excerpt: {
            type: String,
            trim: true,
            maxlength: 500,
            default: "",
        },
        body_blocks: {
            type: [blockSchema],
            default: [],
        },
        hero_media_id: mediaRef,
        author_ids: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Contributor" }],
            default: [],
        },
        topic_ids: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Topic" }],
            default: [],
        },
        tag_ids: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Tag" }],
            default: [],
        },
        collection_ids: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Collection" }],
            default: [],
        },
        format: {
            type: String,
            enum: CONTENT_FORMATS,
            required: true,
            index: true,
        },
        status: publicationStatusField,
        published_at: {
            type: Date,
            default: null,
        },
        scheduled_at: {
            type: Date,
            default: null,
        },
        ...seoFields,
        reading_time: {
            type: Number,
            min: 0,
            default: 0,
        },
        word_count: {
            type: Number,
            min: 0,
            default: 0,
        },
        is_featured: {
            type: Boolean,
            default: false,
        },
        editorial_rank: {
            type: Number,
            default: 0,
        },
        editorial_notes: {
            type: String,
            trim: true,
            maxlength: 5000,
            default: "",
            select: false,
        },
        review_notes: {
            type: String,
            trim: true,
            maxlength: 5000,
            default: "",
            select: false,
        },
        created_by: {
            type: String,
            trim: true,
            default: "admin",
            index: true,
        },
        updated_by: {
            type: String,
            trim: true,
            default: "admin",
        },
        reviewed_by: {
            type: String,
            trim: true,
            default: "",
        },
        reviewed_at: {
            type: Date,
            default: null,
        },
        revision: {
            type: Number,
            min: 0,
            default: 0,
        },
        scheduled_publish_error: {
            type: String,
            trim: true,
            default: "",
        },
        archived_at: {
            type: Date,
            default: null,
        },
    },
    {
        collection: "articles",
        timestamps,
    }
);

articleSchema.pre("validate", function (next) {
    if (this.status === "published" && !this.published_at) {
        return next(new Error("Published articles require published_at."));
    }

    if (this.status === "scheduled" && !this.scheduled_at) {
        return next(new Error("Scheduled articles require scheduled_at."));
    }

    next();
});

articleSchema.index({ status: 1, published_at: -1 });
articleSchema.index({ is_featured: 1, editorial_rank: -1 });
articleSchema.index({ author_ids: 1 });
articleSchema.index({ topic_ids: 1 });
articleSchema.index({ tag_ids: 1 });
articleSchema.index({ collection_ids: 1 });

const Article = mongoose.models.Article || mongoose.model("Article", articleSchema);

module.exports = Article;
module.exports.CONTENT_FORMATS = CONTENT_FORMATS;
module.exports.BLOCK_TYPES = BLOCK_TYPES;
