const mongoose = require("mongoose");
const { slugField, mediaRef, timestamps } = require("./editorialFields");

const socialLinkSchema = new mongoose.Schema(
    {
        platform: {
            type: String,
            required: true,
            trim: true,
            maxlength: 40,
        },
        url: {
            type: String,
            required: true,
            trim: true,
            validate: {
                validator: (value) => /^https?:\/\/[^\s]+$/i.test(value),
                message: "Social link must be an http(s) URL.",
            },
        },
        verified: {
            type: Boolean,
            default: false,
        },
    },
    { _id: false }
);

const contributorSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
        },
        slug: slugField,
        bio: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: "",
        },
        portrait_media_id: mediaRef,
        expertise: {
            type: [String],
            default: [],
        },
        location: {
            type: String,
            trim: true,
            maxlength: 120,
            default: "",
        },
        social_links: {
            type: [socialLinkSchema],
            default: [],
        },
        publication: {
            type: String,
            enum: ["FOODWAYS"],
            default: "FOODWAYS",
        },
    },
    {
        collection: "contributors",
        timestamps,
    }
);

contributorSchema.index({ expertise: 1 });

module.exports = mongoose.models.Contributor || mongoose.model("Contributor", contributorSchema);
