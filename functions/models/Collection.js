const mongoose = require("mongoose");
const {
    slugField,
    seoFields,
    collectionStatusField,
    mediaRef,
    timestamps,
} = require("./editorialFields");

const collectionSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 160,
        },
        slug: slugField,
        description: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: "",
        },
        cover_media_id: mediaRef,
        article_ids: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Article" }],
            default: [],
        },
        recipe_ids: {
            type: [String],
            default: [],
        },
        status: collectionStatusField,
        published_at: {
            type: Date,
            default: null,
        },
        scheduled_at: {
            type: Date,
            default: null,
        },
        ...seoFields,
    },
    {
        collection: "collections",
        timestamps,
    }
);

collectionSchema.pre("validate", function (next) {
    if (this.status === "published" && !this.published_at) {
        return next(new Error("Published collections require published_at."));
    }

    if (this.status === "scheduled" && !this.scheduled_at) {
        return next(new Error("Scheduled collections require scheduled_at."));
    }

    next();
});

collectionSchema.index({ status: 1, published_at: -1 });
collectionSchema.index({ article_ids: 1 });

module.exports =
    mongoose.models.Collection || mongoose.model("Collection", collectionSchema);
