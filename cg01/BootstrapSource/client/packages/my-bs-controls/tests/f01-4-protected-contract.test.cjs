const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.resolve(__dirname, '../src');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const strip = read('navigation/BsTabStrip.tsx');
const overflow = read('navigation/useBsTabOverflow.ts');
const control = read('components/controls/basecontrol/BsTabControl/BsTabControl.tsx');
const page = read('components/controls/basecontrol/BsTabControl/BsTabPage.tsx');
const gc = read('page-framework/container/BsPageTabs.tsx');
const nested = read('components/controls/customcomponent/nestedTab/BsNestedTab.tsx');
test('Q1: strip presentation and overflow only', () => {
  assert.match(strip, /useBsTabOverflow\(children\)/);
  assert.match(strip, /role="tablist"/);
  assert.doesNotMatch(strip, /useState|activeTabId|defaultActiveTabId|onTabChange/);
});
test('Q1: generic control owns selection, ARIA, content', () => {
  assert.match(control, /useState\(defaultActiveTabId\)/);
  assert.match(control, /changeHandler.current\?\.\(key\)/);
  assert.match(control, /aria-selected=\{selectedId === key\}/);
  assert.match(control, /role="tabpanel"/);
  assert.match(control, /<BsTabStrip/);
  assert.match(page, /return null/);
});
test('Q2: arrows delegate only to scroll shift', () => {
  assert.match(strip, /onClick=\{\(\) => shift\(-1\)\}/);
  assert.match(strip, /onClick=\{\(\) => shift\(1\)\}/);
  assert.match(strip, /disabled=\{!position.left\}/);
  assert.match(strip, /disabled=\{!position.right\}/);
  assert.match(overflow, /scrollBy/);
});
test('Q3: no arrow-key tab selection; explicit click only', () => {
  assert.match(control, /const enabledIds = valid.filter\(page => !page.props.disabled\)/);
  assert.match(control, /onClick=\{\(\) => select\(key\)\}/);
  assert.match(control, /onKeyDown=\{event => moveFocus\(event, key\)\}/);
});
test('Q4: generic control independent of app navigation', () => {
  assert.doesNotMatch(control, /BsPageTabs|BsNestedTab|useNavigate|react-router|navigateTo|workspaceRegistry/);
});
test('Q4: protected modules remain', () => {
  assert.match(gc, /export /);
  assert.match(nested, /export /);
});
