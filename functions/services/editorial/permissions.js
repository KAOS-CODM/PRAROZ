const ROLES = ["administrator", "editor", "author", "contributor"];

const PERMISSIONS = {
    "content:create": ["administrator", "editor", "author", "contributor"],
    "content:read:own": ["administrator", "editor", "author", "contributor"],
    "content:read:any": ["administrator", "editor"],
    "content:edit:own": ["administrator", "editor", "author"],
    "content:edit:any": ["administrator", "editor"],
    "content:submit": ["administrator", "editor", "author", "contributor"],
    "content:review": ["administrator", "editor"],
    "content:publish": ["administrator", "editor"],
    "content:archive": ["administrator", "editor"],
    "content:delete": ["administrator"],
    "taxonomy:manage": ["administrator", "editor"],
    "contributor:manage": ["administrator", "editor"],
    "collection:manage": ["administrator", "editor"],
    "media:manage": ["administrator", "editor", "author", "contributor"],
    "user:manage": ["administrator"],
    "audit:read": ["administrator", "editor"],
    "settings:manage": ["administrator"],
};

function can(role, permission) {
    return (PERMISSIONS[permission] || []).includes(role);
}

function assertCan(role, permission) {
    if (can(role, permission)) return;

    const error = new Error("You do not have permission to perform this action.");
    error.code = "FORBIDDEN";
    error.status = 403;
    throw error;
}

module.exports = {
    ROLES,
    PERMISSIONS,
    can,
    assertCan,
};
