const mongoose = require("mongoose");
const {
    slugField,
    seoFields,
    mediaRef,
    timestamps,
} = require("./editorialFields");

const STATIC_PAGE_STATUSES = ["draft", "published"];

const STATIC_BLOCK_TYPES = [
    "paragraph",
    "heading",
    "image",
    "quote",
    "list",
    "callout",
    "link",
];

const blockSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: STATIC_BLOCK_TYPES,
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
        label: {
            type: String,
            trim: true,
            maxlength: 200,
            default: "",
        },
        attribution: {
            type: String,
            trim: true,
            maxlength: 200,
            default: "",
        },
        variant: {
            type: String,
            trim: true,
            enum: ["note", "info", "warning", ""],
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
    const textTypes = ["paragraph", "heading", "quote", "callout"];
    if (textTypes.includes(this.type) && !String(this.text || "").trim()) {
        return next(new Error(`${this.type} blocks require text.`));
    }

    if (this.type === "heading" && !this.level) {
        this.level = 2;
    }

    if (this.type === "image" && !this.media_id) {
        return next(new Error("Image blocks require a media reference."));
    }

    if (this.type === "list") {
        const items = (this.items || []).map((item) => String(item || "").trim()).filter(Boolean);
        if (!items.length) return next(new Error("List blocks require at least one item."));
        this.items = items;
    }

    if (this.type === "link") {
        if (!String(this.url || "").trim()) return next(new Error("Link blocks require a URL."));
        if (!String(this.label || this.text || "").trim()) return next(new Error("Link blocks require a label."));
    }

    next();
});

const staticPageSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200,
        },
        slug: slugField,
        excerpt: {
            type: String,
            trim: true,
            maxlength: 500,
            default: "",
        },
        content_blocks: {
            type: [blockSchema],
            default: [],
        },
        featured_media_id: mediaRef,
        status: {
            type: String,
            enum: STATIC_PAGE_STATUSES,
            default: "draft",
            required: true,
            index: true,
        },
        published_at: {
            type: Date,
            default: null,
        },
        ...seoFields,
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
        revision: {
            type: Number,
            min: 0,
            default: 0,
        },
    },
    {
        collection: "static_pages",
        timestamps,
    }
);

staticPageSchema.pre("validate", function (next) {
    if (this.status === "published" && !this.published_at) {
        return next(new Error("Published static pages require published_at."));
    }
    next();
});

staticPageSchema.statics.STATIC_PAGE_STATUSES = STATIC_PAGE_STATUSES;
staticPageSchema.statics.STATIC_BLOCK_TYPES = STATIC_BLOCK_TYPES;

module.exports =
    mongoose.models.StaticPage ||
    mongoose.model("StaticPage", staticPageSchema);
