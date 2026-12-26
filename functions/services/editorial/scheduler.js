const storage = require("./editorialStorage");
const revisionService = require("./revisionService");
const auditService = require("./auditService");

const SYSTEM_ACTOR = {
    id: "system",
    name: "Publication Scheduler",
    role: "system",
};

let schedulerTimer = null;
let schedulerRunning = false;

async function publishDueArticles({ now = new Date(), limit = 100 } = {}) {
    const due = await storage.articles.list({
        filter: {
            status: "scheduled",
            scheduled_at: { $lte: now },
        },
        page: 1,
        limit,
        sort: { scheduled_at: 1 },
    });

    const published = [];
    const failed = [];

    for (const article of due.items) {
        try {
            const updated = await storage.articles.updateOne(
                {
                    _id: article._id,
                    status: "scheduled",
                    scheduled_at: { $lte: now },
                },
                {
                    $set: {
                        status: "published",
                        published_at: article.scheduled_at || now.toISOString(),
                        scheduled_at: null,
                        scheduled_publish_error: "",
                        reviewed_by: SYSTEM_ACTOR.id,
                        reviewed_at: now.toISOString(),
                        updated_by: SYSTEM_ACTOR.id,
                    },
                    $inc: { revision: 1 },
                }
            );

            if (!updated) continue;

            const fresh = await storage.articles.findById(article._id, {
                select: "+editorial_notes +review_notes",
            });

            try {
                await revisionService.createRevision(
                    fresh,
                    SYSTEM_ACTOR,
                    "Automatically published at scheduled time"
                );
            } catch (error) {
                console.error("Scheduled revision write failed:", error.message);
            }

            await auditService.recordAudit({
                actor: SYSTEM_ACTOR,
                action: "article.auto_published",
                entity_type: "article",
                entity_id: article._id,
                metadata: {
                    scheduled_at: article.scheduled_at,
                    revision: fresh?.revision,
                },
            });

            published.push({
                id: String(article._id),
                title: article.title,
                scheduled_at: article.scheduled_at,
            });
        } catch (error) {
            failed.push({
                id: String(article._id),
                title: article.title,
                error: error.message,
            });

            try {
                await storage.articles.updateById(article._id, {
                    $set: {
                        scheduled_publish_error: String(error.message || "Scheduled publication failed.").slice(0, 1000),
                    },
                });
            } catch (writeError) {
                console.error("Could not record scheduled publication error:", writeError.message);
            }
        }
    }

    return { published, failed, checked: due.items.length };
}

function startScheduler({ intervalMs = 60000 } = {}) {
    if (schedulerTimer) {
        return {
            timer: schedulerTimer,
            stop: stopScheduler,
            isRunning: () => Boolean(schedulerTimer),
        };
    }

    const run = () => {
        if (schedulerRunning) return;
        schedulerRunning = true;
        module.exports.publishDueArticles()
            .catch((error) => {
                console.error("Scheduled publication run failed:", error.message);
            })
            .finally(() => {
                schedulerRunning = false;
            });
    };

    run();
    schedulerTimer = setInterval(run, intervalMs);
    if (typeof schedulerTimer.unref === "function") schedulerTimer.unref();

    return {
        timer: schedulerTimer,
        stop: stopScheduler,
        isRunning: () => Boolean(schedulerTimer),
    };
}

function stopScheduler() {
    if (schedulerTimer) {
        clearInterval(schedulerTimer);
        schedulerTimer = null;
    }
    schedulerRunning = false;
}

module.exports = {
    publishDueArticles,
    startScheduler,
    stopScheduler,
};
