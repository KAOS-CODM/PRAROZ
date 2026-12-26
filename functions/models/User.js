const mongoose = require("mongoose");
const { timestamps } = require("./editorialFields");

const ROLES = ["administrator", "editor", "author", "contributor"];

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
        },
        email: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            unique: true,
            index: true,
            maxlength: 254,
        },
        password_hash: {
            type: String,
            required: true,
            select: false,
        },
        role: {
            type: String,
            enum: ROLES,
            default: "contributor",
            required: true,
        },
        status: {
            type: String,
            enum: ["active", "disabled"],
            default: "active",
            required: true,
        },
        must_change_password: {
            type: Boolean,
            default: false,
        },
        token_version: {
            type: Number,
            default: 0,
            min: 0,
        },
        last_login_at: {
            type: Date,
            default: null,
        },
        password_changed_at: {
            type: Date,
            default: null,
        },
    },
    {
        collection: "users",
        timestamps,
    }
);

userSchema.index({ role: 1, status: 1 });

const User = mongoose.models.User || mongoose.model("User", userSchema);

module.exports = User;
module.exports.ROLES = ROLES;
