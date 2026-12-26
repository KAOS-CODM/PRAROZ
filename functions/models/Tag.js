const mongoose = require("mongoose");
const { slugField, timestamps } = require("./editorialFields");

const tagSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80,
        },
        slug: slugField,
        description: {
            type: String,
            trim: true,
            maxlength: 500,
            default: "",
        },
    },
    {
        collection: "tags",
        timestamps,
    }
);

module.exports = mongoose.models.Tag || mongoose.model("Tag", tagSchema);
