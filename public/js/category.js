// Category dynamic population script
// Reads category slug from path, resolves metadata, and populates the template

(function () {
  // Category metadata - shared canonical source (matches server-side CATEGORY_META)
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

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }
  function slugify(s) { return String(s||"").toLowerCase().replace(/\s+/g,"-").replace(/[^\w-]/g,""); }

  // Read category slug from the path (assuming /category/:categorySlug format)
  const pathParts = window.location.pathname.split('/').filter(p => p.length > 0);
  const categorySlug = pathParts[pathParts.length - 1] || '';

  // DOM elements
  const categoryNameDisplay = document.getElementById('category-collection-title');
  const recipeContainer = document.getElementById('recipe-container');
  const paginationContainer = document.getElementById('pagination');

  if (!categoryNameDisplay || !recipeContainer) return;

  // Set category name from metadata
  const categoryMeta = CATEGORY_META[categorySlug] || {
    name: categorySlug.split('-').map(w => w ? w.charAt(0).toUpperCase() + w.slice(1) : w).join(' '),
    description: 'Recipes from the FOODWAYS archive.'
  };

  if (categoryNameDisplay) {
    categoryNameDisplay.textContent = categoryMeta.name;
    document.title = `${escapeHtml(categoryMeta.name)} | FOODWAYS`;
  }

  // Fetch recipes for this category from the API
  async function loadCategoryRecipes() {
    if (!categorySlug) {
      recipeContainer.innerHTML = '<p class="fw-meta">No category specified.</p>';
      return;
    }

    try {
      // Fetch recipes for this category
      const apiBase = window.API_BASE_URL || '';
      const recipesRes = await fetch(`${apiBase}/recipes?category=${encodeURIComponent(categorySlug)}&page=1&limit=200`);

      if (!recipesRes.ok) {
        recipeContainer.innerHTML = '<p class="fw-meta">Category not found.</p>';
        return;
      }

      const recipesData = await recipesRes.json();
      const recipes = Array.isArray(recipesData.recipes) ? recipesData.recipes : (Array.isArray(recipesData) ? recipesData : []);

      const recipeCount = recipes.length;

      // Render recipe grid
      if (recipeCount > 0) {
        const gridClass = 'grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4';
        const rowGap = '2rem';
        const colGap = '2rem';

        const recipeItems = recipes.map(recipe => {
          const title = recipe.name || 'Untitled';
          const excerpt = recipe.excerpt || '';
          const image = recipe.image || recipe.imageUrl || '/images/download.webp';
          const topics = recipe.topics || [];
          const recipeSlug = recipe.slug || slugify(title);

          return `<div class="rounded-xl border border-shell/20 bg-paper dark:border-shell/20 dark:bg-night p-4 hover:shadow-lg transition-colors" data-recipe-id="${recipe.id || recipe.id}">
            <img src="${image}" alt="${escapeHtml(title)}" class="w-full h-48 object-cover mb-3">
            <h3 class="font-semibold text-ink line-clamp-2">${escapeHtml(title)}</h3>
            <p class="text-[10px] text-ink/60 line-clamp-1">${escapeHtml(excerpt || 'No excerpt.')}</p>
            <div class="mt-2 text-[9px] text-ink/60 flex flex-wrap gap-2">
              ${(topics || []).map((t) => '<span class="tag bg-shell/30 dark:bg-night/30 text-clay rounded px-2 py-0.5">' + escapeHtml(t) + '</span>').join('')}
            </div>
          </div>`;
        }).join('');

        recipeContainer.innerHTML = `<div class="${gridClass}" style="column-gap:${colGap};row-gap:${rowGap}">${recipeItems}</div>`;

        // Link recipe cards to detail pages
        recipeContainer.querySelectorAll('[data-recipe-id]').forEach((el) => {
          el.addEventListener('click', (e) => {
            const link = el.querySelector('a');
            if (link) {
              e.preventDefault();
              window.location.href = `/recipes/${recipeSlug}`;
            }
          });
        });
      } else {
        recipeContainer.innerHTML = '<p class="fw-meta">No recipes found in this category.</p>';
      }

      // Update page metadata
      const metaDescription = categoryMeta.description || `Recipes from the ${categoryMeta.name} archive.`;
      const metaTag = document.querySelector('meta[name="description"]');
      if (metaTag) metaTag.setAttribute('content', escapeHtml(metaDescription));

    } catch (error) {
      console.error('Category page error:', error);
      recipeContainer.innerHTML = '<p class="fw-meta">Error loading category.</p>';
    }
  }

  // Initialize on page load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadCategoryRecipes);
  } else {
    loadCategoryRecipes();
  }
})();
