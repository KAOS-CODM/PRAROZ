const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const http = require('http');

function loadPagesRouterWithMocks() {
  const saved = new Map();
  const mock = (modPath, exports) => { saved.set(modPath, require.cache[modPath]); require.cache[modPath] = { id: modPath, filename: modPath, loaded: true, exports }; };
  for (const k of Object.keys(require.cache)) {
    if (k.includes(path.join('functions', 'routes', 'pages.js'))) { saved.set(k, require.cache[k]); delete require.cache[k]; }
  }
  const storagePath = require.resolve('../services/storage');
  const queriesPath = require.resolve('../services/editorial/contentQueries');
  const staticPagePath = require.resolve('../services/editorial/staticPageService');
  const settingsPath = require.resolve('../services/siteSettingsService');
  mock(storagePath, {
    getRecipes: async () => ({ recipes: [{ slug: 'jollof-rice', status: 'published', updated_at: '2026-12-01T00:00:00Z', name:'Jollof Rice', description:'desc', image:'https://res.cloudinary.com/demo/image/upload/w_800/sample.jpg', category:'rice-grains' }], pagination: { hasNext: false } }),
    getRecipeBySlug: async () => ({ name:'Jollof Rice', slug:'jollof-rice', description:'desc', image:'https://res.cloudinary.com/demo/image/upload/w_800/sample.jpg', category:'rice-grains', ingredients:['rice'], instructions:['cook'], status:'published' }),
    getRecipe: async () => null,
  });
  mock(queriesPath, {
    listArticles: async () => ({ items: [{ slug: 'my-article', updated_at: '2026-12-03T00:00:00Z' }], total: 1 }),
    listTopics: async () => ({ items: [], total: 0 }),
    listCollections: async () => ({ items: [], total: 0 }),
    listContributors: async () => ({ items: [], total: 0 }),
    getArticleBySlug: async () => ({ title:'My Article', slug:'my-article', dek:'dek', hero_image:{ url:'https://images.unsplash.com/photo-abc?auto=format&fit=crop&w=1200&q=80' }, seo:{}, published_at:'2026-12-03T00:00:00Z' }),
    getTopicBySlug: async () => null,
    getContributorBySlug: async () => null,
    getCollectionBySlug: async () => null,
  });
  mock(staticPagePath, {
    getPageBySlug: async (slug) => slug === 'about' ? ({ slug:'about', title:'About', excerpt:'About us', status:'published', content_blocks:[], seo_title:'', seo_description:'', canonical_url:'', social_image_url:'' }) : null,
    listPublishedPages: async () => ({ items: [{ slug: 'about', status: 'published', updated_at: '2026-12-07T00:00:00Z' }], total: 1 }),
    isReservedSlug: () => false,
  });
  const settings = {
    general: { site_name: 'FOODWAYS', descriptor: 'An Independent Food Journal', tagline: 'Stories behind what we eat.' },
    navigation: { header_items: [], cta_label: 'Submit a recipe', cta_href: '/submit', cta_visible: true },
    footer: { description: '', columns: [], copyright_text: 'FOODWAYS. All rights reserved.', show_year: true },
    homepage: { hero_kicker: '', hero_title: '', hero_description: '', primary_cta_label: '', primary_cta_href: '/', secondary_cta_label: '', secondary_cta_href: '/', newsletter_kicker: 'The Dispatch', newsletter_title: 'A letter from the journal.', newsletter_description: 'Occasional notes.' },
    social: { links: [] },
    seo: { default_title: 'FOODWAYS | An Independent Food Journal', title_template: '%s | FOODWAYS', default_description: 'Desc', default_og_image: '/images/foodways-og-image.jpg' },
    newsletter: { enabled: true, headline: 'A letter from the journal.', description: 'Occasional notes.', cta_label: 'Subscribe', success_message: 'Successfully subscribed!' },
  };
  mock(settingsPath, { getPublicSettings: async () => settings, serializePublicSettings: (v) => v, getDefaultSettings: () => settings });
  const router = require('../routes/pages');
  for (const [k, v] of saved.entries()) { if (v === undefined) delete require.cache[k]; else require.cache[k] = v; }
  for (const k of Object.keys(require.cache)) { if (k.includes(path.join('functions', 'routes', 'pages.js'))) delete require.cache[k]; }
  return router;
}

function requestText(app, urlPath) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', async () => {
      const { port } = server.address();
      try {
        const res = await fetch(`http://127.0.0.1:${port}${urlPath}`);
        const text = await res.text();
        resolve({ status: res.status, text, port });
      } catch (e) { reject(e); }
      finally { server.close(); }
    });
  });
}

test('rendered metadata uses absolute URLs and preserves third-party image URLs', async () => {
  const router = loadPagesRouterWithMocks();
  const express = require('../node_modules/express');
  const app = express();
  app.use(router);
  const res = await requestText(app, '/articles/my-article');
  assert.equal(res.status, 200);
  assert.match(res.text, /<link rel="canonical" href="http:\/\/127\.0\.0\.1:\d+\/articles\/my-article" \/>/);
  assert.match(res.text, /<meta property="og:url" content="http:\/\/127\.0\.0\.1:\d+\/articles\/my-article" \/>/);
  // Unsplash URL preserved exactly
  assert.match(res.text, /<meta property="og:image" content="https:\/\/images\.unsplash\.com\/photo-abc\?auto=format&amp;fit=crop&amp;w=1200&amp;q=80" \/>/);
  assert.match(res.text, /<meta name="twitter:image" content="https:\/\/images\.unsplash\.com\/photo-abc\?auto=format&amp;fit=crop&amp;w=1200&amp;q=80" \/>/);
  // social metadata completeness
  assert.match(res.text, /<meta property="og:type" content="article" \/>/);
  assert.match(res.text, /<meta property="og:image:secure_url" content="https:\/\/images\.unsplash\.com\/photo-abc\?auto=format&amp;fit=crop&amp;w=1200&amp;q=80" \/>/);
  assert.match(res.text, /<meta property="og:image:alt" content="My Article" \/>/);
  assert.match(res.text, /<meta name="twitter:image:alt" content="My Article" \/>/);
  assert.match(res.text, /<meta property="article:published_time" content="2026-12-03T00:00:00\.000Z" \/>/);
  assert.match(res.text, /<meta name="twitter:card" content="summary_large_image" \/>/);
  // no duplicates
  assert.equal((res.text.match(/property="og:image"/g) || []).length, 1);
  assert.equal((res.text.match(/name="twitter:image"/g) || []).length, 1);
  assert.equal((res.text.match(/property="og:url"/g) || []).length, 1);
});

test('sitemap emits absolute canonical locs', async () => {
  const router = loadPagesRouterWithMocks();
  const express = require('../node_modules/express');
  const app = express();
  app.use(router);
  const res = await requestText(app, '/sitemap.xml');
  assert.equal(res.status, 200);
  const locs = [...res.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.ok(locs.length > 0);
  assert.ok(locs.every((l) => /^http:\/\/127\.0\.0\.1:\d+\//.test(l)));
  assert.ok(locs.includes(`http://127.0.0.1:${res.port}/articles/my-article`));
});

test('CMS static page uses absolute canonical/og and absolutizes relative favicon assets', async () => {
  const router = loadPagesRouterWithMocks();
  const express = require('../node_modules/express');
  const app = express();
  app.use(router);
  const res = await requestText(app, '/about');
  assert.equal(res.status, 200);
  assert.match(res.text, /<link rel="canonical" href="http:\/\/127\.0\.0\.1:\d+\/about" \/>/);
  assert.match(res.text, /<meta property="og:url" content="http:\/\/127\.0\.0\.1:\d+\/about" \/>/);
  assert.match(res.text, /<meta property="og:image" content="http:\/\/127\.0\.0\.1:\d+\/images\/foodways-og-image\.jpg" \/>/);
  // favicon/asset link made absolute
  assert.match(res.text, /href="http:\/\/127\.0\.0\.1:\d+\/images\/favicon\.ico"/);
});
