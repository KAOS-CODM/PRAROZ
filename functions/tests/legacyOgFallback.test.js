const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const http = require('http');

function loadRouter() {
  const saved = new Map();
  const mock = (modPath, exports) => { saved.set(modPath, require.cache[modPath]); require.cache[modPath] = { id: modPath, filename: modPath, loaded: true, exports }; };
  for (const k of Object.keys(require.cache)) {
    if (k.includes(path.join('functions', 'routes', 'pages.js'))) { saved.set(k, require.cache[k]); delete require.cache[k]; }
  }
  mock(require.resolve('../services/storage'), { getRecipes: async()=>({recipes:[],pagination:{hasNext:false}}), getRecipeBySlug: async()=>null, getRecipe: async()=>null });
  mock(require.resolve('../services/editorial/contentQueries'), { listArticles: async()=>({items:[],total:0}), listTopics: async()=>({items:[],total:0}), listCollections: async()=>({items:[],total:0}), listContributors: async()=>({items:[],total:0}), getArticleBySlug: async()=>null, getTopicBySlug: async()=>null, getContributorBySlug: async()=>null, getCollectionBySlug: async()=>null });
  mock(require.resolve('../services/editorial/staticPageService'), { getPageBySlug: async()=>null, listPublishedPages: async()=>({items:[],total:0}), isReservedSlug: ()=>false });
  const settings = { general:{site_name:'FOODWAYS'}, seo:{default_title:'FOODWAYS', title_template:'%s | FOODWAYS', default_description:'Desc', default_og_image:'/images/thumbnail/og.webp'}, newsletter:{enabled:true}, homepage:{}, navigation:{}, footer:{}, social:{links:[]} };
  mock(require.resolve('../services/siteSettingsService'), { getPublicSettings: async()=>settings, serializePublicSettings:(v)=>v, getDefaultSettings:()=>settings });
  const router = require('../routes/pages');
  for (const [k,v] of saved.entries()) { if (v===undefined) delete require.cache[k]; else require.cache[k]=v; }
  for (const k of Object.keys(require.cache)) { if (k.includes(path.join('functions','routes','pages.js'))) delete require.cache[k]; }
  return router;
}

test('legacy /images/thumbnail/og.webp default is guarded to canonical og image', async () => {
  const router = loadRouter();
  const express = require('../node_modules/express');
  const app = express(); app.use(router);
  const server = http.createServer(app);
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const {port}=server.address();
  const res = await fetch(`http://127.0.0.1:${port}/`);
  const html = await res.text();
  server.close();
  assert.match(html, /property="og:image" content="http:\/\/127\.0\.0\.1:\d+\/images\/foodways-og-image\.jpg"/);
  assert.doesNotMatch(html, /thumbnail\/og\.webp/);
});
