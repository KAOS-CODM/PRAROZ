const jwt = require("jsonwebtoken");
const userService = require("./editorial/userService");
const { can } = require("./editorial/permissions");

const ADMIN_JWT_SECRET = process.env.ADMIN_JWT_SECRET || "praroz_admin_secret";
const JWT_ISSUER = "foodways-admin";
const ADMIN_COOKIE_NAME = "foodways_admin_token";
const ADMIN_COOKIE_PATH = "/admin";
const ADMIN_TOKEN_MAX_AGE_SECONDS = 24 * 60 * 60;

function signAdminToken(payload, expiresIn = "1d") {
    return jwt.sign(payload, ADMIN_JWT_SECRET, { expiresIn, issuer: JWT_ISSUER });
}

function verifyAdminToken(token) {
    return jwt.verify(token, ADMIN_JWT_SECRET);
}

async function resolveAdminToken(token) {
    const payload = verifyAdminToken(token);

    if (payload.sub === "admin") {
        return {
            id: "admin",
            name: "Administrator",
            role: "administrator",
            status: "active",
            legacy: true,
            must_change_password: false,
        };
    }

    const user = await userService.getAuthState(payload.sub);

    if (!user || user.status !== "active") return null;
    if (Number(payload.token_version || 0) !== Number(user.token_version || 0)) return null;

    return {
        ...user,
        legacy: false,
    };
}

function parseCookies(req) {
    const header = req.headers?.cookie;
    if (!header || typeof header !== "string") return {};
    const out = {};
    header.split(";").forEach((part) => {
        const idx = part.indexOf("=");
        if (idx === -1) return;
        const key = part.slice(0, idx).trim();
        if (!key) return;
        const val = part.slice(idx + 1).trim();
        try {
            out[key] = decodeURIComponent(val);
        } catch {
            out[key] = val;
        }
    });
    return out;
}

function getBearerToken(req) {
    const auth = req.headers.authorization || "";
    const [scheme, token] = auth.split(" ");
    if (scheme !== "Bearer" || !token) return null;
    return token;
}

function getAdminCookieToken(req) {
    const cookies = parseCookies(req);
    const token = cookies[ADMIN_COOKIE_NAME];
    return typeof token === "string" && token ? token : null;
}

function shouldUseSecureCookie(req) {
    if (process.env.NODE_ENV === "production") return true;
    if (req.secure) return true;
    const xfProto = String(req.headers?.["x-forwarded-proto"] || "").toLowerCase();
    // Support comma-separated proxy chains: take the original/client-facing proto.
    const first = xfProto.split(",")[0].trim();
    return first === "https";
}

function serializeCookie(name, value, options = {}) {
    const parts = [`${name}=${encodeURIComponent(value)}`];
    if (options.MaxAge !== undefined) parts.push(`Max-Age=${options.MaxAge}`);
    if (options.Path) parts.push(`Path=${options.Path}`);
    if (options.HttpOnly) parts.push("HttpOnly");
    if (options.SameSite) parts.push(`SameSite=${options.SameSite}`);
    if (options.Secure) parts.push("Secure");
    return parts.join("; ");
}

function setCookieHeader(res, value) {
    if (typeof res.append === "function") {
        res.append("Set-Cookie", value);
        return;
    }
    if (typeof res.setHeader === "function") {
        const prev = res.getHeader ? res.getHeader("Set-Cookie") : undefined;
        if (!prev) res.setHeader("Set-Cookie", value);
        else if (Array.isArray(prev)) res.setHeader("Set-Cookie", [...prev, value]);
        else res.setHeader("Set-Cookie", [prev, value]);
    }
}

function setAdminAuthCookie(req, res, token) {
    if (typeof res.cookie === "function") {
        res.cookie(ADMIN_COOKIE_NAME, token, {
            httpOnly: true,
            sameSite: "lax",
            secure: shouldUseSecureCookie(req),
            path: ADMIN_COOKIE_PATH,
            maxAge: ADMIN_TOKEN_MAX_AGE_SECONDS * 1000,
        });
        return;
    }
    setCookieHeader(res, serializeCookie(ADMIN_COOKIE_NAME, token, {
        HttpOnly: true,
        SameSite: "Lax",
        Secure: shouldUseSecureCookie(req),
        Path: ADMIN_COOKIE_PATH,
        MaxAge: ADMIN_TOKEN_MAX_AGE_SECONDS,
    }));
}

function clearAdminAuthCookie(req, res) {
    const opts = {
        httpOnly: true,
        sameSite: "lax",
        secure: shouldUseSecureCookie(req),
        path: ADMIN_COOKIE_PATH,
        maxAge: 0,
    };
    if (typeof res.cookie === "function") {
        res.cookie(ADMIN_COOKIE_NAME, "", opts);
        return;
    }
    setCookieHeader(res, serializeCookie(ADMIN_COOKIE_NAME, "", {
        HttpOnly: true,
        SameSite: "Lax",
        Secure: shouldUseSecureCookie(req),
        Path: ADMIN_COOKIE_PATH,
        MaxAge: 0,
    }));
}

async function requireAdmin(req, res, next) {
    const token = getBearerToken(req);

    if (!token) {
        return res.status(401).json({ message: "Unauthorized" });
    }

    try {
        const admin = await resolveAdminToken(token);
        if (!admin) return res.status(401).json({ message: "Unauthorized" });

        req.admin = admin;
        return next();
    } catch (error) {
        console.error(
            "Admin auth verify error:",
            error && error.message ? error.message : error
        );
        return res.status(401).json({ message: "Unauthorized" });
    }
}

function requireRole(...roles) {
    return (req, res, next) => {
        const check = () => {
            if (!roles.includes(req.admin.role)) {
                return res.status(403).json({ message: "Forbidden" });
            }
            return next();
        };

        if (req.admin) return check();
        return requireAdmin(req, res, check);
    };
}

function requirePermission(permission) {
    return (req, res, next) => {
        const check = () => {
            if (!can(req.admin.role, permission)) {
                return res.status(403).json({
                    error: { code: "FORBIDDEN", message: "Forbidden" },
                });
            }
            return next();
        };

        if (req.admin) return check();
        return requireAdmin(req, res, check);
    };
}

function requirePasswordChanged(req, res, next) {
    if (req.admin?.must_change_password) {
        return res.status(403).json({
            error: {
                code: "PASSWORD_CHANGE_REQUIRED",
                message: "Change the temporary password before continuing.",
            },
        });
    }
    return next();
}

function adminValidateRoute(req, res) {
    const password = req.body?.password;
    if (!password || password !== process.env.ADMIN_PASSWORD) {
        return res.status(401).json({ valid: false });
    }

    const token = signAdminToken({ sub: "admin", role: "administrator" });

    setAdminAuthCookie(req, res, token);
    return res.json({ valid: true, token });
}

module.exports = {
    ADMIN_COOKIE_NAME,
    ADMIN_COOKIE_PATH,
    requireAdmin,
    requireRole,
    requirePermission,
    requirePasswordChanged,
    adminValidateRoute,
    signAdminToken,
    verifyAdminToken,
    resolveAdminToken,
    parseCookies,
    getBearerToken,
    getAdminCookieToken,
    setAdminAuthCookie,
    clearAdminAuthCookie,
};
