const express = require("express");
const path = require("path");
const { requireAdmin, requirePermission, adminValidateRoute } = require("../services/auth");
const { can } = require("../services/editorial/permissions");
const auditService = require("../services/editorial/auditService");
const storage = require("../services/storage");

const router = express.Router();
const requireContentReview = requirePermission("content:review");

router.post("/validate-admin", express.json(), adminValidateRoute);

router.get("/approved-recipes", requireContentReview, async (_req, res) => {
    try {
        const results = await storage.getRecipes({
            filter: {},
            page: 1,
            limit: 100
        });
        res.json(results.recipes);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Internal Server Error" });
    }
});

router.get("/unapproved-recipes", requireContentReview, async (_req, res) => {
    try {
        const submissions = await storage.getSubmissions();
        res.json(submissions);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Internal Server Error" });
    }
});

router.get("/admin.html", (_req, res) => {
    return res.redirect(302, "/admin");
});

router.post("/approve-recipe", requireContentReview, express.json(), async (req, res) => {
    try {
        const { id } = req.body || {};
        const requestedStatus = String(req.body?.status || "published").trim().toLowerCase();
        const targetStatus = requestedStatus === "draft" ? "draft" : "published";

        if (!id) {
            return res.status(400).json({ message: "Recipe id is required." });
        }

        const recipe = await storage.getSubmission(id);

        if (!recipe) {
            return res.status(404).json({
                message: "Recipe not found!",
            });
        }

        const recipeToCreate = {
            ...recipe,
            status: targetStatus,
        };

        await storage.createRecipe(recipeToCreate);
        await storage.deleteSubmission(id);

        await auditService.recordAudit({
            actor: req.admin,
            action: targetStatus === "published" ? "recipe_submission.approved_published" : "recipe_submission.approved_draft",
            entity_type: "recipe_submission",
            entity_id: id,
            metadata: { target_status: targetStatus, name: recipe?.name || "" },
        }).catch(() => {});

        res.json({
            message: targetStatus === "published"
                ? "Recipe approved and published successfully!"
                : "Recipe approved as draft successfully!",
            status: targetStatus,
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({
            message: "Internal Server Error",
        });
    }
});

router.post("/disapprove-recipe", requireContentReview, express.json(), async (req, res) => {
    try {
        const { id } = req.body;

        const recipesResult = await storage.getRecipes({
            filter: {},
            page: 1,
            limit: 100
        });
        const recipe = recipesResult.recipes?.find(r => r.id === id);

        if (!recipe) {
            return res.status(404).json({
                message: "Recipe not found!",
            });
        }

        await storage.createSubmission(recipe);
        await storage.deleteRecipe(id);

        res.json({
            message: "Recipe disapproved successfully!",
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({
            message: "Internal Server Error",
        });
    }
});

router.post("/delete-recipe", requireAdmin, express.json(), async (req, res) => {
    try {
        if (!can(req.admin?.role, "content:delete")) {
            return res.status(403).json({ message: "Forbidden" });
        }

        const id = typeof req.body?.id === "string" ? req.body.id.trim() : "";
        const type = req.body?.type;

        if (!id) {
            return res.status(400).json({ message: "Recipe id is required." });
        }

        if (!["approved", "submission"].includes(type)) {
            return res.status(400).json({ message: "Invalid deletion type." });
        }

        if (type === "approved") {
            const recipesResult = await storage.getRecipes({ filter: {}, page: 1, limit: 1000 });
            const existing = (recipesResult.recipes || []).find((r) => String(r.id) === String(id));
            if (!existing) {
                return res.status(404).json({ message: "Approved recipe not found." });
            }

            const result = await storage.deleteRecipe(id);
            if (result && typeof result.deletedCount === "number" && result.deletedCount < 1) {
                return res.status(404).json({ message: "Approved recipe not found." });
            }
        } else {
            const existing = await storage.getSubmission(id);
            if (!existing) {
                return res.status(404).json({ message: "Pending submission not found." });
            }

            const result = await storage.deleteSubmission(id);
            if (result && typeof result.deletedCount === "number" && result.deletedCount < 1) {
                return res.status(404).json({ message: "Pending submission not found." });
            }
        }

        try {
            await auditService.recordAudit({
                actor: req.admin,
                action: "recipe.deleted",
                entity_type: "recipe",
                entity_id: id,
                metadata: { type },
            });
        } catch (auditError) {
            console.error("Recipe delete audit failed:", auditError.message);
        }

        return res.json({ message: "Recipe deleted successfully." });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Error deleting recipe." });
    }
});

router.get("/contacts", requireContentReview, async (_req, res) => {

    try {

        const contacts = await storage.getContacts();

        res.json(contacts);

    } catch (err) {

        console.error(err);

        res.status(500).json({
            message: "Internal Server Error"
        });

    }

});

router.delete("/contacts/:id", requireContentReview, async (req, res) => {

    try {

        await storage.deleteContact(req.params.id);

        res.json({
            message: "Contact deleted successfully."
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            message: "Internal Server Error"
        });

    }

});

router.patch(
    "/contacts/:id/read",
    requireContentReview,
    async (req, res) => {

        try {

            await storage.markContactRead(
                req.params.id
            );

            res.json({
                message: "Marked as read."
            });

        }

        catch (err) {

            console.error(err);

            res.status(500).json({
                message: "Internal Server Error"
            });

        }

    }
);

module.exports = router;

/*const express = require('express');
const { requireAdmin, adminValidateRoute } = require('../services/auth');
const { Recipe, Submission } = require('../models');

const router = express.Router();

router.post('/validate-admin', express.json(), adminValidateRoute);

router.get('/approved-recipes', requireAdmin, async (_req, res) => {
  try {
    const recipes = await Recipe.find().lean();
    res.json(recipes);
  } catch (error) {
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

router.get('/unapproved-recipes', requireAdmin, async (_req, res) => {
  try {
    const submissions = await Submission.find().lean();
    res.json(submissions);
  } catch (error) {
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

router.get('/admin.html', (_req, res) => {
  res.sendFile(require('path').join(__dirname, '../../public/admin.html'));
});

router.post('/approve-recipe', requireAdmin, async (req, res) => {
  try {
    const { id } = req.body;
    const recipe = await Submission.findOne({ id }).lean();

    if (!recipe) return res.status(404).json({ message: 'Recipe not found!' });

    await Recipe.create(recipe);
    await Submission.deleteOne({ id });

    res.json({ message: 'Recipe approved successfully!' });
  } catch (error) {
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

router.post('/disapprove-recipe', requireAdmin, async (req, res) => {
  try {
    const { id } = req.body;
    const recipe = await Recipe.findOne({ id }).lean();

    if (!recipe) return res.status(404).json({ message: 'Recipe not found!' });

    await Submission.create(recipe);
    await Recipe.deleteOne({ id });

    res.json({ message: 'Recipe disapproved successfully!' });
  } catch (error) {
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

router.post('/delete-recipe', requireAdmin, async (req, res) => {
  const { id, type } = req.body;

  try {
    const model = type === 'approved' ? Recipe : Submission;
    const result = await model.deleteOne({ id });

    if (!result.deletedCount) {
      return res.status(404).json({ message: 'Recipe not found' });
    }

    res.json({ message: 'Recipe deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Error deleting recipe', error: err.message });
  }
});

module.exports = router;

*/