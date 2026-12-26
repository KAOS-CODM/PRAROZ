const storage = require("./editorialStorage");

async function recordAudit({
    actor,
    action,
    entity_type,
    entity_id = "",
    metadata = {},
}) {
    const entry = {
        actor_id: String(actor?.id || "admin"),
        actor_name: actor?.name || "Administrator",
        actor_role: actor?.role || "administrator",
        action,
        entity_type,
        entity_id: String(entity_id || ""),
        metadata,
    };

    try {
        return await storage.auditLogs.create(entry);
    } catch (error) {
        console.error("Audit log write failed:", error.message);
        return null;
    }
}

async function listAudit({ page = 1, limit = 50, action, entity_type, entity_id } = {}) {
    const filter = {};
    if (action) filter.action = action;
    if (entity_type) filter.entity_type = entity_type;
    if (entity_id) filter.entity_id = String(entity_id);

    const result = await storage.auditLogs.list({
        filter,
        page,
        limit,
        sort: { created_at: -1 },
    });

    return {
        items: result.items,
        total: result.total,
        page,
        limit,
    };
}

module.exports = {
    recordAudit,
    listAudit,
};
