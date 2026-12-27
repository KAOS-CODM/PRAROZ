const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const os = require("os");
const http = require("http");

function loadPagesRouterWithMocks() {
  const saved = new Map();
  const mock = (modPath, exports) => { saved.set(modPath, require.cache[modPath]); require.cache[modPath] = { id: modPath, filename: modPath, loaded: true, exports }; };

  // Clear cached router so it re-resolves mocks.
  for (const k of Object.keys(require.cache)) {
    if (k.includes(path.join("functions", "routes", "pages.js"))) { saved.set(k, require.cache[k]); delete require.cache[k]; }
  }

  const storagePath = require.resolve("../services/storage");
  const queriesPath = require.resolve("../services/editorial/contentQueries");
  const staticPagePath = require.resolve("../services/editorial/staticPageService");
  const settingsPath = require.resolve("../services/siteSettingsService");

  mock(storagePath, {
    getRecipes: async () => ({ recipes: [
      { slug: "jollof-rice", status: "published", updated_at: "2026-12-01T00:00:00Z" },
      { slug: "draft-recipe", status: "draft", updated_at: "2026-12-02T00:00:00Z" },
    ], pagination: { hasNext: false } }),
    getRecipeBySlug: async () => null,
    getRecipe: async () => null,
  });

  mock(queriesPath, {
    listArticles: async () => ({ items: [{ slug: "my-article", updated_at: "2026-12-03T00:00:00Z" }], total: 1 }),
    listTopics: async () => ({ items: [{ slug: "food-history", updated_at: "2026-12-04T00:00:00Z" }], total: 1 }),
    listCollections: async () => ({ items: [{ slug: "weeknight", published_at: "2026-12-05T00:00:00Z" }], total: 1 }),
    listContributors: async () => ({ items: [{ slug: "jane-doe", updated_at: "2026-12-06T00:00:00Z" }], total: 1 }),
    getArticleBySlug: async () => null,
    getTopicBySlug: async () => null,
    getContributorBySlug: async () => null,
    getCollectionBySlug: async () => null,
  });

  mock(staticPagePath, {
    getPageBySlug: async () => null,
    listPublishedPages: async () => ({ items: [
      { slug: "about", status: "published", updated_at: "2026-12-07T00:00:00Z" },
      { slug: "privacy", status: "published", updated_at: "2026-12-08T00:00:00Z" }, // would be excluded by policy
    ], total: 2 }),
    isReservedSlug: () => false,
  });

  const settings = {
    general: { site_name: "FOODWAYS", descriptor: "An Independent Food Journal", tagline: "Stories behind what we eat." },
    navigation: { header_items: [], cta_label: "Submit a recipe", cta_href: "/submit", cta_visible: true },
    footer: { description: "", columns: [], copyright_text: "FOODWAYS. All rights reserved.", show_year: true },
    homepage: { hero_kicker: "", hero_title: "", hero_description: "", primary_cta_label: "", primary_cta_href: "/", secondary_cta_label: "", secondary_cta_href: "/", newsletter_kicker: "The Dispatch", newsletter_title: "A letter from the journal.", newsletter_description: "Occasional notes on food, place and the people who keep both alive." },
    social: { links: [] },
    seo: { default_title: "FOODWAYS | An Independent Food Journal", title_template: "%s | FOODWAYS", default_description: "Desc", default_og_image: "/images/foodways-og-image.jpg" },
    newsletter: { enabled: true, headline: "A letter from the journal.", description: "Occasional notes on food, place and the people who keep both alive.", cta_label: "Subscribe", success_message: "Successfully subscribed!" },
  };
  mock(settingsPath, {
    getPublicSettings: async () => settings,
    serializePublicSettings: (v) => v,
    getDefaultSettings: () => settings,
  });

  const router = require("../routes/pages");

  // restore cache after load (router holds references to exports it already captured)
  for (const [k, v] of saved.entries()) {
    if (v === undefined) delete require.cache[k]; else require.cache[k] = v;
  }
  // also clear router cache so future tests reload cleanly
  for (const k of Object.keys(require.cache)) {
    if (k.includes(path.join("functions", "routes", "pages.js"))) delete require.cache[k];
  }

  return router;
}

function requestText(app, urlPath) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", async () => {
      const { port } = server.address();
      try {
        const res = await fetch(`http://127.0.0.1:${port}${urlPath}`);
        const text = await res.text();
        resolve({ status: res.status, headers: Object.fromEntries(res.headers.entries()), text });
      } catch (e) { reject(e); }
      finally { server.close(); }
    });
  });
}

test("dynamic sitemap includes canonical published URLs and excludes drafts/legacy/blocked", async () => {
  const router = loadPagesRouterWithMocks();
  const express = require("../node_modules/express");
  const app = express();
  app.use(router);
  const res = await requestText(app, "/sitemap.xml");
  assert.equal(res.status, 200);
  assert.match(res.headers["content-type"] || "", /xml/);
  assert.match(res.text, /<urlset/);
  assert.match(res.text, /<loc>http:\/\/127\.0\.0\.1:\d+\/<\/loc>/);
  assert.match(res.text, /\/articles\/my-article/);
  assert.match(res.text, /\/recipes\/jollof-rice/);
  assert.match(res.text, /\/topics\/food-history/);
  assert.match(res.text, /\/collections\/weeknight/);
  assert.match(res.text, /\/contributors\/jane-doe/);
  assert.match(res.text, /\/category\/desserts-baking/); // canonical
  // excluded / noncanonical
  assert.doesNotMatch(res.text, /\/category\/desserts</); // alias excluded
  assert.doesNotMatch(res.text, /\/recipes\/draft-recipe/);
  assert.doesNotMatch(res.text, /\/privacy</); // excluded until legal review
  assert.doesNotMatch(res.text, /\/terms</);
  assert.doesNotMatch(res.text, /\/contact-form</);
  assert.doesNotMatch(res.text, /\/desserts</); // stale bare url
  // no duplicates
  const locs = [...res.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.equal(new Set(locs).size, locs.length);
});

test("sitemap guards: rejects oversized URL length and keeps xml declaration/namespace", async () => {
  const router = loadPagesRouterWithMocks();
  const express = require("../node_modules/express");
  const app = express();
  app.use(router);
  const res = await requestText(app, "/sitemap.xml");
  assert.match(res.text, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(res.text, /xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);
  const locs = [...res.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.ok(locs.every((u) => u.length <= 2048));
  assert.ok(Buffer.byteLength(res.text, 'utf8') < 50 * 1024 * 1024);
  assert.ok(locs.length <= 50000);
});

test("category route emits canonical/OG/robots metadata and redirects legacy alias", async () => {
  const router = loadPagesRouterWithMocks();
  const express = require("../node_modules/express");
  const app = express();
  app.use(router);

  const canonical = await requestText(app, "/category/desserts-baking");
  assert.equal(canonical.status, 200);
  assert.match(canonical.text, /rel="canonical"/);
  assert.match(canonical.text, /property="og:title"/);
  assert.match(canonical.text, /name="twitter:card"/);
  assert.match(canonical.text, /name="robots" content="index,follow"/);
  assert.match(canonical.text, /\/category\/desserts-baking/);

  // legacy alias redirects (evidenced mapping)
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const redir = await fetch(`http://127.0.0.1:${port}/category/desserts`, { redirect: "manual" });
  assert.equal(redir.status, 301);
  assert.match(redir.headers.get("location") || "", /\/category\/desserts-baking$/);
  server.close();
});
