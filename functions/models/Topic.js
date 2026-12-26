const mongoose = require("mongoose");
const { slugField, seoFields, mediaRef, timestamps } = require("./editorialFields");

const topicSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
        },
        slug: slugField,
        description: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: "",
        },
        parent_topic_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Topic",
            default: null,
        },
        cover_media_id: mediaRef,
        accent_color: {
            type: String,
            trim: true,
            default: "",
            validate: {
                validator: (value) => !value || /^#[0-9a-f]{6}$/i.test(value),
                message: "Accent colour must be a six-digit hex value.",
            },
        },
        ...seoFields,
    },
    {
        collection: "topics",
        timestamps,
    }
);

topicSchema.pre("validate", function (next) {
    if (
        this.parent_topic_id &&
        this._id &&
        String(this.parent_topic_id) === String(this._id)
    ) {
        return next(new Error("A topic cannot be its own parent."));
    }
    next();
});

topicSchema.index({ parent_topic_id: 1 });

module.exports = mongoose.models.Topic || mongoose.model("Topic", topicSchema);
