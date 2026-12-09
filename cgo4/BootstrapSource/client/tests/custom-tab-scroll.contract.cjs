/** Run: node client/tests/custom-tab-scroll.contract.cjs (from repository root). */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const base = resolve(__dirname, '..');
const styles = readFileSync(resolve(base, 'packages/my-bs-controls/src/page-framework/container/BsPageShell.css'), 'utf8');
const registry = readFileSync(resolve(base, 'src/modules/employee/module.ts'), 'utf8');
const workspace = readFileSync(resolve(base, 'src/app/layout/workspace/AppWorkspace.tsx'), 'utf8');

// Existing list and detail contracts must not be replaced by a global overflow change.
assert.match(styles, /\.bs-page\[data-page-layout="list"\] \.bs-page-panel \{[^}]*overflow:hidden/);
assert.match(styles, /\.bs-page\[data-page-layout="detail"\] \.bs-page-panel \{[^}]*overflow-y:auto/);
assert.match(styles, /\.bs-page\[data-page-layout\] \.bs-page-panel\.bs-page-panel--scrollable \{[^}]*overflow-y:auto/);
assert.match(styles, /@media print \{[\s\S]*\.bs-page-panel--scrollable \{ overflow:visible; \}/);
assert.match(workspace, /panelClassName=\{\s*\(?leaf\.panelClassName \?\?/);
for (const key of ['documents', 'notes']) {
  const start = registry.indexOf(`routeKey: '${key}',`);
  assert.ok(start >= 0, `Missing ${key} tab declaration`);
  const end = registry.indexOf('      load: ()', start);
  assert.ok(end > start, `Missing ${key} load declaration`);
  const block = registry.slice(start, end);
  assert.match(block, /kind: 'custom'/);
  assert.match(block, /layout: 'list'/);
  assert.match(block, /panelClassName: 'bs-page-panel--flush bs-page-panel--scrollable'/);
}
// Do not re-enable the deferred record navigation while working in the shared chrome.
assert.match(workspace, /FEATURE-DISABLED: OPEN_RECORD_NAVIGATION/);
console.log('PASS: opt-in custom-tab scrolling, existing list/detail contracts, print and deferred navigation.');
