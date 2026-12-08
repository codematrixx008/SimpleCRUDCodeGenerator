const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { loadLocalTypeScript } = require('./helpers/local-typescript-loader.cjs');
const lib = path.resolve(__dirname, '../src');
const grid = path.join(lib, 'components/controls/customcomponent/BsEnterpriseDataGrid');
const read = file => fs.readFileSync(path.join(grid, file), 'utf8');
const { columnMenuPosition } = loadLocalTypeScript()(path.join(grid, 'features/header/columnMenuPosition.ts'));

test('column menu clamps both axes using measured dimensions', () => {
  assert.deepEqual(columnMenuPosition({x: 600,y: 400}, {width:320,height:360}, {width:640,height:480}), {left:312,top:112});
  assert.deepEqual(columnMenuPosition({x: -20,y: -4}, {width:320,height:100}, {width:640,height:480}), {left:8,top:8});
  assert.deepEqual(columnMenuPosition({x: 80,y: 50}, {width:280,height:120}, {width:640,height:480}), {left:80,top:50});
});
test('clamps after resize and variable-height content changes', () => {
  for (const [width,height] of [[320,200],[360,320],[390,844],[768,400],[1440,900],[1920,1080]]) {
    for (const contentHeight of [90,240,420,1200]) {
      const size = {width:Math.min(320,width-16),height:Math.min(contentHeight,height-16)};
      for (const anchor of [{x:0,y:0},{x:width-2,y:height-2},{x:width/2,y:height/2}]) {
        const {left,top} = columnMenuPosition(anchor,size,{width,height});
        assert.ok(left >= 8 && top >= 8 && left+size.width <= width-8 && top+size.height <= height-8);
      }
    }
  }
});
test('shared header/footer geometry and loading overlay agree', () => {
  assert.match(read('themes/variables.css'), /--edg-header-height:27px/);
  assert.match(read('features/header/GridHeader.css'), /height:var\(--edg-header-height, 27px\)/);
  assert.match(read('core/BsBaseDataGrid.css'), /\.edg-footer\{[^}]*padding:0px 9px/);
  assert.match(read('core/BsBaseDataGrid.css'), /inset: var\(--edg-header-height, 27px\) 0 0/);
});
test('one search slot in shared toolbar and app workspace; no alternate Search engine', () => {
  const toolbar = read('adapters/BsPageHeadingToolbar.tsx');
  const workspace = fs.readFileSync(path.resolve(__dirname,'../../../src/framework/pageFramework/hooks/useWorkspace.ts'),'utf8');
  const actionMenu = fs.readFileSync(path.join(lib,'components/controls/customcomponent/BsActionMenu/BsActionMenu.tsx'),'utf8');
  assert.match(toolbar,/customSearchItems\.length > 0 \? 1 : 0/);
  assert.match(workspace,/searchVisible && customSearch\.forms\.length > 0 \? 1 : 0/);
  assert.match(toolbar,/iconOnly triggerIcon=\{<Search size=\{20\} \/>\} triggerClassName="small-tool"/);
  assert.match(toolbar,/customSearchItems\.map\(restoreMenuFocus\)/);
  assert.match(toolbar,/disabled=\{customSearchItems\[0\]\.disabled\}/);
  assert.match(actionMenu,/triggerClassName \?\? \(compact \? 'section-menu-button' : 'main-menu-button'\)/);
  assert.match(actionMenu,/triggerIcon \?\? \(hamburger/);
});
test('menu reads active state, measures live size and isolates scroll ownership', () => {
  const menu = read('features/header/BsEnterpriseColumnMenu.tsx');
  const css = read('features/header/BsEnterpriseColumnMenu.css');
  const core = read('core/BsBaseDataGrid.tsx');
  assert.match(menu,/new ResizeObserver\(update\)/);
  assert.match(menu,/columnMenuPosition\(position, rect/);
  assert.doesNotMatch(menu,/550\s*:\s*408/);
  assert.match(css,/\.edg-menu-items,\.edg-menu-filter-panel\{[^}]*overflow-y:auto/);
  assert.match(css,/\.edg-header-menu > \.edg-menu-apply\{flex:0 0 auto/);
  assert.match(menu,/aria-pressed=\{sortDirection === 'asc'\}/);
  assert.match(menu,/aria-pressed=\{pinned === 'left'\}/);
  assert.match(menu,/aria-pressed=\{Boolean\(filter\?\.rule\)\}/);
  assert.match(core,/sortDirection=\{state\.sort\.find/);
  assert.match(core,/pinned=\{pinOf\(columnMenuColumn\)\}/);
});
test('grid keyboard is confined to data cells and menu Escape restores trigger', () => {
  const menu = read('features/header/BsEnterpriseColumnMenu.tsx');
  const core = read('core/BsBaseDataGrid.tsx');
  assert.match(core,/event\.target\.matches\('\.edg-table tbody td\[tabindex\]'\)/);
  assert.match(core,/trigger\.focus\(\{ preventScroll: true \}\)/);
  assert.match(menu,/event\.key === 'Escape' && !event\.defaultPrevented/);
  assert.match(menu,/event\.key === 'Tab' && !event\.defaultPrevented/);
});

test('existing virtual window and cross-page selection contracts retain density and stable keys', () => {
  const { virtualWindow, mergeUniqueRows, toggleSelectionBatch, hasMoreRows } = loadLocalTypeScript()(path.join(grid, 'features/scrolling/scrolling.ts'));
  for (const rowHeight of [21,34,44]) {
    const window = virtualWindow(1000, 200 * rowHeight, 10 * rowHeight, rowHeight, 2);
    assert.equal(window.start, 198);
    assert.equal(window.end, 212);
    assert.equal(window.before + (window.end-window.start)*rowHeight + window.after, 1000*rowHeight);
  }
  assert.deepEqual(toggleSelectionBatch(['other','1'], ['1','2']), ['other','1','2']);
  assert.deepEqual(toggleSelectionBatch(['other','1','2'], ['1','2']), ['other']);
  assert.deepEqual(mergeUniqueRows([{id:1,name:'old'}],[{id:1,name:'new'},{id:2}]),[{id:1,name:'new'},{id:2}]);
  assert.equal(hasMoreRows(25,0,25,25), false);
  assert.equal(hasMoreRows(25,0,25,26), true);
});
test('display fit and stretch do not overwrite persisted column widths', () => {
  const { bsResolveVisibleColumnWidths } = loadLocalTypeScript()(path.join(grid,'core/gridColumnWidthLayout.ts'));
  const columns = [{id:'name',width:150,minWidth:80},{id:'department',width:180,minWidth:96}];
  assert.deepEqual(bsResolveVisibleColumnWidths(columns,500,36,'stretch-last'), {name:150,department:314});
  assert.deepEqual(bsResolveVisibleColumnWidths(columns,280,36,'fit-last'), {name:150,department:96});
  assert.deepEqual(bsResolveVisibleColumnWidths(columns,280,36,'fixed'), {name:150,department:180});
  assert.equal(columns[1].width,180);
});
test('existing sorting and combined condition/value/advanced filters retain semantics', () => {
  const load = loadLocalTypeScript();
  const { sortRows } = load(path.join(grid,'features/sorting/sorting.ts'));
  const { filterRows } = load(path.join(grid,'features/filtering/filtering.ts'));
  const columns = [{id:'name',field:'name',headerName:'Name',dataType:'text'},{id:'age',field:'age',headerName:'Age',dataType:'number'}];
  const rows = [{id:1,name:'Alpha',age:25},{id:2,name:'Alpha',age:40},{id:3,name:'Beta',age:32},{id:4,name:'Alpha',age:18}];
  const sorted = sortRows(rows,[{columnId:'name',direction:'asc'},{columnId:'age',direction:'desc'}],columns);
  assert.deepEqual(sorted.map(x=>x.id),[2,1,4,3]);
  const filters = {columns:{name:{selectedValues:['Alpha']},age:{rule:{id:'a',columnId:'age',operator:'gte',value:'25'}}},advanced:{id:'g',combinator:'and',rules:[{id:'b',columnId:'age',operator:'lt',value:'40'}]}};
  assert.deepEqual(filterRows(rows,filters,'Alpha',columns).map(x=>x.id),[1]);
  assert.deepEqual(rows.map(x=>x.id),[1,2,3,4]);
});
