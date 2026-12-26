const { Schema } = require("mongoose");

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const slugField = {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    match: [SLUG_PATTERN, "Slug must use lowercase letters, numbers and single hyphens."],
    unique: true,
    index: true,
};

const seoFields = {
    seo_title: {
        type: String,
        trim: true,
        maxlength: 70,
        default: "",
    },
    seo_description: {
        type: String,
        trim: true,
        maxlength: 180,
        default: "",
    },
    canonical_url: {
        type: String,
        trim: true,
        default: "",
    },
    social_image_url: {
        type: String,
        trim: true,
        default: "",
    },
};

const publicationStatusField = {
    type: String,
    enum: ["draft", "in_review", "scheduled", "published", "archived"],
    default: "draft",
    required: true,
    index: true,
};

const collectionStatusField = {
    type: String,
    enum: ["draft", "in_review", "scheduled", "published", "archived"],
    default: "draft",
    required: true,
    index: true,
};

const mediaRef = {
    type: Schema.Types.ObjectId,
    ref: "Media",
    default: null,
};

const timestamps = {
    createdAt: "created_at",
    updatedAt: "updated_at",
};

module.exports = {
    SLUG_PATTERN,
    slugField,
    seoFields,
    publicationStatusField,
    collectionStatusField,
    mediaRef,
    timestamps,
};
