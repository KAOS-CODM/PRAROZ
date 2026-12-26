const express = require('express');
const path = require('path');
const fs = require('fs');

const metaTags = require('../metatags');
const storage = require('../services/storage');
const editorialQueries = require('../services/editorial/contentQueries');
const { sanitizeMeta, escapeHtml, jsonLdScript } = require('../services/htmlSafe');
const { getAdminCookieToken, resolveAdminToken, clearAdminAuthCookie } = require('../services/auth');
const { can } = require('../services/editorial/permissions');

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
const GA_SCRIPT = `
    <!-- Google tag (gtag.js) -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-RWDGMK7KP6"></script>
    <script src="/js/gtag.js"></script>
`;

const ADSENSE_META = {
  name: 'google-adsense-account',
  content: 'ca-pub-2855061272568390',
};



  // Category archive route: /category/:categorySlug
  router.get('/category/:categorySlug', async (req, res) => {
    const categorySlug = req.params.categorySlug;
    try {
      // Validate category slug exists in taxonomy
      const categoryMeta = CATEGORY_META[categorySlug];
      if (!categoryMeta) {
        return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
      }

      const categoryName = categoryMeta.name;
      const categoryDescription = categoryMeta.description;

      // Get recipes for this category (for server-side rendering)
      const { recipes: categoryRecipes } = await storage.getRecipes({ category: categorySlug });

      // Send the reusable category template
      const templatePath = path.join(__dirname, '../../public/category.html');
      let html = '';
      try {
        html = require('fs').readFileSync(templatePath, 'utf8');
      } catch (e) {
        return res.status(500).sendFile(path.join(__dirname, '../../public/404.html'));
      }

      // Inject category-specific SEO metadata into the template head
      const seoTitle = `FOODWAYS | ${categoryName}`;
      const seoDescription = categoryDescription || `Recipes from the ${categoryName} archive.`;

      // Replace placeholders in the template
      html = html.replace('<title>FOODWAYS</title>', '<title>' + seoTitle + '</title>');
      html = html.replace('<meta name="description" content="">', '<meta name="description" content="' + escapeHtml(seoDescription) + '">');

      return res.send(html)
    } catch (err) {
      console.error('Category page error:', err);
      return res.status(500).sendFile(path.join(__dirname, '../../public/404.html'));
    }
  })


/* =========================
   HELPERS
========================= */

function getBaseUrl(req) {
  return `${req.protocol}s://${req.get('host')}`;
}

function getCanonicalUrl(req) {
  // Must include the current request URL
  const base = getBaseUrl(req);
  return `${base}${req.originalUrl}`;
}

function normalizeStr(value, fallback = '') {
  if (value === null || value === undefined) return fallback;
  const s = String(value);
  return s.trim() ? s.trim() : fallback;
}

function safeImage(value) {
  const v = normalizeStr(value);
  return v || '/images/thumbnail/og.webp';
}

function buildRobotsMetaHtml() {
  // Allow all pages; disallow only admin + api.
  // Also include sitemap.
  return `
    <meta name="robots" content="index,follow" />
  `;
}

function buildTitleHtml(title) {
  const safeTitle = sanitizeMeta(title);
  const fullTitle = /FOODWAYS/i.test(safeTitle) ? safeTitle : `${safeTitle} | FOODWAYS`;
  return `<title>${fullTitle}</title>`;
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

function buildOpenGraphHtml({ title, description, image, url, siteName, type }) {
  // Include the required OG tags.
  return `
    <meta property="og:url" content="${sanitizeMeta(url)}" />
    <meta property="og:site_name" content="${sanitizeMeta(siteName)}" />
    <meta property="og:type" content="${sanitizeMeta(type)}" />

    <meta property="og:title" content="${sanitizeMeta(title)}" />
    <meta property="og:description" content="${sanitizeMeta(description)}" />
    <meta property="og:image" content="${sanitizeMeta(image)}" />
  `;
}

function buildTwitterCardHtml({ title, description, image, card }) {
  return `
    <meta name="twitter:card" content="${sanitizeMeta(card)}" />
    <meta name="twitter:title" content="${sanitizeMeta(title)}" />
    <meta name="twitter:description" content="${sanitizeMeta(description)}" />
    <meta name="twitter:image" content="${sanitizeMeta(image)}" />
  `;
}

function buildMetaTags(pageMeta, req) {
  const canonicalUrl = getCanonicalUrl(req);

  const title = normalizeStr(pageMeta?.title, metaTags?.home?.title || 'FOODWAYS');
  const description = normalizeStr(
    pageMeta?.description,
    metaTags?.home?.description || 'Delicious recipes and cooking ideas from FOODWAYS.'
  );
  const image = safeImage(pageMeta?.image);

  const robotsMeta = pageMeta?.robots ? pageMeta.robots : 'index,follow';
  const keywords = pageMeta?.keywords;
  const author = pageMeta?.author;

  const og = {
    title,
    description,
    image,
    url: canonicalUrl,
    siteName: 'FOODWAYS',
    type: pageMeta?.ogType || 'website',
  };

  const twitter = {
    title,
    description,
    image,
    card: pageMeta?.twitterCard || 'summary_large_image',
  };

  // robots meta tag (required) + canonical + OG/Twitter + GA injection
  // NOTE: keep favicon untouched by only injecting before </head>.
  const metaHtml = `
    ${buildTitleHtml(title)}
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

function injectSeoIntoHead(html, seoHtml) {
  // Inject exactly once by targeting </head>.
  if (!html || typeof html !== 'string') return html;

  const headClose = '</head>';
  const idx = html.lastIndexOf(headClose);
  if (idx === -1) return html;

  return html.slice(0, idx) + `${seoHtml}${headClose}` + html.slice(idx + headClose.length);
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

function buildRecipeJsonLd(recipe, req) {
  const canonicalUrl = getCanonicalUrl(req);
  const name = normalizeStr(recipe?.name, '');
  const description = normalizeStr(recipe?.description, '');
  const image = safeImage(recipe?.image);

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
  const image = safeImage(pageMeta?.image);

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

function buildBreadcrumbJsonLd(req, recipe) {
  // Home → Category → Recipe Name
  const canonicalUrl = getCanonicalUrl(req);

  const category = normalizeStr(recipe?.category, '');
  const name = normalizeStr(recipe?.name, '');

  const categoryUrl = category ? `${getBaseUrl(req)}/recipes/${encodeURIComponent(category)}/${encodeURIComponent(toSlugForUrl(category))}` : undefined;

  // The UI route uses /recipes/:category/:recipeSlug.
  // We can reconstruct recipeSlug from name.
  const recipeSlug = recipe?.id ? undefined : undefined; // do not rely
  const recipeSlugFromName = toSlugForUrl(name);

  const recipeUrl = `${getBaseUrl(req)}/recipes/${encodeURIComponent(category)}${category ? '/' : ''}${encodeURIComponent(recipeSlugFromName || '')}`;

  const items = [];
  items.push({
    '@type': 'ListItem',
    position: 1,
    name: 'Home',
    item: `${getBaseUrl(req)}/`,
  });

  if (category) {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: capitalizeFirst(category),
      item: `${getBaseUrl(req)}/recipes`,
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
  const image = safeImage(recipe?.image);

  // Required extras in this task:
  // - canonical
  // - robots
  // - keywords (if present) from recipe doc
  // - author
  // - OpenGraph + Twitter (complete + og:url etc)
  // - JSON-LD
  const keywords = recipe?.keywords || recipe?.extraContent?.keywords;
  const authorName = recipe?.author?.name || recipe?.chef || 'FOODWAYS';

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
    })}

    ${buildTwitterCardHtml({
      title,
      description,
      image,
      card: 'summary_large_image',
    })}

    ${jsonLdScript(buildRecipeJsonLd(recipe, req))}
    ${jsonLdScript(buildBreadcrumbJsonLd(req, recipe))}

    ${GA_SCRIPT}
  `;

  return seoHtml;
}

function injectCommonSeoForStaticPage(html, pageKey, req) {
  const meta = metaTags[pageKey] || metaTags.home;
  const seoHtml = buildMetaTags({
    ...meta,
    // Ensure OG/Twitter type defaults for static pages.
    ogType: pageKey === 'index' || pageKey === 'home' ? 'website' : 'website',
    twitterCard: 'summary_large_image',
  }, req);

  // Static page schema JSON-LD
  const pageTypeForSchema = pageKey === 'index' ? 'home' : pageKey;
  const pageJsonLd = buildPageJsonLd(pageTypeForSchema, req, meta);

  const jsonLdHtml = `
    ${jsonLdScript(pageJsonLd)}
  `;

  // Inject both meta tags and schema JSON-LD
  return injectSeoIntoHead(html, `${seoHtml}${jsonLdHtml}`);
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
router.get('/sitemap.xml', async (req, res) => {
  res.header('Content-Type', 'application/xml');
  const baseUrl = getBaseUrl(req);

  const staticPages = [
    { url: '/', changefreq: 'daily', priority: 1.0 },
    { url: '/about', changefreq: 'weekly', priority: 0.8 },
    { url: '/appetizers', changefreq: 'weekly', priority: 0.8 },
    { url: '/articles', changefreq: 'daily', priority: 0.9 },
    { url: '/breakfast', changefreq: 'weekly', priority: 0.8 },
    { url: '/burgers', changefreq: 'weekly', priority: 0.8 },
    { url: '/collections', changefreq: 'weekly', priority: 0.8 },
    { url: '/contact', changefreq: 'weekly', priority: 0.8 },
    { url: '/contributors', changefreq: 'weekly', priority: 0.8 },
    { url: '/desserts', changefreq: 'weekly', priority: 0.8 },
    { url: '/discover', changefreq: 'weekly', priority: 0.9 },
    { url: '/drinks', changefreq: 'weekly', priority: 0.8 },
    { url: '/explore', changefreq: 'weekly', priority: 0.9 },
    { url: '/main-dishes', changefreq: 'weekly', priority: 0.8 },
    { url: '/pasta', changefreq: 'weekly', priority: 0.8 },
    { url: '/pizza', changefreq: 'weekly', priority: 0.8 },
    { url: '/privacy', changefreq: 'weekly', priority: 0.8 },
    { url: '/rice-grains', changefreq: 'weekly', priority: 0.8 },
    { url: '/salads', changefreq: 'weekly', priority: 0.8 },
    { url: '/snacks-small-chops', changefreq: 'weekly', priority: 0.8 },
    { url: '/soups-stews', changefreq: 'weekly', priority: 0.8 },
    { url: '/submit', changefreq: 'weekly', priority: 0.8 },
    { url: '/topics', changefreq: 'weekly', priority: 0.8 },
    { url: '/terms', changefreq: 'weekly', priority: 0.8 },
  ];

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

  for (const page of staticPages) {
    xml += `<url>`;
    xml += `<loc>${baseUrl}${page.url}</loc>`;
    xml += `<changefreq>${page.changefreq}</changefreq>`;
    xml += `<priority>${page.priority}</priority>`;
    xml += `</url>\n`;
  }

  try {
    // Fetch all published recipes (paginated storage API)
    let page = 1;
    const limit = 100;
    while (true) {
      const result = await storage.getRecipes({ filter: {}, page, limit });
      const list = Array.isArray(result?.recipes) ? result.recipes : [];
      for (const recipe of list) {
        const status = String(recipe?.status || 'published').toLowerCase();
        if (status && status !== 'published') continue;
        const canonicalSlug = String(recipe?.slug || '').trim() || toSlugForUrl(recipe?.name || '');
        if (!canonicalSlug) continue;
        const loc = `${baseUrl}/recipes/${encodeURIComponent(canonicalSlug)}`;
        const lastmod = toIsoDate(recipe?.dateModified) || toIsoDate(recipe?.datePublished) || toIsoDate(recipe?.updated_at) || toIsoDate(recipe?.created_at);
        xml += `<url>`;
        xml += `<loc>${loc}</loc>`;
        if (lastmod) xml += `<lastmod>${lastmod}</lastmod>`;
        xml += `<changefreq>weekly</changefreq>`;
        xml += `<priority>0.9</priority>`;
        xml += `</url>\n`;
      }
      if (!result?.pagination?.hasNext) break;
      page += 1;
      if (page > 100) break;
    }
  } catch (err) {
    // If sitemap generation fails, still return static pages.
    console.error('Sitemap generation error:', err);
  }

  xml += `</urlset>`;
  res.send(xml);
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

function buildArticleSeoHtml({ article, req }) {
  const canonicalUrl = getCanonicalUrl(req);
  const title = normalizeStr(article?.seo?.title, article?.title || 'Article');
  const description = normalizeStr(
    article?.seo?.description,
    article?.dek || article?.excerpt || metaTags?.articles?.description || 'Stories behind what we eat.'
  );
  const image = safeImage(
    article?.seo?.social_image_url || article?.hero_image?.url || metaTags?.articles?.image
  );
  const canonical = normalizeStr(article?.seo?.canonical_url, canonicalUrl);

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
    })}
    ${buildTwitterCardHtml({
      title,
      description,
      image,
      card: 'summary_large_image',
    })}
    ${jsonLdScript(buildArticleJsonLd(article, req, { title, description, image, canonicalUrl: canonical }))}
    ${jsonLdScript(buildBreadcrumbJsonLdForArticle(req, article))}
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

function buildBreadcrumbJsonLdForArticle(req, article) {
  const baseUrl = getBaseUrl(req);
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
      { '@type': 'ListItem', position: 2, name: 'Journal', item: `${baseUrl}/articles` },
      { '@type': 'ListItem', position: 3, name: normalizeStr(article?.title, 'Article'), item: getCanonicalUrl(req) },
    ],
  };
}

function servePublicHtmlPage(res, req, fileName, pageKey) {
  const filePath = path.join(__dirname, '../../public', `${fileName}.html`);
  return fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
    const htmlWithSeo = injectCommonSeoForStaticPage(data, pageKey || fileName, req);
    return res.send(htmlWithSeo);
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
    if (!lookupError) {
      // Lookup succeeded but article not found / not publicly visible.
      return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
    }
    // Lookup failed (e.g. DB unavailable): serve shell; client will show error state.
    const genericMeta = buildMetaTags({
      ...(metaTags.articles || metaTags.home),
      title: 'Article | FOODWAYS',
      description: (metaTags.articles && metaTags.articles.description) || 'Stories behind what we eat.',
      image: (metaTags.articles && metaTags.articles.image) || safeImage(),
    }, req);
    const page = injectSeoIntoHead(html, `${genericMeta}${GA_SCRIPT}`);
    return res.status(200).send(page);
  }

  const seoHtml = buildArticleSeoHtml({ article, req });
  return res.send(injectSeoIntoHead(html, seoHtml));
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

function buildEntitySeoHtml({ title, description, image, canonicalUrl, ogType = 'website', jsonLd = [], req }) {
  const safeTitle = normalizeStr(title, 'FOODWAYS');
  const safeDescription = normalizeStr(description, metaTags?.articles?.description || 'Stories behind what we eat.');
  const imageUrl = safeImage(image);
  const canonical = normalizeStr(canonicalUrl, getCanonicalUrl(req));
  const extraJsonLd = (Array.isArray(jsonLd) ? jsonLd : [jsonLd]).filter(Boolean).map((item) => jsonLdScript(item)).join('\n');
  return `
    ${buildTitleHtml(safeTitle)}
    <meta name="google-adsense-account" content="${sanitizeMeta(ADSENSE_META.content)}" />
    ${buildDescriptionHtml(safeDescription)}
    ${buildCanonicalLinkHtml(canonical)}
    ${buildRobotsMetaHtml()}
    ${buildOpenGraphHtml({ title: safeTitle, description: safeDescription, image: imageUrl, url: canonical, siteName: 'FOODWAYS', type: ogType })}
    ${buildTwitterCardHtml({ title: safeTitle, description: safeDescription, image: imageUrl, card: 'summary_large_image' })}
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
      image: fallback?.image || safeImage(),
    }, req);
    return res.status(200).send(injectSeoIntoHead(html, `${genericMeta}${GA_SCRIPT}`));
  }

  const seoHtml = metaBuilder(entity, req);
  return res.send(injectSeoIntoHead(html, seoHtml));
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
      return buildEntitySeoHtml({ title, description, image, canonicalUrl, ogType: 'website', jsonLd, req: request });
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
      return buildEntitySeoHtml({ title: name, description, image, canonicalUrl, ogType: 'profile', jsonLd, req: request });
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
      return buildEntitySeoHtml({ title, description, image, canonicalUrl, ogType: 'website', jsonLd, req: request });
    },
  });
});

/* =========================
   DISCOVER / DIRECTORY ROUTES
========================= */
function buildDirectorySeoHtml(pageKey, req, title, crumbName, path) {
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
  const seoHtml = buildMetaTags({ ...meta, ogType: 'website', twitterCard: 'summary_large_image' }, req);
  return `${seoHtml}${extraJsonLd}`;
}

router.get('/discover', (req, res) => {
  const html = fs.readFileSync(path.join(__dirname, '../../public/discover.html'), 'utf8');
  return res.send(injectSeoIntoHead(html, buildDirectorySeoHtml('discover', req, 'Discover', 'Discover', '/discover')));
});

router.get('/topics', (req, res) => {
  const html = fs.readFileSync(path.join(__dirname, '../../public/topics.html'), 'utf8');
  return res.send(injectSeoIntoHead(html, buildDirectorySeoHtml('topics', req, 'Topics', 'Topics', '/topics')));
});

router.get('/contributors', (req, res) => {
  const html = fs.readFileSync(path.join(__dirname, '../../public/contributors.html'), 'utf8');
  return res.send(injectSeoIntoHead(html, buildDirectorySeoHtml('contributors', req, 'Contributors', 'Contributors', '/contributors')));
});

router.get('/collections', (req, res) => {
  const html = fs.readFileSync(path.join(__dirname, '../../public/collections.html'), 'utf8');
  return res.send(injectSeoIntoHead(html, buildDirectorySeoHtml('collections', req, 'Collections', 'Collections', '/collections')));
});

/* =========================
   RECIPE SLUG ROUTE
========================= */
function buildRecipeDetailHtml(recipe, req) {
  const templatePath = path.join(__dirname, '../../public/recipe-detail.html');
  let html = fs.readFileSync(templatePath, 'utf8');
  const seoHtml = buildRecipeSeoHtml({ recipe, req });
  html = injectSeoIntoHead(html, seoHtml);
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
router.get('/:page?', (req, res, next) => {
  // Homepage: ensure GET / serves index.html (no /index required)
  const page = req.params.page || 'index';

  // Prevent catching /recipe/*
  if (req.path.startsWith('/recipe/')) return next();

  // Prevent catching /admin/* here
  if (req.path.startsWith('/admin/')) return next();
  if (req.path === '/admin') return next();
  if (req.path === '/adminLogin') return next();
  if (req.path.startsWith('/category/')) return next();

  const fileName = page === 'index' && req.path === '/' ? 'index' : page;
  const filePath = path.join(__dirname, '../../public', `${fileName}.html`);

  fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) return next();

    // Use metatags.js for static SEO
    const pageKey = fileName;
    const htmlWithSeo = injectCommonSeoForStaticPage(data, pageKey, req);

    res.send(htmlWithSeo);
  });
});

module.exports = router;

