const storage = require("./editorialStorage");
const {
    validatePasswordStrength,
    hashPassword,
    verifyPassword,
    generateTemporaryPassword,
} = require("./passwords");
const { ROLES } = require("./permissions");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const serviceError = (message, code, status = 400) => {
    const error = new Error(message);
    error.code = code;
    error.status = status;
    return error;
};

function validateEmail(email) {
    const value = String(email || "").trim().toLowerCase();
    if (!EMAIL_PATTERN.test(value) || value.length > 254) {
        throw serviceError("A valid email address is required.", "INVALID_EMAIL");
    }
    return value;
}

function sanitizeUser(user) {
    if (!user) return null;

    return {
        id: String(user._id || user.id),
        name: user.name || "",
        email: user.email || "",
        role: user.role || "",
        status: user.status || "",
        must_change_password: user.must_change_password === true,
        last_login_at: user.last_login_at || null,
        created_at: user.created_at || null,
        updated_at: user.updated_at || null,
    };
}

async function listUsers({ page = 1, limit = 20 } = {}) {
    const result = await storage.users.list({ page, limit, sort: { name: 1 } });
    return {
        items: result.items.map(sanitizeUser),
        total: result.total,
        page,
        limit,
    };
}

async function getUserById(id, { includeHash = false } = {}) {
    const user = await storage.users.findById(
        id,
        includeHash ? { select: "+password_hash" } : {}
    );

    if (!user) return null;
    return includeHash ? user : sanitizeUser(user);
}

async function findUserByEmail(email, { includeHash = false } = {}) {
    const normalized = validateEmail(email);
    const user = await storage.users.findOne(
        { email: normalized },
        includeHash ? { select: "+password_hash" } : {}
    );

    if (!user) return null;
    return includeHash ? user : sanitizeUser(user);
}

async function countActiveAdministrators() {
    return storage.users.count({ role: "administrator", status: "active" });
}

async function getAuthState(id) {
    const user = await storage.users.findById(id);
    if (!user) return null;

    return {
        id: String(user._id),
        name: user.name || "",
        email: user.email || "",
        role: user.role || "",
        status: user.status || "",
        must_change_password: user.must_change_password === true,
        token_version: Number(user.token_version || 0),
    };
}

async function assertCanReduceAdministrator(target) {
    if (!target || target.role !== "administrator" || target.status !== "active") return;

    const count = await countActiveAdministrators();
    if (count <= 1) {
        throw serviceError(
            "The last active administrator cannot be removed, disabled or demoted.",
            "LAST_ADMINISTRATOR",
            409
        );
    }
}

async function createUser({ name, email, role = "contributor", password = null } = {}) {
    if (!String(name || "").trim()) {
        throw serviceError("Name is required.", "INVALID_NAME");
    }

    if (!ROLES.includes(role)) {
        throw serviceError("Invalid role.", "INVALID_ROLE");
    }

    const normalizedEmail = validateEmail(email);
    const temporary = password ? null : generateTemporaryPassword();
    const plainPassword = password || temporary;

    validatePasswordStrength(plainPassword);

    const created = await storage.users.create({
        name: String(name).trim(),
        email: normalizedEmail,
        role,
        status: "active",
        password_hash: await hashPassword(plainPassword),
        must_change_password: !password,
        password_changed_at: new Date().toISOString(),
        token_version: 0,
    });

    return {
        user: sanitizeUser(created),
        temporary_password: temporary,
    };
}

async function authenticateUser(email, password) {
    const user = await findUserByEmail(email, { includeHash: true });

    if (!user || user.status !== "active") return null;

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) return null;

    const updated = await storage.users.updateById(user._id, {
        $set: { last_login_at: new Date().toISOString() },
    });

    const finalUser = updated || user;

    return {
        user: sanitizeUser(finalUser),
        token_version: Number(finalUser.token_version || 0),
    };
}

async function changePassword(userId, { currentPassword, newPassword }) {
    const user = await getUserById(userId, { includeHash: true });
    if (!user) throw serviceError("User not found.", "NOT_FOUND", 404);

    if (user.must_change_password !== true) {
        const valid = await verifyPassword(currentPassword, user.password_hash);
        if (!valid) throw serviceError("Current password is incorrect.", "INVALID_CREDENTIALS", 401);
    }

    validatePasswordStrength(newPassword);

    const updated = await storage.users.updateById(userId, {
        $set: {
            password_hash: await hashPassword(newPassword),
            must_change_password: false,
            password_changed_at: new Date().toISOString(),
        },
        $inc: { token_version: 1 },
    });

    return sanitizeUser(updated);
}

async function resetUserPassword(targetId, newPassword = null) {
    const target = await storage.users.findById(targetId);
    if (!target) throw serviceError("User not found.", "NOT_FOUND", 404);

    const temporary = newPassword ? null : generateTemporaryPassword();
    const plainPassword = newPassword || temporary;

    validatePasswordStrength(plainPassword);

    await storage.users.updateById(targetId, {
        $set: {
            password_hash: await hashPassword(plainPassword),
            must_change_password: true,
            password_changed_at: new Date().toISOString(),
        },
        $inc: { token_version: 1 },
    });

    return { temporary_password: temporary };
}

async function updateUserRole(targetId, role) {
    if (!ROLES.includes(role)) {
        throw serviceError("Invalid role.", "INVALID_ROLE");
    }

    const target = await storage.users.findById(targetId);
    if (!target) throw serviceError("User not found.", "NOT_FOUND", 404);

    if (target.role === "administrator" && role !== "administrator") {
        await assertCanReduceAdministrator(target);
    }

    const updated = await storage.users.updateById(targetId, {
        $set: { role },
        $inc: { token_version: 1 },
    });

    return sanitizeUser(updated);
}

async function updateUserStatus(targetId, status) {
    if (!["active", "disabled"].includes(status)) {
        throw serviceError("Invalid account status.", "INVALID_STATUS");
    }

    const target = await storage.users.findById(targetId);
    if (!target) throw serviceError("User not found.", "NOT_FOUND", 404);

    if (status === "disabled") {
        await assertCanReduceAdministrator(target);
    }

    const updated = await storage.users.updateById(targetId, {
        $set: { status },
        $inc: { token_version: 1 },
    });

    return sanitizeUser(updated);
}

module.exports = {
    validateEmail,
    sanitizeUser,
    listUsers,
    getUserById,
    findUserByEmail,
    countActiveAdministrators,
    getAuthState,
    createUser,
    authenticateUser,
    changePassword,
    resetUserPassword,
    updateUserRole,
    updateUserStatus,
};
