const { sanitizeMeta } = require('./htmlSafe');

function normalizeConfiguredOrigin(value) {
  const raw = String(value || '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    // Origin only (no path/query/hash credentials).
    return url.origin;
  } catch {
    return '';
  }
}

function getConfiguredOrigin() {
  return normalizeConfiguredOrigin(process.env.SITE_URL || process.env.PUBLIC_SITE_URL || '');
}

function getRequestOrigin(req) {
  const protocol = String(req?.protocol || 'http').replace(/:$/, '').toLowerCase();
  const safeProtocol = protocol === 'https' ? 'https' : 'http';
  const host = String(req?.get?.('host') || '').trim();
  if (!host) return '';
  // Host comes from Express request (honors trust proxy setting configured by app, not arbitrary headers here).
  // Validate host shape conservatively.
  if (!/^[a-z0-9.-]+(?::\d+)?$/i.test(host)) return '';
  try {
    const url = new URL(`${safeProtocol}://${host}`);
    return url.origin;
  } catch {
    return '';
  }
}

function getSiteOrigin(req) {
  return getConfiguredOrigin() || getRequestOrigin(req) || '';
}

function isAbsoluteHttpUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeCanonicalPath(rawPath) {
  if (typeof rawPath !== 'string' || !rawPath) return '/';
  let pathOnly = rawPath.split('#')[0].split('?')[0] || '/';
  if (!pathOnly.startsWith('/')) pathOnly = `/${pathOnly}`;
  pathOnly = pathOnly.replace(/\/{2,}/g, '/');
  if (pathOnly.length > 1 && pathOnly.endsWith('/')) pathOnly = pathOnly.slice(0, -1);
  if (pathOnly === '/index' || pathOnly === '/index.html') return '/';
  if (pathOnly === '/category.html') return '/category';
  return pathOnly;
}

function toAbsoluteSiteUrl(value, origin, { allowRelative = true, allowProtocolRelative = false } = {}) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  // Unsafe protocols
  const lower = raw.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) return '';

  // Absolute third-party/FOODWAYS URL: preserve exactly (including query/hash/transforms).
  if (isAbsoluteHttpUrl(raw)) {
    return raw;
  }

  // Protocol-relative URLs are handled explicitly and safely.
  if (raw.startsWith('//')) {
    if (!allowProtocolRelative) return '';
    const candidate = `https:${raw}`;
    return isAbsoluteHttpUrl(candidate) ? candidate : '';
  }

  if (!allowRelative) return '';

  // Root-relative FOODWAYS path
  if (raw.startsWith('/')) {
    const normalizedOrigin = normalizeConfiguredOrigin(origin) || String(origin || '').trim().replace(/\/+$/, '');
    if (!normalizedOrigin || !isAbsoluteHttpUrl(normalizedOrigin)) {
      // Can't safely absolutize without origin; return original relative path.
      return raw;
    }
    // Preserve path + query + hash for assets; callers that need canonical path normalization should do it before.
    try {
      return new URL(raw, normalizedOrigin).toString();
    } catch {
      return raw;
    }
  }

  // Unknown relative form (e.g. "images/x.jpg") - do not guess.
  return raw;
}

function buildCanonicalUrl(reqOrOrigin, pathOrUrl = '/') {
  const origin = typeof reqOrOrigin === 'string' ? (normalizeConfiguredOrigin(reqOrOrigin) || reqOrOrigin) : getSiteOrigin(reqOrOrigin);
  const raw = String(pathOrUrl || '/');
  if (isAbsoluteHttpUrl(raw)) {
    // If it's absolute but same-site path canonicalization requested, preserve as-is.
    return raw;
  }
  const path = normalizeCanonicalPath(raw);
  if (!origin) return path;
  return `${origin.replace(/\/+$/, '')}${path}`;
}

function sanitizePublicUrl(value) {
  // For general href/src outputs where we want to keep safe absolute/relative URLs.
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) return '';
  if (raw.startsWith('/')) return raw; // root-relative
  if (isAbsoluteHttpUrl(raw)) return raw;
  if (raw.startsWith('mailto:') || raw.startsWith('tel:')) return raw;
  return '';
}

module.exports = {
  normalizeConfiguredOrigin,
  getConfiguredOrigin,
  getRequestOrigin,
  getSiteOrigin,
  isAbsoluteHttpUrl,
  normalizeCanonicalPath,
  toAbsoluteSiteUrl,
  buildCanonicalUrl,
  sanitizePublicUrl,
};
