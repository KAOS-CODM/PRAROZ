const crypto = require("crypto");
const { promisify } = require("util");

const scrypt = promisify(crypto.scrypt);

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function validatePasswordStrength(password) {
    if (typeof password !== "string" || password.length < 12) {
        const error = new Error("Password must be at least 12 characters.");
        error.code = "WEAK_PASSWORD";
        error.status = 400;
        throw error;
    }

    if (password.length > 200) {
        const error = new Error("Password is too long.");
        error.code = "WEAK_PASSWORD";
        error.status = 400;
        throw error;
    }

    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        const error = new Error("Password must include a letter and a number.");
        error.code = "WEAK_PASSWORD";
        error.status = 400;
        throw error;
    }

    return true;
}

async function hashPassword(password) {
    validatePasswordStrength(password);

    const salt = crypto.randomBytes(16).toString("hex");
    const derived = await scrypt(password, salt, SCRYPT.keylen, {
        N: SCRYPT.N,
        r: SCRYPT.r,
        p: SCRYPT.p,
    });

    return [
        "scrypt",
        SCRYPT.N,
        SCRYPT.r,
        SCRYPT.p,
        salt,
        derived.toString("hex"),
    ].join("$");
}

async function verifyPassword(password, stored) {
    if (typeof password !== "string" || typeof stored !== "string") return false;

    const parts = stored.split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;

    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = parts[4];
    const expected = Buffer.from(parts[5], "hex");

    if (!N || !r || !p || !salt || !expected.length) return false;

    const derived = await scrypt(password, salt, expected.length, { N, r, p });

    return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
}

function generateTemporaryPassword() {
    let password;

    do {
        password = crypto.randomBytes(15).toString("base64url");
    } while (!/[A-Za-z]/.test(password) || !/\d/.test(password));

    return password;
}

module.exports = {
    validatePasswordStrength,
    hashPassword,
    verifyPassword,
    generateTemporaryPassword,
};
