const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const express = require('express');

function freshRequirePages(stubs = {}) {
  const pagesPath = path.resolve(__dirname, '../routes/pages.js');
  const queryPath = path.resolve(__dirname, '../services/editorial/contentQueries.js');
  const storagePath = path.resolve(__dirname, '../services/storage.js');
  const authPath = path.resolve(__dirname, '../services/auth.js');

  // Clear cached modules so our stubs are used.
  for (const p of [pagesPath, queryPath, storagePath, authPath]) {
    delete require.cache[p];
  }

  require.cache[storagePath] = {
    id: storagePath,
    filename: storagePath,
    loaded: true,
    exports: {
      getRecipes: async () => ({ recipes: [] }),
      getRecipeBySlug: async () => null,
      ...(stubs.storage || {}),
    },
  };

  require.cache[queryPath] = {
    id: queryPath,
    filename: queryPath,
    loaded: true,
    exports: {
      getArticleBySlug: async () => null,
      getTopicBySlug: async () => null,
      getContributorBySlug: async () => null,
      getCollectionBySlug: async () => null,
      ...(stubs.queries || {}),
    },
  };

  require.cache[authPath] = {
    id: authPath,
    filename: authPath,
    loaded: true,
    exports: {
      getAdminCookieToken: () => '',
      resolveAdminToken: async () => ({ ok: false }),
      clearAdminAuthCookie: () => {},
      ...(stubs.auth || {}),
    },
  };

  return require(pagesPath);
}

async function withServer(router, fn) {
  const app = express();
  app.use(router);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    return await fn(base, server);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function get(base, routePath) {
  const res = await fetch(base + routePath, { redirect: 'manual' });
  const text = await res.text();
  return { status: res.status, text, headers: res.headers };
}

function cleanupPages() {
  const pagesPath = path.resolve(__dirname, '../routes/pages.js');
  const queryPath = path.resolve(__dirname, '../services/editorial/contentQueries.js');
  const storagePath = path.resolve(__dirname, '../services/storage.js');
  const authPath = path.resolve(__dirname, '../services/auth.js');
  for (const p of [pagesPath, queryPath, storagePath, authPath]) delete require.cache[p];
}

test('editorial detail SSR routes generate metadata without TDZ crash', async (t) => {
  t.after(cleanupPages);

  const router = freshRequirePages({
    queries: {
      getTopicBySlug: async (slug) => slug === 'nigerian-foodways' ? {
        id: 't1', name: 'Nigerian Foodways', slug: 'nigerian-foodways', description: 'Topic desc',
        parent: null, children: [], cover_image: { url: 'https://example.com/cover.jpg', alt: 'Cover' },
        seo: { title: 'Nigerian Foodways SEO', description: 'Topic SEO desc', canonical_url: '', social_image_url: '' },
        article_count: 2,
      } : null,
      getContributorBySlug: async (slug) => slug === 'amina-yusuf' ? {
        id: 'c1', name: 'Amina Yusuf', slug: 'amina-yusuf', bio: 'Bio here',
        portrait: { url: 'https://example.com/p.jpg', alt: 'Amina' },
        expertise: [], location: '', social_links: [], article_count: 1, articles: [],
      } : null,
      getCollectionBySlug: async (slug) => slug === 'weekend-table' ? {
        id: 'k1', name: 'Weekend Table', slug: 'weekend-table', description: 'Collection desc',
        cover_image: { url: 'https://example.com/c.jpg', alt: 'Cover' },
        published_at: '2026-12-01T10:00:00Z',
        seo: { title: '', description: '', canonical_url: '', social_image_url: '' },
        articles: [],
      } : null,
      getArticleBySlug: async () => null,
    },
  });

  await withServer(router, async (base) => {
    const topic = await get(base, '/topics/nigerian-foodways');
    assert.equal(topic.status, 200);
    assert.match(topic.text, /<title>.*Nigerian Foodways SEO.*<\/title>/);
    assert.match(topic.text, /meta name="description" content="Topic SEO desc"/);
    assert.match(topic.text, /og:image" content="https:\/\/example\.com\/cover\.jpg"/);
    assert.match(topic.text, /"@type":"CollectionPage"/);
    assert.match(topic.text, /"@type":"BreadcrumbList"/);

    const contributor = await get(base, '/contributors/amina-yusuf');
    assert.equal(contributor.status, 200);
    assert.match(contributor.text, /<title>.*Amina Yusuf.*<\/title>/);
    assert.match(contributor.text, /meta name="description" content="Bio here"/);
    assert.match(contributor.text, /og:image" content="https:\/\/example\.com\/p\.jpg"/);
    assert.match(contributor.text, /"@type":"ProfilePage"/);

    const collection = await get(base, '/collections/weekend-table');
    assert.equal(collection.status, 200);
    assert.match(collection.text, /<title>.*Weekend Table.*<\/title>/);
    assert.match(collection.text, /meta name="description" content="Collection desc"/);
    assert.match(collection.text, /og:image" content="https:\/\/example\.com\/c\.jpg"/);
    assert.match(collection.text, /"@type":"CollectionPage"/);
  });
});

test('editorial detail SSR routes preserve 404 and lookup-failure fallback behavior', async (t) => {
  t.after(cleanupPages);

  const router = freshRequirePages({
    queries: {
      getTopicBySlug: async (slug) => { if (slug === 'boom') throw new Error('db down'); return null; },
      getContributorBySlug: async (slug) => { if (slug === 'boom') throw new Error('db down'); return null; },
      getCollectionBySlug: async (slug) => { if (slug === 'boom') throw new Error('db down'); return null; },
      getArticleBySlug: async () => null,
    },
  });

  await withServer(router, async (base) => {
    for (const p of ['/topics/missing', '/contributors/missing', '/collections/missing']) {
      const res = await get(base, p);
      assert.equal(res.status, 404, `${p} should be 404`);
    }

    for (const p of ['/topics/boom', '/contributors/boom', '/collections/boom']) {
      const res = await get(base, p);
      assert.equal(res.status, 200, `${p} lookup failure should serve fallback shell`);
      assert.match(res.text, /<title>.*FOODWAYS.*<\/title>/);
    }
  });
});

test('directory and article routes remain unaffected by entity SSR fix', async (t) => {
  t.after(cleanupPages);

  const router = freshRequirePages({
    queries: {
      getArticleBySlug: async (slug) => slug === 'story-one' ? {
        id: 'a1', title: 'Story One', slug: 'story-one', dek: 'Dek', excerpt: 'Excerpt',
        format: 'feature', published_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z',
        reading_time: 4, hero_image: { url: 'https://example.com/a.jpg', alt: 'A' },
        authors: [{ name: 'Amina Yusuf', slug: 'amina-yusuf' }], topics: [], tags: [], collections: [], seo: {},
        body_blocks: [],
      } : null,
      getTopicBySlug: async () => null,
      getContributorBySlug: async () => null,
      getCollectionBySlug: async () => null,
    },
  });

  await withServer(router, async (base) => {
    for (const p of ['/discover', '/topics', '/contributors', '/collections']) {
      const res = await get(base, p);
      assert.equal(res.status, 200, `${p} should load`);
      assert.match(res.text, /<title>.*FOODWAYS.*<\/title>/);
    }

    const article = await get(base, '/articles/story-one');
    assert.equal(article.status, 200);
    assert.match(article.text, /<title>.*Story One.*<\/title>/);
  });
});
