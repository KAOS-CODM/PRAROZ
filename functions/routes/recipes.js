const express = require('express');
const multer = require('multer');
const path = require('path');
const { readJSON } = require('../services/jsonFallback');
const storageService = require('../services/storage');
const editorialStorage = require('../services/editorial/editorialStorage');
const { cloudinaryConfigured, uploadImageBuffer } = require('../services/cloudinaryTransport');

const router = express.Router();

const DATA_FOLDER = path.join(__dirname, '..', 'data');
const FILES = {
  contents: path.join(DATA_FOLDER, 'contents.json'),
  category: path.join(DATA_FOLDER, 'category.json'),
  popup: path.join(DATA_FOLDER, 'popup.json'),
  recipes: path.join(DATA_FOLDER, 'recipes.json'),
};

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(file.mimetype)) {
      return callback(new Error("Unsupported image type. Use PNG, JPG, JPEG, or WEBP."));
    }
    return callback(null, true);
  },
});

function submissionUpload(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, message: 'Image must be under 5MB.' });
    }
    return res.status(400).json({ success: false, message: err.message || 'Invalid image upload.' });
  });
}

/*router.get('/recipes', async (req, res) => {
  const category = req.query.category;
  const filter = {};

  if (category) {
    const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.category = new RegExp(`^${escapeRegex(category)}$`, 'i');
  }

  try {
    //const recipes = await Recipe.find(filter).lean();
    const recipes = await storageService.getRecipes(filter);
    return res.json(recipes);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message, stack: err.stack });
  }
});*/

const PUBLIC_RECIPE_STATUS_FILTER = {
    $or: [
        { status: "published" },
        { status: { $exists: false } },
        { status: null },
        { status: "" }
    ]
};

function isPublicRecipe(recipe) {
    const status = String(recipe?.status || "").toLowerCase();
    return !status || status === "published";
}

router.get("/recipes", async (req, res) => {
    const category = req.query.category;

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const sort = String(req.query.sort || "newest").trim().toLowerCase();
    const maxTime = req.query.max_time != null && req.query.max_time !== '' ? Number(req.query.max_time) : null;
    const minServings = req.query.min_servings != null && req.query.min_servings !== '' ? Number(req.query.min_servings) : null;
    const maxServings = req.query.max_servings != null && req.query.max_servings !== '' ? Number(req.query.max_servings) : null;

    const filter = { ...PUBLIC_RECIPE_STATUS_FILTER };

    if (category) {
        const escapeRegex = value =>
            value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        filter.category = new RegExp(
            `^${escapeRegex(category)}$`,
            "i"
        );
    }

    try {
        const result = await storageService.getRecipes({
            filter,
            page,
            limit,
            sort,
            maxTime,
            minServings,
            maxServings,
        });

        res.json(result);

    } catch (err) {
        console.error(err);
        res.status(500).json({
            error: err.message
        });
    }
});

router.get("/recipes/categories", async (req, res) => {

    try {

        const categories =
            await storageService.getRecipeCategories({ publicOnly: true });

        res.json(categories);

    }

    catch (err) {

        console.error(err);

        res.status(500).json({
            error: err.message
        });

    }

});

router.get('/recipes/by-slug/:slug', async (req, res) => {
  try {
    const recipeData = await storageService.getRecipeBySlug(req.params.slug);
    if (!recipeData || !isPublicRecipe(recipeData)) return res.status(404).json({ error: 'Recipe not found' });
    return res.json(recipeData);
  } catch (err) {
    console.error('RECIPE BY SLUG ERROR:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/recipes/:category/:recipe', async (req, res) => {
  const { category, recipe } = req.params;

  // Decode recipe slug segment to properly handle special characters
  // coming from client-side routes (e.g. jalape%C3%B1o -> jalapeño).
  const decodedRecipeSlug = typeof recipe === 'string' ? decodeURIComponent(recipe) : recipe;


  try {
    let recipeData = await storageService.getRecipe(category, recipe);
    if (!recipeData) {
      recipeData = await storageService.getRecipeBySlug(decodedRecipeSlug);
    }
    
    if (!recipeData || !isPublicRecipe(recipeData)) {
      return res.status(404).json({
        error: 'Recipe not found',
      });
    }
    return res.json(recipeData);
  } catch (err) {
    console.error('🔥 Server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }


});

router.get('/search', async (req, res) => {
  try {
    const q = String(req.query.q ?? req.query.query ?? '').trim();
    const category = String(req.query.category || '').trim();
    const ingredients = req.query.ingredients ?? req.query.ingredient ?? '';
    const ingredientMode = String(req.query.ingredient_mode || req.query.ingredientMode || 'any').toLowerCase() === 'all' ? 'all' : 'any';
    const modeRaw = String(req.query.mode || req.query.intent || '').trim().toLowerCase();
    const allowedModes = new Set(['name','recipe','recipe_name','ingredients','ingredient','general','discovery','all','']);
    const mode = ['name','recipe','recipe_name'].includes(modeRaw) ? 'name'
      : ['ingredients','ingredient'].includes(modeRaw) ? 'ingredients'
      : ['general','discovery','all'].includes(modeRaw) ? 'general'
      : '';
    if (!allowedModes.has(modeRaw)) {
      return res.status(400).json({ error: 'Invalid search mode.' });
    }
    const sortRaw = String(req.query.sort || '').trim().toLowerCase();
    const allowedSorts = new Set(['', 'relevance', 'newest', 'az', 'alpha', 'name', 'shortest_time', 'time', 'cook_time']);
    if (!allowedSorts.has(sortRaw)) {
      return res.status(400).json({ error: 'Invalid sort.' });
    }
    const sort = sortRaw || '';
    const maxTime = req.query.max_time != null && req.query.max_time !== '' ? Number(req.query.max_time) : null;
    const minServings = req.query.min_servings != null && req.query.min_servings !== '' ? Number(req.query.min_servings) : null;
    const maxServings = req.query.max_servings != null && req.query.max_servings !== '' ? Number(req.query.max_servings) : null;
    if ((maxTime != null && (!Number.isFinite(maxTime) || maxTime < 0)) || (minServings != null && (!Number.isFinite(minServings) || minServings < 0)) || (maxServings != null && (!Number.isFinite(maxServings) || maxServings < 0))) {
      return res.status(400).json({ error: 'Invalid numeric filter.' });
    }
    const hasPaging = req.query.page != null || req.query.limit != null || req.query.paginated === 'true' || req.query.paginated === '1' || !!mode;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));

    // Bound query lengths
    if (q.length > 120 || String(ingredients || '').length > 300 || category.length > 80) {
      return res.status(400).json({ error: 'Search query is too long.' });
    }

    const result = await storageService.searchRecipes({
      query: q,
      category,
      ingredients,
      ingredientMode,
      mode: mode || 'general',
      sort,
      maxTime,
      minServings,
      maxServings,
      page,
      limit,
      paginated: hasPaging,
      publicOnly: true,
    });

    // Backward-compatible: legacy callers expect an array
    if (!hasPaging) {
      const list = Array.isArray(result) ? result : (result && Array.isArray(result.recipes) ? result.recipes : []);
      return res.json(list.filter(isPublicRecipe));
    }

    const recipes = Array.isArray(result?.recipes) ? result.recipes.filter(isPublicRecipe) : [];
    return res.json({
      ...result,
      recipes,
      pagination: result?.pagination || {
        totalRecipes: recipes.length,
        totalPages: 1,
        currentPage: 1,
        limit,
        hasNextPage: false,
        hasPrevPage: false,
      },
    });
  } catch (err) {
    console.error('Search API error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/data/:file', (req, res) => {
  const { file } = req.params;
  if (!FILES[file]) return res.status(400).json({ message: 'Invalid file request' });

  const isLocal = req.get('host') === 'localhost:3000';
  if (!isLocal) {
    const apiKey = req.headers['x-api-key'];
    if (apiKey !== process.env.API_KEY) {
      return res.status(403).json({ message: 'Unauthorized access' });
    }
  }

  try {
    return res.json(readJSON(FILES[file]));
  } catch (err) {
    // Missing/corrupt data file must not 500: frontend consumers (explore,
    // category pages) are built to render defaults from an empty object,
    // and one failed file should not take down the whole page load.
    // Log loudly so an undeployed data file is visible in server logs.
    console.error(`GET /api/data/${file} failed to read ${FILES[file]}:`, err);
    return res.json({});
  }
});

router.post('/submit-recipe', submissionUpload, async (req, res) => {
    try {

        let {
            category,
            name,
            description,
            instructions,
            ingredients,
            prepTime,
            cookTime,
            servings,
            chefTips,
            calories,
            protein,
            carbs,
            fat,
            imageUrl,
        } = req.body;

        const parsedIngredients = Array.isArray(ingredients)
            ? ingredients.map((item) => String(item).trim()).filter(Boolean)
            : (ingredients || "")
                  .split("\n")
                  .map(i => i.trim())
                  .filter(Boolean);

        const instructionsArray = Array.isArray(instructions)
            ? instructions.map(i => String(i).trim()).filter(Boolean)
            : (instructions || "")
                  .split("\n")
                  .map(i => i.trim())
                  .filter(Boolean);

        const cleanName = String(name || "").trim();
        const cleanCategory = String(category || "").trim();
        const cleanDescription = String(description || "").trim();

        if (!cleanName || !cleanCategory || !cleanDescription || !parsedIngredients.length || !instructionsArray.length) {
            return res.status(400).json({
                success: false,
                stage: "validation",
                message: "Please complete the required recipe fields before submitting."
            });
        }

        if (cleanDescription.length > 500) {
            return res.status(400).json({ success: false, stage: "validation", message: "Description must be 500 characters or fewer." });
        }

        if (String(chefTips || "").length > 400) {
            return res.status(400).json({ success: false, stage: "validation", message: "Chef tips must be 400 characters or fewer." });
        }

        let finalImageUrl = typeof imageUrl === "string" ? imageUrl.trim() : "";

        if (req.file) {
            if (!cloudinaryConfigured()) {
                return res.status(503).json({
                    success: false,
                    stage: "upload",
                    message: "Image upload is not available right now. Please try again later."
                });
            }

            let uploadResult = null;
            try {
                uploadResult = await uploadImageBuffer(req.file.buffer, {
                    folder: "foodways/submissions",
                });
                finalImageUrl = uploadResult.secure_url || uploadResult.url || finalImageUrl;
            } catch (uploadError) {
                console.error("Public submission image upload failed:", uploadError);
                const timeoutLike = ["ETIMEDOUT", "ENETUNREACH", "ECONNRESET", "EAI_AGAIN"].includes(uploadError?.code)
                    || /timeout/i.test(String(uploadError?.message || ""));
                return res.status(502).json({
                    success: false,
                    stage: "upload",
                    message: timeoutLike
                        ? "The image upload timed out. Please check your connection and try again."
                        : "The image could not be uploaded. Please try again."
                });
            }

            // Central media registration (pending approval). Image URL remains usable regardless.
            try {
                const publicId = String(uploadResult?.public_id || "").trim();
                if (publicId) {
                    const existing = await editorialStorage.media.findOne({ cloudinary_public_id: publicId });
                    if (!existing) {
                        await editorialStorage.media.create({
                            cloudinary_public_id: publicId,
                            secure_url: uploadResult.secure_url || finalImageUrl,
                            url: uploadResult.url || "",
                            resource_type: uploadResult.resource_type || "image",
                            format: uploadResult.format || "",
                            width: uploadResult.width || 0,
                            height: uploadResult.height || 0,
                            bytes: uploadResult.bytes || 0,
                            folder: uploadResult.folder || "foodways/submissions",
                            original_filename: req.file.originalname || "",
                            source: "public_recipe_submission",
                            approval_status: "pending",
                            alt: cleanName || "",
                        });
                    }
                }
            } catch (mediaRegError) {
                console.error("Public submission media registration failed:", mediaRegError);
                return res.status(500).json({
                    success: false,
                    stage: "media_registration",
                    message: "The image uploaded, but it could not be registered in the media library. Please try again."
                });
            }
        }

        if (!finalImageUrl) {
            return res.status(400).json({
                success: false,
                stage: "validation",
                message: "A recipe image is required."
            });
        }

        await storageService.createSubmission({

            name: cleanName,
            category: cleanCategory,

            image: finalImageUrl,

            description: cleanDescription,

            ingredients: parsedIngredients,

            instructions: instructionsArray,


            prep_time: prepTime || "",

            cook_time: cookTime || "",

            servings: servings || "",

            calories: calories || "",

            protein: protein || "",

            carbs: carbs || "",

            fat: fat || "",

            chef_tips: chefTips || "",

            created_at: new Date()

        });


        return res.json({
            success: true,
            message: "Recipe submitted for review. It will appear on FOODWAYS only after approval."
        });

    } catch (error) {

        console.error("Public recipe submission failed:", error);

        return res.status(500).json({
            success: false,
            stage: "submission",
            message: "The recipe could not be saved right now. Please try again."
        });

    }
});

// Public recipe updates are disabled. Recipe/submission edits require authenticated admin access.
router.put("/update-recipe", async (_req, res) => {
    return res.status(403).json({
        success: false,
        error: {
            code: "FORBIDDEN",
            message: "Public recipe updates are not allowed. Use authenticated admin recipe management."
        }
    });
});
/*router.put("/update-recipe", async (req, res) => {
    try {

        const {
            id,
            name,
            category,
            description,
            image,
            prepTime,
            cookTime,
            servings,
            ingredients,
            instructions,
            chefTips,
            calories,
            protein,
            carbs,
            fat
        } = req.body;

        if (!id) {
            return res.status(400).json({
                message: "Recipe ID is required."
            });
        }

        const updatedRecipe = {
            name,
            category,
            description,
            image,

            ingredients,

            instructions,
            instructions_array: instructions,

            prep_time: prepTime,
            cook_time: cookTime,
            servings,

            chef_tips: chefTips,
            calories,
            protein,
            carbs,
            fat
        };

        const recipe = await storageService.updateSubmission(
            id,
            updatedRecipe
        );

        if (!recipe) {
            return res.status(404).json({
                message: "Recipe not found."
            });
        }

        res.json({
            success: true,
            message: "Recipe updated successfully.",
            recipe
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            message: "Failed to update recipe."
        });

    }
});*/

module.exports = router;

