const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const lib = 'packages/my-bs-controls/src/';
const base = lib+'components/controls/basecontrol/';
const css = f => read('src/app/styles/'+f);
const popup = read(base+'BsOptionTable/useBsOptionPopup.ts');
test('one screen budget is scoped to authenticated module workspaces and not print',()=>{
  const s=css('app-page-layout.css');
  assert.match(s,/@media screen\s*\{[\s\S]*html:has\(\.app-shell > \.bs-page\[data-page-layout\]\)/);
  assert.match(s,/height:100dvh/);assert.match(s,/box-sizing:border-box; height:100%; min-height:0/);
  assert.match(s,/@media print[\s\S]*overflow:visible/);
});
test('child panel owns detail scrolling, list panel does not; custom opt-in preserved',()=>{
  const s=read(lib+'page-framework/container/BsPageShell.css');
  assert.match(s,/data-page-layout="list"[^\n]*overflow:hidden/);
  assert.match(s,/data-page-layout="detail"[^\n]*overflow-y:auto/);
  assert.match(s,/bs-page-panel--scrollable\s*\{[\s\S]*?overflow-y:auto/);
});
test('UI-20 desktop heading has an 80px minimum and stays content-driven on narrow screens',()=>{
 const s=css('app-page-layout.css');assert.match(css('app-theme.tokens.css'),/--app-page-heading-desktop-min-height:\s*80px/);
 assert.match(s,/@media screen and \(min-width:1051px\)\s*\{\s*\.app-shell \.bs-page-heading \{ min-height:var\(--app-page-heading-desktop-min-height,80px\)/);
 assert.doesNotMatch(s,/(?<!min-)height:\s*80px/);assert.match(s,/@media screen and \(max-width:1050px\)[\s\S]*?height:auto; min-height:0/);
});
test('visible temporal input and shared frame use available width',()=>{
 const s=read(base+'BsDateTimeInputControl/BsTemporalInput.css'); assert.match(s,/width:\s*100%/);assert.match(s,/min-width:\s*0/);
 assert.match(read(base+'BsDateTimeInputControl/BsDateTimeInputControl.tsx'),/bs-date-field/);
});
test('lookup browse uses Search and Manage retains List with integrated shared trailing action',()=>{
 const s=read(base+'BsEntityLookupControl/BsEntityLookupControl.tsx'); assert.doesNotMatch(s,/FiSearch/); assert.equal((s.match(/<Search\b/g)||[]).length,4);assert.equal((s.match(/<List\b/g)||[]).length,1);assert.match(s,/execute\('manage'\)[^>]*}><List/);assert.match(s,/trailingAction=/);
 assert.match(read(base+'BsComboboxControl/BsComboboxControl.css'),/\.bs-combobox-trailing > \.bs-btn-wrapper > \.bs-btn/);
});
test('anchored options use actual Floating UI dimensions with 4px gap, viewport bounds and hidden-anchor closure',()=>{
 assert.match(popup,/offset\(4\)/);assert.match(popup,/flip\(\{ padding: 8 \}\)/);assert.match(popup,/shift\(\{ padding: 8 \}\)/);
 assert.match(popup,/availableHeight/);assert.match(popup,/whileElementsMounted: autoUpdate/);assert.match(popup,/referenceHidden/);assert.match(popup,/MutationObserver/);assert.match(popup,/observer\.disconnect/);
});
test('ordinary combo and dropdown share the positioning hook; old maximum-height subtraction removed',()=>{
 const c=read(base+'BsComboboxControl/BsComboboxControl.tsx'),d=read(base+'BsDropdownControl/BsDropdownControl.tsx');
 assert.match(c,/useBsOptionPopup\(popupOpen/);assert.match(d,/useBsOptionPopup\(effectiveOpen/);assert.doesNotMatch(c,/rect\.top\s*-\s*maxHeight/);
 assert.match(d,/bs-dropdown-menu--anchored/);assert.match(c,/customPopup\.floatingStyles/);
});
test('display-only grid width accounts for selection without changing persisted widths',()=>{
 const s=read(lib+'components/controls/customcomponent/BsEnterpriseDataGrid/core/BsBaseDataGrid.tsx');assert.match(s,/resolvedTableWidth = visibleColumns\.reduce\(.*features\.selection \? 36 : 0\)/);assert.match(s,/width: resolvedTableWidth, minWidth: 0/);
});
