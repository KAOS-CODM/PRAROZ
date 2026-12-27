const mongoose = require("mongoose");

const staticPageRevisionSchema = new mongoose.Schema(
    {
        page_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StaticPage",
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
        collection: "static_page_revisions",
        timestamps: { createdAt: "created_at", updatedAt: false },
    }
);

staticPageRevisionSchema.index({ page_id: 1, revision: 1 }, { unique: true });

module.exports =
    mongoose.models.StaticPageRevision ||
    mongoose.model("StaticPageRevision", staticPageRevisionSchema);
