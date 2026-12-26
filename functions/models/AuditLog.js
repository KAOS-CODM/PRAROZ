const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
    {
        actor_id: {
            type: String,
            required: true,
            trim: true,
        },
        actor_name: {
            type: String,
            required: true,
            trim: true,
        },
        actor_role: {
            type: String,
            required: true,
            trim: true,
        },
        action: {
            type: String,
            required: true,
            trim: true,
            index: true,
        },
        entity_type: {
            type: String,
            required: true,
            trim: true,
            index: true,
        },
        entity_id: {
            type: String,
            default: "",
            index: true,
        },
        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: {},
        },
    },
    {
        collection: "audit_logs",
        timestamps: { createdAt: "created_at", updatedAt: false },
    }
);

auditLogSchema.index({ created_at: -1 });

module.exports =
    mongoose.models.AuditLog ||
    mongoose.model("AuditLog", auditLogSchema);
