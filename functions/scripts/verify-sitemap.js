#!/usr/bin/env node
/**
 * Read-only sitemap verification against a running local app.
 * Usage: node scripts/verify-sitemap.js --base http://localhost:3000
 */
const baseArg = process.argv.indexOf('--base');
const BASE = baseArg > -1 ? process.argv[baseArg + 1] : 'http://localhost:3000';
const SITEMAP_URL = `${BASE.replace(/\/+$/, '')}/sitemap.xml`;

function extractLocs(xml) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}
function extractLastmods(xml) {
  return [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
}
function hasXmlDeclaration(xml) { return /^\s*<\?xml version="1.0" encoding="UTF-8"\?>/.test(xml); }
function hasSitemapNs(xml) { return xml.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'); }
function isIsoDate(v) { return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+\-]\d{2}:\d{2})$/.test(v) && !Number.isNaN(new Date(v).getTime()); }

async function checkUrl(loc) {
  const result = { loc, ok: true, issues: [] };
  try {
    const res = await fetch(loc, { redirect: 'manual', headers: { 'accept': 'text/html,application/xml;q=0.9,*/*;q=0.8' } });
    result.status = res.status;
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400) {
      result.ok = false;
      result.issues.push(`redirects (${res.status}) to ${location || ''}`.trim());
    } else if (res.status >= 400) {
      result.ok = false;
      result.issues.push(`HTTP ${res.status}`);
    }
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('text/html')) {
      const html = await res.text();
      const canonical = (html.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i) || html.match(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["']/i) || [])[1];
      const robots = (html.match(/<meta[^>]+name=["']robots["'][^>]*content=["']([^"']+)["']/i) || [])[1] || '';
      if (!canonical) result.issues.push('missing canonical');
      else if (canonical !== loc) result.issues.push(`canonical mismatch: ${canonical}`);
      if (/noindex/i.test(robots)) result.issues.push(`noindex robots: ${robots}`);
      if (/<title>[^<]*404[^<]*<\/title>/i.test(html) && !/\/404/.test(loc)) result.issues.push('possible soft-404 title');
    } else {
      // non-html (unlikely for sitemap URLs) - just status checked
      await res.text();
    }
  } catch (e) {
    result.ok = false;
    result.issues.push(`fetch error: ${e.message}`);
  }
  result.ok = result.ok && result.issues.length === 0;
  return result;
}

(async () => {
  const res = await fetch(SITEMAP_URL, { redirect: 'manual' });
  const xml = await res.text();
  const locs = extractLocs(xml);
  const lastmods = extractLastmods(xml);
  const duplicates = locs.filter((v, i) => locs.indexOf(v) !== i);
  const invalidLastmods = lastmods.filter((v) => !isIsoDate(v));
  const tooLong = locs.filter((v) => v.length > 2048);
  const nonAbsolute = locs.filter((v) => !/^https?:\/\//.test(v));

  const checks = [];
  for (const loc of locs) checks.push(await checkUrl(loc));

  const failures = checks.filter((c) => !c.ok);
  const report = {
    sitemap_url: SITEMAP_URL,
    status: res.status,
    xml_declaration: hasXmlDeclaration(xml),
    sitemap_namespace: hasSitemapNs(xml),
    url_count: locs.length,
    uncompressed_bytes: Buffer.byteLength(xml, 'utf8'),
    duplicate_count: duplicates.length,
    invalid_lastmod_count: invalidLastmods.length,
    too_long_count: tooLong.length,
    non_absolute_count: nonAbsolute.length,
    checked: checks.length,
    failures: failures.length,
    failure_details: failures.slice(0, 50),
    invalid_lastmods: invalidLastmods.slice(0, 20),
    duplicates: [...new Set(duplicates)].slice(0, 20),
  };
  console.log(JSON.stringify(report, null, 2));
  if (!report.xml_declaration || !report.sitemap_namespace || failures.length || duplicates.length || invalidLastmods.length || tooLong.length || nonAbsolute.length) process.exitCode = 1;
})();
