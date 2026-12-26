const test = require('node:test');
const assert = require('node:assert/strict');

const {
  parseIngredientTerms,
  searchAndRankRecipes,
  paginate,
} = require('../services/recipeSearch');

const recipes = [
  { id: '1', name: 'Tomato Rice', slug: 'tomato-rice', category: 'rice-grains', description: 'Comforting rice with tomatoes and onions.', ingredients: ['2 cups rice', '2 tomatoes', '1 onion', 'salt'], prep_time: '10 mins', cook_time: '20 mins', servings: '4', status: 'published', created_at: '2026-01-01' },
  { id: '2', name: 'Jollof Rice', slug: 'jollof-rice', category: 'rice-grains', description: 'Smoky party rice with pepper blend.', ingredients: ['Rice', 'Tomatoes', 'Bell pepper', 'Onion', 'Stock'], prep_time: '20 mins', cook_time: '45 mins', servings: '6', status: 'published', created_at: '2026-01-02' },
  { id: '3', name: 'Onion Soup', slug: 'onion-soup', category: 'soups-stews', description: 'Slow cooked onion soup.', ingredients: ['Onions', 'Butter', 'Beef stock'], prep_time: '10 mins', cook_time: '60 mins', servings: '4', status: 'published', created_at: '2026-01-03' },
  { id: '4', name: 'Chicken Pizza', slug: 'chicken-pizza', category: 'pizza', description: 'Crispy pizza with chicken and cheese.', ingredients: ['Flour', 'Chicken', 'Cheese', 'Tomato sauce'], prep_time: '25 mins', cook_time: '15 mins', servings: '2', status: 'published', created_at: '2026-01-04' },
];

test('parseIngredientTerms splits commas/newlines and normalizes', () => {
  assert.deepEqual(parseIngredientTerms('Tomatoes, onions\nRice'), ['tomatoes', 'onions', 'rice']);
});

test('searchAndRankRecipes matches by name (case-insensitive)', () => {
  const res = searchAndRankRecipes(recipes, { query: 'jollof' });
  assert.equal(res.items[0].recipe.id, '2');
});

test('searchAndRankRecipes matches by description', () => {
  const res = searchAndRankRecipes(recipes, { query: 'smoky party' });
  assert.equal(res.items[0].recipe.id, '2');
});

test('searchAndRankRecipes matches by ingredient text', () => {
  const res = searchAndRankRecipes(recipes, { query: 'chicken' });
  assert.ok(res.items.some((x) => x.recipe.id === '4'));
});

test('ingredient search supports multiple terms (any)', () => {
  const res = searchAndRankRecipes(recipes, { ingredients: 'tomatoes, onions', ingredientMode: 'any' });
  const ids = res.items.map((x) => x.recipe.id);
  assert.ok(ids.includes('1'));
  assert.ok(ids.includes('2'));
  assert.ok(ids.includes('3')); // onion soup has onions
});

test('ingredient search supports all mode', () => {
  const res = searchAndRankRecipes(recipes, { ingredients: 'tomatoes, onions, rice', ingredientMode: 'all' });
  const ids = res.items.map((x) => x.recipe.id);
  assert.ok(ids.includes('1'));
  assert.ok(ids.includes('2')); // jollof also contains rice, tomato, onion
  assert.ok(!ids.includes('3')); // onion soup missing tomato/rice
  assert.equal(res.items.find((x) => x.recipe.id === '1').ingredientMatchCount, 3);
});

test('all mode excludes partial matches', () => {
  const res = searchAndRankRecipes(recipes, { ingredients: 'tomatoes, onions, rice', ingredientMode: 'all' });
  assert.ok(!res.items.some((x) => x.recipe.id === '4')); // pizza missing onions/rice
});

test('ranking prefers stronger name match and more ingredient matches', () => {
  const res = searchAndRankRecipes(recipes, { query: 'rice', ingredients: 'tomatoes, onions', ingredientMode: 'any' });
  // tomato rice matches name + 2 ingredients; jollof matches name + 2 ingredients; onion soup no name but 1 ingredient
  assert.equal(res.items[0].recipe.category, 'rice-grains');
  assert.ok(res.items[0].score >= res.items[1].score);
});

test('category filter limits results', () => {
  const res = searchAndRankRecipes(recipes, { query: 'tomato', category: 'pizza' });
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].recipe.id, '4');
});

test('paginate returns totals and slices', () => {
  const paged = paginate([1,2,3,4,5], 2, 2);
  assert.deepEqual(paged.items, [3,4]);
  assert.equal(paged.pagination.totalRecipes, 5);
  assert.equal(paged.pagination.totalPages, 3);
  assert.equal(paged.pagination.currentPage, 2);
});

test('case-insensitive matching works', () => {
  const res = searchAndRankRecipes(recipes, { query: 'TOMATO' });
  assert.ok(res.items.length >= 1);
  assert.ok(res.items.some((x) => x.recipe.id === '1' || x.recipe.id === '4'));
});

test('partial word matching works', () => {
  const res = searchAndRankRecipes(recipes, { query: 'joll' });
  assert.equal(res.items[0].recipe.id, '2');
});

test('empty query and no ingredients returns no search results (no unrestricted browse)', () => {
  const res = searchAndRankRecipes(recipes, { query: '' });
  assert.equal(res.items.length, 0);
});

test('name match ranks above description-only match', () => {
  const res = searchAndRankRecipes([
    { id: 'a', name: 'Onion stew', description: 'Plain stew', ingredients: ['water'], category: 'soups-stews' },
    { id: 'b', name: 'Garden stew', description: 'Lots of onion flavor', ingredients: ['water'], category: 'soups-stews' },
  ], { query: 'onion' });
  assert.equal(res.items[0].recipe.id, 'a');
});

test('single-character query does not match everything', () => {
  const res = searchAndRankRecipes(recipes, { query: 'a' });
  assert.equal(res.items.length, 0);
});

test('multi-term query requires all terms (no unrelated fragment matches)', () => {
  const res = searchAndRankRecipes([
    { id: '1', name: 'Coconut Rice', description: 'Fragrant rice cooked with coconut milk', ingredients: ['rice','coconut milk'], category: 'rice-grains' },
    { id: '2', name: 'Groundnut Stew', description: 'Peanut stew often served with rice.', ingredients: ['peanut butter','tomato'], category: 'soups-stews' },
  ], { query: 'coconut rice' });
  assert.deepEqual(res.items.map(x=>x.recipe.id), ['1']);
});

test('ingredient all-mode does not false-match short tokens inside unrelated words', () => {
  const res = searchAndRankRecipes([
    { id: '1', name: 'Coconut Rice', description: 'Rice', ingredients: ['2 cups long-grain rice, rinsed','1 cup coconut milk','1/2 tsp salt (adjust to taste)'], category: 'rice-grains' },
    { id: '2', name: 'Jollof Rice', description: 'Rice', ingredients: ['rice','tomatoes','onion'], category: 'rice-grains' },
  ], { ingredients: 'tomatoes,onions,rice', ingredientMode: 'all' });
  assert.deepEqual(res.items.map(x=>x.recipe.id), ['2']);
});

test('ingredient matching is based on ingredient evidence, not description-only', () => {
  const res = searchAndRankRecipes([
    { id: '1', name: 'Stew', description: 'Serve with rice and tomato and onion', ingredients: ['beef'], category: 'soups-stews' },
  ], { ingredients: 'tomatoes,onions,rice', ingredientMode: 'all' });
  assert.equal(res.items.length, 0);
});

test('nonsense query returns zero results', () => {
  const res = searchAndRankRecipes(recipes, { query: 'zzzzqqq' });
  assert.equal(res.items.length, 0);
});

test('any vs all ingredient modes are distinct', () => {
  const any = searchAndRankRecipes(recipes, { ingredients: 'tomatoes,onions,rice', ingredientMode: 'any' });
  const all = searchAndRankRecipes(recipes, { ingredients: 'tomatoes,onions,rice', ingredientMode: 'all' });
  assert.ok(any.items.length >= all.items.length);
  assert.ok(all.items.every(x => x.ingredientMatchCount === 3));
});

test('category combined with search limits results', () => {
  const res = searchAndRankRecipes(recipes, { query: 'rice', category: 'pizza' });
  assert.ok(res.items.every(x => x.recipe.category === 'pizza'));
});
