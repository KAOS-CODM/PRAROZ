const test = require('node:test');
const assert = require('node:assert/strict');

const { rankRelatedRecipes } = require('../services/recipeSearch');

const base = {
  slug: 'jollof-rice',
  name: 'Jollof Rice',
  category: 'rice-grains',
  prep_time: '20 minutes',
  cook_time: '40 minutes',
  ingredients: ['rice', 'tomatoes', 'onions', 'pepper', 'oil'],
  created_at: '2026-01-01T00:00:00Z',
  status: 'published',
};

test('excludes current recipe and non-public recipes', () => {
  const out = rankRelatedRecipes(base, [
    { ...base },
    { slug: 'draft-rice', name: 'Draft Rice', category: 'rice-grains', ingredients: ['rice'], status: 'draft' },
    { slug: 'ok-rice', name: 'Ok Rice', category: 'rice-grains', ingredients: ['rice'], status: 'published' },
  ], { limit: 5 });
  assert.deepEqual(out.map(r => r.slug), ['ok-rice']);
});

test('prefers shared category and ingredient overlap', () => {
  const out = rankRelatedRecipes(base, [
    { slug: 'coconut-rice', name: 'Coconut Rice', category: 'rice-grains', prep_time:'10 minutes', cook_time:'25 minutes', ingredients: ['rice','coconut milk','onions'], created_at:'2026-02-01T00:00:00Z', status:'published' },
    { slug: 'shakshuka', name: 'Shakshuka', category: 'breakfast', prep_time:'10 minutes', cook_time:'20 minutes', ingredients: ['tomatoes','onions','eggs'], created_at:'2026-03-01T00:00:00Z', status:'published' },
    { slug: 'fried-rice', name: 'Fried Rice', category: 'rice-grains', prep_time:'10 minutes', cook_time:'15 minutes', ingredients: ['rice','carrots','peas'], created_at:'2026-01-15T00:00:00Z', status:'published' },
  ], { limit: 3 });
  assert.equal(out[0].slug, 'coconut-rice'); // same category + rice+onions overlap
  assert.equal(out[1].slug, 'fried-rice'); // same category + rice overlap
});

test('unknown cooking time does not crash and falls back', () => {
  const out = rankRelatedRecipes({ ...base, prep_time:'', cook_time:'' }, [
    { slug: 'a', name: 'A', category: 'rice-grains', ingredients: ['rice'], prep_time:'', cook_time:'', created_at:'2026-01-01T00:00:00Z', status:'published' },
  ], { limit: 3 });
  assert.equal(out.length, 1);
});

test('deterministic ranking with recency tie-breaker', () => {
  const candidates = [
    { slug: 'older', name: 'Older', category: 'rice-grains', ingredients: ['rice'], prep_time:'20 minutes', cook_time:'40 minutes', created_at:'2026-01-01T00:00:00Z', status:'published' },
    { slug: 'newer', name: 'Newer', category: 'rice-grains', ingredients: ['rice'], prep_time:'20 minutes', cook_time:'40 minutes', created_at:'2026-05-01T00:00:00Z', status:'published' },
  ];
  const out1 = rankRelatedRecipes(base, candidates, { limit: 3 }).map(r=>r.slug);
  const out2 = rankRelatedRecipes(base, [...candidates].reverse(), { limit: 3 }).map(r=>r.slug);
  assert.deepEqual(out1, ['newer','older']);
  assert.deepEqual(out2, ['newer','older']);
});

test('no duplicates', () => {
  const out = rankRelatedRecipes(base, [
    { slug: 'coconut-rice', name: 'Coconut Rice', category: 'rice-grains', ingredients: ['rice'], status:'published' },
    { slug: 'coconut-rice', name: 'Coconut Rice', category: 'rice-grains', ingredients: ['rice'], status:'published' },
  ], { limit: 5 });
  assert.equal(out.length, 1);
});

test('fallback when no ingredient overlap', () => {
  const out = rankRelatedRecipes(base, [
    { slug: 'tea', name: 'Tea', category: 'drinks', ingredients: ['water','leaves'], created_at:'2026-02-01T00:00:00Z', status:'published' },
  ], { limit: 3 });
  assert.equal(out[0].slug, 'tea');
});
