const express = require('express');
const path = require('path');
const fs = require('fs');

const metaTags = require('../metatags');
const storage = require('../services/storage');
const editorialQueries = require('../services/editorial/contentQueries');
const siteSettingsService = require('../services/siteSettingsService');
const staticPageService = require('../services/editorial/staticPageService');
const { sanitizeMeta, escapeHtml, jsonLdScript } = require('../services/htmlSafe');
const { getAdminCookieToken, resolveAdminToken, clearAdminAuthCookie } = require('../services/auth');
const { can } = require('../services/editorial/permissions');
const siteUrl = require('../services/siteUrl');

const router = express.Router();


const CATEGORY_META = {
  "desserts-baking": { name: "Desserts & Baking", description: "Sweet finishes, baked comforts and recipes made for the last course or the afternoon table." },
  "burgers-sandwiches": { name: "Burgers & Sandwiches", description: "Handheld meals built with texture, sauce and satisfying layers." },
  "pizza": { name: "Pizza", description: "Crisp bases, generous toppings and slices meant to be shared." },
  "pasta-noodles": { name: "Pasta & Noodles", description: "Comforting bowls, sauced strands and noodle dishes with character." },
  "rice-grains": { name: "Rice & Grains", description: "Everyday staples and celebratory pots built around grains." },
  "soups-stews": { name: "Soups & Stews", description: "Slow-simmered bowls, rich broths and deeply comforting pots." },
  "snacks-small-chops": { name: "Snacks & Small Chops", description: "Small bites, party favourites and the foods that disappear first." },
  "main-dishes": { name: "Main Dishes", description: "The centre of the table: hearty plates for lunch, dinner and gathering." },
  "breakfast": { name: "Breakfast", description: "Morning recipes, from quick starts to slow, generous breakfasts." },
  "drinks": { name: "Drinks", description: "Refreshing pours, warm cups and drinks for every mood." },
  "appetizers": { name: "Appetizers", description: "Opening plates and small starters to begin a meal well." },
  "salads": { name: "Salads", description: "Fresh, crisp combinations with colour and balance." },
  "desserts": { name: "Desserts", description: "Sweet treats and after-meal favourites." },
  "burgers": { name: "Burgers", description: "Juicy burgers and stacked handheld favourites." },
  "pasta": { name: "Pasta", description: "Pasta dishes for comfort and everyday cooking." }
};

// Legacy->canonical category slug aliases evidenced by existing .html redirects in this file.
const CATEGORY_CANONICAL_ALIASES = Object.freeze({
  desserts: 'desserts-baking',
  pasta: 'pasta-noodles',
  burgers: 'burgers-sandwiches',
});
const GA_SCRIPT = `
    <!-- Google tag (gtag.js) -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-RWDGMK7KP6"></script>
    <script src="/js/gtag.js"></script>
`;

const ADSENSE_META = {
  name: 'google-adsense-account',
  content: 'ca-pub-2855061272568390',
};



  function normalizeCategorySlug(slug) {
    const safe = String(slug || '').trim().toLowerCase();
    return CATEGORY_CANONICAL_ALIASES[safe] || safe;
  }

  function isCanonicalCategorySlug(slug) {
    const safe = String(slug || '').trim().toLowerCase();
    return Boolean(safe) && !CATEGORY_CANONICAL_ALIASES[safe] && Boolean(CATEGORY_META[safe]);
  }

  // Category archive route: /category/:categorySlug
  router.get('/category/:categorySlug', async (req, res) => {
    const categorySlug = String(req.params.categorySlug || '').trim().toLowerCase();
    try {
      // Redirect legacy alias slugs only when mapping is already evidenced by existing redirects.
      const canonicalSlug = normalizeCategorySlug(categorySlug);
      if (canonicalSlug !== categorySlug && CATEGORY_META[canonicalSlug]) {
        return res.redirect(301, `/category/${encodeURIComponent(canonicalSlug)}`);
      }

      // Validate category slug exists in taxonomy
      const categoryMeta = CATEGORY_META[categorySlug];
      if (!categoryMeta) {
        return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
      }

      const categoryName = categoryMeta.name;
      const categoryDescription = categoryMeta.description || `Recipes from the ${categoryName} archive.`;

      // Send the reusable category template
      const templatePath = path.join(__dirname, '../../public/category.html');
      let html = '';
      try {
        html = require('fs').readFileSync(templatePath, 'utf8');
      } catch (e) {
        return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
      }

      const siteSettings = await getPublicSiteSettingsSafe();
      const canonicalUrl = `${getBaseUrl(req)}/category/${encodeURIComponent(categorySlug)}`;
      const seoTitle = `${categoryName} Recipes`;
      const seoImage = safeImage(metaTags?.[categorySlug]?.image || metaTags?.recipes?.image, getSeoDefaults(siteSettings).image);
      const seoHtml = buildEntitySeoHtml({
        title: seoTitle,
        description: categoryDescription,
        image: seoImage,
        canonicalUrl,
        ogType: 'website',
        siteSettings,
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: `${categoryName} Recipes`,
            description: categoryDescription,
            url: canonicalUrl,
          },
          buildBreadcrumbJsonLdSimple(req, [
            { name: 'Home', url: '/' },
            { name: 'Recipes', url: '/explore' },
            { name: categoryName, url: `/category/${encodeURIComponent(categorySlug)}` },
          ]),
        ],
        req,
      });

      // Remove template title/description so injected SEO is authoritative.
      html = html.replace(/<title>[^<]*<\/title>/i, '');
      html = html.replace(/<meta\s+name=["']description["'][^>]*>/i, '');
      return res.send(injectSeoIntoHead(html, seoHtml, req));
    } catch (err) {
      console.error('Category page error:', err);
      return res.status(500).sendFile(path.join(__dirname, '../../public/404.html'));
    }
  })


/* =========================
   HELPERS
========================= */

function getBaseUrl(req) {
  return siteUrl.getSiteOrigin(req);
}

function normalizeCanonicalPath(rawPath) {
  return siteUrl.normalizeCanonicalPath(rawPath);
}

function getCanonicalUrl(req, { includeQuery = false } = {}) {
  const base = getBaseUrl(req);
  const original = req.originalUrl || req.url || '/';
  if (includeQuery) {
    // includeQuery is only for internal/debug use; still make absolute when possible.
    return siteUrl.isAbsoluteHttpUrl(original) ? original : (base ? `${base}${original}` : original);
  }
  return siteUrl.buildCanonicalUrl(base, original);
}

function absolutePublicUrl(value, reqOrOrigin, { allowRelative = true } = {}) {
  const origin = typeof reqOrOrigin === 'string' ? reqOrOrigin : getBaseUrl(reqOrOrigin);
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  // Preserve valid absolute third-party URLs exactly.
  if (siteUrl.isAbsoluteHttpUrl(raw)) return raw;
  // Protocol-relative handled explicitly (not blindly concatenated).
  if (raw.startsWith('//')) {
    const candidate = `https:${raw}`;
    return siteUrl.isAbsoluteHttpUrl(candidate) ? candidate : '';
  }
  // Unsafe protocols rejected.
  const lower = raw.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) return '';
  // Root-relative FOODWAYS paths -> absolute using origin.
  if (raw.startsWith('/')) {
    return origin ? siteUrl.toAbsoluteSiteUrl(raw, origin, { allowRelative }) : raw;
  }
  // Unknown relative forms: return as-is only if explicitly allowed and safe-ish.
  return allowRelative ? raw : '';
}

function absolutizeHeadAssetUrls(html, reqOrOrigin) {
  if (!html || typeof html !== 'string') return html;
  const origin = typeof reqOrOrigin === 'string' ? reqOrOrigin : getBaseUrl(reqOrOrigin);
  if (!origin) return html;
  // Only rewrite root-relative URLs for icon/manifest/image assets; never touch third-party absolute URLs.
  return html.replace(/(<(?:link|meta)\b[^>]*?\b(?:href|content)=["'])(\/[^"']*)(["'][^>]*>)/gi, (m, pre, url, post) => {
    if (!url.startsWith('/') || url.startsWith('//')) return m;
    const tag = m.toLowerCase();
    const isIconOrManifest = /rel=["'][^"']*(icon|apple-touch-icon|manifest)[^"']*["']/.test(tag) || /name=["']msapplication-/.test(tag);
    const isImageAsset = /\.(png|jpe?g|webp|svg|ico|gif|avif|webmanifest)(\?|#|$)/i.test(url);
    if (!isIconOrManifest && !isImageAsset) return m;
    const abs = siteUrl.toAbsoluteSiteUrl(url, origin);
    return abs && abs !== url ? `${pre}${abs}${post}` : m;
  });
}

function normalizeStr(value, fallback = '') {
  if (value === null || value === undefined) return fallback;
  const s = String(value);
  return s.trim() ? s.trim() : fallback;
}

const CANONICAL_OG_IMAGE = '/images/foodways-og-image.jpg';
const LEGACY_DEFAULT_OG_IMAGE = '/images/thumbnail/og.webp';

function normalizeOgImageValue(value) {
  const v = normalizeStr(value);
  if (!v) return '';
  // Guard active metadata fallback paths from legacy default; do not alter stored DB settings.
  if (v === LEGACY_DEFAULT_OG_IMAGE) return CANONICAL_OG_IMAGE;
  return v;
}

async function getRepresentativeArticleImageForTopic(topicId) {
  if (!topicId) return null;
  try {
    const result = await storage.articles.list({
      filter: { topic_ids: topicId, status: 'published' },
      page: 1,
      limit: 5,
      sort: { published_at: -1, created_at: -1 },
    });
    const items = Array.isArray(result?.items) ? result.items : [];
    for (const item of items) {
      const mediaId = item?.hero_media_id || item?.seo?.social_image_media_id;
      if (mediaId) {
        const media = await storage.media.findByIds([mediaId]);
        const url = media?.[0]?.url;
        if (url) return { url, alt: media?.[0]?.alt_text || item?.title || '' , width: media?.[0]?.width, height: media?.[0]?.height };
      }
      // no arbitrary HTML scraping; only structured fields
    }
  } catch (_e) {
    return null;
  }
  return null;
}

function safeImage(value, fallback = '') {
  const v = normalizeOgImageValue(value);
  const fb = normalizeOgImageValue(fallback);
  return v || fb || CANONICAL_OG_IMAGE;
}

function absoluteImageUrl(value, reqOrOrigin, fallback = CANONICAL_OG_IMAGE) {
  const origin = typeof reqOrOrigin === 'string' ? reqOrOrigin : getBaseUrl(reqOrOrigin);
  const raw = safeImage(value, fallback);
  const abs = absolutePublicUrl(raw, origin) || absolutePublicUrl(normalizeOgImageValue(fallback), origin) || absolutePublicUrl(CANONICAL_OG_IMAGE, origin);
  return abs || raw;
}

async function getPublicSiteSettingsSafe() {
  try {
    const settings = await siteSettingsService.getPublicSettings();
    return settings && typeof settings === 'object' ? settings : siteSettingsService.serializePublicSettings(siteSettingsService.getDefaultSettings());
  } catch (_e) {
    return siteSettingsService.serializePublicSettings(siteSettingsService.getDefaultSettings());
  }
}

function getSeoDefaults(siteSettings) {
  const seo = siteSettings?.seo || {};
  const general = siteSettings?.general || {};
  const configuredImage = normalizeOgImageValue(seo.default_og_image);
  return {
    siteName: normalizeStr(general.site_name, 'FOODWAYS'),
    title: normalizeStr(seo.default_title, metaTags?.home?.title || 'FOODWAYS'),
    description: normalizeStr(seo.default_description, metaTags?.home?.description || 'Delicious recipes and cooking ideas from FOODWAYS.'),
    image: configuredImage || CANONICAL_OG_IMAGE,
    titleTemplate: normalizeStr(seo.title_template, '%s | FOODWAYS'),
  };
}

function buildRobotsMetaHtml() {
  // Allow all pages; disallow only admin + api.
  // Also include sitemap.
  return `
    <meta name="robots" content="index,follow" />
  `;
}

function buildTitleHtml(title, siteSettings) {
  const plainTitle = normalizeStr(title, 'FOODWAYS');
  const defaults = getSeoDefaults(siteSettings);
  const siteName = defaults.siteName || 'FOODWAYS';
  if (new RegExp(siteName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(plainTitle)) {
    return `<title>${sanitizeMeta(plainTitle)}</title>`;
  }
  const template = defaults.titleTemplate.includes('%s') ? defaults.titleTemplate : `%s | ${siteName}`;
  const fullTitle = template.replace('%s', plainTitle);
  return `<title>${sanitizeMeta(fullTitle)}</title>`;
}

function buildDescriptionHtml(description) {
  return `<meta name="description" content="${sanitizeMeta(description)}" />`;
}

function buildKeywordsHtml(keywords) {
  if (!keywords) return '';
  return `<meta name="keywords" content="${sanitizeMeta(keywords)}" />`;
}

function buildAuthorHtml(author) {
  if (!author) return '';
  return `<meta name="author" content="${sanitizeMeta(author)}" />`;
}

function buildCanonicalLinkHtml(url) {
  return `<link rel="canonical" href="${sanitizeMeta(url)}" />`;
}

function getConfiguredTwitterHandle(siteSettings) {
  const links = Array.isArray(siteSettings?.social?.links) ? siteSettings.social.links : [];
  for (const link of links) {
    if (!link || link.visible === false) continue;
    const platform = String(link.platform || '').trim().toLowerCase();
    const label = String(link.label || '').trim().toLowerCase();
    const url = String(link.url || '').trim();
    const isTwitter = platform === 'twitter' || platform === 'x' || label === 'twitter' || label === 'x' || /(?:twitter|x)\.com\//i.test(url);
    if (!isTwitter || !url) continue;
    // Extract handle only from a clear profile URL; do not guess.
    const m = url.match(/^https?:\/\/(?:www\.)?(?:twitter|x)\.com\/@?([A-Za-z0-9_]{1,15})(?:\/|\?|#|$)/);
    if (m && m[1]) return `@${m[1]}`;
  }
  return '';
}

function getImageMimeType(imageUrl) {
  const raw = String(imageUrl || '').trim();
  if (!raw) return '';
  try {
    const pathname = new URL(raw, 'https://example.com').pathname.toLowerCase();
    if (pathname.endsWith('.jpg') || pathname.endsWith('.jpeg')) return 'image/jpeg';
    if (pathname.endsWith('.png')) return 'image/png';
    if (pathname.endsWith('.webp')) return 'image/webp';
    if (pathname.endsWith('.gif')) return 'image/gif';
    if (pathname.endsWith('.avif')) return 'image/avif';
    if (pathname.endsWith('.svg')) return 'image/svg+xml';
  } catch {
    return '';
  }
  return '';
}

function getVerifiedImageDimensions(meta = {}) {
  const width = Number(meta?.width);
  const height = Number(meta?.height);
  if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  return null;
}

function buildOpenGraphHtml({ title, description, image, url, siteName, type, locale, imageAlt, imageWidth, imageHeight, imageType, article }) {
  const lines = [];
  lines.push(`<meta property="og:url" content="${sanitizeMeta(url)}" />`);
  lines.push(`<meta property="og:site_name" content="${sanitizeMeta(siteName)}" />`);
  lines.push(`<meta property="og:type" content="${sanitizeMeta(type)}" />`);
  if (locale) lines.push(`<meta property="og:locale" content="${sanitizeMeta(locale)}" />`);
  lines.push(`<meta property="og:title" content="${sanitizeMeta(title)}" />`);
  lines.push(`<meta property="og:description" content="${sanitizeMeta(description)}" />`);
  if (image) {
    lines.push(`<meta property="og:image" content="${sanitizeMeta(image)}" />`);
    if (String(image).toLowerCase().startsWith('https://')) {
      lines.push(`<meta property="og:image:secure_url" content="${sanitizeMeta(image)}" />`);
    }
    if (imageType) lines.push(`<meta property="og:image:type" content="${sanitizeMeta(imageType)}" />`);
    if (Number.isFinite(imageWidth) && imageWidth > 0) lines.push(`<meta property="og:image:width" content="${sanitizeMeta(String(imageWidth))}" />`);
    if (Number.isFinite(imageHeight) && imageHeight > 0) lines.push(`<meta property="og:image:height" content="${sanitizeMeta(String(imageHeight))}" />`);
    if (imageAlt) lines.push(`<meta property="og:image:alt" content="${sanitizeMeta(imageAlt)}" />`);
  }
  if (article && type === 'article') {
    if (article.author) lines.push(`<meta property="article:author" content="${sanitizeMeta(article.author)}" />`);
    if (article.publishedTime) lines.push(`<meta property="article:published_time" content="${sanitizeMeta(article.publishedTime)}" />`);
    if (article.modifiedTime) lines.push(`<meta property="article:modified_time" content="${sanitizeMeta(article.modifiedTime)}" />`);
    if (article.section) lines.push(`<meta property="article:section" content="${sanitizeMeta(article.section)}" />`);
  }
  return `
    ${lines.join('\n    ')}
  `;
}

function buildTwitterCardHtml({ title, description, image, card, imageAlt, site, creator }) {
  const lines = [];
  lines.push(`<meta name="twitter:card" content="${sanitizeMeta(card)}" />`);
  if (site) lines.push(`<meta name="twitter:site" content="${sanitizeMeta(site)}" />`);
  if (creator) lines.push(`<meta name="twitter:creator" content="${sanitizeMeta(creator)}" />`);
  lines.push(`<meta name="twitter:title" content="${sanitizeMeta(title)}" />`);
  lines.push(`<meta name="twitter:description" content="${sanitizeMeta(description)}" />`);
  if (image) lines.push(`<meta name="twitter:image" content="${sanitizeMeta(image)}" />`);
  if (image && imageAlt) lines.push(`<meta name="twitter:image:alt" content="${sanitizeMeta(imageAlt)}" />`);
  return `
    ${lines.join('\n    ')}
  `;
}

function buildMetaTags(pageMeta, req, siteSettings) {
  const canonicalUrl = getCanonicalUrl(req);
  const defaults = getSeoDefaults(siteSettings);

  // Page-specific metadata takes precedence; settings defaults fill gaps.
  const title = normalizeStr(pageMeta?.title, defaults.title);
  const description = normalizeStr(pageMeta?.description, defaults.description);
  const image = absoluteImageUrl(pageMeta?.image, req, defaults.image);

  const robotsMeta = pageMeta?.robots ? pageMeta.robots : 'index,follow';
  const keywords = pageMeta?.keywords;
  const author = pageMeta?.author;
  const imageAlt = normalizeStr(pageMeta?.imageAlt, title);
  const imageDims = getVerifiedImageDimensions(pageMeta?.imageMeta);
  const imageType = normalizeStr(pageMeta?.imageType, getImageMimeType(image));
  const twitterSite = getConfiguredTwitterHandle(siteSettings);

  const og = {
    title,
    description,
    image,
    url: canonicalUrl,
    siteName: defaults.siteName || 'FOODWAYS',
    type: pageMeta?.ogType || 'website',
    locale: normalizeStr(pageMeta?.locale, ''),
    imageAlt,
    imageType,
    imageWidth: imageDims?.width,
    imageHeight: imageDims?.height,
    article: pageMeta?.article || null,
  };

  const twitter = {
    title,
    description,
    image,
    card: pageMeta?.twitterCard || 'summary_large_image',
    imageAlt,
    site: twitterSite,
    creator: normalizeStr(pageMeta?.twitterCreator, ''),
  };

  // robots meta tag (required) + canonical + OG/Twitter + GA injection
  // NOTE: keep favicon untouched by only injecting before </head>.
  const metaHtml = `
    ${buildTitleHtml(title, siteSettings)}
    <meta name="google-adsense-account" content="${sanitizeMeta(ADSENSE_META.content)}" />
    <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2855061272568390" crossorigin="anonymous"></script>
    ${buildDescriptionHtml(description)}
    ${buildKeywordsHtml(keywords)}
    ${buildAuthorHtml(author)}

    ${buildCanonicalLinkHtml(canonicalUrl)}
    <meta name="robots" content="${sanitizeMeta(robotsMeta)}" />

    ${buildOpenGraphHtml(og)}
    ${buildTwitterCardHtml(twitter)}

    ${GA_SCRIPT}
  `;

  return metaHtml;
}

function injectSeoIntoHead(html, seoHtml, reqOrOrigin) {
  // Inject exactly once by targeting </head>.
  if (!html || typeof html !== 'string') return html;

  let out = html;
  const headClose = '</head>';
  const idx = out.lastIndexOf(headClose);
  if (idx !== -1) {
    out = out.slice(0, idx) + `${seoHtml}${headClose}` + out.slice(idx + headClose.length);
  }
  if (reqOrOrigin) {
    out = absolutizeHeadAssetUrls(out, reqOrOrigin);
  }
  return out;
}

function toIsoDate(value) {
  if (!value) return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString();
}

function normalizeInstructionsToArray(instructions) {
  if (Array.isArray(instructions)) {
    return instructions
      .map((s) => (s === null || s === undefined ? '' : String(s).trim()))
      .filter(Boolean);
  }

  if (typeof instructions === 'string') {
    const trimmed = instructions.trim();
    if (!trimmed) return [];

    // If it's stored as HTML list, take text inside <li>.
    const hasListMarkup = /<\s*(ol|ul)\b/i.test(trimmed) || /<\s*li\b/i.test(trimmed);
    if (hasListMarkup) {
      const liMatches = trimmed.match(/<\s*li\b[^>]*>([\s\S]*?)<\s*\/\s*li\s*>/gi) || [];
      if (liMatches.length) {
        return liMatches
          .map((liHtml) => {
            const inner = liHtml
              .replace(/<\s*li\b[^>]*>/i, '')
              .replace(/<\s*\/\s*li\s*>/i, '');
            const withoutTags = inner.replace(/<[^>]*>/g, '');
            return withoutTags.replace(/\s+/g, ' ').trim();
          })
          .filter(Boolean);
      }
    }

    // fallback: newline-separated or numbered text
    return trimmed
      .split(/\r?\n+/g)
      .map((s) => s.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').trim())
      .filter(Boolean);
  }

  return [];
}

function normalizeIngredients(recipe) {
  // storage.js formats recipe.ingredients as part of schema? We'll be defensive.
  const ing = recipe?.recipeIngredient || recipe?.ingredients || recipe?.recipe_ingredients;
  if (Array.isArray(ing)) return ing.map((s) => String(s).trim()).filter(Boolean);
  if (typeof ing === 'string') {
    return ing
      .split(/\r?\n+/g)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (recipe?.extraContent?.nutrition && recipe?.ingredientsHtml) {
    // no-op; keep defensive.
  }
  return [];
}

function extractRecipeInstructions(recipe) {
  // storage.js guarantees recipe.instructions is Array<string> via formatRecipe()
  const instructions = recipe?.instructions || [];
  return normalizeInstructionsToArray(instructions);
}

function buildRecipeJsonLd(recipe, req, meta = {}) {
  const canonicalUrl = normalizeStr(meta.canonicalUrl, getCanonicalUrl(req));
  const name = normalizeStr(recipe?.name, '');
  const description = normalizeStr(recipe?.description, '');
  const image = absoluteImageUrl(meta.image || recipe?.image, req);

  const category = normalizeStr(recipe?.category, '');
  const recipeCategory = category || undefined;

  const recipeIngredient = normalizeIngredients(recipe);
  const recipeInstructions = extractRecipeInstructions(recipe);

  // Map recipe.prep_time/cook_time/servings/nutrition when present.
  const prepTime = normalizeStr(recipe?.prep_time || recipe?.extraContent?.prepTime || '');
  const cookTime = normalizeStr(recipe?.cook_time || recipe?.extraContent?.cookTime || '');
  const recipeYield = normalizeStr(recipe?.servings || recipe?.extraContent?.servings || '');

  const nutrition = recipe?.nutrition || recipe?.extraContent?.nutrition || undefined;
  const calories = normalizeStr(nutrition?.calories || '', '');
  const protein = normalizeStr(nutrition?.protein || '', '');
  const carbs = normalizeStr(nutrition?.carbs || '', '');
  const fat = normalizeStr(nutrition?.fat || '', '');

  const nutritionObj = {
    calories: calories || undefined,
    proteinContent: protein || undefined,
    carbohydrateContent: carbs || undefined,
    fatContent: fat || undefined,
  };

  // Build JSON-LD fields, omitting empties to reduce spam.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: name || undefined,
    description: description || undefined,
    image: image || undefined,
    recipeCategory: recipeCategory || undefined,
    recipeIngredient: recipeIngredient.length ? recipeIngredient : undefined,
    recipeInstructions: recipeInstructions.length
      ? recipeInstructions.map((step) => `<li>${escapeHtml(step)}</li>`).join('')
      : undefined,

    prepTime: prepTime || undefined,
    cookTime: cookTime || undefined,
    recipeYield: recipeYield || undefined,

    nutrition: (calories || protein || carbs || fat) ? nutritionObj : undefined,

    author: recipe?.author?.name
      ? {
          '@type': 'Person',
          name: normalizeStr(recipe.author.name, 'FOODWAYS'),
        }
      : {
          '@type': 'Person',
          name: 'FOODWAYS',
        },

    publisher: {
      '@type': 'Organization',
      name: 'FOODWAYS',
    },

    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl,
    },

    datePublished: toIsoDate(recipe?.datePublished) || toIsoDate(recipe?.created_at) || undefined,
    dateModified: toIsoDate(recipe?.dateModified) || toIsoDate(recipe?.updated_at) || undefined,
  };

  // JSON-LD recipeInstructions expects either string or structured. We used HTML <li> list.
  // Ensure we output valid JSON by removing undefined keys.
  function stripUndefined(obj) {
    if (Array.isArray(obj)) return obj.map(stripUndefined).filter((v) => v !== undefined);
    if (obj && typeof obj === 'object') {
      return Object.fromEntries(
        Object.entries(obj)
          .map(([k, v]) => [k, stripUndefined(v)])
          .filter(([, v]) => v !== undefined)
      );
    }
    return obj;
  }

  return stripUndefined(jsonLd);
}

function buildPageJsonLd(pageType, req, pageMeta) {
  const canonicalUrl = getCanonicalUrl(req);
  const title = normalizeStr(pageMeta?.title, metaTags?.home?.title || 'FOODWAYS');
  const description = normalizeStr(pageMeta?.description, metaTags?.home?.description || '');
  const image = absoluteImageUrl(pageMeta?.image, req);

  let schemaType;
  if (pageType === 'home') schemaType = 'WebSite';
  else if (pageType === 'about') schemaType = 'AboutPage';
  else if (pageType === 'contact') schemaType = 'ContactPage';
  else if (['privacy', 'terms'].includes(pageType)) schemaType = 'WebPage';
  else schemaType = 'WebPage';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': schemaType,
    name: title,
    description: description || undefined,
    image: image || undefined,
    url: canonicalUrl,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl,
    },
  };

  return jsonLd;
}

function buildBreadcrumbJsonLd(req, recipe, canonicalOverride) {
  // Home → Category → Recipe Name
  const canonicalUrl = normalizeStr(canonicalOverride, getCanonicalUrl(req));
  const baseUrl = getBaseUrl(req);

  const category = normalizeStr(recipe?.category, '');
  const name = normalizeStr(recipe?.name, '');

  const recipeSlugFromName = toSlugForUrl(name);
  const recipeUrl = `${baseUrl}/recipes/${encodeURIComponent(category)}${category ? '/' : ''}${encodeURIComponent(recipeSlugFromName || '')}`;

  const items = [];
  items.push({
    '@type': 'ListItem',
    position: 1,
    name: 'Home',
    item: `${baseUrl}/`,
  });

  if (category) {
    const categorySlug = String(category).trim().toLowerCase();
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: capitalizeFirst(category),
      item: `${baseUrl}/category/${encodeURIComponent(categorySlug)}`,
    });
  }

  items.push({
    '@type': 'ListItem',
    position: items.length + 1,
    name: name || category,
    item: canonicalUrl || recipeUrl,
  });

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items,
  };
}

function toSlugForUrl(value = '') {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]/g, '');
}

function capitalizeFirst(s = '') {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function buildRecipeSeoHtml({ recipe, req }) {
  const canonicalUrl = getCanonicalUrl(req);
  const title = normalizeStr(recipe?.name, metaTags?.home?.title || 'FOODWAYS');
  const description = normalizeStr(recipe?.description, metaTags?.home?.description || '');
  const image = absoluteImageUrl(recipe?.image, req);

  // Required extras in this task:
  // - canonical
  // - robots
  // - keywords (if present) from recipe doc
  // - author
  // - OpenGraph + Twitter (complete + og:url etc)
  // - JSON-LD
  const keywords = recipe?.keywords || recipe?.extraContent?.keywords;
  const authorName = recipe?.author?.name || recipe?.chef || 'FOODWAYS';

  const imageAlt = normalizeStr(recipe?.image_alt || recipe?.name, title);
  const seoHtml = `
    ${buildTitleHtml(title)}
    <meta name="google-adsense-account" content="${sanitizeMeta(ADSENSE_META.content)}" />
    ${buildDescriptionHtml(description)}
    ${buildKeywordsHtml(keywords)}
    ${buildAuthorHtml(authorName)}

    ${buildCanonicalLinkHtml(canonicalUrl)}
    ${buildRobotsMetaHtml()}

    ${buildOpenGraphHtml({
      title,
      description,
      image,
      url: canonicalUrl,
      siteName: 'FOODWAYS',
      type: 'recipe',
      imageAlt,
      imageType: getImageMimeType(image),
    })}

    ${buildTwitterCardHtml({
      title,
      description,
      image,
      card: 'summary_large_image',
      imageAlt,
    })}

    ${jsonLdScript(buildRecipeJsonLd(recipe, req, { canonicalUrl, image }))}
    ${jsonLdScript(buildBreadcrumbJsonLd(req, recipe, canonicalUrl))}

    ${GA_SCRIPT}
  `;

  return seoHtml;
}

function applyNewsletterVisibility(html, pageKey, siteSettings) {
  if (pageKey !== 'index') return html;
  const enabled = siteSettings?.newsletter?.enabled !== false;
  if (enabled) return html;
  // Prevent flash before client settings load; subscribe.js also enforces this.
  return html.replace(
    /<section([^>]*\bid=["']newsletter["'][^>]*)>/i,
    (m, attrs) => attrs.includes('style=') ? m : `<section${attrs} style="display:none" aria-hidden="true">`
  );
}

function injectCommonSeoForStaticPage(html, pageKey, req, siteSettings) {
  const meta = metaTags[pageKey] || metaTags.home;
  const defaults = getSeoDefaults(siteSettings);
  const pageMeta = {
    ...meta,
    // Ensure OG/Twitter type defaults for static pages.
    ogType: pageKey === 'index' || pageKey === 'home' ? 'website' : 'website',
    twitterCard: 'summary_large_image',
  };
  // For pages with no dedicated metatags entry, fall back to SEO defaults (not hardcoded home copy)
  // except index/home which already has explicit metatags.
  if (!metaTags[pageKey]) {
    pageMeta.title = pageMeta.title || defaults.title;
    pageMeta.description = pageMeta.description || defaults.description;
    pageMeta.image = pageMeta.image || defaults.image;
  }
  const seoHtml = buildMetaTags(pageMeta, req, siteSettings);

  // Static page schema JSON-LD
  const pageTypeForSchema = pageKey === 'index' ? 'home' : pageKey;
  const pageJsonLd = buildPageJsonLd(pageTypeForSchema, req, meta);

  const jsonLdHtml = `
    ${jsonLdScript(pageJsonLd)}
  `;

  // Inject both meta tags and schema JSON-LD
  return applyNewsletterVisibility(injectSeoIntoHead(html, `${seoHtml}${jsonLdHtml}`, req), pageKey, siteSettings);
}

/* =========================
   ROBOTS
========================= */
router.get('/robots.txt', (req, res) => {
  const baseUrl = getBaseUrl(req);

  // Allow all pages.
  // Disallow admin and API.
  const disallowedPaths = ['/admin/', '/api/'];
  const disallowedRules = disallowedPaths.map((p) => `\nDisallow: ${p}`).join('');

  const robotsContent = `User-agent: *${disallowedRules}\nSitemap: ${baseUrl}/sitemap.xml`;

  res.type('text/plain').send(robotsContent);
});

/* =========================
   SITEMAP (DYNAMIC)
========================= */
function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function listAllPublishedRecipes() {
  const recipes = [];
  let page = 1;
  const limit = 100;
  while (true) {
    const result = await storage.getRecipes({ filter: {}, page, limit });
    const list = Array.isArray(result?.recipes) ? result.recipes : [];
    for (const recipe of list) {
      const status = String(recipe?.status || 'published').toLowerCase();
      if (status && status !== 'published') continue;
      recipes.push(recipe);
    }
    if (!result?.pagination?.hasNext) break;
    page += 1;
    if (page > 100) break;
  }
  return recipes;
}

async function listAllPaginated(fetchPage) {
  const items = [];
  let page = 1;
  const limit = 100;
  while (true) {
    const result = await fetchPage({ page, limit });
    const list = Array.isArray(result?.items) ? result.items : [];
    items.push(...list);
    const total = Number(result?.total || 0);
    if (!list.length || items.length >= total) break;
    page += 1;
    if (page > 100) break;
  }
  return items;
}

router.get('/sitemap.xml', async (req, res) => {
  res.header('Content-Type', 'application/xml');
  const baseUrl = getBaseUrl(req);
  const urls = new Map(); // loc -> {loc,lastmod}
  const MAX_SITEMAP_URLS = 50000;
  const MAX_SITEMAP_BYTES = 50 * 1024 * 1024;
  const MAX_URL_LENGTH = 2048;

  const addUrl = (pathOrUrl, { lastmod } = {}) => {
    if (!pathOrUrl || urls.size >= MAX_SITEMAP_URLS) return;
    const loc = String(pathOrUrl).startsWith('http') ? String(pathOrUrl) : `${baseUrl}${normalizeCanonicalPath(String(pathOrUrl))}`;
    if (!loc.startsWith(baseUrl)) return;
    if (loc.length > MAX_URL_LENGTH) return; // Google sitemap URL limit
    try {
      const parsed = new URL(loc);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
      const p = parsed.pathname || '/';
      if (p.startsWith('/admin') || p.startsWith('/api') || p.startsWith('/login')) return;
    } catch { return; }
    let iso = toIsoDate(lastmod);
    if (iso && !/^\d{4}-\d{2}-\d{2}T/.test(iso)) iso = null;
    const existing = urls.get(loc);
    if (!existing) {
      urls.set(loc, { loc, lastmod: iso });
      return;
    }
    if (iso && (!existing.lastmod || iso > existing.lastmod)) existing.lastmod = iso;
  };

  // Core public pages (canonical, indexable).
  addUrl('/');
  addUrl('/about');
  addUrl('/contact');
  addUrl('/explore');
  addUrl('/discover');
  addUrl('/articles');
  addUrl('/topics');
  addUrl('/collections');
  addUrl('/contributors');
  addUrl('/submit');

  // Legal editorial pages: excluded until legal content is reviewed/approved (Phase 8.6 decision).
  const SITEMAP_EXCLUDED_STATIC_SLUGS = new Set(['privacy', 'terms', 'contact-form']);

  // Published CMS static pages (source of truth for editorial static pages).
  try {
    const publishedPages = await listAllPaginated(({ page, limit }) => staticPageService.listPublishedPages({ page, limit }));
    for (const page of publishedPages) {
      const slug = String(page?.slug || '').trim().toLowerCase();
      if (!slug || SITEMAP_EXCLUDED_STATIC_SLUGS.has(slug)) continue;
      if (typeof staticPageService.isReservedSlug === 'function' && staticPageService.isReservedSlug(slug)) continue;
      addUrl(`/${slug}`, { lastmod: page?.updated_at || page?.published_at || page?.created_at });
    }
  } catch (err) {
    console.error('Sitemap static page generation error:', err);
  }

  // Canonical public category pages (exclude legacy alias slugs evidenced by redirects).
  for (const slug of Object.keys(CATEGORY_META)) {
    const safe = String(slug || '').trim().toLowerCase();
    if (!safe || CATEGORY_CANONICAL_ALIASES[safe]) continue;
    addUrl(`/category/${encodeURIComponent(safe)}`);
  }

  // Published articles.
  try {
    const articles = await listAllPaginated(({ page, limit }) => editorialQueries.listArticles({ page, limit, now: new Date() }));
    for (const article of articles) {
      const slug = String(article?.slug || '').trim();
      if (!slug) continue;
      addUrl(`/articles/${encodeURIComponent(slug)}`, { lastmod: article?.updated_at || article?.published_at || article?.created_at });
    }
  } catch (err) {
    console.error('Sitemap article generation error:', err);
  }

  // Eligible public topics.
  try {
    const topics = await listAllPaginated(({ page, limit }) => editorialQueries.listTopics({ page, limit, now: new Date() }));
    for (const topic of topics) {
      const slug = String(topic?.slug || '').trim();
      if (!slug) continue;
      addUrl(`/topics/${encodeURIComponent(slug)}`, { lastmod: topic?.updated_at || topic?.created_at });
    }
  } catch (err) {
    console.error('Sitemap topic generation error:', err);
  }

  // Published collections.
  try {
    const collections = await listAllPaginated(({ page, limit }) => editorialQueries.listCollections({ page, limit, now: new Date() }));
    for (const collection of collections) {
      const slug = String(collection?.slug || '').trim();
      if (!slug) continue;
      addUrl(`/collections/${encodeURIComponent(slug)}`, { lastmod: collection?.updated_at || collection?.published_at || collection?.created_at });
    }
  } catch (err) {
    console.error('Sitemap collection generation error:', err);
  }

  // Eligible public contributor pages.
  try {
    const contributors = await listAllPaginated(({ page, limit }) => editorialQueries.listContributors({ page, limit, now: new Date() }));
    for (const contributor of contributors) {
      const slug = String(contributor?.slug || '').trim();
      if (!slug) continue;
      addUrl(`/contributors/${encodeURIComponent(slug)}`, { lastmod: contributor?.updated_at || contributor?.created_at });
    }
  } catch (err) {
    console.error('Sitemap contributor generation error:', err);
  }

  // Published recipes.
  try {
    const recipes = await listAllPublishedRecipes();
    for (const recipe of recipes) {
      const canonicalSlug = String(recipe?.slug || '').trim() || toSlugForUrl(recipe?.name || '');
      if (!canonicalSlug) continue;
      addUrl(`/recipes/${encodeURIComponent(canonicalSlug)}`, {
        lastmod: recipe?.dateModified || recipe?.datePublished || recipe?.updated_at || recipe?.created_at,
      });
    }
  } catch (err) {
    console.error('Sitemap recipe generation error:', err);
  }

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
  for (const entry of urls.values()) {
    const chunk = `<url><loc>${xmlEscape(entry.loc)}</loc>${entry.lastmod ? `<lastmod>${xmlEscape(entry.lastmod)}</lastmod>` : ''}</url>\n`;
    if ((Buffer.byteLength(xml, 'utf8') + Buffer.byteLength(chunk, 'utf8') + Buffer.byteLength('</urlset>', 'utf8')) > MAX_SITEMAP_BYTES) break;
    xml += chunk;
  }
  xml += `</urlset>`;
  res.type('application/xml').send(xml);
});

/* =====================================================
   ADMIN ROUTES (MUST BE BEFORE STATIC FALLBACK)
===================================================== */

const ADMIN_LOGIN_PATH = '/admin/login';
const ADMIN_ACCESS_DENIED_VIEW = path.join(__dirname, '../../views/admin/access-denied.html');
const ADMIN_PASSWORD_CHANGE_PATH = '/admin/login?notice=password-change-required';

function normalizeSafeNextPath(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (!trimmed.startsWith('/admin')) return false;
  if (trimmed.startsWith('//')) return false;
  if (trimmed.includes('\\')) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  // disallow protocol-like patterns
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return false;
    const pathname = parsed.pathname || '';
    if (!pathname.startsWith('/admin')) return false;
    if (pathname === '/admin/login' || pathname === '/adminLogin' || pathname === '/admin/logout') return false;
    // Strip nested redirect/control params to prevent loops and param smuggling.
    parsed.searchParams.delete('next');
    parsed.searchParams.delete('notice');
    const search = parsed.searchParams.toString();
    return pathname + (search ? `?${search}` : '');
  } catch {
    return false;
  }
}

function getSafeNext(req) {
  const candidate = req.originalUrl || req.url || '';
  return normalizeSafeNextPath(candidate) || '/admin';
}

function redirectToAdminLogin(req, res) {
  const next = getSafeNext(req);
  const params = new URLSearchParams();
  if (next && next !== '/admin') params.set('next', next);
  const suffix = params.toString();
  return res.redirect(302, ADMIN_LOGIN_PATH + (suffix ? `?${suffix}` : ''));
}

function redirectToPasswordChange(req, res) {
  const next = getSafeNext(req);
  const params = new URLSearchParams({ notice: 'password-change-required' });
  if (next && next !== '/admin') params.set('next', next);
  return res.redirect(302, `${ADMIN_LOGIN_PATH}?${params.toString()}`);
}

async function resolvePageAdmin(req) {
  const token = getAdminCookieToken(req);
  if (!token) return { status: 'unauthenticated' };
  try {
    const admin = await resolveAdminToken(token);
    if (!admin) return { status: 'unauthenticated' };
    return { status: 'authenticated', admin };
  } catch {
    return { status: 'unauthenticated' };
  }
}

function serveAccessDenied(_req, res) {
  return res.status(403).sendFile(ADMIN_ACCESS_DENIED_VIEW);
}

const ADMIN_PAGE_POLICY = [
  { pattern: /^\/admin\/?$/, permission: null },
  { pattern: /^\/admin\/dashboard\/?$/, permission: null },
  { pattern: /^\/admin\/overview\/?$/, permission: null },
  { pattern: /^\/admin\/articles\/?$/, permission: 'content:read:own' },
  { pattern: /^\/admin\/article-editor\/?$/, permission: 'content:read:own' },
  { pattern: /^\/admin\/media(?:\/create)?\/?$/, permission: 'media:manage' },
  { pattern: /^\/admin\/contributors(?:\/create)?\/?$/, permission: 'contributor:manage' },
  { pattern: /^\/admin\/topics(?:\/create)?\/?$/, permission: 'taxonomy:manage' },
  { pattern: /^\/admin\/tags(?:\/create)?\/?$/, permission: 'taxonomy:manage' },
  { pattern: /^\/admin\/collections(?:\/create)?\/?$/, permission: 'collection:manage' },
  { pattern: /^\/admin\/static-pages\/?$/, permission: 'content:read:any' },
  { pattern: /^\/admin\/static-page-editor\/?$/, permission: 'content:read:any' },
  { pattern: /^\/admin\/static-page-preview\/?$/, permission: 'content:read:any' },
  { pattern: /^\/admin\/recipes\/?$/, permission: 'content:review' },
  { pattern: /^\/admin\/moderation\/?$/, permission: 'content:review' },
  { pattern: /^\/admin\/comments\/?$/, permission: 'content:review' },
  { pattern: /^\/admin\/contacts(?:\/create)?\/?$/, permission: 'content:review' },
  { pattern: /^\/admin\/users\/?$/, permission: 'user:manage' },
  { pattern: /^\/admin\/audit\/?$/, permission: 'audit:read' },
  { pattern: /^\/admin\/settings\/?$/, permission: 'settings:manage' },
];

function getAdminPathPermission(pathname) {
  const clean = String(pathname || '').replace(/\/+$/, '') || '/admin';
  for (const entry of ADMIN_PAGE_POLICY) {
    if (entry.pattern.test(clean)) return { matched: true, permission: entry.permission };
  }
  return { matched: false, permission: null };
}

function isAdminDestinationAuthorized(admin, destinationPath) {
  const safe = normalizeSafeNextPath(destinationPath);
  if (!safe) return false;
  let pathname;
  try {
    pathname = new URL(safe, 'http://localhost').pathname;
  } catch {
    return false;
  }
  const policy = getAdminPathPermission(pathname);
  if (!policy.matched) return false; // unknown admin path: not an allowed destination
  if (!policy.permission) return true; // authenticated admin identity only
  return can(admin?.role, policy.permission);
}

function getAuthorizedLandingPath(admin) {
  const candidatesByRole = {
    administrator: ['/admin/dashboard'],
    editor: ['/admin/dashboard'],
    author: ['/admin/articles'],
    contributor: ['/admin/articles'],
  };
  const candidates = candidatesByRole[admin?.role] || ['/admin/dashboard', '/admin/articles'];
  for (const candidate of candidates) {
    if (isAdminDestinationAuthorized(admin, candidate)) return candidate;
  }
  if (isAdminDestinationAuthorized(admin, '/admin/dashboard')) return '/admin/dashboard';
  if (isAdminDestinationAuthorized(admin, '/admin/articles')) return '/admin/articles';
  return '/admin/dashboard';
}

function serveAdminLogin(_req, res) {
  return res.sendFile(path.join(__dirname, '../../views/admin/login.html'));
}

function buildAdminLoginRedirectUrl(req) {
  const params = new URLSearchParams();
  const next = typeof req.query?.next === 'string' ? normalizeSafeNextPath(req.query.next) : '';
  const notice = String(req.query?.notice || '');
  if (next) params.set('next', next);
  if (notice === 'password-change-required') params.set('notice', 'password-change-required');
  const qs = params.toString();
  return '/admin/login' + (qs ? `?${qs}` : '');
}

async function handleAdminLoginRoute(req, res) {
  const token = getAdminCookieToken(req);
  if (!token) {
    return serveAdminLogin(req, res);
  }

  const resolved = await resolvePageAdmin(req);
  if (resolved.status !== 'authenticated') {
    clearAdminAuthCookie(req, res);
    return serveAdminLogin(req, res);
  }

  const admin = resolved.admin;
  const requestedNext = typeof req.query?.next === 'string' ? req.query.next : '';
  const safeNext = normalizeSafeNextPath(requestedNext);
  const permittedNext = safeNext && isAdminDestinationAuthorized(admin, safeNext) ? safeNext : '';

  if (admin.must_change_password) {
    const notice = String(req.query?.notice || '');
    if (notice === 'password-change-required') {
      // Already on password-change experience; serve page so existing JS can complete flow.
      return serveAdminLogin(req, res);
    }
    const params = new URLSearchParams({ notice: 'password-change-required' });
    if (permittedNext) params.set('next', permittedNext);
    return res.redirect(302, `${ADMIN_LOGIN_PATH}?${params.toString()}`);
  }

  const destination = permittedNext || getAuthorizedLandingPath(admin);
  return res.redirect(302, destination);
}

function protectAdminPage(permission = null) {
  return async (req, res, next) => {
    const token = getAdminCookieToken(req);
    const result = await resolvePageAdmin(req);
    if (result.status !== 'authenticated') {
      if (token) clearAdminAuthCookie(req, res);
      return redirectToAdminLogin(req, res);
    }

    const admin = result.admin;
    if (admin.must_change_password) {
      return redirectToPasswordChange(req, res);
    }

    if (permission && !can(admin.role, permission)) {
      return serveAccessDenied(req, res);
    }

    req.admin = admin;
    return next();
  };
}

function serveAdminView(viewFile) {
  return (_req, res) => {
    res.sendFile(path.join(__dirname, '../../views/admin', viewFile));
  };
}

function adminPageRoute(routerInstance, routePath, permission, viewFile) {
  routerInstance.get(routePath, protectAdminPage(permission), serveAdminView(viewFile));
}

// Normalize trailing slashes for admin routes (preserve query string).
router.use('/admin', (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const p = req.path || '';
  const original = req.originalUrl || '';
  const hasTrailingSlash = (p.length > 1 && p.endsWith('/')) || (p === '/' && original.startsWith('/admin/'));
  if (hasTrailingSlash) {
    const normalizedPath = (p === '/' ? '/admin' : '/admin' + p.replace(/\/+$/, ''));
    const qsIndex = original.indexOf('?');
    const qs = qsIndex >= 0 ? original.slice(qsIndex) : '';
    return res.redirect(302, normalizedPath + qs);
  }
  return next();
});

// Public admin auth routes
// Legacy alias: redirect to canonical login path so Path=/admin session cookie is sent.
router.get('/adminLogin', (req, res) => {
  return res.redirect(302, buildAdminLoginRedirectUrl(req));
});
// Canonical login route: server-side session detection lives here.
router.get('/admin/login', (req, res) => handleAdminLoginRoute(req, res));

// Clear cookie and redirect (used by access-denied sign-out flow).
router.get('/admin/logout', (req, res) => {
  clearAdminAuthCookie(req, res);
  res.redirect(302, ADMIN_LOGIN_PATH);
});

// Protected admin pages
router.get('/admin', protectAdminPage(null), serveAdminView('dashboard.html'));
router.get('/admin/dashboard', protectAdminPage(null), serveAdminView('dashboard.html'));
router.get('/admin/overview', protectAdminPage(null), serveAdminView('dashboard.html'));

adminPageRoute(router, '/admin/articles', 'content:read:own', 'articles.html');
adminPageRoute(router, '/admin/article-editor', 'content:read:own', 'article-editor.html');

adminPageRoute(router, '/admin/media', 'media:manage', 'media.html');
adminPageRoute(router, '/admin/media/create', 'media:manage', 'media.html');

adminPageRoute(router, '/admin/contributors', 'contributor:manage', 'contributors.html');
adminPageRoute(router, '/admin/contributors/create', 'contributor:manage', 'contributors.html');

adminPageRoute(router, '/admin/topics', 'taxonomy:manage', 'topics.html');
adminPageRoute(router, '/admin/topics/create', 'taxonomy:manage', 'topics.html');

adminPageRoute(router, '/admin/tags', 'taxonomy:manage', 'tags.html');
adminPageRoute(router, '/admin/tags/create', 'taxonomy:manage', 'tags.html');

adminPageRoute(router, '/admin/collections', 'collection:manage', 'collections.html');
adminPageRoute(router, '/admin/collections/create', 'collection:manage', 'collections.html');

adminPageRoute(router, '/admin/static-pages', 'content:read:any', 'static-pages.html');
adminPageRoute(router, '/admin/static-page-editor', 'content:read:any', 'static-page-editor.html');
adminPageRoute(router, '/admin/static-page-preview', 'content:read:any', 'static-page-preview.html');

adminPageRoute(router, '/admin/recipes', 'content:review', 'recipes.html');
adminPageRoute(router, '/admin/moderation', 'content:review', 'moderation.html');
adminPageRoute(router, '/admin/comments', 'content:review', 'comments.html');
adminPageRoute(router, '/admin/contacts', 'content:review', 'contacts.html');
adminPageRoute(router, '/admin/contacts/create', 'content:review', 'contacts.html');

adminPageRoute(router, '/admin/users', 'user:manage', 'users.html');
adminPageRoute(router, '/admin/audit', 'audit:read', 'audit.html');
adminPageRoute(router, '/admin/settings', 'settings:manage', 'settings.html');

// Deny-by-default for unknown /admin/* paths (never fall through to static).
router.use('/admin', async (req, res) => {
  const token = getAdminCookieToken(req);
  const result = await resolvePageAdmin(req);
  if (result.status !== 'authenticated') {
    if (token) clearAdminAuthCookie(req, res);
    return redirectToAdminLogin(req, res);
  }
  if (result.admin.must_change_password) {
    return redirectToPasswordChange(req, res);
  }
  return serveAccessDenied(req, res);
});

function buildArticleSeoHtml({ article, req, siteSettings = null }) {
  const canonicalUrl = getCanonicalUrl(req);
  const title = normalizeStr(article?.seo?.title, article?.title || 'Article');
  const description = normalizeStr(
    article?.seo?.description,
    article?.dek || article?.excerpt || metaTags?.articles?.description || 'Stories behind what we eat.'
  );
  const image = absoluteImageUrl(
    article?.seo?.social_image_url || article?.hero_image?.url || metaTags?.articles?.image,
    req
  );
  const canonicalOverride = normalizeStr(article?.seo?.canonical_url, '');
  const canonical = canonicalOverride
    ? (siteUrl.isAbsoluteHttpUrl(canonicalOverride) ? canonicalOverride : (absolutePublicUrl(canonicalOverride, req) || canonicalUrl))
    : canonicalUrl;

  const imageAlt = normalizeStr(article?.hero_image?.alt_text || article?.hero_image?.alt || article?.title, title);
  const imageMeta = article?.hero_image && Number.isFinite(Number(article.hero_image.width)) && Number.isFinite(Number(article.hero_image.height))
    ? { width: Number(article.hero_image.width), height: Number(article.hero_image.height) }
    : null;
  const articleAuthor = Array.isArray(article?.authors) ? (article.authors.map((a) => normalizeStr(a?.name, '')).filter(Boolean)[0] || '') : '';
  const publishedTime = toIsoDate(article?.published_at) || '';
  const modifiedTime = toIsoDate(article?.updated_at) || publishedTime;
  const section = normalizeStr(article?.category?.name || article?.primary_category?.name || article?.section?.name || (Array.isArray(article?.tags) && article.tags[0]?.name) || '', '');

  const seoHtml = `
    ${buildTitleHtml(title)}
    <meta name="google-adsense-account" content="${sanitizeMeta(ADSENSE_META.content)}" />
    ${buildDescriptionHtml(description)}
    ${buildCanonicalLinkHtml(canonical)}
    ${buildRobotsMetaHtml()}
    ${buildOpenGraphHtml({
      title,
      description,
      image,
      url: canonical,
      siteName: 'FOODWAYS',
      type: 'article',
      imageAlt,
      imageType: getImageMimeType(image),
      imageWidth: imageMeta?.width,
      imageHeight: imageMeta?.height,
      article: {
        author: articleAuthor,
        publishedTime,
        modifiedTime,
        section,
      },
    })}
    ${buildTwitterCardHtml({
      title,
      description,
      image,
      card: 'summary_large_image',
      imageAlt,
      site: getConfiguredTwitterHandle(siteSettings),
      creator: '',
    })}
    ${jsonLdScript(buildArticleJsonLd(article, req, { title, description, image, canonicalUrl: canonical }))}
    ${jsonLdScript(buildBreadcrumbJsonLdForArticle(req, article, canonical))}
    ${GA_SCRIPT}
  `;
  return seoHtml;
}

function buildArticleJsonLd(article, req, meta) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: normalizeStr(meta?.title, article?.title || 'Article'),
    description: normalizeStr(meta?.description, article?.dek || article?.excerpt || ''),
    image: meta?.image ? [meta.image] : undefined,
    mainEntityOfPage: meta?.canonicalUrl || getCanonicalUrl(req),
    datePublished: toIsoDate(article?.published_at) || undefined,
    dateModified: toIsoDate(article?.updated_at) || toIsoDate(article?.published_at) || undefined,
    publisher: {
      '@type': 'Organization',
      name: 'FOODWAYS',
    },
  };

  const authors = Array.isArray(article?.authors)
    ? article.authors
        .map((a) => normalizeStr(a?.name, ''))
        .filter(Boolean)
        .map((name) => ({ '@type': 'Person', name }))
    : [];
  if (authors.length) jsonLd.author = authors;

  return jsonLd;
}

function buildBreadcrumbJsonLdForArticle(req, article, canonicalOverride) {
  const baseUrl = getBaseUrl(req);
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
      { '@type': 'ListItem', position: 2, name: 'Journal', item: `${baseUrl}/articles` },
      { '@type': 'ListItem', position: 3, name: normalizeStr(article?.title, 'Article'), item: canonicalOverride || getCanonicalUrl(req) },
    ],
  };
}

async function servePublicHtmlPage(res, req, fileName, pageKey) {
  const filePath = path.join(__dirname, '../../public', `${fileName}.html`);
  const siteSettings = await getPublicSiteSettingsSafe();
  return fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
    const htmlWithSeo = injectCommonSeoForStaticPage(data, pageKey || fileName, req, siteSettings);
    return res.send(absolutizeHeadAssetUrls(htmlWithSeo, req));
  });
}

/* =========================
   PUBLIC ARTICLE ROUTES
========================= */
router.get('/articles', (req, res) => {
  return servePublicHtmlPage(res, req, 'articles', 'articles');
});

router.get('/articles/:slug', async (req, res) => {
  const { slug } = req.params;
  const templatePath = path.join(__dirname, '../../public/article-detail.html');
  let html;
  try {
    html = fs.readFileSync(templatePath, 'utf8');
  } catch (_e) {
    return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
  }

  let article = null;
  let lookupError = null;
  try {
    if (typeof editorialQueries.getArticleBySlug === 'function') {
      article = await editorialQueries.getArticleBySlug(slug);
    }
  } catch (err) {
    lookupError = err;
    console.error('Article SEO lookup error:', err);
  }

  if (!article) {
    const siteSettings = await getPublicSiteSettingsSafe();
    if (!lookupError) {
      // Lookup succeeded but article not found / not publicly visible.
      return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
    }
    // Lookup failed (e.g. DB unavailable): serve shell; client will show error state.
    const genericMeta = buildMetaTags({
      ...(metaTags.articles || metaTags.home),
      title: 'Article | FOODWAYS',
      description: (metaTags.articles && metaTags.articles.description) || 'Stories behind what we eat.',
      image: (metaTags.articles && metaTags.articles.image) || safeImage(undefined, getSeoDefaults(siteSettings).image),
    }, req, siteSettings);
    const page = injectSeoIntoHead(html, `${genericMeta}${GA_SCRIPT}`, req);
    return res.status(200).send(page);
  }

  const siteSettings = await getPublicSiteSettingsSafe();
  const seoHtml = buildArticleSeoHtml({ article, req, siteSettings });
  return res.send(injectSeoIntoHead(html, seoHtml, req));
});

function buildBreadcrumbJsonLdSimple(req, items) {
  const baseUrl = getBaseUrl(req);
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url.startsWith('http') ? item.url : `${baseUrl}${item.url}`,
    })),
  };
}

function safeHref(value) {
  const raw = normalizeStr(value);
  if (!raw) return '';
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  if (raw.startsWith('mailto:')) return raw;
  try {
    const url = new URL(raw);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.toString();
  } catch (_e) {
    return '';
  }
  return '';
}

function renderStaticPageBlock(block) {
  if (!block || typeof block !== 'object') return '';
  const type = String(block.type || '');
  switch (type) {
    case 'paragraph': {
      const text = normalizeStr(block.text);
      return text ? `<p>${escapeHtml(text)}</p>` : '';
    }
    case 'heading': {
      const level = [2, 3, 4].includes(Number(block.level)) ? Number(block.level) : 2;
      const text = normalizeStr(block.text);
      if (!text) return '';
      const cls = level === 2
        ? 'mt-10 font-display text-4xl font-medium tracking-[-0.02em] text-ink dark:text-shell'
        : level === 3
          ? 'mt-8 font-display text-2xl font-medium tracking-[-0.01em] text-ink dark:text-shell'
          : 'mt-6 font-display text-xl font-medium tracking-[-0.01em] text-ink dark:text-shell';
      return `<h${level} class="${cls}">${escapeHtml(text)}</h${level}>`;
    }
    case 'image': {
      // Public rendering stays safe without media URL hydration in this phase.
      const caption = normalizeStr(block.caption);
      const credit = normalizeStr(block.credit);
      return `
        <figure class="my-8 border border-ink/15 p-4 dark:border-shell/15">
          <div class="bg-shell/30 px-4 py-6 text-sm text-ink/55 dark:bg-white/5 dark:text-shell/55">Image</div>
          ${caption ? `<figcaption class="mt-3 text-sm leading-7 text-ink/70 dark:text-shell/70">${escapeHtml(caption)}</figcaption>` : ''}
          ${credit ? `<p class="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/45 dark:text-shell/45">${escapeHtml(credit)}</p>` : ''}
        </figure>`;
    }
    case 'quote': {
      const text = normalizeStr(block.text);
      if (!text) return '';
      const attribution = normalizeStr(block.attribution);
      return `
        <blockquote class="my-8 border-l-2 border-clay pl-5 dark:border-saffron">
          <p class="font-display text-2xl leading-tight text-ink/85 dark:text-shell/85">${escapeHtml(text)}</p>
          ${attribution ? `<footer class="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink/50 dark:text-shell/50">${escapeHtml(attribution)}</footer>` : ''}
        </blockquote>`;
    }
    case 'list': {
      const items = Array.isArray(block.items) ? block.items.map((v) => normalizeStr(v)).filter(Boolean) : [];
      if (!items.length) return '';
      return `<ul class="my-6 list-disc space-y-2 pl-6 text-base leading-8 text-ink/75 dark:text-shell/75">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
    }
    case 'callout': {
      const text = normalizeStr(block.text);
      if (!text) return '';
      const label = normalizeStr(block.label);
      const variant = normalizeStr(block.variant) || 'note';
      const variantClass = variant === 'warning'
        ? 'border-clay/40 bg-clay/5'
        : variant === 'info'
          ? 'border-ink/20 bg-shell/30 dark:border-shell/20 dark:bg-white/5'
          : 'border-ink/15 bg-shell/20 dark:border-shell/15 dark:bg-white/5';
      return `
        <aside class="my-8 border px-5 py-5 ${variantClass}">
          ${label ? `<p class="fw-kicker mb-2">${escapeHtml(label)}</p>` : ''}
          <p class="text-sm leading-7 text-ink/75 dark:text-shell/75">${escapeHtml(text)}</p>
        </aside>`;
    }
    case 'link': {
      const href = safeHref(block.url);
      if (!href) return '';
      const label = normalizeStr(block.label) || href;
      const text = normalizeStr(block.text);
      const external = /^https?:\/\//i.test(href);
      return `
        <p class="my-6 text-base leading-8 text-ink/75 dark:text-shell/75">
          <a class="fw-link" href="${escapeHtml(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escapeHtml(label)}</a>${text ? `<span class="ml-2">${escapeHtml(text)}</span>` : ''}
        </p>`;
    }
    default:
      return '';
  }
}

function renderStaticPageBlocks(blocks) {
  if (!Array.isArray(blocks)) return '';
  return blocks.map(renderStaticPageBlock).join('\n');
}

function buildStaticPageHtml(page, req, siteSettings) {
  const origin = getBaseUrl(req);
  const title = normalizeStr(page?.seo_title, page?.title || 'FOODWAYS');
  const description = normalizeStr(page?.seo_description, page?.excerpt || getSeoDefaults(siteSettings).description);
  const image = absoluteImageUrl(page?.social_image_url, req, getSeoDefaults(siteSettings).image);
  const canonicalOverride = normalizeStr(page?.canonical_url, '');
  const canonical = canonicalOverride
    ? (siteUrl.isAbsoluteHttpUrl(canonicalOverride) ? canonicalOverride : (absolutePublicUrl(canonicalOverride, req) || getCanonicalUrl(req)))
    : getCanonicalUrl(req);
  const siteName = getSeoDefaults(siteSettings).siteName || 'FOODWAYS';

  const imageAlt = normalizeStr(page?.social_image_alt || page?.title, title);
  const seoHtml = `
    ${buildTitleHtml(title, siteSettings)}
    <meta name="google-adsense-account" content="${sanitizeMeta(ADSENSE_META.content)}" />
    <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2855061272568390" crossorigin="anonymous"></script>
    ${buildDescriptionHtml(description)}
    ${buildCanonicalLinkHtml(canonical)}
    <meta name="robots" content="index,follow" />
    ${buildOpenGraphHtml({ title, description, image, url: canonical, siteName, type: 'website', imageAlt, imageType: getImageMimeType(image) })}
    ${buildTwitterCardHtml({ title, description, image, card: 'summary_large_image', imageAlt, site: getConfiguredTwitterHandle(siteSettings) })}
    ${jsonLdScript({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: normalizeStr(page?.title, title),
      description,
      url: canonical,
      image: image || undefined,
      isPartOf: { '@type': 'WebSite', name: siteName, url: origin || getBaseUrl(req) },
    })}
    ${jsonLdScript(buildBreadcrumbJsonLdSimple(req, [
      { name: 'Home', url: '/' },
      { name: normalizeStr(page?.title, 'Page'), url: canonical },
    ]))}
    ${GA_SCRIPT}
  `;

  const contentHtml = renderStaticPageBlocks(page?.content_blocks || []);
  const excerpt = normalizeStr(page?.excerpt);

  const abs = (p) => absolutePublicUrl(p, req) || p;
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#F6F1E8">
    <link rel="stylesheet" href="/css/styles.css">
    <link rel="stylesheet" href="/assets/fontawesome/css/all.min.css">
    <link rel="icon" type="image/png" href="${escapeHtml(abs('/images/favicon.ico'))}">
    <link rel="shortcut icon" href="${escapeHtml(abs('/images/favicon.ico'))}">
    <link rel="apple-touch-icon" sizes="180x180" href="${escapeHtml(abs('/images/apple-touch-icon.png'))}">
    ${seoHtml}
</head>
<body class="min-h-screen bg-paper text-ink antialiased dark:bg-night dark:text-shell">
    <header id="navbar-container"></header>
    <main id="main-content" class="flex-1">
        <section class="border-b border-ink/15 dark:border-shell/15">
            <div class="fw-container py-12 sm:py-16 lg:py-20">
                <p class="fw-kicker">FOODWAYS</p>
                <h1 class="mt-5 max-w-4xl font-display text-5xl font-medium leading-[0.95] tracking-[-0.04em] text-ink sm:text-6xl lg:text-7xl dark:text-shell">${escapeHtml(normalizeStr(page?.title, 'Page'))}</h1>
                ${excerpt ? `<p class="mt-7 max-w-2xl text-lg leading-8 text-ink/65 dark:text-shell/65">${escapeHtml(excerpt)}</p>` : ''}
            </div>
        </section>
        <section>
            <div class="fw-container py-10 sm:py-14">
                <article class="fw-prose max-w-3xl">
                    ${contentHtml || '<p class="text-ink/60 dark:text-shell/60">This page has no published content yet.</p>'}
                </article>
            </div>
        </section>
    </main>
    <div id="dynamic-footer"></div>
    <script src="/js/config.js" defer></script>
    <script src="/js/navbar.js" defer></script>
    <script src="/js/sidebar.js" defer></script>
    <script src="/js/footer.js" defer></script>
    <script src="/js/darkmode.js" defer></script>
    <script src="/js/reveal.js" defer></script>
</body>
</html>`;
}

function buildEntitySeoHtml({ title, description, image, canonicalUrl, ogType = 'website', jsonLd = [], req, siteSettings = null, imageAlt = '', imageMeta = null, article = null, twitterCreator = '' }) {
  const safeTitle = normalizeStr(title, 'FOODWAYS');
  const defaults = siteSettings ? getSeoDefaults(siteSettings) : null;
  const safeDescription = normalizeStr(description, (defaults && defaults.description) || metaTags?.articles?.description || 'Stories behind what we eat.');
  const imageUrl = absoluteImageUrl(image, req, (defaults && defaults.image) || '/images/foodways-og-image.jpg');
  const canonicalRaw = normalizeStr(canonicalUrl, getCanonicalUrl(req));
  const canonical = siteUrl.isAbsoluteHttpUrl(canonicalRaw) ? canonicalRaw : (absolutePublicUrl(canonicalRaw, req) || getCanonicalUrl(req));
  const siteName = (defaults && defaults.siteName) || 'FOODWAYS';
  const dims = getVerifiedImageDimensions(imageMeta);
  const extraJsonLd = (Array.isArray(jsonLd) ? jsonLd : [jsonLd]).filter(Boolean).map((item) => jsonLdScript(item)).join('\n');
  const twitterSite = getConfiguredTwitterHandle(siteSettings);
  return `
    ${buildTitleHtml(safeTitle, siteSettings)}
    <meta name="google-adsense-account" content="${sanitizeMeta(ADSENSE_META.content)}" />
    ${buildDescriptionHtml(safeDescription)}
    ${buildCanonicalLinkHtml(canonical)}
    ${buildRobotsMetaHtml()}
    ${buildOpenGraphHtml({ title: safeTitle, description: safeDescription, image: imageUrl, url: canonical, siteName, type: ogType, imageAlt: normalizeStr(imageAlt, safeTitle), imageType: getImageMimeType(imageUrl), imageWidth: dims?.width, imageHeight: dims?.height, article })}
    ${buildTwitterCardHtml({ title: safeTitle, description: safeDescription, image: imageUrl, card: 'summary_large_image', imageAlt: normalizeStr(imageAlt, safeTitle), site: twitterSite, creator: twitterCreator })}
    ${extraJsonLd}
    ${GA_SCRIPT}
  `;
}

async function serveEntityDetailPage({ req, res, slug, templateFile, fetcher, metaBuilder, fallbackMetaKey }) {
  const templatePath = path.join(__dirname, '../../public', templateFile);
  let html;
  try {
    html = fs.readFileSync(templatePath, 'utf8');
  } catch (_e) {
    return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
  }

  let entity = null;
  let lookupError = null;
  try {
    if (typeof fetcher === 'function') entity = await fetcher(slug);
  } catch (err) {
    lookupError = err;
    console.error(`${templateFile} SEO lookup error:`, err);
  }

  if (!entity) {
    if (!lookupError) {
      return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
    }
    const fallback = metaTags[fallbackMetaKey] || metaTags.articles || metaTags.home;
    const genericMeta = buildMetaTags({
      ...fallback,
      title: fallback?.title || 'FOODWAYS',
      description: fallback?.description || 'Stories behind what we eat.',
      image: fallback?.image || absoluteImageUrl(undefined, req),
    }, req);
    return res.status(200).send(injectSeoIntoHead(html, `${genericMeta}${GA_SCRIPT}`, req));
  }

  const seoHtml = await metaBuilder(entity, req);
  return res.send(injectSeoIntoHead(html, seoHtml, req));
}

router.get('/topics/:slug', async (req, res) => {
  const { slug } = req.params;
  return serveEntityDetailPage({
    req, res, slug,
    templateFile: 'topic.html',
    fetcher: (s) => editorialQueries.getTopicBySlug(s),
    fallbackMetaKey: 'topic',
    metaBuilder: (topic, request) => {
      const title = normalizeStr(topic?.seo?.title, topic?.name || 'Topic');
      const description = normalizeStr(topic?.seo?.description, topic?.description || metaTags?.topic?.description || '');
      const image = safeImage(topic?.seo?.social_image_url || topic?.cover_image?.url || metaTags?.topic?.image);
      const canonicalUrl = normalizeStr(topic?.seo?.canonical_url, getCanonicalUrl(request));
      const imageAlt = normalizeStr(topic?.cover_image?.alt_text || topic?.name, title);
      const imageMeta = topic?.cover_image && Number.isFinite(Number(topic.cover_image.width)) && Number.isFinite(Number(topic.cover_image.height))
        ? { width: Number(topic.cover_image.width), height: Number(topic.cover_image.height) } : null;
      const jsonLd = [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: topic?.name || 'Topic',
          description,
          url: canonicalUrl,
          image: image ? [image] : undefined,
        },
        buildBreadcrumbJsonLdSimple(request, [
          { name: 'Home', url: '/' },
          { name: 'Journal', url: '/articles' },
          { name: topic?.name || 'Topic', url: getCanonicalUrl(request).replace(getBaseUrl(request), '') || `/topics/${slug}` },
        ]),
      ];
      return buildEntitySeoHtml({ title, description, image, canonicalUrl, ogType: 'website', jsonLd, req: request, imageAlt, imageMeta });
    },
  });
});

router.get('/contributors/:slug', async (req, res) => {
  const { slug } = req.params;
  return serveEntityDetailPage({
    req, res, slug,
    templateFile: 'contributor.html',
    fetcher: (s) => editorialQueries.getContributorBySlug(s),
    fallbackMetaKey: 'contributor',
    metaBuilder: (contributor, request) => {
      const name = normalizeStr(contributor?.name, 'Contributor');
      const description = normalizeStr(contributor?.bio, `Stories and contributions by ${name} on FOODWAYS.`);
      const image = safeImage(contributor?.portrait?.url || metaTags?.contributor?.image);
      const canonicalUrl = getCanonicalUrl(request);
      const imageAlt = normalizeStr(contributor?.portrait?.alt_text || name, name);
      const imageMeta = contributor?.portrait && Number.isFinite(Number(contributor.portrait.width)) && Number.isFinite(Number(contributor.portrait.height))
        ? { width: Number(contributor.portrait.width), height: Number(contributor.portrait.height) } : null;
      const sameAs = (Array.isArray(contributor?.social_links) ? contributor.social_links : [])
        .map((l) => l?.url).filter(Boolean);
      const jsonLd = [
        {
          '@context': 'https://schema.org',
          '@type': 'ProfilePage',
          name,
          description,
          url: canonicalUrl,
          mainEntity: {
            '@type': 'Person',
            name,
            description: contributor?.bio || undefined,
            image: image ? [image] : undefined,
            sameAs: sameAs.length ? sameAs : undefined,
          },
        },
        buildBreadcrumbJsonLdSimple(request, [
          { name: 'Home', url: '/' },
          { name: 'Journal', url: '/articles' },
          { name, url: getCanonicalUrl(request).replace(getBaseUrl(request), '') || `/contributors/${slug}` },
        ]),
      ];
      return buildEntitySeoHtml({ title: name, description, image, canonicalUrl, ogType: 'profile', jsonLd, req: request, imageAlt, imageMeta });
    },
  });
});

router.get('/collections/:slug', async (req, res) => {
  const { slug } = req.params;
  return serveEntityDetailPage({
    req, res, slug,
    templateFile: 'collection.html',
    fetcher: (s) => editorialQueries.getCollectionBySlug(s),
    fallbackMetaKey: 'collection',
    metaBuilder: (collection, request) => {
      const title = normalizeStr(collection?.seo?.title, collection?.name || 'Collection');
      const description = normalizeStr(collection?.seo?.description, collection?.description || metaTags?.collection?.description || '');
      const image = safeImage(collection?.seo?.social_image_url || collection?.cover_image?.url || metaTags?.collection?.image);
      const canonicalUrl = normalizeStr(collection?.seo?.canonical_url, getCanonicalUrl(request));
      const imageAlt = normalizeStr(collection?.cover_image?.alt_text || collection?.name, title);
      const imageMeta = collection?.cover_image && Number.isFinite(Number(collection.cover_image.width)) && Number.isFinite(Number(collection.cover_image.height))
        ? { width: Number(collection.cover_image.width), height: Number(collection.cover_image.height) } : null;
      const jsonLd = [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: collection?.name || 'Collection',
          description,
          url: canonicalUrl,
          image: image ? [image] : undefined,
          datePublished: toIsoDate(collection?.published_at) || undefined,
        },
        buildBreadcrumbJsonLdSimple(request, [
          { name: 'Home', url: '/' },
          { name: 'Journal', url: '/articles' },
          { name: collection?.name || 'Collection', url: getCanonicalUrl(request).replace(getBaseUrl(request), '') || `/collections/${slug}` },
        ]),
      ];
      return buildEntitySeoHtml({ title, description, image, canonicalUrl, ogType: 'website', jsonLd, req: request, imageAlt, imageMeta });
    },
  });
});

/* =========================
   DISCOVER / DIRECTORY ROUTES
========================= */
function buildDirectorySeoHtml(pageKey, req, title, crumbName, path, siteSettings) {
  const meta = metaTags[pageKey] || metaTags.home;
  const canonicalUrl = `${getBaseUrl(req)}${path}`;
  const jsonLd = [
    buildPageJsonLd('WebPage', req, meta),
    buildBreadcrumbJsonLdSimple(req, [
      { name: 'Home', url: '/' },
      { name: crumbName, url: path },
    ]),
  ];
  const extraJsonLd = jsonLd.map((item) => jsonLdScript(item)).join('\n');
  const seoHtml = buildMetaTags({ ...meta, ogType: 'website', twitterCard: 'summary_large_image' }, req, siteSettings);
  return `${seoHtml}${extraJsonLd}`;
}

router.get('/discover', async (req, res) => {
  const siteSettings = await getPublicSiteSettingsSafe();
  const html = fs.readFileSync(path.join(__dirname, '../../public/discover.html'), 'utf8');
  return res.send(injectSeoIntoHead(html, buildDirectorySeoHtml('discover', req, 'Discover', 'Discover', '/discover', siteSettings), req));
});

router.get('/topics', async (req, res) => {
  const siteSettings = await getPublicSiteSettingsSafe();
  const html = fs.readFileSync(path.join(__dirname, '../../public/topics.html'), 'utf8');
  return res.send(injectSeoIntoHead(html, buildDirectorySeoHtml('topics', req, 'Topics', 'Topics', '/topics', siteSettings), req));
});

router.get('/contributors', async (req, res) => {
  const siteSettings = await getPublicSiteSettingsSafe();
  const html = fs.readFileSync(path.join(__dirname, '../../public/contributors.html'), 'utf8');
  return res.send(injectSeoIntoHead(html, buildDirectorySeoHtml('contributors', req, 'Contributors', 'Contributors', '/contributors', siteSettings), req));
});

router.get('/collections', async (req, res) => {
  const siteSettings = await getPublicSiteSettingsSafe();
  const html = fs.readFileSync(path.join(__dirname, '../../public/collections.html'), 'utf8');
  return res.send(injectSeoIntoHead(html, buildDirectorySeoHtml('collections', req, 'Collections', 'Collections', '/collections', siteSettings), req));
});

/* =========================
   RECIPE SLUG ROUTE
========================= */
function buildRecipeDetailHtml(recipe, req) {
  const templatePath = path.join(__dirname, '../../public/recipe-detail.html');
  let html = fs.readFileSync(templatePath, 'utf8');
  const seoHtml = buildRecipeSeoHtml({ recipe, req });
  html = injectSeoIntoHead(html, seoHtml, req);
  html = html.replace('</body>', `<script src="/js/id.js">\n</script></body>`);
  return html;
}

function recipeCanonicalSlug(recipe) {
  const explicit = String(recipe?.slug || '').trim().toLowerCase();
  if (explicit) return explicit;
  return toSlugForUrl(recipe?.name || '');
}

function isPublicRecipeRecord(recipe) {
  const status = String(recipe?.status || '').toLowerCase();
  return !status || status === 'published';
}

router.get('/recipes/:category/:recipeSlug', async (req, res) => {
  const { category, recipeSlug } = req.params;
  try {
    let recipe = await storage.getRecipe(category, recipeSlug);
    if (!recipe) {
      // Compatibility fallback: category may have been normalized; resolve by slug.
      recipe = await storage.getRecipeBySlug(recipeSlug);
    }
    if (!recipe || !isPublicRecipeRecord(recipe)) {
      return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
    }

    const canonicalSlug = recipeCanonicalSlug(recipe);
    if (canonicalSlug) {
      const target = `/recipes/${encodeURIComponent(canonicalSlug)}`;
      // Legacy category URL -> canonical URL (301). Avoid loop by only redirecting category route.
      return res.redirect(301, target);
    }

    return res.send(buildRecipeDetailHtml(recipe, req));
  } catch (err) {
    console.error('Recipe page error:', err);
    return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
  }
});

// Canonical recipe route (Phase 6C): /recipes/:slug
router.get('/recipes/:slug', async (req, res, next) => {
  const { slug } = req.params;
  // Avoid catching paths that are actually handled elsewhere.
  if (!slug) return next();
  try {
    const recipe = await storage.getRecipeBySlug(slug);
    if (!recipe || !isPublicRecipeRecord(recipe)) {
      return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
    }
    return res.send(buildRecipeDetailHtml(recipe, req));
  } catch (err) {
    console.error('Recipe canonical page error:', err);
    return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
  }
});



  // Legacy category HTML redirects
  router.get('/pizza.html', (req, res) => res.redirect(301, '/category/pizza'));
  router.get('/desserts-baking.html', (req, res) => res.redirect(301, '/category/desserts-baking'));
  router.get('/main-dishes.html', (req, res) => res.redirect(301, '/category/main-dishes'));
  router.get('/breakfast.html', (req, res) => res.redirect(301, '/category/breakfast'));
  router.get('/drinks.html', (req, res) => res.redirect(301, '/category/drinks'));
  router.get('/rice-grains.html', (req, res) => res.redirect(301, '/category/rice-grains'));
  router.get('/salads.html', (req, res) => res.redirect(301, '/category/salads'));
  router.get('/snacks-small-chops.html', (req, res) => res.redirect(301, '/category/snacks-small-chops'));
  router.get('/soups-stews.html', (req, res) => res.redirect(301, '/category/soups-stews'));
  router.get('/burgers.html', (req, res) => res.redirect(301, '/category/burgers-sandwiches'));
  router.get('/burgers-sandwiches.html', (req, res) => res.redirect(301, '/category/burgers-sandwiches'));
  router.get('/pasta.html', (req, res) => res.redirect(301, '/category/pasta-noodles'));
  router.get('/pasta-noodles.html', (req, res) => res.redirect(301, '/category/pasta-noodles'));
  router.get('/salads.html', (req, res) => res.redirect(301, '/category/salads'));  // duplicate, will be kept for clarity
  router.get('/desserts.html', (req, res) => res.redirect(301, '/category/desserts-baking'));
  router.get('/category.html', (req, res) => res.redirect(301, '/category'));

/* =========================
   STATIC PAGE ROUTE
========================= */
router.get('/:page?', async (req, res, next) => {
  // Homepage: ensure GET / serves index.html (no /index required)
  const page = req.params.page || 'index';

  // Canonicalize obvious homepage aliases.
  if (req.path === '/index' || req.path === '/index.html') {
    return res.redirect(301, '/');
  }

  // Prevent catching /recipe/*
  if (req.path.startsWith('/recipe/')) return next();

  // Prevent catching /admin/* here
  if (req.path.startsWith('/admin/')) return next();
  if (req.path === '/admin') return next();
  if (req.path === '/adminLogin') return next();
  if (req.path.startsWith('/category/')) return next();

  const fileName = page === 'index' && req.path === '/' ? 'index' : page;

  // Phase 8.6: CMS-backed static pages (published only). Fallback to legacy static HTML.
  // Draft/unpublished records never leak publicly.
  try {
    const slug = String(fileName || '').trim().toLowerCase();
    if (slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      const cmsPage = await staticPageService.getPageBySlug(slug, { publishedOnly: true });
      if (cmsPage) {
        const siteSettings = await getPublicSiteSettingsSafe();
        return res.send(buildStaticPageHtml(cmsPage, req, siteSettings));
      }
    }
  } catch (_err) {
    // Fall back to legacy static file rendering.
  }

  const filePath = path.join(__dirname, '../../public', `${fileName}.html`);

  fs.readFile(filePath, 'utf8', async (err, data) => {
    if (err) return next();

    // Use metatags.js for static SEO
    const pageKey = fileName;
    const siteSettings = await getPublicSiteSettingsSafe();
    const htmlWithSeo = injectCommonSeoForStaticPage(data, pageKey, req, siteSettings);

    res.send(htmlWithSeo);
  });
});

module.exports = router;

