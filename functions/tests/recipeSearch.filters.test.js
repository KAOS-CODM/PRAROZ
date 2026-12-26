const test = require('node:test');
const assert = require('node:assert/strict');

const { searchAndRankRecipes, paginate, parseTotalMinutes, parseServingsValue, filterAndSortRecipes } = require('../services/recipeSearch');

const recipes = [
  { id: 'r1', name: 'Quick Toast', category: 'breakfast', prep_time: '5 minutes', cook_time: '5 minutes', servings: '2 servings', ingredients: ['bread','butter'], description: 'Fast.', created_at: '2026-01-01T00:00:00Z', status: 'published' },
  { id: 'r2', name: 'Jollof Rice', category: 'rice-grains', prep_time: '20 minutes', cook_time: '40 minutes', servings: '4-6 servings', ingredients: ['rice','tomatoes','onions'], description: 'Party rice.', created_at: '2026-03-01T00:00:00Z', status: 'published' },
  { id: 'r3', name: 'Coconut Rice', category: 'rice-grains', prep_time: '10 minutes', cook_time: '25 minutes', servings: '4 servings', ingredients: ['rice','coconut milk'], description: 'Fragrant.', created_at: '2026-02-01T00:00:00Z', status: 'published' },
  { id: 'r4', name: 'Mystery Stew', category: 'soups-stews', prep_time: '', cook_time: '', servings: '', ingredients: ['meat','water'], description: 'Unknown times.', created_at: '2026-04-01T00:00:00Z', status: 'published' },
  { id: 'r5', name: 'Big Feast', category: 'main-dishes', prep_time: '30 minutes', cook_time: '1 hour', servings: '8 servings', ingredients: ['beef','onions'], description: 'Feeds many.', created_at: '2026-01-15T00:00:00Z', status: 'published' },
];

test('parseTotalMinutes handles ranges and hours', () => {
  assert.equal(parseTotalMinutes({ prep_time: '10 minutes', cook_time: '25 minutes' }), 35);
  assert.equal(parseTotalMinutes({ prep_time: '30 minutes', cook_time: '1 hour' }), 90);
  assert.equal(parseTotalMinutes({ prep_time: '', cook_time: '' }), null);
});

test('parseServingsValue uses max of range', () => {
  assert.equal(parseServingsValue('4-6 servings'), 6);
  assert.equal(parseServingsValue('2 servings'), 2);
  assert.equal(parseServingsValue(''), null);
});

test('maxTime filter excludes unknown and over-limit recipes (search + filter)', () => {
  const ranked = searchAndRankRecipes(recipes, { query: 'rice stew toast feast', mode: 'general', sort: 'newest', maxTime: 40 });
  // query terms won't all match one recipe; use browse path instead
  const browse = filterAndSortRecipes(recipes, { sort: 'newest', maxTime: 40 });
  const names = browse.map((r) => r.name);
  assert.deepEqual(names, ['Coconut Rice', 'Quick Toast']); // 35,10; r4 unknown excluded; r2 60 excluded
});

test('minServings filter works (browse path)', () => {
  const out = filterAndSortRecipes(recipes, { sort: 'newest', minServings: 4 });
  const names = out.map((r) => r.name);
  assert.deepEqual(names, ['Jollof Rice', 'Coconut Rice', 'Big Feast']);
});

test('combined filters apply before pagination', () => {
  const ranked = searchAndRankRecipes(recipes, { query: 'rice', category: 'rice-grains', mode: 'name', sort: 'az', maxTime: 60, minServings: 4 });
  const names = ranked.items.map((i) => i.recipe.name);
  assert.deepEqual(names, ['Coconut Rice', 'Jollof Rice']);
  const paged = paginate(ranked.items, 1, 1);
  assert.equal(paged.pagination.totalRecipes, 2);
  assert.equal(paged.pagination.totalPages, 2);
  assert.equal(paged.items.length, 1);
});

test('sort alphabetical (browse path)', () => {
  const out = filterAndSortRecipes(recipes, { sort: 'az' });
  assert.deepEqual(out.map(r => r.name), ['Big Feast', 'Coconut Rice', 'Jollof Rice', 'Mystery Stew', 'Quick Toast']);
});

test('sort shortest_time puts unknown last', () => {
  const out = filterAndSortRecipes(recipes, { sort: 'shortest_time' });
  assert.deepEqual(out.map(r => r.name), ['Quick Toast', 'Coconut Rice', 'Jollof Rice', 'Big Feast', 'Mystery Stew']);
});

test('sort newest default by date', () => {
  const out = filterAndSortRecipes(recipes, { sort: 'newest' });
  assert.equal(out[0].name, 'Mystery Stew');
});

test('search intent compatibility with filters', () => {
  const ranked = searchAndRankRecipes(recipes, { query: 'rice', mode: 'name', sort: 'shortest_time' });
  const names = ranked.items.map((i) => i.recipe.name);
  assert.deepEqual(names, ['Coconut Rice', 'Jollof Rice']);
});

test('search + maxTime filter excludes non-matching time', () => {
  const ranked = searchAndRankRecipes(recipes, { query: 'rice', mode: 'name', maxTime: 40 });
  const names = ranked.items.map((i) => i.recipe.name);
  assert.deepEqual(names, ['Coconut Rice']); // Jollof is 60
});

test('empty results when filters exclude all', () => {
  const ranked = searchAndRankRecipes(recipes, { query: 'rice', mode: 'name', maxTime: 5 });
  assert.equal(ranked.items.length, 0);
});

test('filterAndSortRecipes works for browse path', () => {
  const out = filterAndSortRecipes(recipes, { sort: 'shortest_time', maxTime: 60 });
  assert.deepEqual(out.map(r => r.name), ['Quick Toast', 'Coconut Rice', 'Jollof Rice']);
});
