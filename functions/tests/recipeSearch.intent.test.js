const test = require('node:test');
const assert = require('node:assert/strict');
const { searchAndRankRecipes, paginate } = require('../services/recipeSearch');

const recipes = [
  { id: 'r1', name: 'Coconut Rice', slug: 'coconut-rice', category: 'rice-grains', description: 'Fragrant rice cooked with coconut milk. Serve with stew.', ingredients: ['2 cups long-grain rice, rinsed','1 cup coconut milk','1 small onion, chopped','1 tbsp oil or butter'], status:'published', created_at:'2026-01-01' },
  { id: 'r2', name: 'Jollof Rice', slug: 'jollof-rice', category: 'rice-grains', description: 'Tomato-and-pepper rice cooked in one pot.', ingredients: ['2 cups parboiled rice','400 g blended tomato and red bell pepper base','1 onion, sliced','2 cups chicken stock'], status:'published', created_at:'2026-01-02' },
  { id: 'r3', name: 'Ghanaian-Style Groundnut Stew (Peanut Stew)', slug: 'groundnut-stew', category: 'soups-stews', description: 'Rich peanut stew. Serve with rice or boiled yam.', ingredients: ['1 onion, chopped','2 tomatoes, chopped','1/2 cup natural peanut butter (unsweetened)','2 cups stock','cooked chicken (optional)'], status:'published', created_at:'2026-01-03' },
  { id: 'r4', name: 'Tomato and Egg Stir-Fry', slug: 'tomato-egg', category: 'main-dishes', description: 'Quick eggs and tomatoes. Serve with rice or bread.', ingredients: ['4 large eggs','2 medium tomatoes, cut into wedges','1/4 tsp salt','1 tbsp chopped spring onion (optional)'], status:'published', created_at:'2026-01-04' },
  { id: 'r5', name: 'Classic Pancakes', slug: 'classic-pancakes', category: 'breakfast', description: 'Fluffy pancakes.', ingredients: ['1 cup flour','1 egg','1 cup milk','2 tbsp butter','1 tbsp sugar'], status:'published', created_at:'2026-01-05' },
  { id: 'r6', name: 'Fried Plantain (Dodo)', slug: 'fried-plantain', category: 'snacks-small-chops', description: 'Sweet fried plantain.', ingredients: ['2 ripe plantains','vegetable oil','salt'], status:'published', created_at:'2026-01-06' },
];

test('name mode matches recipe names only (no ingredient/description leakage)', () => {
  const res = searchAndRankRecipes(recipes, { query: 'rice', mode: 'name' });
  const ids = res.items.map(x=>x.recipe.id).sort();
  assert.deepEqual(ids, ['r1','r2']); // no groundnut stew / tomato egg stir-fry
  assert.ok(res.items.every(x => x.reasons.includes('name')));
});

test('ingredient mode searches ingredient-list only (no description serving suggestion)', () => {
  const res = searchAndRankRecipes(recipes, { query: 'rice', mode: 'ingredients' });
  const ids = res.items.map(x=>x.recipe.id);
  assert.ok(ids.includes('r1'));
  assert.ok(ids.includes('r2'));
  assert.ok(!ids.includes('r3')); // "Serve with rice" description only
  assert.ok(!ids.includes('r4')); // "Serve with rice" description only
});

test('general mode excludes weak description-only matches for single-term query (rice leakage)', () => {
  const res = searchAndRankRecipes(recipes, { query: 'rice', mode: 'general' });
  const ids = res.items.map(x=>x.recipe.id);
  assert.ok(ids.includes('r1'));
  assert.ok(ids.includes('r2'));
  assert.ok(!ids.includes('r3'));
  assert.ok(!ids.includes('r4'));
});

test('general mode ranking: name > ingredient > description', () => {
  const res = searchAndRankRecipes(recipes, { query: 'coconut', mode: 'general' });
  assert.equal(res.items[0].recipe.id, 'r1');
  assert.ok(res.items[0].reasons.includes('name') || res.items[0].reasons.includes('ingredient'));
});

test('butter does not match peanut butter', () => {
  const res = searchAndRankRecipes(recipes, { query: 'butter', mode: 'ingredients' });
  const ids = res.items.map(x=>x.recipe.id);
  assert.ok(ids.includes('r5')); // real butter
  assert.ok(ids.includes('r1')); // "oil or butter" - real token
  assert.ok(!ids.includes('r3')); // peanut butter must not match
});

test('coconut rice is a real match (coconut + rice)', () => {
  const res = searchAndRankRecipes(recipes, { query: 'coconut rice', mode: 'general' });
  assert.deepEqual(res.items.map(x=>x.recipe.id), ['r1']);
});

test('ingredient ANY ranks more matches above fewer', () => {
  const res = searchAndRankRecipes(recipes, { ingredients: 'tomatoes,onions,rice', ingredientMode: 'any', mode: 'ingredients' });
  assert.equal(res.items[0].recipe.id, 'r2'); // 3/3
  assert.equal(res.items[0].ingredientMatchCount, 3);
  // 2/3 matches come before 1/3
  const counts = res.items.map(x=>x.ingredientMatchCount);
  for (let i=1;i<counts.length;i++) assert.ok(counts[i-1] >= counts[i]);
});

test('ingredient ALL requires every ingredient evidence', () => {
  const res = searchAndRankRecipes(recipes, { ingredients: 'tomatoes,onions,rice', ingredientMode: 'all', mode: 'ingredients' });
  assert.deepEqual(res.items.map(x=>x.recipe.id), ['r2']);
});

test('empty and unmatched queries return zero', () => {
  assert.equal(searchAndRankRecipes(recipes, { query: '', mode: 'general' }).items.length, 0);
  assert.equal(searchAndRankRecipes(recipes, { query: 'xylophone', mode: 'name' }).items.length, 0);
  assert.equal(searchAndRankRecipes(recipes, { query: 'zzzzqqq', mode: 'ingredients' }).items.length, 0);
});

test('category filter + mode works', () => {
  const res = searchAndRankRecipes(recipes, { query: 'rice', mode: 'name', category: 'soups-stews' });
  assert.equal(res.items.length, 0);
});

test('pagination after filtering', () => {
  const res = searchAndRankRecipes(recipes, { ingredients: 'onion', ingredientMode: 'any', mode: 'ingredients' });
  const paged = paginate(res.items, 1, 2);
  assert.equal(paged.pagination.limit, 2);
  assert.equal(paged.items.length, 2);
  assert.ok(paged.pagination.totalRecipes >= 3);
});

test('reason metadata is present', () => {
  const res = searchAndRankRecipes(recipes, { query: 'jollof', mode: 'name' });
  assert.ok(res.items[0].reasons.includes('name'));
});
