const storage = require("./editorial/editorialStorage");
const auditService = require("./editorial/auditService");
const { assertCan } = require("./editorial/permissions");

const SETTINGS_KEY = "site_settings";

const DEFAULTS = Object.freeze({
    general: Object.freeze({
        site_name: "FOODWAYS",
        descriptor: "An Independent Food Journal",
        tagline: "Stories behind what we eat.",
        contact_email: "",
    }),
    navigation: Object.freeze({
        header_items: Object.freeze([
            { label: "Home", href: "/", visible: true, order: 0 },
            { label: "Explore", href: "/explore", visible: true, order: 1 },
            { label: "Discover", href: "/discover", visible: true, order: 2 },
            { label: "Journal", href: "/articles", visible: true, order: 3 },
            { label: "About", href: "/about", visible: true, order: 4 },
            { label: "Contact", href: "/contact", visible: true, order: 5 },
        ]),
        cta_label: "Submit a recipe",
        cta_href: "/submit",
        cta_visible: true,
    }),
    footer: Object.freeze({
        description: "Stories behind what we eat. A global food journal with Nigeria at the centre of its attention.",
        columns: Object.freeze([
            {
                title: "Read",
                order: 0,
                links: [
                    { label: "Home", href: "/", visible: true, order: 0 },
                    { label: "Explore", href: "/explore", visible: true, order: 1 },
                    { label: "Discover", href: "/discover", visible: true, order: 2 },
                    { label: "Journal", href: "/articles", visible: true, order: 3 },
                    { label: "About", href: "/about", visible: true, order: 4 },
                ],
            },
            {
                title: "Contribute",
                order: 1,
                links: [
                    { label: "Submit a recipe", href: "/submit", visible: true, order: 0 },
                    { label: "Contact", href: "/contact", visible: true, order: 1 },
                    { label: "Newsletter", href: "/#newsletter", visible: true, order: 2 },
                    { label: "Sitemap", href: "/sitemap.xml", visible: true, order: 3 },
                ],
            },
            {
                title: "Legal",
                order: 2,
                links: [
                    { label: "Privacy", href: "/privacy", visible: true, order: 0 },
                    { label: "Terms", href: "/terms", visible: true, order: 1 },
                ],
            },
        ]),
        copyright_text: "FOODWAYS. All rights reserved.",
        show_year: true,
    }),
    homepage: Object.freeze({
        hero_kicker: "An Independent Food Journal",
        hero_title: "Stories behind what we eat.",
        hero_description: "FOODWAYS is a global food publication following dishes, ingredients and the people who carry them - with Nigeria at the centre of its attention.",
        primary_cta_label: "Enter the journal",
        primary_cta_href: "#journal",
        secondary_cta_label: "Browse recipes",
        secondary_cta_href: "/explore",
        newsletter_kicker: "The Dispatch",
        newsletter_title: "A letter from the journal.",
        newsletter_description: "Occasional notes on food, place and the people who keep both alive.",
    }),
    social: Object.freeze({
        links: Object.freeze([]),
    }),
    seo: Object.freeze({
        default_title: "FOODWAYS | An Independent Food Journal",
        title_template: "%s | FOODWAYS",
        default_description: "Stories behind what we eat. FOODWAYS is a global food journal covering food history, culinary cultures, ingredients, people, food systems and recipes, with Nigeria at the centre of its attention.",
        default_og_image: "/images/foodways-og-image.jpg",
    }),
    newsletter: Object.freeze({
        enabled: true,
        headline: "A letter from the journal.",
        description: "Occasional notes on food, place and the people who keep both alive.",
        cta_label: "Subscribe",
        success_message: "Successfully subscribed!",
    }),
});

const SETTING_GROUPS = Object.freeze(Object.keys(DEFAULTS));

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asTrimmedString(value, fallback = "", { max = 300 } = {}) {
    if (value === null || value === undefined) return fallback;
    if (typeof value !== "string") return fallback;
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    return trimmed.slice(0, max);
}

function asOptionalString(value, fallback = "", opts = {}) {
    if (value === null || value === undefined) return fallback;
    if (typeof value !== "string") return fallback;
    const trimmed = value.trim();
    return trimmed.slice(0, opts.max || 300);
}

function asBoolean(value, fallback = false) {
    if (typeof value === "boolean") return value;
    if (value === "true") return true;
    if (value === "false") return false;
    return fallback;
}

function asOrder(value, fallback = 0) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(0, Math.min(9999, Math.round(num)));
}

function isSafeHref(value) {
    if (typeof value !== "string") return false;
    const href = value.trim();
    if (!href) return false;
    if (href.startsWith("#")) return /^#[A-Za-z0-9_\-:/?=&.%]*$/.test(href);
    if (href.startsWith("/")) {
        if (href.startsWith("//")) return false;
        if (href.includes("\\")) return false;
        return /^\/[A-Za-z0-9_\-./?=&%#]*$/.test(href);
    }
    try {
        const url = new URL(href);
        return ["http:", "https:", "mailto:"].includes(url.protocol);
    } catch {
        return false;
    }
}

function normalizeHref(value, fallback = "/") {
    const href = asTrimmedString(value, fallback, { max: 500 });
    if (!isSafeHref(href)) return fallback;
    return href;
}

function normalizeEmail(value, fallback = "") {
    const email = asOptionalString(value, fallback, { max: 254 }).toLowerCase();
    if (!email) return "";
    // basic sanity check; empty is allowed (public contact may be form-based)
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    return ok ? email : fallback;
}

function normalizeImagePath(value, fallback = "/images/foodways-og-image.jpg") {
    const raw = asTrimmedString(value, fallback, { max: 500 });
    if (isSafeHref(raw) && !raw.startsWith("mailto:")) return raw;
    return fallback;
}

function normalizeLinkItem(item, fallback = {}, { maxLabel = 80 } = {}) {
    const source = isPlainObject(item) ? item : {};
    const label = asTrimmedString(source.label, fallback.label || "", { max: maxLabel });
    const href = normalizeHref(source.href, fallback.href || "/");
    return {
        label: label || fallback.label || "",
        href,
        visible: asBoolean(source.visible, fallback.visible !== false),
        order: asOrder(source.order, fallback.order || 0),
    };
}

function normalizeNavItems(items, fallback = []) {
    const source = Array.isArray(items) ? items : fallback;
    return source
        .filter((item) => isPlainObject(item) || typeof item === "string")
        .map((item, index) => {
            const fallbackItem = fallback[index] || { label: "Link", href: "/", visible: true, order: index };
            return normalizeLinkItem(item, fallbackItem, { maxLabel: 40 });
        })
        .filter((item) => item.label && item.href)
        .slice(0, 12)
        .map((item, index) => ({ ...item, order: index }));
}

function normalizeFooterColumns(columns, fallback = []) {
    const source = Array.isArray(columns) ? columns : fallback;
    return source
        .filter(isPlainObject)
        .map((column, index) => {
            const fallbackColumn = fallback[index] || { title: "Links", order: index, links: [] };
            const title = asTrimmedString(column.title, fallbackColumn.title || "Links", { max: 40 });
            const links = normalizeNavItems(column.links, Array.isArray(fallbackColumn.links) ? fallbackColumn.links : []);
            return { title, order: asOrder(column.order, index), links: links.map((l, i) => ({ ...l, order: i })) };
        })
        .filter((column) => column.title)
        .slice(0, 6)
        .map((column, index) => ({ ...column, order: index }));
}

function normalizeSocialLinks(items, fallback = []) {
    const source = Array.isArray(items) ? items : fallback;
    const allowedPlatforms = new Set(["x", "twitter", "instagram", "facebook", "youtube", "linkedin", "tiktok", "threads", "pinterest", "whatsapp", "email", "website"]);
    return source
        .filter(isPlainObject)
        .map((item, index) => {
            const fallbackItem = fallback[index] || {};
            const platform = asTrimmedString(item.platform, fallbackItem.platform || "website", { max: 30 }).toLowerCase();
            const safePlatform = allowedPlatforms.has(platform) ? platform : asTrimmedString(platform, "website", { max: 30 });
            const url = normalizeHref(item.url, fallbackItem.url || "https://example.com");
            const isHttp = /^https?:/i.test(url) || /^mailto:/i.test(url);
            return {
                platform: safePlatform,
                label: asTrimmedString(item.label, fallbackItem.label || safePlatform, { max: 40 }),
                url: isHttp ? url : (fallbackItem.url || ""),
                visible: asBoolean(item.visible, fallbackItem.visible === true),
                order: asOrder(item.order, index),
            };
        })
        .filter((item) => item.label && item.url)
        .slice(0, 12)
        .map((item, index) => ({ ...item, order: index }));
}

function normalizeGeneral(input, defaults = DEFAULTS.general) {
    const source = isPlainObject(input) ? input : {};
    return {
        site_name: asTrimmedString(source.site_name, defaults.site_name, { max: 80 }),
        descriptor: asTrimmedString(source.descriptor, defaults.descriptor, { max: 120 }),
        tagline: asTrimmedString(source.tagline, defaults.tagline, { max: 160 }),
        contact_email: normalizeEmail(source.contact_email, defaults.contact_email),
    };
}

function normalizeNavigation(input, defaults = DEFAULTS.navigation) {
    const source = isPlainObject(input) ? input : {};
    return {
        header_items: normalizeNavItems(source.header_items, clone(defaults.header_items)),
        cta_label: asTrimmedString(source.cta_label, defaults.cta_label, { max: 40 }),
        cta_href: normalizeHref(source.cta_href, defaults.cta_href),
        cta_visible: asBoolean(source.cta_visible, defaults.cta_visible),
    };
}

function normalizeFooter(input, defaults = DEFAULTS.footer) {
    const source = isPlainObject(input) ? input : {};
    return {
        description: asTrimmedString(source.description, defaults.description, { max: 300 }),
        columns: normalizeFooterColumns(source.columns, clone(defaults.columns)),
        copyright_text: asTrimmedString(source.copyright_text, defaults.copyright_text, { max: 120 }),
        show_year: asBoolean(source.show_year, defaults.show_year),
    };
}

function normalizeHomepage(input, defaults = DEFAULTS.homepage) {
    const source = isPlainObject(input) ? input : {};
    return {
        hero_kicker: asTrimmedString(source.hero_kicker, defaults.hero_kicker, { max: 80 }),
        hero_title: asTrimmedString(source.hero_title, defaults.hero_title, { max: 140 }),
        hero_description: asTrimmedString(source.hero_description, defaults.hero_description, { max: 400 }),
        primary_cta_label: asTrimmedString(source.primary_cta_label, defaults.primary_cta_label, { max: 40 }),
        primary_cta_href: normalizeHref(source.primary_cta_href, defaults.primary_cta_href),
        secondary_cta_label: asTrimmedString(source.secondary_cta_label, defaults.secondary_cta_label, { max: 40 }),
        secondary_cta_href: normalizeHref(source.secondary_cta_href, defaults.secondary_cta_href),
        newsletter_kicker: asTrimmedString(source.newsletter_kicker, defaults.newsletter_kicker, { max: 80 }),
        newsletter_title: asTrimmedString(source.newsletter_title, defaults.newsletter_title, { max: 140 }),
        newsletter_description: asTrimmedString(source.newsletter_description, defaults.newsletter_description, { max: 300 }),
    };
}

function normalizeSocial(input, defaults = DEFAULTS.social) {
    const source = isPlainObject(input) ? input : {};
    return {
        links: normalizeSocialLinks(source.links, clone(defaults.links)),
    };
}

function normalizeSeo(input, defaults = DEFAULTS.seo) {
    const source = isPlainObject(input) ? input : {};
    const titleTemplate = asTrimmedString(source.title_template, defaults.title_template, { max: 120 });
    return {
        default_title: asTrimmedString(source.default_title, defaults.default_title, { max: 160 }),
        title_template: titleTemplate.includes("%s") ? titleTemplate : defaults.title_template,
        default_description: asTrimmedString(source.default_description, defaults.default_description, { max: 320 }),
        default_og_image: normalizeImagePath(source.default_og_image, defaults.default_og_image),
    };
}

function normalizeNewsletter(input, defaults = DEFAULTS.newsletter) {
    const source = isPlainObject(input) ? input : {};
    return {
        enabled: asBoolean(source.enabled, defaults.enabled),
        headline: asTrimmedString(source.headline, defaults.headline, { max: 140 }),
        description: asTrimmedString(source.description, defaults.description, { max: 300 }),
        cta_label: asTrimmedString(source.cta_label, defaults.cta_label, { max: 40 }),
        success_message: asTrimmedString(source.success_message, defaults.success_message, { max: 160 }),
    };
}

const NORMALIZERS = {
    general: normalizeGeneral,
    navigation: normalizeNavigation,
    footer: normalizeFooter,
    homepage: normalizeHomepage,
    social: normalizeSocial,
    seo: normalizeSeo,
    newsletter: normalizeNewsletter,
};

function getDefaultSettings() {
    return clone(DEFAULTS);
}

function normalizeSettings(input = {}, { partial = false, base = getDefaultSettings() } = {}) {
    const source = isPlainObject(input) ? input : {};
    const result = {};

    for (const group of SETTING_GROUPS) {
        if (partial && !(group in source)) {
            result[group] = clone(base[group]);
            continue;
        }
        const rawGroup = source[group];
        // For missing or malformed group, fall back to defaults (or base) gracefully.
        result[group] = NORMALIZERS[group](isPlainObject(rawGroup) ? rawGroup : (partial ? base[group] : {}), base[group] || DEFAULTS[group]);
    }

    return result;
}

function validateSettingsPayload(input, { partial = false } = {}) {
    if (!isPlainObject(input)) {
        const error = new Error("Settings payload must be an object.");
        error.status = 400;
        error.code = "INVALID_SETTINGS";
        throw error;
    }

    const unknownGroups = Object.keys(input).filter((key) => !SETTING_GROUPS.includes(key));
    if (unknownGroups.length) {
        const error = new Error(`Unknown settings group(s): ${unknownGroups.join(", ")}`);
        error.status = 400;
        error.code = "INVALID_SETTINGS_GROUP";
        throw error;
    }

    if (!partial) {
        const missing = SETTING_GROUPS.filter((group) => !(group in input));
        // Missing groups are allowed and will be defaulted, but reject explicit non-object groups.
    }

    for (const group of Object.keys(input)) {
        if (input[group] !== undefined && !isPlainObject(input[group])) {
            const error = new Error(`Settings group \"${group}\" must be an object.`);
            error.status = 400;
            error.code = "INVALID_SETTINGS_GROUP";
            throw error;
        }
    }

    // Validate selected field types where explicit values are provided (normalizer also handles safely).
    const errors = [];
    const g = isPlainObject(input.general) ? input.general : null;
    if (g && "contact_email" in g && g.contact_email !== "" && g.contact_email !== null && g.contact_email !== undefined) {
        if (typeof g.contact_email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.contact_email.trim())) {
            errors.push("general.contact_email must be a valid email address.");
        }
    }
    const seo = isPlainObject(input.seo) ? input.seo : null;
    if (seo && "default_og_image" in seo && seo.default_og_image !== undefined && seo.default_og_image !== null && seo.default_og_image !== "") {
        if (typeof seo.default_og_image !== "string" || !isSafeHref(seo.default_og_image.trim())) {
            errors.push("seo.default_og_image must be a valid URL or site path.");
        }
    }
    if (seo && "title_template" in seo && seo.title_template !== undefined && seo.title_template !== null) {
        if (typeof seo.title_template !== "string" || !seo.title_template.includes("%s")) {
            errors.push("seo.title_template must include %s.");
        }
    }

    const checkHrefFields = (groupName, fields) => {
        const group = isPlainObject(input[groupName]) ? input[groupName] : null;
        if (!group) return;
        for (const field of fields) {
            if (field in group && group[field] !== undefined && group[field] !== null && group[field] !== "") {
                if (typeof group[field] !== "string" || !isSafeHref(group[field].trim())) {
                    errors.push(`${groupName}.${field} must be a valid URL or site path.`);
                }
            }
        }
    };
    checkHrefFields("navigation", ["cta_href"]);
    checkHrefFields("homepage", ["primary_cta_href", "secondary_cta_href"]);

    const checkUrlArrays = (groupName, arrayField, label) => {
        const group = isPlainObject(input[groupName]) ? input[groupName] : null;
        if (!group || !(arrayField in group)) return;
        if (!Array.isArray(group[arrayField])) {
            errors.push(`${groupName}.${arrayField} must be an array.`);
            return;
        }
        group[arrayField].forEach((item, index) => {
            if (!isPlainObject(item)) {
                errors.push(`${label}[${index}] must be an object.`);
                return;
            }
            if ("href" in item && item.href !== undefined && item.href !== null && item.href !== "") {
                if (typeof item.href !== "string" || !isSafeHref(item.href.trim())) {
                    errors.push(`${label}[${index}].href must be a valid URL or site path.`);
                }
            }
            if ("url" in item && item.url !== undefined && item.url !== null && item.url !== "") {
                if (typeof item.url !== "string" || !isSafeHref(item.url.trim())) {
                    errors.push(`${label}[${index}].url must be a valid URL.`);
                }
            }
        });
    };
    checkUrlArrays("navigation", "header_items", "navigation.header_items");
    checkUrlArrays("social", "links", "social.links");

    if (isPlainObject(input.footer) && "columns" in input.footer) {
        if (!Array.isArray(input.footer.columns)) {
            errors.push("footer.columns must be an array.");
        } else {
            input.footer.columns.forEach((column, cIndex) => {
                if (!isPlainObject(column)) { errors.push(`footer.columns[${cIndex}] must be an object.`); return; }
                if ("links" in column) {
                    if (!Array.isArray(column.links)) {
                        errors.push(`footer.columns[${cIndex}].links must be an array.`);
                    } else {
                        column.links.forEach((link, lIndex) => {
                            if (!isPlainObject(link)) { errors.push(`footer.columns[${cIndex}].links[${lIndex}] must be an object.`); return; }
                            if ("href" in link && link.href !== undefined && link.href !== null && link.href !== "") {
                                if (typeof link.href !== "string" || !isSafeHref(link.href.trim())) {
                                    errors.push(`footer.columns[${cIndex}].links[${lIndex}].href must be a valid URL or site path.`);
                                }
                            }
                        });
                    }
                }
            });
        }
    }

    if (errors.length) {
        const error = new Error(errors[0]);
        error.status = 400;
        error.code = "INVALID_SETTINGS";
        error.details = errors;
        throw error;
    }

    return true;
}

function sanitizeStoredSettings(stored) {
    if (!isPlainObject(stored)) return getDefaultSettings();
    // Ignore internal fields and normalize safely.
    const candidate = {};
    for (const group of SETTING_GROUPS) {
        candidate[group] = stored[group];
    }
    return normalizeSettings(candidate, { partial: false, base: getDefaultSettings() });
}

const PUBLIC_CACHE_TTL_MS = 30 * 1000;
let publicSettingsCache = { value: null, expiresAt: 0 };

function invalidateSiteSettingsCache() {
    publicSettingsCache = { value: null, expiresAt: 0 };
}

async function loadStoredSettings() {
    const stored = await storage.siteSettings.findOne({ key: SETTINGS_KEY });
    return stored || null;
}

async function getSettings() {
    const stored = await loadStoredSettings();
    if (!stored) {
        return {
            key: SETTINGS_KEY,
            ...getDefaultSettings(),
            source: "defaults",
        };
    }

    return {
        key: SETTINGS_KEY,
        ...sanitizeStoredSettings(stored),
        source: "database",
        updated_at: stored.updated_at || null,
    };
}

function pickChangedGroups(before, after) {
    const changed = [];
    for (const group of SETTING_GROUPS) {
        if (JSON.stringify(before[group]) !== JSON.stringify(after[group])) {
            changed.push(group);
        }
    }
    return changed;
}

async function saveSettings(input, { actor, partial = true } = {}) {
    if (!actor || !actor.role) {
        const error = new Error("Authentication required.");
        error.status = 401;
        error.code = "UNAUTHORIZED";
        throw error;
    }
    assertCan(actor.role, "settings:manage");

    validateSettingsPayload(input, { partial });

    const current = await getSettings();
    const base = {};
    for (const group of SETTING_GROUPS) base[group] = current[group];

    const mergedInput = {};
    for (const group of SETTING_GROUPS) {
        if (Object.prototype.hasOwnProperty.call(input, group)) {
            mergedInput[group] = { ...(isPlainObject(base[group]) ? base[group] : {}), ...(isPlainObject(input[group]) ? input[group] : {}) };
        }
    }
    const normalized = normalizeSettings(mergedInput, { partial: true, base });

    const changedGroups = pickChangedGroups(base, normalized);
    const now = new Date().toISOString();
    const payload = {
        key: SETTINGS_KEY,
        ...normalized,
        updated_at: now,
    };

    const existing = await loadStoredSettings();
    let saved;
    if (existing && existing._id) {
        saved = await storage.siteSettings.updateById(existing._id, { $set: payload });
    } else {
        saved = await storage.siteSettings.create({ ...payload, created_at: now });
    }

    if (changedGroups.length > 0) {
        await auditService.recordAudit({
            actor,
            action: "settings.updated",
            entity_type: "site_settings",
            entity_id: SETTINGS_KEY,
            metadata: {
                changed_groups: changedGroups,
                // Counts only; never log values.
                group_field_counts: Object.fromEntries(changedGroups.map((group) => [group, Object.keys(normalized[group] || {}).length])),
            },
        });
    }

    invalidateSiteSettingsCache();

    const result = sanitizeStoredSettings(saved || payload);
    return {
        key: SETTINGS_KEY,
        ...result,
        updated_at: (saved && saved.updated_at) || now,
        changed_groups: changedGroups,
    };
}

function serializePublicSettings(settings) {
    const safe = sanitizeStoredSettings(settings);
    // Allowlist only. No secrets, no internal IDs/metadata, no private provider settings.
    return {
        general: {
            site_name: safe.general.site_name,
            descriptor: safe.general.descriptor,
            tagline: safe.general.tagline,
        },
        navigation: {
            header_items: safe.navigation.header_items.map((item) => ({
                label: item.label,
                href: item.href,
                visible: item.visible,
                order: item.order,
            })),
            cta_label: safe.navigation.cta_label,
            cta_href: safe.navigation.cta_href,
            cta_visible: safe.navigation.cta_visible,
        },
        footer: {
            description: safe.footer.description,
            columns: safe.footer.columns.map((column) => ({
                title: column.title,
                order: column.order,
                links: column.links.map((link) => ({
                    label: link.label,
                    href: link.href,
                    visible: link.visible,
                    order: link.order,
                })),
            })),
            copyright_text: safe.footer.copyright_text,
            show_year: safe.footer.show_year,
        },
        homepage: {
            hero_kicker: safe.homepage.hero_kicker,
            hero_title: safe.homepage.hero_title,
            hero_description: safe.homepage.hero_description,
            primary_cta_label: safe.homepage.primary_cta_label,
            primary_cta_href: safe.homepage.primary_cta_href,
            secondary_cta_label: safe.homepage.secondary_cta_label,
            secondary_cta_href: safe.homepage.secondary_cta_href,
            newsletter_kicker: safe.homepage.newsletter_kicker,
            newsletter_title: safe.homepage.newsletter_title,
            newsletter_description: safe.homepage.newsletter_description,
        },
        social: {
            links: safe.social.links.map((item) => ({
                platform: item.platform,
                label: item.label,
                url: item.url,
                visible: item.visible,
                order: item.order,
            })),
        },
        seo: {
            default_title: safe.seo.default_title,
            title_template: safe.seo.title_template,
            default_description: safe.seo.default_description,
            default_og_image: safe.seo.default_og_image,
        },
        newsletter: {
            enabled: safe.newsletter.enabled,
            headline: safe.newsletter.headline,
            description: safe.newsletter.description,
            cta_label: safe.newsletter.cta_label,
            success_message: safe.newsletter.success_message,
        },
    };
}

async function getPublicSettings({ forceRefresh = false } = {}) {
    const now = Date.now();
    if (!forceRefresh && publicSettingsCache.value && publicSettingsCache.expiresAt > now) {
        return publicSettingsCache.value;
    }

    try {
        const settings = await getSettings();
        const safe = serializePublicSettings(settings);
        publicSettingsCache = { value: safe, expiresAt: now + PUBLIC_CACHE_TTL_MS };
        return safe;
    } catch (error) {
        // Fail safe: never break public rendering because settings lookup failed.
        console.error("Public site settings load failed:", error.message);
        const fallback = serializePublicSettings(getDefaultSettings());
        // Cache fallback briefly to avoid hot-looping failures.
        publicSettingsCache = { value: fallback, expiresAt: now + 5000 };
        return fallback;
    }
}

module.exports = {
    SETTINGS_KEY,
    SETTING_GROUPS,
    DEFAULTS,
    getDefaultSettings,
    normalizeSettings,
    validateSettingsPayload,
    sanitizeStoredSettings,
    getSettings,
    saveSettings,
    serializePublicSettings,
    getPublicSettings,
    invalidateSiteSettingsCache,
};
