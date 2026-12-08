const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadLocalTypeScript } = require('../packages/my-bs-controls/tests/helpers/local-typescript-loader.cjs');
const root = path.resolve(__dirname, '..');
const grid = 'packages/my-bs-controls/src/components/controls/customcomponent/BsEnterpriseDataGrid/';
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const load = loadLocalTypeScript();
const { viewportQueryKey, matchingViewport, viewportPage, lastValidPage, viewportAnchorIndex, sameViewport, captureViewport } = load(path.join(root, grid, 'features/scrolling/viewport.ts'));
const { appendPagedWindow, prependPagedWindow } = load(path.join(root, grid, 'features/scrolling/pageWindow.ts'));
const filters = {columns:{},advanced:{id:'root',combinator:'and',rules:[]}};
const key = (scope='account:1:grid:1021:owner:7', search='', page=0, size=0, criteria) => viewportQueryKey(scope, 'server-pagination:all', page, size, [], filters, search, criteria, 100);
const saved = {queryKey:key(),scrollTop:32550,scrollLeft:240,anchorRowId:'1550',anchorRowIndex:1549,anchorOffset:-8};
const rows = (page, count=100) => Array.from({length:count}, (_, i) => ({id:String(page*100+i+1)}));

test('GR03 matching query directly restores 1550 in zero-based page 15, not page 0', () => {
  assert.equal(viewportPage(matchingViewport(saved,key()),100),15);
  assert.equal(viewportAnchorIndex(saved,rows(15),1500,r=>r.id),49);
  assert.equal(viewportPage(undefined,100),0);
});
test('GR03 account, owner, grid, query, criteria and page-size changes invalidate viewport', () => {
  for (const different of [key('account:2:grid:1021:owner:7'),key('account:1:grid:1021:owner:8'),key('account:1:grid:1010:owner:7'),key(undefined,'new'),key(undefined,'',1),key(undefined,'',0,10),key(undefined,'',0,0,{rules:[1]})]) {
    assert.equal(matchingViewport(saved,different),undefined);
  }
});
test('GR03 stable identity wins over index in a changed window; missing row falls back to nearest valid index', () => {
  const changed=rows(15); changed[49]={id:'deleted'}; changed[51]={id:'1550'};
  assert.equal(viewportAnchorIndex(saved,changed,1500,r=>r.id),51);
  assert.equal(viewportAnchorIndex(saved,rows(15,20),1500,r=>r.id),19);
  assert.equal(viewportAnchorIndex(saved,[],1500,r=>r.id),0);
  assert.equal(lastValidPage(1460,100),14);
  assert.equal(lastValidPage(0,100),0);
});
test('GR03 viewport only has geometry/identity, and equality prevents duplicate state writes', () => {
  assert.ok(sameViewport(saved,{...saved}));
  assert.ok(!sameViewport(saved,{...saved,scrollLeft:241}));
  assert.ok(!sameViewport(undefined,saved));
  assert.ok(!('rows' in saved));
});
test('GR03 capture uses the sticky header and actual variable row rectangles, not a fixed row-height estimate', () => {
  const row = (id,index,top,bottom) => ({dataset:{gridRowId:id,gridIndex:String(index)},getBoundingClientRect:()=>({top,bottom})});
  const element={scrollTop:32550,scrollLeft:240,getBoundingClientRect:()=>({top:100,bottom:400}),querySelector:()=>({getBoundingClientRect:()=>({bottom:127})}),querySelectorAll:()=>[row('1549',1548,70,119),row('1550',1549,119,175),row('1551',1550,175,223)]};
  assert.deepEqual(captureViewport(element,key()),saved);
});
test('GR03 bounded data window retains at most eight pages when moving beyond 1600 records', () => {
  let window={rows:rows(0),firstPage:0,nextPage:1};
  for(let p=1;p<17;p++) window=appendPagedWindow(window,rows(p),p,100,8,r=>r.id);
  assert.equal(window.rows.length,800); assert.equal(window.firstPage,9); assert.equal(window.nextPage,17);
  assert.ok(window.rows.some(r=>r.id==='1550'));
  window=prependPagedWindow(window,rows(8),8,100,8,r=>r.id);
  assert.equal(window.rows.length,800); assert.equal(window.firstPage,8);
});

// Minimal deterministic hook lifecycle runner: executes the REAL useRemoteRows
// hook with injected React primitives. No mounted React or live RTK/SQL claims.
function remoteHarness() {
  let cursor=0, slots=[], effects=[], dirty=false, params, result, stopped=false;
  const equal=(a,b)=>a&&b&&a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));
  const React={
    useRef(value){const i=cursor++;return slots[i]??(slots[i]={current:value});},
    useState(value){const i=cursor++;if(!(i in slots))slots[i]=typeof value==='function'?value():value;
      return [slots[i],next=>{const v=typeof next==='function'?next(slots[i]):next;if(!Object.is(v,slots[i])){slots[i]=v;dirty=true;}}];},
    useCallback(fn,deps){const i=cursor++;if(!equal(slots[i]?.deps,deps))slots[i]={deps,fn};return slots[i].fn;},
    useEffect(fn,deps){const i=cursor++;const old=slots[i];if(!equal(old?.deps,deps)){slots[i]={deps,cleanup:old?.cleanup};effects.push(()=>{old?.cleanup?.();slots[i].cleanup=fn();});}},
  };
  const {useRemoteRows}=loadLocalTypeScript({react:React})(path.join(root,grid,'features/scrolling/useRemoteRows.ts'));
  const render=()=>{cursor=0;dirty=false;effects=[];result=useRemoteRows(params);for(const fn of effects)fn();};
  return {
    async update(next){params=next;render();await this.settle();},
    async settle(){for(let i=0;i<30;i++){await new Promise(resolve=>setImmediate(resolve));if(dirty&&!stopped)render();else if(i>2)break;}},
    get result(){return result;},
    stop(){stopped=true;for(const slot of slots)slot?.cleanup?.();},
  };
}
const args=(source,extra={})=>({dataSource:source,mode:'infinite',page:0,pageSize:100,sort:[],filters,search:'',reloadKey:0,maxPages:8,restorePage:15,viewportQueryKey:key(),getRowKey:r=>r.id,...extra});
test('GR03 real remote hook requests page 15 immediately on return, with cache-provider hit and no sequential fetch', async()=>{
  const calls=[],cache=new Map([[15,{rows:rows(15),totalCount:2000}]]);let misses=0;
  const source={async loadPage(request){calls.push(request.page);if(!cache.has(request.page)){misses++;cache.set(request.page,{rows:rows(request.page),totalCount:2000});}return cache.get(request.page);}};
  const h=remoteHarness();await h.update(args(source));assert.deepEqual(calls,[15]);assert.equal(misses,0);assert.equal(h.result.firstPage,15);assert.equal(h.result.rows[49].id,'1550');assert.equal(h.result.hasPrevious,true);
  await h.update(args(source,{restorePage:16}));assert.deepEqual(calls,[15]); // scroll bookkeeping is not a fetch dependency
  h.result.loadNext();await h.settle();assert.deepEqual(calls,[15,16]);assert.equal(misses,1);assert.equal(h.result.rows.length,200);
  h.stop();
});
test('GR03 real remote hook cache miss uses only requested page; refresh preserves current anchor and force-refetch token', async()=>{
  const calls=[];const source={async loadPage(r){calls.push([r.page,r.refreshToken]);return {rows:rows(r.page),totalCount:2000};}};
  const h=remoteHarness();await h.update(args(source));assert.deepEqual(calls,[[15,0]]);
  await h.update(args(source,{restorePage:16,reloadKey:1}));assert.deepEqual(calls,[[15,0],[16,1]]);assert.equal(h.result.firstPage,16);
  await h.update(args(source,{restorePage:0,reloadKey:1,search:'new',viewportQueryKey:key(undefined,'new')}));assert.deepEqual(calls,[[15,0],[16,1],[0,1]]);assert.equal(h.result.firstPage,0);h.stop();
});
test('GR03 real remote hook clamps shrinking result directly to last valid page, no intermediate pages', async()=>{
  const calls=[];const source={async loadPage(r){calls.push(r.page);return {rows:r.page===14?rows(14,60):[],totalCount:1460};}};
  const h=remoteHarness();await h.update(args(source));assert.deepEqual(calls,[15,14]);assert.equal(h.result.firstPage,14);assert.equal(h.result.rows.length,60);h.stop();
});
test('GR03 numbered pagination remains independent of viewport target', async()=>{
  const calls=[];const source={async loadPage(r){calls.push(r.page);return {rows:rows(r.page,10),totalCount:2000};}};
  const h=remoteHarness();await h.update(args(source,{mode:'pagination',page:2,pageSize:10}));assert.deepEqual(calls,[2]);assert.equal(h.result.firstPage,2);h.stop();
});
test('GR03 aborted old query cannot publish its result after new criteria accepted', async()=>{
  let release;const calls=[];const source={loadPage(r){calls.push(r);if(r.page===15)return new Promise(resolve=>{release=resolve;});return Promise.resolve({rows:rows(0),totalCount:100});}};
  const h=remoteHarness();await h.update(args(source));await h.update(args(source,{restorePage:0,search:'new',viewportQueryKey:key(undefined,'new')}));assert.equal(calls[0].signal.aborted,true);release({rows:rows(15),totalCount:2000});await h.settle();assert.equal(h.result.firstPage,0);assert.equal(h.result.rows[0].id,'1');h.stop();
});
test('GR03 viewport persistence bypasses metadata/projection/preference writes and preserves selected IDs',()=>{
  const adapter=read(grid+'byId/BsGridIdAdapter.tsx');const branch=adapter.slice(adapter.indexOf('if (meta?.viewportOnly)'),adapter.indexOf('const previousSignature'));
  assert.match(branch,/\.\.\.previous, viewport: next.viewport/);assert.match(branch,/props\.onStateChange/);assert.doesNotMatch(branch,/savePreferences|setProjectionIds|setRetryKey/);
  const base=read(grid+'core/BsBaseDataGrid.tsx');assert.match(base,/viewportOnly: true, columnLayoutCommit: false/);assert.match(base,/data-grid-row-id=\{keyOf\(row\)\}/);
});
test('GR03 real transport keeps existing RTK page cache and no-cache diagnostic path',()=>{
  const normal=read('src/framework/gridById/AppGridByIdProvider.tsx');assert.match(normal,/getNumericGridPage\.initiate/);assert.match(normal,/subscribe:false,forceRefetch:request\.refreshToken!==undefined&&request\.refreshToken>0/);
  const logs=read('src/modules/applicationLogs/data/applicationLogGrid.provider.tsx');assert.match(logs,/Diagnostic rows bypass the shared RTK cache/);assert.doesNotMatch(logs,/getNumericGridPage/);
  assert.match(read('src/framework/state/switchAppDataContext.ts'),/replaceGridViews\(\{\}\)/);
});
test('GR03 saved owner and list search views are scoped in existing in-memory grid view store',()=>{
  assert.match(read('src/framework/gridById/useRetainedGridView.ts'),/owner-grid.*page\.scopeKey, gridId, Object\.entries\(contextIds\)/);
  const scope=read('src/framework/pageFramework/grid/usePageGridState.ts');assert.match(scope,/list-search-viewport.*pageGridKey/);assert.match(scope,/viewport: ordinary.viewport/);
  assert.match(read('src/framework/search/custom/useCustomSearch.ts'),/selectedRowIds: \[\], viewport: undefined/);
});
