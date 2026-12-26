const storage = require('./editorialStorage');
const auditService = require('./auditService');
const { assertCan } = require('./permissions');
const { isMongoConnected, isJsonFallbackAllowed } = require('../../database');
const mongoose = require('mongoose');

const err = (message, code, status = 400, extra = {}) => {
  const e = new Error(message);
  e.code = code;
  e.status = status;
  Object.assign(e, extra);
  return e;
};

const toId = (v) => String(v?._id || v || '');
const sameId = (a, b) => toId(a) && toId(a) === toId(b);

async function listAll(repo, filter = {}) {
  // small editorial datasets; page through
  const out = [];
  let page = 1;
  const limit = 100;
  while (true) {
    const res = await repo.list({ filter, page, limit, sort: { created_at: -1 } });
    const items = Array.isArray(res.items) ? res.items : [];
    out.push(...items);
    if (items.length < limit || out.length >= (res.total || out.length)) break;
    page += 1;
    if (page > 50) break;
  }
  return out;
}

async function pullRefFromArticles(field, id) {
  const idStr = toId(id);
  if (!idStr) return 0;
  if (isMongoConnected()) {
    const res = await storage.articles.model.updateMany({ [field]: idStr }, { $pull: { [field]: idStr } });
    // also try ObjectId match
    if (mongoose.Types.ObjectId.isValid(idStr)) {
      await storage.articles.model.updateMany({ [field]: new mongoose.Types.ObjectId(idStr) }, { $pull: { [field]: new mongoose.Types.ObjectId(idStr) } });
    }
    return res?.modifiedCount || 0;
  }
  const items = await listAll(storage.articles, {});
  let count = 0;
  for (const item of items) {
    const arr = Array.isArray(item[field]) ? item[field] : [];
    if (!arr.some((v) => sameId(v, idStr))) continue;
    const next = arr.filter((v) => !sameId(v, idStr));
    await storage.articles.updateById(item._id, { $set: { [field]: next } });
    count += 1;
  }
  return count;
}

async function removeArticleFromCollections(articleId) {
  const idStr = toId(articleId);
  if (!idStr) return 0;
  if (isMongoConnected()) {
    const res = await storage.collections.model.updateMany({ article_ids: idStr }, { $pull: { article_ids: idStr } });
    if (mongoose.Types.ObjectId.isValid(idStr)) {
      await storage.collections.model.updateMany({ article_ids: new mongoose.Types.ObjectId(idStr) }, { $pull: { article_ids: new mongoose.Types.ObjectId(idStr) } });
    }
    return res?.modifiedCount || 0;
  }
  const items = await listAll(storage.collections, {});
  let count = 0;
  for (const item of items) {
    const arr = Array.isArray(item.article_ids) ? item.article_ids : [];
    if (!arr.some((v) => sameId(v, idStr))) continue;
    const next = arr.filter((v) => !sameId(v, idStr));
    await storage.collections.updateById(item._id, { $set: { article_ids: next } });
    count += 1;
  }
  return count;
}

async function nullTopicParent(topicId) {
  const idStr = toId(topicId);
  if (!idStr) return 0;
  if (isMongoConnected()) {
    const filter = mongoose.Types.ObjectId.isValid(idStr)
      ? { parent_topic_id: new mongoose.Types.ObjectId(idStr) }
      : { parent_topic_id: idStr };
    const res = await storage.topics.model.updateMany(filter, { $set: { parent_topic_id: null } });
    return res?.modifiedCount || 0;
  }
  const items = await listAll(storage.topics, {});
  let count = 0;
  for (const item of items) {
    if (!sameId(item.parent_topic_id, idStr)) continue;
    await storage.topics.updateById(item._id, { $set: { parent_topic_id: null } });
    count += 1;
  }
  return count;
}

async function deleteTag(id, actor) {
  assertCan(actor?.role, 'taxonomy:manage');
  const tag = await storage.tags.findById(id);
  if (!tag) throw err('Tag not found.', 'NOT_FOUND', 404);
  const affectedArticles = await pullRefFromArticles('tag_ids', id);
  const deleted = await storage.tags.deleteById(id);
  await auditService.recordAudit({ actor, action: 'tag.deleted', entity_type: 'tag', entity_id: id, metadata: { name: tag.name, slug: tag.slug, affectedArticles } });
  return { deleted: !!deleted, tag, affectedArticles };
}

async function deleteTopic(id, actor) {
  assertCan(actor?.role, 'taxonomy:manage');
  const topic = await storage.topics.findById(id);
  if (!topic) throw err('Topic not found.', 'NOT_FOUND', 404);
  const affectedArticles = await pullRefFromArticles('topic_ids', id);
  const detachedChildren = await nullTopicParent(id);
  const deleted = await storage.topics.deleteById(id);
  await auditService.recordAudit({ actor, action: 'topic.deleted', entity_type: 'topic', entity_id: id, metadata: { name: topic.name, slug: topic.slug, affectedArticles, detachedChildren } });
  return { deleted: !!deleted, topic, affectedArticles, detachedChildren };
}

async function deleteCollection(id, actor) {
  assertCan(actor?.role, 'collection:manage');
  const collection = await storage.collections.findById(id);
  if (!collection) throw err('Collection not found.', 'NOT_FOUND', 404);
  const deleted = await storage.collections.deleteById(id);
  await auditService.recordAudit({ actor, action: 'collection.deleted', entity_type: 'collection', entity_id: id, metadata: { name: collection.name, slug: collection.slug } });
  return { deleted: !!deleted, collection };
}

async function deleteContributor(id, actor, { reassignTo = '' } = {}) {
  assertCan(actor?.role, 'contributor:manage');
  const contributor = await storage.contributors.findById(id);
  if (!contributor) throw err('Contributor not found.', 'NOT_FOUND', 404);
  const idStr = toId(id);

  // find referencing articles
  let refs = [];
  if (isMongoConnected()) {
    const q = mongoose.Types.ObjectId.isValid(idStr) ? { author_ids: new mongoose.Types.ObjectId(idStr) } : { author_ids: idStr };
    refs = await storage.articles.model.find(q).select('_id title status author_ids').lean();
  } else {
    const all = await listAll(storage.articles, {});
    refs = all.filter((a) => Array.isArray(a.author_ids) && a.author_ids.some((v) => sameId(v, idStr)));
  }

  if (refs.length > 0) {
    const target = toId(reassignTo);
    if (!target) {
      throw err('Contributor is referenced by existing articles. Reassign articles before deletion.', 'CONTRIBUTOR_IN_USE', 409, {
        details: { articleCount: refs.length, articles: refs.slice(0, 10).map((a) => ({ id: toId(a._id), title: a.title || '', status: a.status || '' })) }
      });
    }
    if (target === idStr) throw err('Reassignment target must be a different contributor.', 'INVALID_REASSIGNMENT', 400);
    const targetContributor = await storage.contributors.findById(target);
    if (!targetContributor) throw err('Reassignment contributor not found.', 'NOT_FOUND', 404);

    for (const article of refs) {
      const nextAuthorIds = (Array.isArray(article.author_ids) ? article.author_ids : [])
        .filter((v) => !sameId(v, idStr))
        .concat([target]);
      // dedupe
      const seen = new Set();
      const deduped = nextAuthorIds.filter((v) => { const k = toId(v); if (!k || seen.has(k)) return false; seen.add(k); return true; });
      await storage.articles.updateById(article._id, { $set: { author_ids: deduped } });
    }

    const deleted = await storage.contributors.deleteById(id);
    await auditService.recordAudit({ actor, action: 'contributor.deleted', entity_type: 'contributor', entity_id: id, metadata: { name: contributor.name, slug: contributor.slug, reassignedTo: target, reassignedArticles: refs.length } });
    return { deleted: !!deleted, contributor, reassignedTo: target, reassignedArticles: refs.length };
  }

  const deleted = await storage.contributors.deleteById(id);
  await auditService.recordAudit({ actor, action: 'contributor.deleted', entity_type: 'contributor', entity_id: id, metadata: { name: contributor.name, slug: contributor.slug, reassignedArticles: 0 } });
  return { deleted: !!deleted, contributor, reassignedArticles: 0 };
}

async function deleteArticle(id, actor) {
  // prefer archive; but support permanent delete with cleanup when explicitly requested
  assertCan(actor?.role, 'content:archive');
  const article = await storage.articles.findById(id);
  if (!article) throw err('Article not found.', 'NOT_FOUND', 404);
  const idStr = toId(id);

  // cleanup collection refs
  const removedFromCollections = await removeArticleFromCollections(idStr);

  // remove revisions
  if (isMongoConnected()) {
    const q = mongoose.Types.ObjectId.isValid(idStr) ? { article_id: new mongoose.Types.ObjectId(idStr) } : { article_id: idStr };
    await storage.revisions.model.deleteMany(q).catch(() => {});
  } else {
    const revs = await listAll(storage.revisions, {});
    for (const rev of revs) {
      if (sameId(rev.article_id, idStr)) await storage.revisions.deleteById(rev._id).catch(() => {});
    }
  }

  const deleted = await storage.articles.deleteById(idStr);
  await auditService.recordAudit({ actor, action: 'article.deleted', entity_type: 'article', entity_id: idStr, metadata: { title: article.title || '', slug: article.slug || '', status: article.status || '', removedFromCollections } });
  return { deleted: !!deleted, article, removedFromCollections };
}

module.exports = {
  deleteTag,
  deleteTopic,
  deleteCollection,
  deleteContributor,
  deleteArticle,
};
