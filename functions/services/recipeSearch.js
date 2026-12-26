function normalizeText(value = "") {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value = "") {
  const normalized = normalizeText(value);
  if (!normalized) return [];
  return normalized.split(" ").filter(Boolean);
}

function uniqueTokens(values = []) {
  return [...new Set((values || []).flatMap((v) => tokenize(v)).filter(Boolean))];
}

function parseIngredientTerms(input) {
  if (Array.isArray(input)) return uniqueTokens(input);
  const raw = String(input ?? "").trim();
  if (!raw) return [];
  // allow comma, newline, or pipe separated; also keep space-separated words as individual terms
  const parts = raw.split(/[,|\n]+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length > 1) return uniqueTokens(parts);
  return uniqueTokens([raw]);
}

function parseQueryTerms(query = "") {
  return uniqueTokens([query]);
}

function parseMinutes(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return null;
  if (/^\d+(\.\d+)?$/.test(raw)) return Math.round(Number(raw));
  let total = 0;
  let matched = false;
  const hr = raw.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h)\b/);
  const min = raw.match(/(\d+(?:\.\d+)?)\s*(minutes?|mins?|m)\b/);
  if (hr) { total += Math.round(Number(hr[1]) * 60); matched = true; }
  if (min) { total += Math.round(Number(min[1])); matched = true; }
  if (matched) return total;
  // fallback: first number if string looks like minutes
  const num = raw.match(/(\d+(?:\.\d+)?)/);
  if (num && /min|minute|hour|hr/.test(raw)) return Math.round(Number(num[1]) * (/hour|hr/.test(raw) ? 60 : 1));
  if (num && raw.length < 12) return Math.round(Number(num[1]));
  return null;
}

function parseTotalMinutes(recipe) {
  const prep = parseMinutes(recipe?.prep_time ?? recipe?.prepTime);
  const cook = parseMinutes(recipe?.cook_time ?? recipe?.cookTime);
  if (prep == null && cook == null) return null;
  return (prep || 0) + (cook || 0);
}

function parseServingsValue(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return null;
  const nums = (raw.match(/\d+(?:\.\d+)?/g) || []).map(Number).filter((n) => Number.isFinite(n));
  if (!nums.length) return null;
  // use max for ranges like 4-6
  return Math.max(...nums);
}

function slugifyLocal(value) {
  return String(value || '').toLowerCase().trim().replace(/\s+/g,'-').replace(/[^a-z0-9-]/g,'');
}

function ingredientTokensForRecipe(recipe) {
  const items = Array.isArray(recipe?.ingredients) ? recipe.ingredients : [];
  const stop = new Set(["cup","cups","tbsp","tsp","tablespoon","tablespoons","teaspoon","teaspoons","and","with","for","the","into","from","small","medium","large","chopped","sliced","minced","fresh","dried","ground","optional","taste","salt","water","oil","pepper","black","white","powder"]);
  const out = new Set();
  items.forEach((line) => tokenize(line).forEach((t) => { if (!stop.has(t) && !/^\d+$/.test(t) && t.length >= 3) out.add(t); }));
  return out;
}

function rankRelatedRecipes(baseRecipe, candidates = [], options = {}) {
  const limit = Math.max(1, Math.min(12, parseInt(options.limit, 10) || 3));
  const baseSlug = String(baseRecipe?.slug || slugifyLocal(baseRecipe?.name || "")).trim().toLowerCase();
  const baseCat = normalizeText(baseRecipe?.category || "");
  const baseTime = parseTotalMinutes(baseRecipe);
  const baseTokens = ingredientTokensForRecipe(baseRecipe);
  const seen = new Set();
  const scored = [];

  for (const candidate of (candidates || [])) {
    if (!candidate) continue;
    const slug = String(candidate?.slug || slugifyLocal(candidate?.name || "")).trim().toLowerCase();
    if (!slug || slug === baseSlug) continue;
    if (seen.has(slug)) continue;
    // public only guard (if status present)
    const status = String(candidate?.status || "").toLowerCase();
    if (status && status !== "published") continue;
    seen.add(slug);

    let score = 0;
    const sameCategory = baseCat && normalizeText(candidate?.category || "") === baseCat;
    if (sameCategory) score += 50;

    let overlap = 0;
    const candTokens = ingredientTokensForRecipe(candidate);
    candTokens.forEach((t) => { if (baseTokens.has(t)) overlap += 1; });
    score += Math.min(overlap, 8) * 4;

    const candTime = parseTotalMinutes(candidate);
    let timeScore = 0;
    if (baseTime != null && candTime != null) {
      const diff = Math.abs(baseTime - candTime);
      if (diff <= 10) timeScore = 8;
      else if (diff <= 20) timeScore = 5;
      else if (diff <= 40) timeScore = 2;
    }
    score += timeScore;

    const recency = new Date(candidate?.created_at || candidate?.date || 0).getTime() || 0;
    scored.push({ recipe: candidate, score, overlap, sameCategory, timeScore, recency });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.overlap !== a.overlap) return b.overlap - a.overlap;
    if (b.recency !== a.recency) return b.recency - a.recency;
    return String(a.recipe?.name || "").localeCompare(String(b.recipe?.name || ""));
  });

  return scored.slice(0, limit).map((s) => s.recipe);
}

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function softStem(token = "") {
  const t = normalizeText(token);
  if (t.length > 5 && t.endsWith("ies")) return t.slice(0, -3) + "y";
  if (t.length > 4 && t.endsWith("es")) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith("s") && !t.endsWith("ss")) return t.slice(0, -1);
  return t;
}

function tokenMatches(hToken, qToken) {
  const h = normalizeText(hToken);
  const q = normalizeText(qToken);
  if (!h || !q) return false;
  if (q.length < 2) return h === q; // single chars only exact
  if (h === q) return true;
  const hs = softStem(h);
  const qs = softStem(q);
  if (hs && qs && hs === qs) return true;
  // Prefix match only when query token is meaningful length and haystack token starts with query.
  if (q.length >= 3 && h.startsWith(q)) return true;
  if (qs.length >= 3 && hs.startsWith(qs)) return true;
  return false;
}

function isBlockedCompoundMatch(hTokens, index, qToken, queryTerms = []) {
  const q = normalizeText(qToken);
  const prev = normalizeText(hTokens[index - 1] || "");
  const next = normalizeText(hTokens[index + 1] || "");
  const qSet = new Set((queryTerms || []).map(normalizeText));
  // Conservative semantic guard: "butter" must not match "peanut butter"
  // unless the user is explicitly searching for peanut butter.
  if (q === "butter" && prev === "peanut" && !qSet.has("peanut")) return true;
  return false;
}

function containsTerm(haystack, term, queryTerms = []) {
  if (!haystack || !term) return false;
  const h = normalizeText(haystack);
  const t = normalizeText(term);
  if (!h || !t) return false;
  if (t.length < 2) return false; // ignore tiny terms

  const hTokens = h.split(" ").filter(Boolean);
  const tTokens = t.split(" ").filter(Boolean).filter((tok) => tok.length >= 2);
  if (!tTokens.length) return false;

  // Multi-word term: every term token must be present as a token match.
  if (tTokens.length > 1) {
    return tTokens.every((tt, qIdx) => hTokens.some((ht, idx) => {
      if (!tokenMatches(ht, tt)) return false;
      const qPrev = normalizeText(tTokens[qIdx - 1] || "");
      const qNext = normalizeText(tTokens[qIdx + 1] || "");
      if (normalizeText(tt) === "butter" && qPrev === "peanut") return true;
      if (normalizeText(tt) === "peanut" && qNext === "butter") return true;
      return !isBlockedCompoundMatch(hTokens, idx, tt, queryTerms.length ? queryTerms : tTokens);
    }));
  }

  const tt = tTokens[0];
  // Allow direct phrase/substring match only when the query token is long enough.
  if (tt.length >= 3 && h.includes(tt)) {
    // Verify at token level to avoid compound false positives (e.g. "peanut butter" for "butter").
    const idx = hTokens.findIndex((ht) => tokenMatches(ht, tt));
    if (idx === -1) return true; // substring match in a non-token boundary case
    return hTokens.some((ht, i) => tokenMatches(ht, tt) && !isBlockedCompoundMatch(hTokens, i, tt, queryTerms.length ? queryTerms : tTokens));
  }
  // Token-level match (handles plurals/prefixes safely).
  return hTokens.some((ht, i) => tokenMatches(ht, tt) && !isBlockedCompoundMatch(hTokens, i, tt, queryTerms.length ? queryTerms : tTokens));
}

function fieldContainsTerm(field, term, queryTerms = []) {
  if (Array.isArray(field)) return field.some((item) => containsTerm(item, term, queryTerms));
  return containsTerm(field, term, queryTerms);
}

function countMatchedTerms(field, terms = [], queryTerms = []) {
  return (terms || []).reduce((count, term) => count + (fieldContainsTerm(field, term, queryTerms) ? 1 : 0), 0);
}

function getMatchReason(matched, { mode, hasQuery, hasIngredients }) {
  const reasons = [];
  if (matched.name) reasons.push("name");
  if ((hasIngredients || hasQuery) && matched.ingredientTerms && matched.ingredientTerms.length) reasons.push("ingredient");
  // In ingredient mode, description is not a match reason.
  if (mode !== "ingredients" && matched.description) reasons.push("description");
  if (!reasons.length && hasQuery && matched.name) reasons.push("name");
  return [...new Set(reasons)];
}

function scoreRecipe(recipe, { query = "", queryTerms = [], ingredientTerms = [], ingredientMode = "any", mode = "general" } = {}) {
  const name = String(recipe?.name || "");
  const description = String(recipe?.description || "");
  const ingredients = Array.isArray(recipe?.ingredients) ? recipe.ingredients : [];
  const slug = String(recipe?.slug || "");
  const qNorm = normalizeText(query);
  const nameNorm = normalizeText(name);

  let score = 0;
  const matched = {
    name: false,
    description: false,
    ingredientTerms: [],
    queryTerms: [],
  };

  if (qNorm) {
    // Name matching (all modes except pure ingredient-only query path still value name; name mode is name-only)
    if (mode !== "ingredients") {
      if (nameNorm === qNorm) { score += 140; matched.name = true; }
      else if (nameNorm.startsWith(qNorm)) { score += 100; matched.name = true; }
      else if (nameNorm.includes(qNorm)) { score += 80; matched.name = true; }

      for (const term of queryTerms) {
        if (containsTerm(name, term, queryTerms)) { score += 14; matched.queryTerms.push(term); matched.name = true; }
      }
    }

    // Ingredient evidence for query terms
    if (mode !== "name") {
      for (const term of queryTerms) {
        if (fieldContainsTerm(ingredients, term, queryTerms)) { score += 16; matched.queryTerms.push(term); matched.ingredientTerms.push(term); }
      }
    }

    // Description evidence (general mode only, ranked last)
    if (mode === "general") {
      for (const term of queryTerms) {
        if (containsTerm(description, term, queryTerms)) { score += 4; matched.queryTerms.push(term); matched.description = true; }
      }
    }

    // slug minor signal for name/general
    if (mode !== "ingredients") {
      for (const term of queryTerms) {
        if (containsTerm(slug, term, queryTerms)) { score += 2; matched.queryTerms.push(term); }
      }
    }
  }

  // explicit ingredient search
  let ingredientMatchCount = 0;
  if (ingredientTerms.length) {
    for (const term of ingredientTerms) {
      if (fieldContainsTerm(ingredients, term, queryTerms)) {
        ingredientMatchCount += 1;
        matched.ingredientTerms.push(term);
        score += 18;
      } else if (mode === "general" && containsTerm(name, term, queryTerms)) {
        // small secondary signal only in general mode; never counts as ingredient evidence
        score += 3;
        matched.queryTerms.push(term);
        matched.name = true;
      }
      // No description fallback for ingredient mode; no description evidence counting for ingredient mode.
    }
    score += ingredientMatchCount * 6;
    if (ingredientMode === "all" && ingredientMatchCount === ingredientTerms.length) score += 30;
  }

  matched.ingredientTerms = [...new Set(matched.ingredientTerms)];
  matched.queryTerms = [...new Set(matched.queryTerms)];

  const hasQuery = qNorm.length > 0;
  const hasIngredients = ingredientTerms.length > 0;

  let queryMatched = true;
  if (hasQuery) {
    if (mode === "name") queryMatched = matched.name;
    else if (mode === "ingredients") queryMatched = matched.ingredientTerms.length > 0 || queryTerms.every((t) => fieldContainsTerm(ingredients, t));
    else queryMatched = matched.name || matched.ingredientTerms.length > 0 || matched.description;
  }

  const ingredientMatched = !hasIngredients
    ? true
    : (ingredientMode === "all" ? ingredientMatchCount === ingredientTerms.length : ingredientMatchCount > 0);

  const reasons = getMatchReason(matched, { mode, hasQuery, hasIngredients });

  return {
    score,
    ingredientMatchCount,
    ingredientMatchTotal: ingredientTerms.length,
    matched,
    reasons,
    isMatch: queryMatched && ingredientMatched && (hasQuery || hasIngredients ? score > 0 : false),
  };
}

function recipeHaystack(recipe) {
  const ingredients = Array.isArray(recipe?.ingredients) ? recipe.ingredients : [];
  return {
    name: String(recipe?.name || ""),
    description: String(recipe?.description || ""),
    ingredients,
    slug: String(recipe?.slug || ""),
    category: String(recipe?.category || ""),
  };
}

function matchesQuery(recipe, queryTerms = []) {
  if (!queryTerms.length) return true;
  const h = recipeHaystack(recipe);
  return queryTerms.every((term) => (
    fieldContainsTerm(h.name, term, queryTerms) ||
    fieldContainsTerm(h.description, term, queryTerms) ||
    fieldContainsTerm(h.ingredients, term, queryTerms) ||
    fieldContainsTerm(h.slug, term, queryTerms) ||
    fieldContainsTerm(h.category, term)
  )) || queryTerms.some((term) => (
    fieldContainsTerm(h.name, term, queryTerms) ||
    fieldContainsTerm(h.description, term, queryTerms) ||
    fieldContainsTerm(h.ingredients, term, queryTerms) ||
    fieldContainsTerm(h.slug, term, queryTerms) ||
    fieldContainsTerm(h.category, term)
  ));
}

function normalizeMode(mode) {
  const m = String(mode || "").trim().toLowerCase();
  if (m === "name" || m === "recipe" || m === "recipe_name") return "name";
  if (m === "ingredients" || m === "ingredient") return "ingredients";
  if (m === "general" || m === "discovery" || m === "all") return "general";
  return "general";
}

function searchAndRankRecipes(recipes = [], options = {}) {
  const query = String(options.query || "").trim();
  const queryTerms = parseQueryTerms(query);
  const ingredientTerms = parseIngredientTerms(options.ingredients || options.ingredient || "");
  const ingredientMode = String(options.ingredientMode || options.ingredient_mode || "any").toLowerCase() === "all" ? "all" : "any";
  const mode = normalizeMode(options.mode || options.intent);
  const category = normalizeText(options.category || "");
  const hasQuery = queryTerms.length > 0;
  const hasIngredients = ingredientTerms.length > 0;

  const maxTime = options.maxTime != null && options.maxTime !== "" ? Number(options.maxTime) : null;
  const minServings = options.minServings != null && options.minServings !== "" ? Number(options.minServings) : null;
  const maxServings = options.maxServings != null && options.maxServings !== "" ? Number(options.maxServings) : null;

  const filtered = [];
  for (const recipe of (recipes || [])) {
    if (category && normalizeText(recipe?.category || "") !== category) continue;
    const totalMinutes = parseTotalMinutes(recipe);
    const servings = parseServingsValue(recipe?.servings);
    if (Number.isFinite(maxTime) && maxTime > 0 && (totalMinutes == null || totalMinutes > maxTime)) continue;
    if (Number.isFinite(minServings) && minServings > 0 && (servings == null || servings < minServings)) continue;
    if (Number.isFinite(maxServings) && maxServings > 0 && (servings == null || servings > maxServings)) continue;

    const h = recipeHaystack(recipe);
    const nameMatches = queryTerms.filter((term) => fieldContainsTerm(h.name, term, queryTerms) || fieldContainsTerm(h.slug, term, queryTerms));
    const ingredientMatches = queryTerms.filter((term) => fieldContainsTerm(h.ingredients, term, queryTerms));
    const descriptionMatches = queryTerms.filter((term) => fieldContainsTerm(h.description, term, queryTerms));
    const ingredientTermMatches = ingredientTerms.filter((term) => fieldContainsTerm(h.ingredients, term, queryTerms));

    if (!hasQuery && !hasIngredients) {
      continue; // no unrestricted browse
    }

    let queryOk = true;
    if (hasQuery) {
      if (mode === "name") {
        queryOk = nameMatches.length === queryTerms.length;
      } else if (mode === "ingredients") {
        // In ingredient mode, the free-text query is matched against ingredient text only.
        queryOk = ingredientMatches.length === queryTerms.length;
      } else {
        // General: all terms must be present in name/ingredient/description.
        const allMatched = queryTerms.filter((term) => (
          fieldContainsTerm(h.name, term, queryTerms) || fieldContainsTerm(h.ingredients, term, queryTerms) || fieldContainsTerm(h.description, term, queryTerms) || fieldContainsTerm(h.slug, term, queryTerms)
        ));
        queryOk = allMatched.length === queryTerms.length;
        // Avoid weak description-only leakage: require at least one term to match name or ingredient,
        // except a specific multi-term query where all terms match description.
        if (queryOk) {
          const hasStrongEvidence = queryTerms.some((term) => fieldContainsTerm(h.name, term, queryTerms) || fieldContainsTerm(h.ingredients, term, queryTerms) || fieldContainsTerm(h.slug, term, queryTerms));
          const isSpecificDescriptionPhrase = !hasStrongEvidence && queryTerms.length >= 2 && descriptionMatches.length === queryTerms.length;
          if (!hasStrongEvidence && !isSpecificDescriptionPhrase) queryOk = false;
        }
      }
    }

    const ingredientOk = !hasIngredients ? true : (ingredientMode === "all" ? ingredientTermMatches.length === ingredientTerms.length : ingredientTermMatches.length > 0);
    if (!queryOk || !ingredientOk) continue;

    const scored = scoreRecipe(recipe, { query, queryTerms, ingredientTerms, ingredientMode, mode });
    if (hasQuery && queryTerms.length > 1) {
      scored.score += (nameMatches.length * 10) + (ingredientMatches.length * 8) + (descriptionMatches.length * 2);
      if (queryOk) scored.score += 15;
    }

    // General mode: suppress weak description-only results for plain queries.
    // Allow specific multi-term descriptive queries where all terms match description.
    if (mode === "general" && hasQuery && !nameMatches.length && !ingredientMatches.length && descriptionMatches.length) {
      if (!(queryTerms.length >= 2 && descriptionMatches.length === queryTerms.length)) continue;
    }
    // Ingredient mode: ignore description-only matches entirely.
    if (mode === "ingredients" && hasQuery && !ingredientMatches.length) {
      continue;
    }
    // Name mode: ignore non-name matches.
    if (mode === "name" && hasQuery && !nameMatches.length) {
      continue;
    }

    scored.queryMatchCount = (mode === "name" ? nameMatches.length : mode === "ingredients" ? ingredientMatches.length : queryTerms.filter((term) => fieldContainsTerm(h.name, term, queryTerms) || fieldContainsTerm(h.ingredients, term, queryTerms) || fieldContainsTerm(h.description, term, queryTerms) || fieldContainsTerm(h.slug, term, queryTerms)).length);
    scored.queryTermTotal = queryTerms.length;
    scored.matchedFields = {
      name: nameMatches.length > 0,
      ingredient: ingredientMatches.length > 0 || ingredientTermMatches.length > 0,
      description: mode === "general" ? descriptionMatches.length > 0 : false,
    };

    if (scored.isMatch) filtered.push({ recipe, ...scored });
  }

  const sort = String(options.sort || "").trim().toLowerCase();
  filtered.sort((a, b) => {
    if (sort === "az" || sort === "alpha" || sort === "name") {
      return String(a.recipe?.name || "").localeCompare(String(b.recipe?.name || ""));
    }
    if (sort === "shortest_time" || sort === "time" || sort === "cook_time") {
      const at = parseTotalMinutes(a.recipe);
      const bt = parseTotalMinutes(b.recipe);
      if (at == null && bt == null) { /* fall through */ }
      else if (at == null) return 1;
      else if (bt == null) return -1;
      else if (at !== bt) return at - bt;
      return String(a.recipe?.name || "").localeCompare(String(b.recipe?.name || ""));
    }
    if (sort === "newest") {
      const da = new Date(a.recipe?.created_at || a.recipe?.date || 0).getTime() || 0;
      const db = new Date(b.recipe?.created_at || b.recipe?.date || 0).getTime() || 0;
      if (db !== da) return db - da;
      return String(a.recipe?.name || "").localeCompare(String(b.recipe?.name || ""));
    }
    // default: relevance
    if (b.score !== a.score) return b.score - a.score;
    if ((b.ingredientMatchCount || 0) !== (a.ingredientMatchCount || 0)) return (b.ingredientMatchCount || 0) - (a.ingredientMatchCount || 0);
    if ((b.queryMatchCount || 0) !== (a.queryMatchCount || 0)) return (b.queryMatchCount || 0) - (a.queryMatchCount || 0);
    const da = new Date(a.recipe?.created_at || a.recipe?.date || 0).getTime() || 0;
    const db = new Date(b.recipe?.created_at || b.recipe?.date || 0).getTime() || 0;
    if (db !== da) return db - da;
    return String(a.recipe?.name || "").localeCompare(String(b.recipe?.name || ""));
  });

  return {
    items: filtered,
    meta: {
      query,
      queryTerms,
      ingredientTerms,
      ingredientMode,
      mode,
      category: options.category || "",
      sort: sort || "relevance",
      maxTime: Number.isFinite(maxTime) ? maxTime : null,
      minServings: Number.isFinite(minServings) ? minServings : null,
      maxServings: Number.isFinite(maxServings) ? maxServings : null,
    },
  };
}

function filterAndSortRecipes(recipes = [], options = {}) {
  const sort = String(options.sort || "newest").trim().toLowerCase();
  const maxTime = options.maxTime != null && options.maxTime !== "" ? Number(options.maxTime) : null;
  const minServings = options.minServings != null && options.minServings !== "" ? Number(options.minServings) : null;
  const maxServings = options.maxServings != null && options.maxServings !== "" ? Number(options.maxServings) : null;

  let items = (recipes || []).map((recipe) => {
    const totalMinutes = parseTotalMinutes(recipe);
    const servings = parseServingsValue(recipe?.servings);
    return { recipe, totalMinutes, servings };
  });

  if (Number.isFinite(maxTime) && maxTime > 0) {
    items = items.filter((it) => it.totalMinutes != null && it.totalMinutes <= maxTime);
  }
  if (Number.isFinite(minServings) && minServings > 0) {
    items = items.filter((it) => it.servings != null && it.servings >= minServings);
  }
  if (Number.isFinite(maxServings) && maxServings > 0) {
    items = items.filter((it) => it.servings != null && it.servings <= maxServings);
  }

  items.sort((a, b) => {
    if (sort === "az" || sort === "alpha" || sort === "name") {
      return String(a.recipe?.name || "").localeCompare(String(b.recipe?.name || ""));
    }
    if (sort === "shortest_time" || sort === "time" || sort === "cook_time") {
      const at = a.totalMinutes;
      const bt = b.totalMinutes;
      if (at == null && bt == null) return compareNewest(a, b);
      if (at == null) return 1; // unknown after known
      if (bt == null) return -1;
      if (at !== bt) return at - bt;
      return String(a.recipe?.name || "").localeCompare(String(b.recipe?.name || ""));
    }
    return compareNewest(a, b);
  });

  return items.map((it) => it.recipe);
}

function compareNewest(a, b) {
  const da = new Date(a.recipe?.created_at || a.recipe?.date || 0).getTime() || 0;
  const db = new Date(b.recipe?.created_at || b.recipe?.date || 0).getTime() || 0;
  if (db !== da) return db - da;
  return String(a.recipe?.name || "").localeCompare(String(b.recipe?.name || ""));
}

function paginate(items = [], page = 1, limit = 12) {
  const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const currentPage = Math.min(safePage, totalPages);
  const start = (currentPage - 1) * safeLimit;
  return {
    items: items.slice(start, start + safeLimit),
    pagination: {
      totalRecipes: total,
      totalPages,
      currentPage,
      limit: safeLimit,
      hasNextPage: currentPage < totalPages,
      hasPrevPage: currentPage > 1,
    },
  };
}

module.exports = {
  normalizeText,
  tokenize,
  uniqueTokens,
  parseIngredientTerms,
  parseQueryTerms,
  parseMinutes,
  parseTotalMinutes,
  parseServingsValue,
  ingredientTokensForRecipe,
  rankRelatedRecipes,
  filterAndSortRecipes,
  escapeRegex,
  searchAndRankRecipes,
  paginate,
  scoreRecipe,
};
