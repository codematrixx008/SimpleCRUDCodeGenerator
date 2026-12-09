const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const tokens = read('src/app/styles/app-theme.tokens.css');
const form = read('src/app/styles/app-form.css');
const page = read('src/app/styles/app-page-layout.css');
const layout = read('src/app/layout/workspace/AppWorkspace.tsx');
const bridge = read('src/app/styles/app-control-bridge.css');
const lib = 'packages/my-bs-controls/src/';
const val = name => tokens.match(new RegExp(`${name}:\\s*([^;]+);`))[1];

test('UI-20 approved reference palette is tokenized and current BS states remain scoped', () => {
  for (const [key, value] of Object.entries({
    '--app-header-gradient': 'linear-gradient(#58abe1, #348acc 75%, #2685c5)',
    '--app-header-home-bg': '#5aa6df', '--app-header-home-fg': '#fff',
    '--app-sidebar-background': '#111618', '--app-tab-active-bg': '#b4d9f1',
    '--app-tab-strip-bg': '#bbdced', '--app-detail-canvas-bg': '#eff0f8',
    '--app-section-header-bg': 'linear-gradient(#f8fbfd, #e1e8eb 80%, #d1dee4)',
    '--app-color-background': '#f1f1f1', '--app-page-heading-background': '#f1f1f1'
  })) assert.equal(val(key), value, key);
  assert.match(bridge, /--bs-section-header-bg: var\(--app-section-header-bg\)/);
  assert.match(bridge, /\.topbar \.topbar-home svg \{ filter: drop-shadow/);
});

test('5px outer gap scoped to registered Detail panel; reusable BS grid and row gap retained', () => {
  assert.equal(val('--app-detail-section-column-gap'), '5px');
  assert.match(layout, /leaf\.kind === 'details' && layout !== 'list' \? ' app-detail-content' : ''/);
  assert.match(page, /\.app-shell \.app-detail-content \.bs-page-columns--grid\s*\{\s*column-gap:var\(--app-detail-section-column-gap\)/);
  assert.match(read(lib+'page-framework/layout/BsPageColumns.css'), /gap: var\(--bs-page-columns-gap, 12px\)/);
  assert.match(page, /\.bs-page-panel\.app-child-content-padded\s*\{\s*box-sizing:border-box;\s*padding: 10px 0;/);
});

test('5px inner gap uses the same effective ratio in paired wide-field formula', () => {
  assert.equal(val('--app-form-paired-column-gap'), '5px');
  assert.equal(val('--app-form-profile-label-ratio'), '.37');
  assert.match(tokens, /@media\(max-width:1200px\)\s*\{\s*:root \{ --app-form-profile-label-ratio:\.34;/);
  assert.match(tokens, /@media\(max-width:760px\)\s*\{\s*:root \{ --app-form-profile-label-ratio:\.41;/);
  assert.match(form, /--app-paired-column-gap: var\(--app-form-paired-column-gap\)/);
  assert.match(form, /--app-paired-wide-label-width: calc\(\(100% - var\(--app-paired-column-gap\)\) \* var\(--app-user-label-ratio, var\(--app-form-profile-label-ratio\)\) \/ 2\)/);
  assert.match(read(lib+'page-framework/layout/BsPageColumns.css'), /column-gap: var\(--bs-page-columns-gap, var\(--app-form-paired-column-gap, 5px\)\)/);
});

test('28px row rhythm includes gap, supports all sizes, and permits tall controls', () => {
  assert.equal(val('--app-form-control-height'), '25px');
  assert.equal(val('--app-form-row-min-height'), '28px');
  assert.equal(val('--app-detail-form-row-gap'), '3px');
  assert.equal(parseInt(val('--app-form-row-min-height')) - parseInt(val('--app-detail-form-row-gap')), parseInt(val('--app-form-control-height')));
  for (const size of ['xs', 'sm', 'md', 'lg']) {
    assert.equal(parseInt(val(`--app-density-${size}-row-height`)) - 3, parseInt(val(`--app-density-${size}-height`)));
  }
  assert.match(form, /\.app-shell:not\(\[data-app-form-layout="vertical"\]\) \.app-detail-content/);
  assert.match(form, /--app-detail-field-row-min: calc\(var\(--app-user-row-height, var\(--app-form-row-min-height\)\) - var\(--app-detail-form-row-gap\)\)/);
  assert.match(form, /--app-section-field-auto-rows: minmax\(var\(--app-detail-field-row-min\), auto\)/);
  assert.match(form, /\.profile-field:not\(\.bs-profile-layout-vertical\) \{\s*min-height: var\(--app-detail-field-row-min\)/);
});

test('Heading minimum is desktop-only; Employee title translations match existing shared colon', () => {
  assert.equal(val('--app-page-heading-desktop-min-height'), '80px');
  assert.match(page, /@media screen and \(min-width:1051px\)\s*\{\s*\.app-shell \.bs-page-heading \{ min-height:var\(--app-page-heading-desktop-min-height,80px\)/);
  assert.match(page, /@media screen and \(max-width:1050px\)\s*\{\s*\.app-shell \.bs-page-heading \{ height:auto; min-height:0/);
  for (const locale of ['en', 'hi']) assert.match(JSON.parse(read(`src/app/i18n/locales/${locale}/common.json`))['employees.title'], / : \{\{label\}\}/);
  assert.match(read(lib+'page-framework/container/BsPageHeadingLevels.tsx'), /\{level.tab\} : \{level.value\}/);
});

test('Global Search appearance only; retain existing BS components and reference compact action width', () => {
  const search = read('src/framework/search/topNav/components/AppTopNavSearch.tsx');
  const css = read('src/framework/search/topNav/components/AppTopNavSearch.css');
  for (const name of ['BsDropdownControl', 'BsInputControl', 'BsButtonControl']) assert.ok(search.includes(`<${name}`));
  assert.match(search, /props.onSubmit\(\)/);
  assert.equal(val('--app-header-search-button-width'), '38px');
  assert.match(css, /border-inline-end: 1px solid var\(--app-form-control-border\)/);
  assert.match(css, /flex: 0 0 var\(--app-header-search-button-width\)/);
  assert.doesNotMatch(css, /overflow:\s*hidden/);
});

test('Form Layout & Size stays hidden by switch; existing preferences and all options preserved', () => {
  const header = read('src/app/layout/header/AppTopNavBar.tsx');
  const wrapper = read('src/app/layout/header/AppFormSettingsButton.tsx');
  const settings = read(lib+'components/controls/customcomponent/BsFormSettings/BsFormSettingsButton.tsx');
  assert.match(header, /const SHOW_FORM_LAYOUT_SETTINGS = false;/);
  assert.match(header, /SHOW_FORM_LAYOUT_SETTINGS && \(\s*<AppFormSettingsButton preferences=\{formPreferences\} onChange=\{setFormPreferences\}/);
  assert.match(wrapper, /<BsFormSettingsButton/);
  assert.match(settings, /\[2,3,4,5,6\]\.map/);
  for (const size of ['xs','sm','md','lg']) assert.ok(settings.includes(`value="${size}"`));
  assert.match(settings, /onChange\(defaults\)/);
  assert.match(settings, /setOpen\(false\).*Done/);
  assert.match(read('src/app/layout/AppContainer.tsx'), /--app-user-label-ratio':formPreferences.labelCol\/12/);
});
