const fs = require("fs");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert/strict");

const viewsDir = path.join(__dirname, "..", "..", "views", "admin");

function read(file) {
  return fs.readFileSync(path.join(viewsDir, file), "utf8");
}

function listAdminHtml() {
  return fs.readdirSync(viewsDir).filter((f) => f.endsWith(".html")).sort();
}

// Pages that are intentionally standalone (no shared admin shell).
const STANDALONE = new Set(["login.html", "access-denied.html"]);

test("admin shell contract: applicable admin views include mount + required scripts in order", () => {
  const files = listAdminHtml();
  const failures = [];

  for (const file of files) {
    const html = read(file);
    const isStandalone = STANDALONE.has(file);
    const hasShellMount = html.includes('id="admin-shell"');
    const hasApp = html.includes('/js/admin/app.js');
    const hasShell = html.includes('/js/admin/shell.js');

    if (isStandalone) {
      assert.equal(hasShellMount, false, `${file} should not include admin-shell mount`);
      assert.equal(hasShell, false, `${file} should not include admin shell script`);
      continue;
    }

    // All non-standalone admin pages must use the shared shell mount.
    if (!hasShellMount) failures.push(`${file}: missing #admin-shell mount`);
    if (!html.includes('data-active-page=')) failures.push(`${file}: missing data-active-page`);

    // Required scripts for shell-backed admin pages.
    const required = [
      "/js/config.js",
      "/js/admin/api.js",
      "/js/admin/ui.js",
      "/js/admin/auth.js",
      "/js/admin/shell.js",
      "/js/admin/app.js",
    ];

    const idx = {};
    for (const src of required) {
      const pos = html.indexOf(src);
      idx[src] = pos;
      if (pos === -1) failures.push(`${file}: missing script ${src}`);
    }

    // Order check only when all present.
    if (required.every((s) => idx[s] !== -1)) {
      for (let i = 1; i < required.length; i++) {
        if (!(idx[required[i - 1]] < idx[required[i]])) {
          failures.push(`${file}: script order violation around ${required[i - 1]} -> ${required[i]}`);
        }
      }
    }

    // Sanity: app.js should not appear without shell.js
    if (hasApp && !hasShell) failures.push(`${file}: has app.js but missing shell.js`);
  }

  assert.deepEqual(failures, [], failures.join("\n"));
});

test("admin shell contract: no duplicate shell mounts or duplicate preview headers", () => {
  const files = listAdminHtml();
  for (const file of files) {
    const html = read(file);
    const mountCount = (html.match(/id="admin-shell"/g) || []).length;
    assert.ok(mountCount <= 1, `${file}: duplicate #admin-shell mount`);

    // Prevent duplicate top-level admin preview header blocks.
    if (file === "static-page-preview.html") {
      const previewKickerCount = (html.match(/>Admin preview</g) || []).length;
      assert.equal(previewKickerCount, 0, "static-page-preview.html should not duplicate old preview header");
      assert.equal((html.match(/id="preview-meta"/g) || []).length, 1, "preview meta should appear once");
      assert.equal((html.match(/id="preview-edit-link"/g) || []).length, 1, "preview edit link should appear once");
    }

    // Static page editor should have a single contextual breadcrumb line.
    if (file === "static-page-editor.html") {
      const breadcrumbNavs = (html.match(/aria-label="Breadcrumb navigation"/g) || []).length;
      assert.equal(breadcrumbNavs, 0, "static-page-editor.html should not include duplicate top breadcrumb nav");
    }
  }
});
