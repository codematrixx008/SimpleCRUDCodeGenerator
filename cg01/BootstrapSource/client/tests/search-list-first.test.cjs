// Filename retained for historical runner compatibility; Phase 4 supersedes all-counts-list.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadLocalTypeScript } = require('../packages/my-bs-controls/tests/helpers/local-typescript-loader.cjs');
const dir = path.resolve(__dirname, '../src/framework/search/topNav/services');
const nav = { workspace: 'app', parentId: 1000, childId: 1001, listSearchText: 'unique', contextIds: {} };
const scope = 'authorized-scope';
const detail = { kind: 'details', requiresRecord: true, id: 1002 };
function setup(module = { loadRecords: async () => ({}), children: [detail] }, targets = true) {
  const key = current => JSON.stringify([current.workspace, current.parentId, current.childId]);
  const load = loadLocalTypeScript({ './resolveSearchTargets': {
    topSearchTargetKey: key, topSearchTargets: current => targets ? [{ key: key(current), module }] : [],
  } });
  const s = { ...load(path.join(dir, 'searchIntent.ts')), ...load(path.join(dir, 'handleSearchResult.ts')) };
  s.armSearchIntent(nav, 'unique', scope);
  const intentKey = s.searchIntentKey(nav, scope);
  const tag = s.peekSearchIntent(intentKey, 'unique').tag;
  const opened = [];
  const accept = (overrides = {}, current = nav, currentScope = scope) => s.handleSearchResult(current,
    { request: { page: 0, queryTag: tag }, rows: [{ employeeId: 7 }], totalCount: 1, rowId: '7', ...overrides },
    id => opened.push(id), currentScope);
  return { s, tag, intentKey, accept, opened };
}
for (const count of [0, 1, 4]) test(`explicit search: ${count} matches navigate only for exactly one`, () => {
  const t = setup();
  t.accept({ totalCount: count, rows: Array.from({ length: count }, (_, i) => ({ employeeId: i + 1 })) });
  assert.deepEqual(t.opened, count === 1 ? ['7'] : []);
  assert.equal(t.s.peekSearchIntent(t.intentKey, 'unique'), null);
  assert.equal(t.s.getSearchIntentEpoch(t.intentKey, 'unique'), t.tag);
  t.accept(); assert.equal(t.opened.length, count === 1 ? 1 : 0);
});
for (const [name, bad] of Object.entries({ 'page size one but many total': {totalCount: 4}, 'missing total': {totalCount: undefined}, 'fractional total': {totalCount: 1.5}, 'negative total': {totalCount: -1}, 'wrong row count': {rows: []}, 'blank row ID': {rowId: ' '}, 'missing row ID': {rowId: undefined}, 'non-string row ID': {rowId: 7} })) {
  test(`accepted malformed/nonunique response consumes once: ${name}`, () => {
    const t = setup(); t.accept(bad); t.accept(); assert.deepEqual(t.opened, []);
    assert.equal(t.s.peekSearchIntent(t.intentKey, 'unique'), null);
  });
}
for (const [name, module] of Object.entries({ 'missing loader': {children:[detail]}, 'disabled parent': {loadRecords:()=>{},disabled:true,children:[detail]}, 'no detail': {loadRecords:()=>{},children:[]}, 'ambiguous detail': {loadRecords:()=>{},children:[detail,{...detail,id:1003}]}, 'hidden detail': {loadRecords:()=>{},children:[{...detail,access:{view:false}}]}, 'disabled detail': {loadRecords:()=>{},children:[{...detail,disabled:true}]}, 'denied detail': {loadRecords:()=>{},children:[{...detail,access:{enabled:false}}]} })) {
  test(`no auto-open: ${name}`, () => { const t = setup(module); t.accept(); assert.deepEqual(t.opened, []); });
}
test('missing registry target remains List',()=>{ const t=setup(undefined,false); t.accept(); assert.deepEqual(t.opened,[]); });
test('stale page, tag, scope, term and context cannot consume current intent', () => {
  const t=setup();
  t.accept({request:{page:1,queryTag:t.tag}});
  t.accept({request:{page:0,queryTag:'stale'}});
  t.accept({},nav,'other-account');
  t.accept({}, {...nav,listSearchText:'other'});
  t.accept({}, {...nav,contextIds:{employee:'99'}});
  t.accept({}, {...nav,workspace:'other'});
  assert.deepEqual(t.opened,[]);
  assert.equal(t.s.peekSearchIntent(t.intentKey,'unique').tag,t.tag);
  t.accept(); assert.deepEqual(t.opened,['7']);
});
test('new same-term submit supersedes old result; departure prevents later retry',()=>{
  const t=setup(); t.s.armSearchIntent(nav,'unique',scope); t.accept();
  const newTag=t.s.peekSearchIntent(t.intentKey,'unique').tag;
  assert.notEqual(t.tag,newTag); assert.deepEqual(t.opened,[]);
  t.s.cancelSearchIntentOnDeparture({...nav,childId:1002},scope);
  t.accept({request:{page:0,queryTag:newTag}}); assert.deepEqual(t.opened,[]);
});
test('same user re-authentication produces a different search execution scope',()=>{
  const t=setup(); const context={source:'server',baseUrl:'/api',scopeKey:'db'};
  assert.notEqual(t.s.searchExecutionScope(context,7,1), t.s.searchExecutionScope(context,7,2));
});
