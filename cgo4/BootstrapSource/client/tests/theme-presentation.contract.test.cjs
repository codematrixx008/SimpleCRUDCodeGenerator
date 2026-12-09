const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const tokens = read('src/app/styles/app-theme.tokens.css');
const bridge = read('src/app/styles/app-control-bridge.css');
const buttons = read('packages/my-bs-controls/src/components/controls/basecontrol/BsButtonControl/BsButtonControl.css');

test('single authoritative reference gradient; navigation foreground contrast is retained', () => {
  const matches = [...tokens.matchAll(/--app-header-gradient:\s*linear-gradient\(([^;]+)\);/g)];
  assert.equal(matches.length, 1);
  const colors = matches[0][1].match(/#[0-9a-f]{6}/gi);
  assert.deepEqual(colors, ['#58abe1', '#348acc', '#2685c5']);
  const token = name => tokens.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6});`, 'i'))[1];
  const luminance = color => {
    const channels = color.slice(1).match(/../g).map(s => parseInt(s, 16) / 255);
    const rgb = channels.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
  };
  const fg = luminance(token('--app-header-action-fg'));
  // Contrast checks for actual dark-on-action surfaces; the old gradient is a separate visual gate.
  for (const color of [token('--app-header-action-bg'), token('--app-header-action-hover-bg')]) {
    assert.ok((Math.max(fg, luminance(color)) + .05) / (Math.min(fg, luminance(color)) + .05) >= 4.5, color);
  }
  assert.match(bridge, /\.topbar \.top-action\s*\{[^}]*color: var\(--app-header-action-fg\)/);
  assert.match(tokens, /--app-header-home-fg:\s*#fff;/);
  assert.match(bridge, /\.topbar \.topbar-home svg \{ filter: drop-shadow/);
});
test('form density does not override application button sizes', () => {
  assert.doesNotMatch(bridge, /--bs-btn-[\w-]+\s*:[^;{}]*--app-user-input/);
  for (const size of ['sm', 'md', 'lg']) {
    assert.match(buttons, new RegExp(`\\.bs-btn-${size}\\s*\\{[^}]*--bs-btn-${size}-font-size`));
  }
});
test('original form geometry remains available with explicit independent densities', () => {
  assert.match(tokens, /--app-form-control-height:\s*25px/);
  assert.match(tokens, /--app-form-label-gap:\s*4px/);
  assert.match(tokens, /--app-density-xs-height:\s*22px/);
  assert.match(bridge, /--bs-field-column-gap:\s*var\(--app-form-label-gap\)/);
});
test('navigation uses explicit search sizing and retains shared BS controls', () => {
  const search = read('src/framework/search/topNav/components/AppTopNavSearch.tsx');
  assert.match(search, /<BsDropdownControl size="md"/);
  assert.match(search, /<BsInputControl\s+size="md"/);
  assert.match(bridge, /\.topbar \.topbar-home\s*\{[^}]*--app-header-home-bg/);
  assert.match(bridge, /\.sidebar \.sidebar-expand \.bs-btn-content\s*\{[^}]*justify-content:\s*center/);
});
