// Explicit test-only roots; no bundled reference fallback.
const fs = require('node:fs');
const path = require('node:path');
function root(name) {
  const value = process.env[name];
  if (!value || !path.isAbsolute(value) || !fs.existsSync(value) || !fs.statSync(value).isDirectory())
    throw Error(`${name}: supply an absolute existing external test reference directory`);
  return fs.realpathSync(value);
}
module.exports = { referenceRoot: () => root('SMARTOFFICE_REFERENCE_ROOT'), bootstrapRoot: () => root('SMARTOFFICE_BOOTSTRAP_ROOT') };
