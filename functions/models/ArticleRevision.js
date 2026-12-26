const mongoose = require("mongoose");

const revisionSchema = new mongoose.Schema(
    {
        article_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Article",
            required: true,
            index: true,
        },
        revision: {
            type: Number,
            required: true,
            min: 1,
        },
        snapshot: {
            type: mongoose.Schema.Types.Mixed,
            required: true,
        },
        editor_id: {
            type: String,
            required: true,
            trim: true,
        },
        editor_name: {
            type: String,
            required: true,
            trim: true,
        },
        editor_role: {
            type: String,
            required: true,
            trim: true,
        },
        note: {
            type: String,
            trim: true,
            maxlength: 500,
            default: "",
        },
    },
    {
        collection: "article_revisions",
        timestamps: { createdAt: "created_at", updatedAt: false },
    }
);

revisionSchema.index({ article_id: 1, revision: 1 }, { unique: true });

module.exports =
    mongoose.models.ArticleRevision ||
    mongoose.model("ArticleRevision", revisionSchema);
