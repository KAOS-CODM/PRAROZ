const test = require('node:test');
const assert = require('node:assert/strict');

const storage = require('../services/editorial/editorialStorage');
const deletion = require('../services/editorial/deletionService');

function makeRepo(items) {
  return {
    items,
    async findById(id) { return this.items.find((i) => String(i._id) === String(id)) || null; },
    async deleteById(id) { const idx = this.items.findIndex((i) => String(i._id) === String(id)); if (idx < 0) return null; return this.items.splice(idx,1)[0]; },
    async updateById(id, update) { const item = this.items.find((i) => String(i._id) === String(id)); if (!item) return null; Object.assign(item, (update.$set||update)); return item; },
    async list() { return { items: this.items.slice(), total: this.items.length }; },
    model: { updateMany: async () => ({ modifiedCount: 0 }), find: () => ({ select: () => ({ lean: async () => [] }) }), deleteMany: async () => ({}) }
  };
}

test('deleteTag removes tag and pulls tag refs from articles (fallback path)', async () => {
  const orig = { tags: storage.tags, articles: storage.articles, audit: require('../services/editorial/auditService').recordAudit };
  const auditCalls = [];
  require('../services/editorial/auditService').recordAudit = async (x) => auditCalls.push(x);
  storage.tags = makeRepo([{ _id: 't1', name: 'Rice', slug: 'rice' }]);
  storage.articles = makeRepo([
    { _id: 'a1', title: 'A', tag_ids: ['t1','t2'], topic_ids: [] },
    { _id: 'a2', title: 'B', tag_ids: ['t2'], topic_ids: [] },
  ]);
  try {
    const res = await deletion.deleteTag('t1', { role: 'administrator', _id: 'u1' });
    assert.equal(res.deleted, true);
    assert.equal(storage.tags.items.length, 0);
    assert.deepEqual(storage.articles.items.find(a=>a._id==='a1').tag_ids, ['t2']);
    assert.deepEqual(storage.articles.items.find(a=>a._id==='a2').tag_ids, ['t2']);
    assert.equal(auditCalls[0].action, 'tag.deleted');
  } finally {
    storage.tags = orig.tags; storage.articles = orig.articles; require('../services/editorial/auditService').recordAudit = orig.audit;
  }
});

test('deleteTopic removes topic refs and detaches child topics', async () => {
  const orig = { topics: storage.topics, articles: storage.articles, audit: require('../services/editorial/auditService').recordAudit };
  require('../services/editorial/auditService').recordAudit = async () => {};
  storage.topics = makeRepo([
    { _id: 'top1', name: 'Parent', slug: 'parent', parent_topic_id: null },
    { _id: 'top2', name: 'Child', slug: 'child', parent_topic_id: 'top1' },
  ]);
  storage.articles = makeRepo([{ _id: 'a1', title: 'A', topic_ids: ['top1'], tag_ids: [] }]);
  try {
    const res = await deletion.deleteTopic('top1', { role: 'administrator', _id: 'u1' });
    assert.equal(res.deleted, true);
    assert.equal(storage.topics.items.find(t=>t._id==='top2').parent_topic_id, null);
    assert.deepEqual(storage.articles.items[0].topic_ids, []);
  } finally {
    storage.topics = orig.topics; storage.articles = orig.articles; require('../services/editorial/auditService').recordAudit = orig.audit;
  }
});

test('deleteContributor blocks when referenced without reassignment', async () => {
  const orig = { contributors: storage.contributors, articles: storage.articles, audit: require('../services/editorial/auditService').recordAudit };
  require('../services/editorial/auditService').recordAudit = async () => {};
  storage.contributors = makeRepo([{ _id: 'c1', name: 'A', slug: 'a' }]);
  storage.articles = makeRepo([{ _id: 'a1', title: 'Art', status: 'published', author_ids: ['c1'] }]);
  try {
    await assert.rejects(() => deletion.deleteContributor('c1', { role: 'administrator', _id: 'u1' }, {}), (e) => e.code === 'CONTRIBUTOR_IN_USE' && e.status === 409);
    assert.equal(storage.contributors.items.length, 1); // not deleted
  } finally {
    storage.contributors = orig.contributors; storage.articles = orig.articles; require('../services/editorial/auditService').recordAudit = orig.audit;
  }
});

test('deleteContributor reassigns then deletes', async () => {
  const orig = { contributors: storage.contributors, articles: storage.articles, audit: require('../services/editorial/auditService').recordAudit };
  require('../services/editorial/auditService').recordAudit = async () => {};
  storage.contributors = makeRepo([{ _id: 'c1', name: 'Old', slug: 'old' }, { _id: 'c2', name: 'New', slug: 'new' }]);
  storage.articles = makeRepo([{ _id: 'a1', title: 'Art', status: 'published', author_ids: ['c1'] }]);
  try {
    const res = await deletion.deleteContributor('c1', { role: 'administrator', _id: 'u1' }, { reassignTo: 'c2' });
    assert.equal(res.deleted, true);
    assert.deepEqual(storage.articles.items[0].author_ids, ['c2']);
    assert.equal(storage.contributors.items.find(c=>c._id==='c1'), undefined);
  } finally {
    storage.contributors = orig.contributors; storage.articles = orig.articles; require('../services/editorial/auditService').recordAudit = orig.audit;
  }
});

test('deleteArticle removes article and cleans collection refs', async () => {
  const orig = { articles: storage.articles, collections: storage.collections, revisions: storage.revisions, audit: require('../services/editorial/auditService').recordAudit };
  require('../services/editorial/auditService').recordAudit = async () => {};
  storage.articles = makeRepo([{ _id: 'a1', title: 'Art', slug: 'art', status: 'draft' }]);
  storage.collections = makeRepo([{ _id: 'col1', name: 'C', article_ids: ['a1','a2'] }]);
  storage.revisions = makeRepo([{ _id: 'r1', article_id: 'a1' }]);
  try {
    const res = await deletion.deleteArticle('a1', { role: 'administrator', _id: 'u1' });
    assert.equal(res.deleted, true);
    assert.deepEqual(storage.collections.items[0].article_ids, ['a2']);
    assert.equal(storage.articles.items.length, 0);
  } finally {
    storage.articles = orig.articles; storage.collections = orig.collections; storage.revisions = orig.revisions; require('../services/editorial/auditService').recordAudit = orig.audit;
  }
});
