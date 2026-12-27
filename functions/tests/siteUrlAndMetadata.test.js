const test = require('node:test');
const assert = require('node:assert/strict');

const siteUrl = require('../services/siteUrl');

function withEnv(env, fn) {
  const prev = {};
  for (const [k, v] of Object.entries(env)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  try { return fn(); } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
}

test('site origin uses configured origin when valid', () => {
  withEnv({ SITE_URL: 'https://foodways.example.com/', PUBLIC_SITE_URL: undefined }, () => {
    assert.equal(siteUrl.getConfiguredOrigin(), 'https://foodways.example.com');
    assert.equal(siteUrl.getSiteOrigin({ protocol: 'http', get: (h) => h === 'host' ? 'localhost:3000' : '' }), 'https://foodways.example.com');
  });
});

test('site origin falls back to request origin when no configured origin', () => {
  withEnv({ SITE_URL: '', PUBLIC_SITE_URL: '' }, () => {
    const req = { protocol: 'http', get: (h) => h === 'host' ? 'localhost:3199' : '' };
    assert.equal(siteUrl.getSiteOrigin(req), 'http://localhost:3199');
  });
});

test('invalid configured origin is ignored', () => {
  withEnv({ SITE_URL: 'javascript:alert(1)', PUBLIC_SITE_URL: 'ftp://x.com' }, () => {
    const req = { protocol: 'https', get: (h) => h === 'host' ? 'foodways.local' : '' };
    assert.equal(siteUrl.getConfiguredOrigin(), '');
    assert.equal(siteUrl.getSiteOrigin(req), 'https://foodways.local');
  });
});

test('toAbsoluteSiteUrl preserves third-party absolute URLs including query', () => {
  const origin = 'https://foodways.example.com';
  const cloudinary = 'https://res.cloudinary.com/demo/image/upload/w_800,q_auto/sample.jpg?v=123';
  assert.equal(siteUrl.toAbsoluteSiteUrl(cloudinary, origin), cloudinary);
  const unsplash = 'https://images.unsplash.com/photo-1?auto=format&fit=crop&w=1200&q=80';
  assert.equal(siteUrl.toAbsoluteSiteUrl(unsplash, origin), unsplash);
});

test('toAbsoluteSiteUrl converts root-relative FOODWAYS paths', () => {
  const origin = 'https://foodways.example.com';
  assert.equal(siteUrl.toAbsoluteSiteUrl('/images/foodways-og-image.jpg', origin), 'https://foodways.example.com/images/foodways-og-image.jpg');
});

test('toAbsoluteSiteUrl rejects unsafe protocols and does not blindly concat protocol-relative', () => {
  const origin = 'https://foodways.example.com';
  assert.equal(siteUrl.toAbsoluteSiteUrl('javascript:alert(1)', origin), '');
  assert.equal(siteUrl.toAbsoluteSiteUrl('data:image/png;base64,abc', origin), '');
  assert.equal(siteUrl.toAbsoluteSiteUrl('//cdn.example.com/img.jpg', origin), '');
  assert.equal(siteUrl.toAbsoluteSiteUrl('//cdn.example.com/img.jpg', origin, { allowProtocolRelative: true }), 'https://cdn.example.com/img.jpg');
});

test('buildCanonicalUrl normalizes path and uses origin', () => {
  const origin = 'https://foodways.example.com';
  assert.equal(siteUrl.buildCanonicalUrl(origin, '/about?utm=1#x'), 'https://foodways.example.com/about');
  assert.equal(siteUrl.buildCanonicalUrl(origin, '/index.html'), 'https://foodways.example.com/');
  assert.equal(siteUrl.buildCanonicalUrl(origin, 'https://other.example.com/x?y=1'), 'https://other.example.com/x?y=1');
});
