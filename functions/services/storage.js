const path = require("path");
const fs = require("fs");
const { Recipe, Submission, Comment, Contact, Subscribe } = require("../models");
const { isMongoConnected, isJsonFallbackAllowed } = require("../database");
const {
    readJSON,
    writeJSON,
    readComments,
    writeComments,
    readSubscribers,
    writeSubscribers,
} = require("./jsonFallback");

const DATA_FOLDER = path.join(__dirname, "..", "data");
const RECIPES_DIR = path.join(DATA_FOLDER, "recipes");
const SUBMISSIONS_FILE = path.join(DATA_FOLDER, "submissions.json");
const CONTACTS_FILE = path.join(DATA_FOLDER, "contacts.json");

/* =========================
   HELPERS
========================= */

function slugify(name = "") {
    return name
        .toString()
        .toLowerCase()
        .trim()
        .replace(/\s+/g, "-")
        .replace(/[^\w-]/g, "");
}

function escapeRegex(value = "") {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalize(str = "") {
    return str.toString().toLowerCase().trim();
}

function isPublicRecipe(recipe) {
    const status = String(recipe?.status || "").toLowerCase();
    return !status || status === "published";
}

function normalizeInstructionsToArray(instructions) {
    // Desired DB type: Array<string>
    if (Array.isArray(instructions)) {
        return instructions.map(s => (s == null ? "" : String(s).trim())).filter(Boolean);
    }

    if (typeof instructions === "string") {
        const trimmed = instructions.trim();
        if (!trimmed) return [];

        // Backward compatibility: old data may store HTML like <ol><li>..</li></ol>
        const hasListMarkup = /<\s*(ol|ul)\b/i.test(trimmed) || /<\s*li\b/i.test(trimmed);
        if (hasListMarkup) {
            const liMatches = trimmed.match(/<\s*li\b[^>]*>([\s\S]*?)<\s*\/\s*li\s*>/gi) || [];
            if (liMatches.length) {
                return liMatches
                    .map(liHtml => {
                        const inner = liHtml.replace(/<\s*li\b[^>]*>/i, "").replace(/<\s*\/\s*li\s*>/i, "");
                        const withoutTags = inner.replace(/<[^>]*>/g, "");
                        return withoutTags.replace(/\s+/g, " ").trim();
                    })
                    .filter(Boolean);
            }
        }

        // Fallback: treat as newline-separated text
        return trimmed
            .split(/\r?\n+/g)
            .map(s =>
                s.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, "").trim()
            )
            .filter(Boolean);
    }

    return [];
}

function formatRecipe(recipe) {
    if (!recipe) return null;

    // Convert mongoose document to plain object if needed
    if (typeof recipe.toObject === "function") {
        recipe = recipe.toObject();
    }

    const instructionsArray = normalizeInstructionsToArray(recipe.instructions);

    return {
        ...recipe,

        instructions: instructionsArray,

        // Build instructions as multiple resettable groups.
        // If a step contains a delimiter line like "---" or "\n\n---\n\n",
        // we treat it as a new instruction section.
        // This preserves existing step strings while fixing continuous numbering.
        instructionsHtml: (() => {
            const rawSteps = instructionsArray || [];

            // Split each step on delimiter markers; keep order.
            // Each segment becomes its own numbered <ol>.
            const groups = [];
            let current = [];

            const pushCurrent = () => {
                if (current.length) {
                    groups.push(current);
                    current = [];
                }
            };

            for (const step of rawSteps) {
                const str = step == null ? "" : String(step);

                // delimiter: a line containing only ---
                const parts = str.split(/\n\s*---\s*\n/g);
                for (let idx = 0; idx < parts.length; idx++) {
                    const part = parts[idx].trim();
                    if (!part) continue;

                    // If this isn't the first part, we start a new group.
                    if (idx !== 0) pushCurrent();
                    current.push(part);
                }
            }

            pushCurrent();

            // If no delimiter produced groups, fall back to a single <ol>.
            const finalGroups = groups.length ? groups : [rawSteps.map(s => String(s))];

            return finalGroups
                .map(group =>
                    "<ol>" +
                    (group || []).map(step => `<li>${step}</li>`).join("") +
                    "</ol>"
                )
                .join("");
        })(),


        extraContent: {
            prepTime: recipe.prep_time || "",
            cookTime: recipe.cook_time || "",
            servings: recipe.servings || "",

            chefTips: recipe.chef_tips || "",

            nutrition: {
                calories: recipe.calories || "",
                protein: recipe.protein || "",
                carbs: recipe.carbs || "",
                fat: recipe.fat || ""
            }
        }
    };
}


function getAllRecipeFiles() {
    if (!fs.existsSync(RECIPES_DIR)) return [];
    return fs.readdirSync(RECIPES_DIR).filter(f => f.endsWith(".json"));
}

function readCategoryFile(category) {
    if (!category) return null;
    const filePath = path.join(RECIPES_DIR, `${category}.json`);
    if (!fs.existsSync(filePath)) return null;
    return readJSON(filePath);
}

/* =========================
   DB WRAPPER
========================= */

function assertMongoAvailable() {
    if (isMongoConnected()) return;
    if (isJsonFallbackAllowed()) return;
    const err = new Error("MongoDB is not connected. The server is in strict database mode.");
    err.status = 503;
    err.code = "DB_UNAVAILABLE";
    throw err;
}

async function useMongo(operation, fallback) {
    if (!isMongoConnected()) {
        if (isJsonFallbackAllowed()) return fallback();
        assertMongoAvailable();
    }

    try {
        return await operation();
    } catch (err) {
        if (isJsonFallbackAllowed()) {
            console.error(err);
            console.warn("Mongo failed. Using JSON fallback.");
            return fallback();
        }
        throw err;
    }
}

/* =========================
   STORAGE
========================= */

const storage = {

    async getRecipes({ filter = {}, page = 1, limit = 12, sort = 'newest', maxTime = null, minServings = null, maxServings = null }) {
        const recipeSearch = require('./recipeSearch');
        const needsJsSort = Boolean((sort && sort !== 'newest') || maxTime != null || minServings != null || maxServings != null);
        return useMongo(
            async () => {
                if (!needsJsSort) {
                    const totalRecipes = await Recipe.countDocuments(filter);

                    // Validate page number
                    const totalPages = Math.ceil(totalRecipes / limit);
                    const validPage = Math.max(1, Math.min(page, totalPages || 1));

                    const recipes = await Recipe.find(filter)
                        .sort({ created_at: -1 })
                        .skip((validPage - 1) * limit)
                        .limit(limit)
                        .lean();

                    return {
                        recipes: recipes.map(formatRecipe),
                        pagination: {
                            page: validPage,
                            limit,
                            totalRecipes,
                            totalPages,
                            hasPrev: validPage > 1,
                            hasNext: validPage * limit < totalRecipes
                        }
                    };
                }

                const all = await Recipe.find(filter).lean();
                const sorted = recipeSearch.filterAndSortRecipes(all, { sort, maxTime, minServings, maxServings });
                const totalRecipes = sorted.length;
                const totalPages = Math.ceil(totalRecipes / limit);
                const validPage = Math.max(1, Math.min(page, totalPages || 1));
                const paginated = sorted.slice((validPage - 1) * limit, validPage * limit);
                return {
                    recipes: paginated.map(formatRecipe),
                    pagination: {
                        page: validPage,
                        limit,
                        totalRecipes,
                        totalPages,
                        hasPrev: validPage > 1,
                        hasNext: validPage * limit < totalRecipes
                    }
                };
            },
            () => {
                const files = getAllRecipeFiles();
                let recipes = [];

                for (const file of files) {
                    const category = file.replace(".json", "");
                    const items = readJSON(path.join(RECIPES_DIR, file)) || [];
                    recipes.push(
                        ...items.map(recipe => ({
                            ...recipe,
                            category
                        }))
                    );
                }

                if (filter.category) {
                    recipes = recipes.filter(recipe => {
                        if (filter.category instanceof RegExp) {
                            return filter.category.test(recipe.category);
                        }
                        return normalize(recipe.category) === normalize(filter.category);
                    });
                }

                if (Object.prototype.hasOwnProperty.call(filter, 'status')) {
                    const wanted = filter.status;
                    recipes = recipes.filter(recipe => {
                        const status = String(recipe.status || 'published').toLowerCase();
                        if (wanted && typeof wanted === 'object' && Array.isArray(wanted.$in)) {
                            return wanted.$in.map(v => String(v).toLowerCase()).includes(status);
                        }
                        if (wanted && typeof wanted === 'object' && wanted.$exists === false) {
                            return !recipe.status;
                        }
                        return status === String(wanted).toLowerCase();
                    });
                } else if (filter.$or && Array.isArray(filter.$or)) {
                    // Support public-status $or filter used by routes
                    recipes = recipes.filter(recipe => {
                        const status = String(recipe.status || '').toLowerCase();
                        return filter.$or.some(cond => {
                            if (cond.status === 'published') return status === 'published';
                            if (cond.status && typeof cond.status === 'object' && cond.status.$exists === false) return !recipe.status;
                            if (cond.status === null) return recipe.status == null;
                            if (cond.status === '') return recipe.status === '';
                            return false;
                        });
                    });
                }

                const sorted = needsJsSort
                    ? recipeSearch.filterAndSortRecipes(recipes, { sort, maxTime, minServings, maxServings })
                    : recipes.sort((a,b) => {
                        const da = new Date(a.created_at || a.date || 0).getTime() || 0;
                        const db = new Date(b.created_at || b.date || 0).getTime() || 0;
                        if (db !== da) return db - da;
                        return String(a.name || '').localeCompare(String(b.name || ''));
                    });

                const totalRecipes = sorted.length;
                const totalPages = Math.ceil(totalRecipes / limit);
                const validPage = Math.max(1, Math.min(page, totalPages || 1));

                const paginatedRecipes = sorted.slice(
                    (validPage - 1) * limit,
                    validPage * limit
                );

                return {
                    recipes: paginatedRecipes.map(formatRecipe),
                    pagination: {
                        page: validPage,
                        limit,
                        totalRecipes,
                        totalPages,
                        hasPrev: validPage > 1,
                        hasNext: validPage * limit < totalRecipes
                    }
                };
            }
        );
    },

    async getRecipeCategories({ publicOnly = false } = {}) {
    
        return useMongo(
    
            async () => {
    
                const query = publicOnly ? { $or: [
                    { status: 'published' },
                    { status: { $exists: false } },
                    { status: null },
                    { status: '' }
                ] } : {};
                const recipes = await Recipe.find(query)
                    .sort({ created_at: -1 })
                    .lean();
    
                const map = new Map();
    
                for (const recipe of recipes) {
    
                    const category = recipe.category;
    
                    if (!map.has(category)) {
    
                        map.set(category, {
                            name: category,
                            count: 0,
                            image: recipe.image,
                            recipes: []
                        });
    
                    }
    
                    const group = map.get(category);
    
                    group.count++;
    
                    if (group.recipes.length < 3) {
    
                        group.recipes.push({
                            name: recipe.name,
                            image: recipe.image
                        });
    
                    }
    
                }
    
                return [...map.values()];
    
            },
    
            () => {
    
                const files = getAllRecipeFiles();
    
                return files.map(file => {
    
                    const items = readJSON(
                        path.join(RECIPES_DIR, file)
                    );
    
                    return {
    
                        name: file.replace(".json", ""),
    
                        count: items.length,
    
                        image: items[0]?.image,
    
                        recipes: items
                            .slice(0, 3)
                            .map(recipe => ({
                                name: recipe.name,
                                image: recipe.image
                            }))
    
                    };
    
                });
    
            }
    
        );
    },

    async getRecipeBySlug(recipeSlug) {
        const slug = decodeURIComponent(String(recipeSlug || "")).trim().toLowerCase();
        if (!slug) return null;
        return useMongo(
            async () => {
                let recipe = await Recipe.findOne({ slug }).lean();
                if (!recipe) {
                    recipe = await Recipe.findOne({ legacy_slugs: slug }).lean();
                }
                if (!recipe) {
                    // fallback: name-derived slug match
                    const all = await Recipe.find({}).lean();
                    recipe = all.find(r => slugify(r.name) === slug) || null;
                }
                return formatRecipe(recipe);
            },
            () => {
                const files = getAllRecipeFiles();
                for (const file of files) {
                    const items = readJSON(path.join(RECIPES_DIR, file)) || [];
                    const found = items.find(r => r.slug === slug || (Array.isArray(r.legacy_slugs) && r.legacy_slugs.includes(slug)) || slugify(r.name) === slug);
                    if (found) return formatRecipe({ ...found, category: found.category || file.replace('.json','') });
                }
                return null;
            }
        );
    },

    /* =====================
       GET SINGLE RECIPE (FIXED)
    ===================== */
    async getRecipe(category, recipeSlug) {
    
        const cat = normalize(category);

        // Decode URL-encoded slug, then normalize.
        // This fixes slugs like `spicy-jalapeo-burger` coming from
        // names such as `Spicy Jalapeño Burger`.
        const slug = normalize(decodeURIComponent(recipeSlug));

    
        return useMongo(
    
            async () => {
    
                const normalizedName =
                    slug.replace(/-/g, " ").trim();
    
                    console.log({
                        category: cat,
                        normalizedName
                    });
                const recipe = await Recipe.findOne({
                    category: new RegExp(
                        `^${escapeRegex(cat)}$`,
                        "i"
                    ),
                    name: new RegExp(
                        `^${escapeRegex(normalizedName)}$`,
                        "i"
                    )
                }).lean();console.log(recipe);
    
                return formatRecipe(recipe);
    
            },
    
            () => {
    
                const items =
                    readCategoryFile(cat);
    
                if (!items) return null;
    
                const recipe =
                    items.find(r => {
    
                        return (
                            slugify(r.name) === slug
                        );
    
                    });
    
                return formatRecipe(recipe);
    
            }
    
        );
    
    },

    /* =====================
       SEARCH
    ===================== */
    async searchRecipes(queryOrOptions = "", categoryMaybe = "") {
        const opts = (queryOrOptions && typeof queryOrOptions === "object" && !Array.isArray(queryOrOptions))
            ? queryOrOptions
            : { query: queryOrOptions, category: categoryMaybe };

        const query = String(opts.query ?? opts.q ?? "").trim();
        const category = String(opts.category || "").trim();
        const ingredients = opts.ingredients ?? opts.ingredient ?? "";
        const ingredientMode = String(opts.ingredientMode || opts.ingredient_mode || "any").toLowerCase() === "all" ? "all" : "any";
        const page = Math.max(1, parseInt(opts.page, 10) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(opts.limit, 10) || 12));
        const paginated = Boolean(opts.paginated || opts.page != null || opts.limit != null || opts.ingredients || opts.ingredient || opts.ingredientMode || opts.ingredient_mode);

        const recipeSearch = require("./recipeSearch");
        const q = normalize(query);
        const cat = normalize(category);
        const mode = String(opts.mode || opts.intent || "general").trim().toLowerCase();
        const sort = String(opts.sort || "").trim().toLowerCase();
        const maxTime = opts.maxTime != null && opts.maxTime !== "" ? Number(opts.maxTime) : null;
        const minServings = opts.minServings != null && opts.minServings !== "" ? Number(opts.minServings) : null;
        const maxServings = opts.maxServings != null && opts.maxServings !== "" ? Number(opts.maxServings) : null;
        const hasQuery = q.length > 0 || (Array.isArray(ingredients) ? ingredients.length > 0 : String(ingredients || "").trim().length > 0);

        const buildResult = (recipes) => {
            const ranked = recipeSearch.searchAndRankRecipes(recipes, {
                query,
                ingredients,
                ingredientMode,
                category,
                mode,
                sort,
                maxTime,
                minServings,
                maxServings,
            });
            const mapped = ranked.items.map((entry) => {
                const recipe = formatRecipe(entry.recipe);
                return {
                    ...recipe,
                    _search: {
                        score: entry.score,
                        ingredientMatchCount: entry.ingredientMatchCount || 0,
                        ingredientMatchTotal: entry.ingredientMatchTotal || 0,
                        queryMatchCount: entry.queryMatchCount || 0,
                        queryTermTotal: entry.queryTermTotal || 0,
                        reasons: Array.isArray(entry.reasons) ? entry.reasons : [],
                        matchedFields: entry.matchedFields || null,
                    },
                };
            });

            if (!paginated) {
                // Legacy behavior: return array. If no query/ingredients provided, preserve old "return all in category" behavior.
                return mapped;
            }

            const paged = recipeSearch.paginate(mapped, page, limit);
            return {
                recipes: paged.items,
                pagination: paged.pagination,
                meta: {
                    ...(ranked.meta || {}),
                    query,
                    ingredients: recipeSearch.parseIngredientTerms(ingredients),
                    ingredientMode,
                    mode: ranked.meta?.mode || mode || "general",
                    category,
                },
            };
        };

        return useMongo(
            async () => {
                const filter = {};
                if (cat) {
                    filter.category = new RegExp(`^${escapeRegex(cat)}$`, "i");
                }
                if (opts.publicOnly) {
                    filter.$or = [
                        { status: "published" },
                        { status: { $exists: false } },
                        { status: null },
                        { status: "" }
                    ];
                }
                // Bounded fetch: category/public scoped. For empty query, this returns category/public set (legacy-compatible).
                const recipes = await Recipe.find(filter).sort({ created_at: -1 }).lean();
                return buildResult(recipes);
            },
            () => {
                const files = getAllRecipeFiles();
                let results = [];
                for (const file of files) {
                    const fileCategory = file.replace(".json", "");
                    if (cat && normalize(fileCategory) !== cat) continue;
                    const items = readJSON(path.join(RECIPES_DIR, file)) || [];
                    items.forEach((recipe) => {
                        const row = { ...recipe, category: fileCategory };
                        if (opts.publicOnly && !isPublicRecipe(row)) return;
                        results.push(row);
                    });
                }
                return buildResult(results);
            }
        );
    },

    /* =====================
       CREATE
    ===================== */
    async createRecipe(recipe) {
    
        return useMongo(
    
            async () => {
    
                const created =
                    await Recipe.create(recipe);
    
                return formatRecipe(created);
    
            },
    
            () => {
    
                const filePath =
                    path.join(
                        RECIPES_DIR,
                        `${recipe.category}.json`
                    );
    
                const data =
                    readCategoryFile(recipe.category) || [];
    
                data.push(recipe);
    
                writeJSON(filePath, data);
    
                return formatRecipe(recipe);
    
            }
    
        );
    
    },

    async getRecipeById(id) {
        return useMongo(
            async () => {
                const recipe = await Recipe.findOne({ id }).lean();
                return formatRecipe(recipe);
            },
            () => {
                const files = getAllRecipeFiles();
                for (const file of files) {
                    const items = readJSON(path.join(RECIPES_DIR, file)) || [];
                    const recipe = items.find(r => r.id === id);
                    if (recipe) return formatRecipe({ ...recipe, category: file.replace('.json','') });
                }
                return null;
            }
        );
    },

    /* =====================
       UPDATE
    ===================== */
    async updateRecipe(id, updates) {
        const self = this;
        return useMongo(
            async () => {
                const existing = await Recipe.findOne({ id }).lean();
                if (!existing) return null;

                const next = { ...(updates || {}) };
                // Slug alias preservation
                if (next.slug && existing.slug && next.slug !== existing.slug) {
                    const legacy = Array.isArray(existing.legacy_slugs) ? existing.legacy_slugs : [];
                    if (!legacy.includes(existing.slug)) next.legacy_slugs = [...legacy, existing.slug];
                }
                // Uniqueness check (best-effort; DB should also enforce index in migration)
                if (next.slug) {
                    const conflict = await Recipe.findOne({ slug: next.slug, id: { $ne: id } }).lean();
                    if (conflict) {
                        const err = new Error("Recipe slug already exists.");
                        err.status = 409;
                        err.code = "SLUG_CONFLICT";
                        throw err;
                    }
                }

                await Recipe.updateOne({ id }, { $set: next });
                const recipe = await Recipe.findOne({ id }).lean();
                return formatRecipe(recipe);
            },
            () => {
                const files = getAllRecipeFiles();
                let updatedRecipe = null;
                for (const file of files) {
                    const filePath = path.join(RECIPES_DIR, file);
                    const data = readJSON(filePath);
                    const recipe = data.find(r => r.id === id);
                    if (recipe) {
                        const next = { ...(updates || {}) };
                        if (next.slug && recipe.slug && next.slug !== recipe.slug) {
                            const legacy = Array.isArray(recipe.legacy_slugs) ? recipe.legacy_slugs : [];
                            if (!legacy.includes(recipe.slug)) next.legacy_slugs = [...legacy, recipe.slug];
                        }
                        if (next.slug) {
                            // check other files for slug conflict
                            for (const f2 of files) {
                                const d2 = readJSON(path.join(RECIPES_DIR, f2)) || [];
                                const conflict = d2.find(r2 => r2.id !== id && r2.slug === next.slug);
                                if (conflict) { const err = new Error("Recipe slug already exists."); err.status = 409; err.code = "SLUG_CONFLICT"; throw err; }
                            }
                        }
                        Object.assign(recipe, next);
                        updatedRecipe = recipe;
                        writeJSON(filePath, data);
                        break;
                    }
                }
                return formatRecipe(updatedRecipe);
            }
        );
    },
    

    /* =====================
       DELETE
    ===================== */
    async deleteRecipe(id) {
        return useMongo(
            () => Recipe.deleteOne({ id }),

            () => {
                const files = getAllRecipeFiles();

                for (const file of files) {
                    const filePath = path.join(RECIPES_DIR, file);
                    let data = readJSON(filePath);

                    data = data.filter(r => r.id !== id);

                    writeJSON(filePath, data);
                }
            }
        );
    },

    

    /* =====================
       SUBMISSIONS
    ===================== */
    async createSubmission(recipe) {
        return useMongo(
            () => Submission.create(recipe),

            () => {
                const data = readJSON(SUBMISSIONS_FILE);
                const submissions = Array.isArray(data) ? data : [];

                submissions.push(recipe);
                writeJSON(SUBMISSIONS_FILE, submissions);

                //return recipe;
                return {
                    ...recipe,
                
                    extraContent: {
                        prepTime: recipe.prep_time,
                        cookTime: recipe.cook_time,
                        servings: recipe.servings,
                
                        chefTips: recipe.chef_tips,
                
                        nutrition: {
                            calories: recipe.calories,
                            protein: recipe.protein,
                            carbs: recipe.carbs,
                            fat: recipe.fat
                        }
                    },
                
                    instructions: recipe.instructions
                };
            }
        );
    },

    async getSubmissions() {
    
        return useMongo(
    
            async () => {
    
                const recipes =
                    await Submission.find({})
                        .sort({
                            created_at: -1
                        })
                        .lean();
    
                return recipes.map(formatRecipe);
    
            },
    
            () => {
    
                const data =
                    readJSON(
                        SUBMISSIONS_FILE
                    );
    
                const recipes =
                    Array.isArray(data)
                        ? data
                        : [];
    
                return recipes.map(formatRecipe);
    
            }
    
        );
    
    },

    async getSubmission(id) {
    
        return useMongo(
    
            async () => {
    
                const recipe =
                    await Submission.findOne({
                        id
                    }).lean();
    
                return formatRecipe(recipe);
    
            },
    
            () => {
    
                const data =
                    readJSON(
                        SUBMISSIONS_FILE
                    );
    
                const recipe =
                    (Array.isArray(data)
                        ? data
                        : []
                    ).find(
                        r => r.id === id
                    );
    
                return formatRecipe(recipe);
    
            }
    
        );
    
    },

    async deleteSubmission(id) {
        return useMongo(
            () => Submission.deleteOne({ id }),
    
            () => {
                const data = readJSON(SUBMISSIONS_FILE);
                const updated = (Array.isArray(data) ? data : []).filter(r => r.id !== id);
                writeJSON(SUBMISSIONS_FILE, updated);
            }
        );
    },



    /* =====================
       COMMENTS
    ===================== */
    async getComments(recipeSlug, approvedOnly = false) {
        return useMongo(
            async () => {
                const slug = String(recipeSlug || "").trim();
                // Try to resolve recipe_id for backward-compatible reads.
                let recipeId = null;
                try {
                    const bySlug = await Recipe.findOne({ slug }).lean();
                    const byLegacy = bySlug || await Recipe.findOne({ legacy_slugs: slug }).lean();
                    const byName = byLegacy || (await Recipe.find({}).lean()).find(r => slugify(r.name) === slug) || null;
                    recipeId = byName?.id || null;
                } catch (_) { /* non-fatal */ }

                const or = [{ recipe_slug: slug }];
                if (recipeId) or.push({ recipe_id: recipeId });
                const filter = { $or: or };
                if (approvedOnly) filter.approved = true;

                return Comment.find(filter).sort({ created_at: -1 }).lean();
            },
            () => {
                const data = readComments();
                const slug = String(recipeSlug || "").trim();
                let comments = data[slug] || [];
                // also include any comments stored under other slugs but matching recipe_id? (no index in JSON) - keep slug-only
                if (approvedOnly) comments = comments.filter(c => c.approved);
                return comments.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
            }
        );
    },
    
    async createComment(comment) {
        return useMongo(
            async () => {
                const next = { ...comment };
                if (!next.recipe_id && next.recipe_slug) {
                    try {
                        const slug = String(next.recipe_slug).trim();
                        const bySlug = await Recipe.findOne({ slug }).lean();
                        const byLegacy = bySlug || await Recipe.findOne({ legacy_slugs: slug }).lean();
                        const byName = byLegacy || (await Recipe.find({}).lean()).find(r => slugify(r.name) === slug) || null;
                        if (byName?.id) next.recipe_id = byName.id;
                    } catch (_) { /* non-fatal */ }
                }
                return Comment.create(next);
            },
            () => {
                const data = readComments();
                if (!data[comment.recipe_slug]) data[comment.recipe_slug] = [];
                data[comment.recipe_slug].push(comment);
                writeComments(data);
                return comment;
            }
        );
    },
    
    async approveComment(id) {
        return useMongo(
    
            () =>
                Comment.updateOne(
                    { id },
                    { approved: true }
                ),
    
            () => {
    
                const data = readComments();
    
                for (const slug of Object.keys(data)) {
    
                    const comment =
                        data[slug].find(
                            c => c.id === id
                        );
    
                    if (comment) {
                        comment.approved = true;
    
                        writeComments(data);
    
                        return comment;
                    }
                }
    
                return null;
            }
    
        );
    },
    
    async deleteComment(id) {
        return useMongo(
    
            () =>
                Comment.deleteOne({ id }),
    
            () => {
    
                const data = readComments();
    
                for (const slug of Object.keys(data)) {
    
                    data[slug] =
                        data[slug].filter(
                            c => c.id !== id
                        );
                }
    
                writeComments(data);
    
                return true;
            }
    
        );
    },

    async getAllComments(approved = null) {
        return useMongo(
    
            () => {
    
                const filter = {};
    
                if (approved !== null) {
                    filter.approved = approved;
                }
    
                return Comment.find(filter)
                    .sort({ created_at: -1 })
                    .lean();
    
            },
    
            () => {
    
                const data = readComments();
    
                return Object.entries(data)
                    .flatMap(([recipe_slug, comments]) =>
                        comments
                            .filter(comment => {
    
                                if (approved === null) return true;
    
                                return comment.approved === approved;
    
                            })
                            .map(comment => ({
                                ...comment,
                                recipe_slug
                            }))
                    )
                    .sort(
                        (a, b) =>
                            new Date(b.created_at) -
                            new Date(a.created_at)
                    );
    
            }
    
        );
    },

    async updateComment(id, recipeSlug, updates) {
        return useMongo(
            () =>
                Comment.updateOne(
                    {
                        id,
                        recipe_slug: recipeSlug
                    },
                    {
                        $set: updates
                    }
                ),
    
            () => {
                const data = readComments();
    
                if (!data[recipeSlug]) return;
    
                const comment = data[recipeSlug].find(
                    c => c.id == id
                );
    
                if (comment) {
                    Object.assign(comment, updates);
                    writeComments(data);
                }
            }
        );
    },

    async batchUpdateComments(comments) {
        for (const comment of comments) {
    
            if (comment.action === "approve") {
                await this.updateComment(
                    comment.id,
                    comment.recipeSlug,
                    { approved: true }
                );
            }
    
            else if (comment.action === "disapprove") {
                await this.updateComment(
                    comment.id,
                    comment.recipeSlug,
                    { approved: false }
                );
            }
    
            else if (comment.action === "delete") {
                await this.deleteComment(
                    comment.id,
                    comment.recipeSlug
                );
            }
    
        }
    },

    /* =====================
       CONTACTS
    ===================== */
    
    async getContacts() {
        return useMongo(
    
            async () => {
                if (!Contact) throw new Error("No Contact model");
                return await Contact.find({})
                    .sort({ created_at: -1 })
                    .lean();
            },
    
            () => {
                const contacts = readJSON(CONTACTS_FILE);
                return Array.isArray(contacts) ? contacts : [];
            }
    
        );
    },
    
    async getContact(id) {
    
        return useMongo(
    
            async () => {
                if (!Contact) throw new Error("No Contact model");
                return await Contact.findOne({ id }).lean();
            },
    
            () => {
                const contacts = readJSON(CONTACTS_FILE);
                return (Array.isArray(contacts) ? contacts : [])
                    .find(contact => contact.id === id);
            }
    
        );
    
    },
    
    async createContact(contact) {
    
        return useMongo(
    
            async () => {
                if (!Contact) throw new Error("No Contact model");
                return await Contact.create(contact);
            },
    
            () => {
                const contacts = readJSON(CONTACTS_FILE);
    
                const data = Array.isArray(contacts)
                    ? contacts
                    : [];
    
                data.push(contact);
    
                writeJSON(CONTACTS_FILE, data);
    
                return contact;
            }
    
        );
    
    },
    
    async deleteContact(id) {
    
        return useMongo(
    
            async () => {
                if (!Contact) throw new Error("No Contact model");
                return await Contact.deleteOne({ id });
            },
    
            () => {
                const contacts = readJSON(CONTACTS_FILE);
    
                const updated = (Array.isArray(contacts)
                    ? contacts
                    : []
                ).filter(contact => contact.id !== id);
    
                writeJSON(CONTACTS_FILE, updated);
    
                return true;
            }
    
        );
    
    },

    async markContactRead(id) {
        return useMongo(
    
            () =>
                Contact.updateOne(
                    { id },
                    { status: "read" }
                ),
    
            () => {
                const contacts = readJSON(CONTACTS_FILE);
    
                const data = Array.isArray(contacts)
                    ? contacts
                    : [];
    
                const contact = data.find(c => c.id === id);
    
                if (contact) {
                    contact.status = "read";
                    writeJSON(CONTACTS_FILE, data);
                }
    
                return contact;
            }
    
        );
    },

    /* =====================
       SUBSCRIBERS
    ===================== */

    async getSubscriber(email) {
        return useMongo(

            async () => {
                if (!Subscribe) throw new Error("No Subscribe model");
                return await Subscribe.findOne({ email }).lean();
            },

            () => {
                const subscribers = readSubscribers();
                return (Array.isArray(subscribers) ? subscribers : [])
                    .find(sub => sub.email === email.toLowerCase().trim()) || null;
            }

        );
    },

    async createSubscriber(data) {
        return useMongo(

            async () => {
                if (!Subscribe) throw new Error("No Subscribe model");
                return await Subscribe.create(data);
            },

            () => {
                const subscribers = readSubscribers();

                const dataArr = Array.isArray(subscribers)
                    ? subscribers
                    : [];

                dataArr.push(data);

                writeSubscribers(dataArr);

                return data;
            }

        );
    },

    async getSubscribers() {
        return useMongo(

            async () => {
                if (!Subscribe) throw new Error("No Subscribe model");
                return await Subscribe.find({})
                    .sort({ subscribed_at: -1 })
                    .lean();
            },

            () => {
                const subscribers = readSubscribers();
                return Array.isArray(subscribers) ? subscribers : [];
            }

        );
    },

    async deleteSubscriber(id) {
        return useMongo(

            async () => {
                if (!Subscribe) throw new Error("No Subscribe model");
                return await Subscribe.deleteOne({ id });
            },

            () => {
                const subscribers = readSubscribers();

                const updated = (Array.isArray(subscribers)
                    ? subscribers
                    : []
                ).filter(sub => sub.id !== id);

                writeSubscribers(updated);

                return true;
            }

        );
    },

    async updateSubmission(id, data) {
        return useMongo(
            async () => {
                const recipe = await Submission.findOneAndUpdate(
                    { id },
                    {
                        $set: data
                    },
                    {
                        new: true,
                        runValidators: true
                    }
                ).lean();

                return recipe;
            },
            () => {
                const fileData = readJSON(SUBMISSIONS_FILE);
                const submissions = Array.isArray(fileData) ? fileData : [];
                const index = submissions.findIndex((recipe) => recipe.id === id);

                if (index === -1) return null;

                submissions[index] = {
                    ...submissions[index],
                    ...data,
                };

                writeJSON(SUBMISSIONS_FILE, submissions);
                return submissions[index];
            }
        );
    }
};

module.exports = storage;