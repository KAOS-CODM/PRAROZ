const mongoose = require("mongoose");
const { timestamps } = require("./editorialFields");

const mediaSchema = new mongoose.Schema(
    {
        cloudinary_public_id: {
            type: String,
            required: true,
            trim: true,
            unique: true,
            index: true,
        },
        url: {
            type: String,
            trim: true,
            default: "",
        },
        secure_url: {
            type: String,
            required: true,
            trim: true,
        },
        resource_type: {
            type: String,
            enum: ["image", "video", "raw"],
            default: "image",
        },
        format: {
            type: String,
            trim: true,
            default: "",
        },
        width: {
            type: Number,
            min: 0,
            default: 0,
        },
        height: {
            type: Number,
            min: 0,
            default: 0,
        },
        bytes: {
            type: Number,
            min: 0,
            default: 0,
        },
        alt: {
            type: String,
            trim: true,
            maxlength: 300,
            default: "",
        },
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
        focal_point: {
            x: { type: Number, min: 0, max: 1, default: 0.5 },
            y: { type: Number, min: 0, max: 1, default: 0.5 },
        },
        folder: {
            type: String,
            trim: true,
            default: "",
        },
        tags: {
            type: [String],
            default: [],
        },
        // Phase 6O: central media registration / library state
        approval_status: {
            type: String,
            enum: ["pending", "approved", "rejected"],
            default: "approved", // default keeps legacy/admin-created records usable
            index: true,
        },
        source: {
            type: String,
            trim: true,
            default: "admin_upload",
        },
        original_filename: {
            type: String,
            trim: true,
            default: "",
        },
        uploaded_by: {
            type: String,
            trim: true,
            default: "",
        },
        uploaded_by_name: {
            type: String,
            trim: true,
            default: "",
        },
        reviewed_at: {
            type: Date,
            default: null,
        },
        reviewed_by: {
            type: String,
            trim: true,
            default: "",
        },
    },
    {
        collection: "media",
        timestamps,
    }
);

mediaSchema.index({ tags: 1 });
mediaSchema.index({ approval_status: 1, createdAt: -1 });

module.exports = mongoose.models.Media || mongoose.model("Media", mediaSchema);
