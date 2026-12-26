(function () {
  function getApiBase() {
    const base = window.API_BASE_URL;
    if (typeof base !== 'string' || !base.trim()) {
      throw new Error('API configuration is missing.');
    }
    return base.replace(/\/+$/, '');
  }

  async function request(path, params) {
    const url = new URL(getApiBase() + path);
    if (params && typeof params === 'object') {
      Object.entries(params).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') return;
        url.searchParams.set(key, String(value));
      });
    }

    let response;
    try {
      response = await fetch(url.toString(), { headers: { 'Accept': 'application/json' } });
    } catch (_err) {
      throw new Error('Unable to connect to the server. Please check your connection and try again.');
    }

    let payload = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        payload = await response.json();
      } catch (_err) {
        throw new Error('The server returned an invalid response.');
      }
    }

    if (!response.ok) {
      const message = payload?.error?.message || payload?.message || `Request failed (${response.status}).`;
      const err = new Error(message);
      err.status = response.status;
      err.code = payload?.error?.code;
      throw err;
    }

    if (!payload || typeof payload !== 'object') {
      throw new Error('The server returned an invalid response.');
    }
    return payload;
  }

  async function listArticles(options = {}) {
    const params = {
      page: options.page,
      limit: options.limit,
      topic: options.topic,
      tag: options.tag,
      collection: options.collection,
      format: options.format,
      featured: options.featured,
    };
    const payload = await request('/articles', params);
    const data = Array.isArray(payload.data) ? payload.data : [];
    const p = payload.pagination && typeof payload.pagination === 'object' ? payload.pagination : {};
    return {
      data,
      pagination: {
        page: Number(p.page) || 1,
        limit: Number(p.limit) || (options.limit || 10),
        total: Number(p.total) || 0,
        total_pages: Number(p.total_pages) || 1,
        has_prev: Boolean(p.has_prev),
        has_next: Boolean(p.has_next),
      },
    };
  }

  async function getArticleBySlug(slug) {
    const safe = String(slug || '').trim();
    if (!safe) throw new Error('Article slug is missing.');
    const payload = await request(`/articles/${encodeURIComponent(safe)}`);
    if (!payload.data || typeof payload.data !== 'object') {
      throw new Error('The server returned an invalid article response.');
    }
    return payload.data;
  }

  async function getTopicBySlug(slug) {
    const safe = String(slug || '').trim();
    if (!safe) throw new Error('Topic slug is missing.');
    const payload = await request(`/topics/${encodeURIComponent(safe)}`);
    if (!payload.data || typeof payload.data !== 'object') {
      throw new Error('The server returned an invalid topic response.');
    }
    return payload.data;
  }

  async function getContributorBySlug(slug) {
    const safe = String(slug || '').trim();
    if (!safe) throw new Error('Contributor slug is missing.');
    const payload = await request(`/contributors/${encodeURIComponent(safe)}`);
    if (!payload.data || typeof payload.data !== 'object') {
      throw new Error('The server returned an invalid contributor response.');
    }
    return payload.data;
  }

  async function getCollectionBySlug(slug) {
    const safe = String(slug || '').trim();
    if (!safe) throw new Error('Collection slug is missing.');
    const payload = await request(`/collections/${encodeURIComponent(safe)}`);
    if (!payload.data || typeof payload.data !== 'object') {
      throw new Error('The server returned an invalid collection response.');
    }
    return payload.data;
  }

  function normalizeListPayload(payload, options = {}) {
    const data = Array.isArray(payload.data) ? payload.data : [];
    const p = payload.pagination && typeof payload.pagination === 'object' ? payload.pagination : {};
    return {
      data,
      pagination: {
        page: Number(p.page) || 1,
        limit: Number(p.limit) || (options.limit || 20),
        total: Number(p.total) || 0,
        total_pages: Number(p.total_pages) || 1,
        has_prev: Boolean(p.has_prev),
        has_next: Boolean(p.has_next),
      },
    };
  }

  async function listTopics(options = {}) {
    const payload = await request('/topics', { page: options.page, limit: options.limit });
    return normalizeListPayload(payload, options);
  }

  async function listContributors(options = {}) {
    const payload = await request('/contributors', { page: options.page, limit: options.limit });
    return normalizeListPayload(payload, options);
  }

  async function listCollections(options = {}) {
    const payload = await request('/collections', { page: options.page, limit: options.limit });
    return normalizeListPayload(payload, options);
  }

  window.cmsApi = {
    listArticles,
    getArticleBySlug,
    getTopicBySlug,
    getContributorBySlug,
    getCollectionBySlug,
    listTopics,
    listContributors,
    listCollections,
  };
})();
