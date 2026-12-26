function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Use for meta values inserted into HTML attributes/content
function sanitizeMeta(value) {
  return escapeHtml(value);
}

// Safely embed JSON-LD without allowing a closing script tag to break out.
function jsonLdScript(payload) {
  const json = JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
  return `<script type="application/ld+json">${json}</script>`;
}

module.exports = {
  escapeHtml,
  sanitizeMeta,
  jsonLdScript,
};
