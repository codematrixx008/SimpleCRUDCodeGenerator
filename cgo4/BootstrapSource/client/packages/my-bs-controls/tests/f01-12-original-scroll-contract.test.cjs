const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const src = path.resolve(__dirname, '../src');
const read = p => fs.readFileSync(path.join(src,p),'utf8');
const control = read('components/controls/basecontrol/BsTabControl/BsTabControl.tsx');
const strip = read('navigation/BsTabStrip.tsx');
const nested = read('components/controls/customcomponent/nestedTab/BsNestedTab.tsx');
test('generic tab keyboard movement only moves focus', () => {
  const handler = control.slice(control.indexOf('const moveFocus'), control.indexOf('  return (', control.indexOf('const moveFocus')));
  assert.match(handler, /\.focus\(\)/);
  assert.doesNotMatch(handler, /select\(|setLocalId\(|onTabChange/);
});
test('generic tab selection is explicit click',()=>assert.match(control,/onClick=\{\(\) => select\(key\)\}/));
test('native button supports Enter/Space click without custom keyboard selection',()=>{assert.match(control,/<button key=\{key\} type="button"/);assert.doesNotMatch(control,/case 'Enter'|case ' '/)});
test('generic control preserves disabled and ARIA state',()=>{assert.match(control,/disabled=\{page.props.disabled\}/);assert.match(control,/aria-selected=\{selectedId === key\}/)});
test('existing strip arrows scroll only',()=>{assert.match(strip,/onClick=\{\(\) => shift\(-1\)\}/);assert.match(strip,/onClick=\{\(\) => shift\(1\)\}/)});
test('existing nested tab arrows scroll only',()=>{assert.match(nested,/onClick=\{\(\) => scroll.shift\(-1\)\}/);assert.match(nested,/onClick=\{\(\) => scroll.shift\(1\)\}/)});
