const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { execFileSync } = require('node:child_process');
const root = resolve(__dirname, '..');
const out = mkdtempSync(join(tmpdir(), 'option-v6-'));
after(() => rmSync(out, { recursive: true, force: true }));
const files = ['dropdownOptions/contracts','dropdownOptions/dropdownOptionMutationEvents','dropdownOptions/DropdownOptionsCache','dropdownOptions/schemaBinding','actions/OptionActionSession','choices/data/appChoiceRepository','choices/data/groupRefresh'].map(p => join(root, 'src/framework/dropdowns', p + '.ts'));
execFileSync('tsc', ['--strict','--noUnusedLocals','--noUnusedParameters','--target','es2022','--module','commonjs','--lib','es2022,dom','--outDir',out,...files], { stdio:'inherit' });
const load = p => require(join(out,'framework/dropdowns',p+'.js'));
const { DropdownOptionsCache } = load('dropdownOptions/DropdownOptionsCache');
const { queryKey, requireCompleteList, optionLookupItem } = load('dropdownOptions/contracts');
const { readOptionBinding } = load('dropdownOptions/schemaBinding');
const { OptionActionRegistry, OptionActionSession } = load('actions/OptionActionSession');
const { commonOptionsForGroup } = load('choices/data/appChoiceRepository');
const { readChoiceGroup, replaceChoiceGroup } = load('choices/data/groupRefresh');
const ok = q => ({requestKey:q.requestKey,sourceKey:q.sourceKey,status:'ok',items:[{id:1,value:q.sourceKey==='PhoneOwner'?'1':1,displayText:q.sourceKey,cells:q.filters}],hasMore:false});
const list = sourceKey => ({sourceKey,mode:'list'});
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture() { const calls=[]; const cache=new DropdownOptionsCache(async queries => { calls.push(queries); return {sources:queries.map(ok)}; }); cache.setScope('user1:rev1:en'); return {cache,calls}; }
test('cache: batch and dedup, warm read, targeted source invalidation', async () => {
  const {cache,calls}=fixture();
  const [a,b,c] = await Promise.all([cache.get(list('Department')),cache.get(list('Department')),cache.get(list('Country'))]);
  assert.equal(a,b); assert.equal(c.sourceKey,'Country'); assert.equal(calls.length,1); assert.equal(calls[0].length,2);
  await cache.get(list('Department')); assert.equal(calls.length,1);
  let dept=0, country=0; cache.subscribe('Department',()=>dept++);cache.subscribe('Country',()=>country++);
  cache.invalidate('Department'); await Promise.all([cache.get(list('Department')),cache.get(list('Country'))]);
  assert.deepEqual([dept,country,calls.length,calls[1].length],[1,0,2,1]);
});
test('cache: 4000-row bound splits eager batches',async()=>{
  const {cache,calls}=fixture(); await Promise.all(Array.from({length:17},(_,i)=>cache.get({sourceKey:'State',mode:'list',filters:{countryId:i+1}})));
  assert.deepEqual(calls.map(c=>c.length),[8,8,1]);
});
test('cache: typed context and normalization',()=>{
  const a={sourceKey:'State',mode:'list',filters:{countryId:1,x:null}}, b={...a,filters:{x:null,countryId:1}};
  assert.equal(queryKey(a),queryKey(b));assert.notEqual(queryKey(a),queryKey({...a,filters:{countryId:'1',x:null}}));
  assert.notEqual(queryKey({sourceKey:'PhoneOwner',mode:'resolve',selectedValues:['1']}),queryKey({sourceKey:'PhoneOwner',mode:'resolve',selectedValues:[1]}));
});
test('cache: stale response after invalidate cannot overwrite fresh',async()=>{
  const pending=[];const cache=new DropdownOptionsCache((queries,signal)=>new Promise(resolve=>pending.push({queries,signal,resolve})));cache.setScope('a');
  const old=cache.get(list('Department')); const rejected=assert.rejects(old,{name:'AbortError'}); await tick();cache.invalidate('Department');await rejected;
  const next=cache.get(list('Department'));await tick();pending[1].resolve({sources:pending[1].queries.map(ok)});const result=await next;
  pending[0].resolve({sources:pending[0].queries.map(q=>({...ok(q),items:[]}))});await tick();assert.equal(await cache.get(list('Department')),result);assert.equal(pending[0].signal.aborted,true);
});
test('cache: scope switch aborts and clears old data; individual cancellation does not cancel another caller',async()=>{
  const pending=[];const cache=new DropdownOptionsCache((queries,signal)=>new Promise(resolve=>pending.push({queries,signal,resolve})));cache.setScope('a');
  const ctrl=new AbortController();const a=cache.get(list('Department'),ctrl.signal);const rejected=assert.rejects(a,{name:'AbortError'});const b=cache.get(list('Department'));await tick();ctrl.abort();await rejected;
  assert.equal(pending[0].signal.aborted,false);pending[0].resolve({sources:pending[0].queries.map(ok)});await b;
  cache.setScope('b');const c=cache.get(list('Department'));const denied=assert.rejects(c,{name:'AbortError'});await tick();cache.setScope('');await denied;assert.equal(pending[1].signal.aborted,true);
});
test('cache: denied and transport failure not cached as empty success',async()=>{
  let calls=0;const cache=new DropdownOptionsCache(async queries=>{calls++;if(calls===1)throw Error('offline');return {sources:queries.map(q=>calls===2?{requestKey:q.requestKey,sourceKey:q.sourceKey,status:'error',code:'SOURCE_UNAVAILABLE',retryable:false}:ok(q))};});cache.setScope('a');
  await assert.rejects(cache.get(list('Role')),/offline/);await assert.rejects(cache.get(list('Role')),/SOURCE_UNAVAILABLE/);assert.equal((await cache.get(list('Role'))).items.length,1);assert.equal(calls,3);
});
test('cache: malformed correlation rejected and short search not sent',async()=>{
  let calls=0;const cache=new DropdownOptionsCache(async queries=>{calls++;return {sources:[{...ok(queries[0]),requestKey:'wrong'}]};});cache.setScope('a');
  await assert.rejects(cache.get({sourceKey:'Department',mode:'search',searchText:'x'}),/2/);assert.equal(calls,0);await assert.rejects(cache.get(list('Department')),/correlation/);
});
test('schema: independent source and presentation, cascade, static, AppChoices exclusion',()=>{
  const field={ColumnName:'departmentId',SourceKey:'Department',ControlType:'DRP'};
  assert.equal(readOptionBinding(field,{}).loading,'eager');assert.equal(readOptionBinding({...field,ControlType:'CMB'},{}).search,'server');
  const child={ColumnName:'stateId',ControlType:'LKP',SourceKey:'StateByCountry',OptionDependsOn:{countryId:'countryId'},ActionKey:'StateSearch'};
  assert.equal(readOptionBinding(child,{}).ready,false);assert.deepEqual(readOptionBinding(child,{countryId:91}).filters,{countryId:91});
  assert.throws(()=>readOptionBinding({...field,ChoiceGroupId:1},{}),/Conflicting/);assert.throws(()=>readOptionBinding({ColumnName:'x',ControlType:'LKP',ChoiceGroupId:1},{}),/DRP/);
  assert.equal(readOptionBinding({ColumnName:'x',Options:[11]},{}).kind,'static');
  assert.throws(()=>requireCompleteList({hasMore:true,items:[]}),/bound/);assert.deepEqual(optionLookupItem({id:1,value:'01',displayText:'One'}),{id:'01',recordId:1,text:'One',disabled:undefined,cells:{}});
});
test('action: registry, one session, busy and stale caller, typed selection',()=>{
  const registry=new OptionActionRegistry();registry.register('dept',{kind:'lookup',component:'component',accepts:c=>c.parent===1});
  let current=true, selected=[];const origin={callerId:'a',fieldName:'dept',contextRevision:'1',currentValue:5,context:{parent:1},trigger:null,isCurrent:()=>current,onSelected:i=>selected.push(i)};
  const session=new OptionActionSession(registry,()=>{});assert.throws(()=>session.open('unknown','lookup',origin));assert.throws(()=>session.open('dept','manage',origin));
  const first=session.open('dept','lookup',origin);assert.equal(session.open('dept','lookup',origin),null);session.setBusy(first,true);assert.equal(session.complete(first,{status:'cancelled'}),false);session.setBusy(first,false);
  assert.equal(session.complete(first,{status:'selected',item:{id:2,value:2,displayText:'x',disabled:true}}),false);assert.equal(session.complete(first,{status:'cancelled'}),true);assert.equal(selected.length,0);
  const second=session.open('dept','lookup',origin);assert.equal(session.complete(first,{status:'selected',item:{id:1,value:1,displayText:'old'}}),false);current=false;session.cancelStale();assert.equal(session.complete(second,{status:'selected',item:{id:3,value:3,displayText:'stale'}}),false);
  current=true;const third=session.open('dept','lookup',origin);const item={id:3,value:'code',displayText:'new'};assert.equal(session.complete(third,{status:'selected',item}),true);assert.deepEqual(selected,[item]);
});
test('AppChoices: existing choice identity, id/name/code and inactive retained label',()=>{
  const choices=[{id:'1',groupId:1,code:'A',name:'Alpha',isActive:false},{id:'2',groupId:1,code:'B',name:'Beta',isActive:true},{id:'3',groupId:2,code:'C',name:'Other',isActive:true}];
  assert.deepEqual(commonOptionsForGroup(choices,1,1,'id',c=>'localized '+c.name).map(x=>[x.id,x.value,x.displayText,x.disabled]),[[1,1,'localized Alpha',true],[2,2,'localized Beta',false]]);
  assert.deepEqual(commonOptionsForGroup(choices,1,'Alpha','name').map(x=>x.value),['Alpha','Beta']);assert.deepEqual(commonOptionsForGroup(choices,1,'A','code').map(x=>x.value),['A','B']);
});
test('AppChoices: group pagination, empty group replacement and failure',async()=>{
  const ctrl=new AbortController();const pages=[];const rows=await readChoiceGroup(1,async (g,p)=>{pages.push([g,p]);return {rows:[{groupId:g,id:p}],hasMore:p<2};},ctrl.signal);
  assert.equal(rows.length,3);assert.deepEqual(pages,[[1,0],[1,1],[1,2]]);assert.deepEqual(replaceChoiceGroup([...rows,{groupId:2,id:5}],1,[]),[{groupId:2,id:5}]);
  assert.throws(()=>replaceChoiceGroup(rows,1,[{groupId:2,id:9}]),/Unexpected/);await assert.rejects(readChoiceGroup(1,async()=>({rows:[],hasMore:true}),ctrl.signal),/advance/);
});

test('resume: all existing option aliases normalize and cascading ids are positive numeric INTs',()=>{
  for(const [ControlType,expected] of [['DDL','local'],['ELK','server'],['CLK','server'],['GCB','server'],['TZP','server']]) assert.equal(readOptionBinding({ColumnName:'x',SourceKey:'Department',ControlType},{}).search,expected);
  assert.equal(readOptionBinding({ColumnName:'x',ChoiceGroupId:1,ControlType:'CHS'},{}).kind,'choice');
  const f={ColumnName:'x',ControlType:'CLK',SourceKey:'StateByCountry',OptionDependsOn:{countryId:'countryId'}};
  for(const v of ['1',0,-1,1.2,2147483648,true,null]) assert.equal(readOptionBinding(f,{countryId:v}).ready,false);
  assert.equal(readOptionBinding(f,{countryId:1}).ready,true);
});
test('resume: committed mutation invalidates only dependent source families',()=>{
  const {affectedOptionSources}=load('dropdownOptions/dropdownOptionMutationEvents');
  assert.deepEqual(affectedOptionSources('/departments/1','PATCH'),['Department']);
  assert.deepEqual(affectedOptionSources('/countries/1','DELETE'),['Country','State','City']);
  assert.deepEqual(affectedOptionSources('/employees','POST'),['EmployeeManager','PhoneOwner']);
  assert.deepEqual(affectedOptionSources('/departments','GET'),[]);
  assert.deepEqual(affectedOptionSources('/dropdown-options/query','POST'),[]);
});
test('resume: mandatory overlay blocks new opens and invalidates existing action',()=>{
  const registry=new OptionActionRegistry();registry.register('dept',{kind:'lookup',component:'x',accepts:()=>true});
  let selected=0;const origin={callerId:'x',fieldName:'dept',contextRevision:'1',currentValue:null,context:{},trigger:null,isCurrent:()=>true,onSelected:()=>selected++};
  const session=new OptionActionSession(registry,()=>{});const id=session.open('dept','lookup',origin);session.setBlocked(true);
  assert.equal(session.complete(id,{status:'selected',item:{id:1,value:1,displayText:'x'}}),false);
  assert.equal(session.open('dept','lookup',origin),null);session.setBlocked(false);assert.ok(session.open('dept','lookup',origin));assert.equal(selected,0);
});

test('correction: validate modes and source scalar storage without changing generic item identity',()=>{
  const {sourceStoredValue}=load('dropdownOptions/contracts');
  assert.equal(sourceStoredValue('PhoneOwner','42'),'42');assert.equal(sourceStoredValue('Department','42'),42);
  assert.equal(sourceStoredValue('Department','bad'),null);assert.equal(sourceStoredValue('Department',2147483648),null);
  assert.throws(()=>readOptionBinding({ColumnName:'x',SourceKey:'Department',ControlType:'DRP',OptionSearchMode:'server'},{}),/Unsupported/);
  assert.equal(readOptionBinding({ColumnName:'x',SourceKey:'Department',ControlType:'DRP',OptionLoadingMode:'lazy',OptionSearchMode:'server'},{}).search,'server');
  assert.throws(()=>readOptionBinding({ColumnName:'x',SourceKey:'Department',ControlType:'LKP',OptionLoadingMode:'eager'},{}),/Unsupported/);
  assert.equal(readOptionBinding({ColumnName:'x',SourceKey:'Department',ControlType:'LKP',OptionLoadingMode:'eager',OptionSearchMode:'local'},{}).search,'local');
});
test('correction: manage callback must match registered group and reports committed changes without selection',()=>{
  const registry=new OptionActionRegistry();registry.register('manage',{kind:'manage',component:'x',accepts:()=>true});
  let count=0;const origin={callerId:'x',fieldName:1,contextRevision:'1',currentValue:'old',context:{groupId:1},trigger:null,isCurrent:()=>true,onSelected:()=>count++};
  const session=new OptionActionSession(registry,()=>{});let id=session.open('manage','manage',origin);
  assert.equal(session.complete(id,{status:'cancelled'}),false);assert.equal(session.complete(id,{status:'closed',groupId:99,dataChanged:true}),false);
  assert.equal(session.complete(id,{status:'cancelled',groupId:1,dataChanged:true}),true);assert.equal(count,0);
  id=session.open('manage','manage',origin);assert.equal(session.complete(id,{status:'selected',groupId:1,dataChanged:false,item:{id:12,value:'code',displayText:'Localized'}}),true);assert.equal(count,1);
});
test('correction: equivalent group reads join, commit supersedes generation and reads once more',async()=>{
  const {joinChoiceGroupRead}=load('choices/data/groupRefresh');const reads=new Map();const pending=[];const applied=[];
  const run=(signal,current)=>new Promise(resolve=>pending.push({signal,current,finish(v){if(current())applied.push(v);resolve();}}));
  const a=joinChoiceGroupRead(reads,1,false,run),b=joinChoiceGroupRead(reads,1,false,run);assert.equal(a,b);await tick();assert.equal(pending.length,1);
  const commit=joinChoiceGroupRead(reads,1,true,run);assert.equal(commit,a);pending[0].finish('old');await tick();assert.equal(pending.length,2);assert.deepEqual(applied,[]);
  pending[1].finish('new');await a;assert.deepEqual(applied,['new']);assert.equal(reads.size,0);
});
test('correction: group failure can be retried, and aborted session cannot publish',async()=>{
  const {joinChoiceGroupRead}=load('choices/data/groupRefresh');const reads=new Map();await assert.rejects(joinChoiceGroupRead(reads,1,false,async()=>{throw Error('offline')}),/offline/);assert.equal(reads.size,0);
  let finish;let applied=false;const next=joinChoiceGroupRead(reads,1,false,async(signal,current)=>{await new Promise(resolve=>finish=resolve);applied=current();});await tick();reads.get(1).controller.abort();finish();await next;assert.equal(applied,false);assert.equal(reads.size,0);
});
test('correction: three independent eager list requests share one logical batch',async()=>{
  const {cache,calls}=fixture();await Promise.all(['Department','Currency','TimeZone'].map(source=>cache.get(list(source))));assert.equal(calls.length,1);assert.equal(calls[0].length,3);
});

test('correction: active form eager collection omits hidden, server and missing parents',()=>{
  const {eagerOptionQueries}=load('dropdownOptions/schemaBinding');
  const field=(ColumnName,SourceKey,extra={})=>({ColumnName,SourceKey,ControlType:'DRP',...extra});
  const fields=[field('a','Department'),field('b','Country'),field('c','Currency'),field('d','Skill',{IsHidden:true}),field('e','Role',{ControlType:'LKP'}),field('f','StateByCountry',{OptionDependsOn:{countryId:'parent'}})];
  assert.deepEqual(eagerOptionQueries(fields,{}).map(q=>q.sourceKey),['Department','Country','Currency']);
});

test('choice snapshot: committed move survives an older full read without duplicate identity',()=>{
  const {mergeChoiceSnapshot}=load('choices/data/groupRefresh');
  const old=[{id:'1',groupId:11},{id:'2',groupId:12},{id:'3',groupId:13}];
  const current=[{id:'1',groupId:12},{id:'2',groupId:12},{id:'3',groupId:13}];
  assert.deepEqual(mergeChoiceSnapshot(old,current,new Map(),new Map([[11,1],[12,1]])).map(r=>`${r.id}:${r.groupId}`).sort(),['1:12','2:12','3:13']);
  assert.deepEqual(replaceChoiceGroup(old,12,[{id:'1',groupId:12}]).map(r=>`${r.id}:${r.groupId}`).sort(),['1:12','3:13']);
  assert.deepEqual(mergeChoiceSnapshot(old,current,new Map([[12,1]]),new Map([[12,1]])),old);
});
test('choice refresh: independent groups, commit bursts, failure and retry',async()=>{
  const {joinChoiceGroupRead}=load('choices/data/groupRefresh'); const reads=new Map();const waits=[];
  const run=(signal,current)=>new Promise(resolve=>waits.push({signal,current,resolve}));
  const a=joinChoiceGroupRead(reads,11,false,run),b=joinChoiceGroupRead(reads,12,false,run);await tick();assert.equal(waits.length,2);
  assert.equal(joinChoiceGroupRead(reads,11,true,run),a);assert.equal(joinChoiceGroupRead(reads,11,true,run),a);assert.equal(waits[0].current(),false);assert.equal(waits[1].current(),true);
  waits[0].resolve();waits[1].resolve();await b;await tick();assert.equal(waits.length,3);waits[2].resolve();await a;assert.equal(reads.size,0);
  await assert.rejects(joinChoiceGroupRead(reads,11,false,async()=>{throw Error('failed')}),/failed/);assert.equal(reads.size,0);
  await joinChoiceGroupRead(reads,11,true,async()=>{});assert.equal(reads.size,0);
});
test('invalidation: only successful write route candidates, not read-only POST or unrelated user writes',()=>{
 const {affectedOptionSources}=load('dropdownOptions/dropdownOptionMutationEvents');
 assert.deepEqual(affectedOptionSources('/api/countries/4','PATCH'),['Country','State','City']);
 assert.deepEqual(affectedOptionSources('/api/employees/delete','POST'),['EmployeeManager','PhoneOwner']);
 assert.deepEqual(affectedOptionSources('/api/users/4/roles/remove','POST'),['Role']);
 for(const path of ['/api/employees/query','/api/employees/export','/api/dropdown-options/query','/api/grids/query','/api/users/4/password','/api/dropdown-options/query'])assert.deepEqual(affectedOptionSources(path,'POST'),[],path);
});
test('source scalar and parent policy: canonical INT, string owner and required typed context',()=>{
 const {sourceStoredValue}=load('dropdownOptions/contracts');
 assert.equal(sourceStoredValue('PhoneOwner',42),'42');assert.equal(sourceStoredValue('Department','42'),42);
 for(const v of ['01','1e3',' 1',0,-1,2147483648,NaN,true])assert.equal(sourceStoredValue('Department',v),null);
 assert.throws(()=>readOptionBinding({ColumnName:'stateId',ControlType:'LKP',SourceKey:'StateByCountry'},{}),/Invalid option parent binding/);
 assert.throws(()=>readOptionBinding({ColumnName:'departmentId',ControlType:'DRP',SourceKey:'Department',OptionDependsOn:{countryId:'countryId'}},{}),/Invalid option parent binding/);
});

test('cache: abandoned queued source never reaches transport', async () => {
  const {cache,calls}=fixture(); const ctrl=new AbortController();
  const result=assert.rejects(cache.get(list('Department'),ctrl.signal),{name:'AbortError'});
  ctrl.abort(); await result; await tick(); assert.equal(calls.length,0);
  await cache.get(list('Department')); assert.equal(calls.length,1);
});
test('cache: last in-flight consumer aborts transport, retry creates a new flight', async () => {
  const pending=[]; const cache=new DropdownOptionsCache((queries,signal)=>new Promise(resolve=>pending.push({queries,signal,resolve})));cache.setScope('a');
  const ctrl=new AbortController(); const result=assert.rejects(cache.get(list('Department'),ctrl.signal),{name:'AbortError'});
  await tick(); ctrl.abort(); await result; assert.equal(pending[0].signal.aborted,true);
  const next=cache.get(list('Department')); await tick(); assert.equal(pending.length,2);
  pending[1].resolve({sources:pending[1].queries.map(ok)}); await next;
  pending[0].resolve({sources:pending[0].queries.map(ok)}); await tick();
});
test('cache: cancelling one source of a mixed flight leaves other sources intact', async () => {
  const pending=[];const cache=new DropdownOptionsCache((queries,signal)=>new Promise(resolve=>pending.push({queries,signal,resolve})));cache.setScope('a');
  const ctrl=new AbortController();const discarded=assert.rejects(cache.get(list('Department'),ctrl.signal),{name:'AbortError'});
  const retained=cache.get(list('Country'));await tick();ctrl.abort();await discarded;assert.equal(pending[0].signal.aborted,false);
  pending[0].resolve({sources:pending[0].queries.map(ok)});await retained;assert.equal(pending.length,1);
  const next=cache.get(list('Department'));await tick();assert.equal(pending.length,2);pending[1].resolve({sources:pending[1].queries.map(ok)});await next;
});
test('schema: reject invalid modes arriving from runtime JSON',()=>{
  const field={ColumnName:'departmentId',SourceKey:'Department',ControlType:'CMB'};
  assert.throws(()=>readOptionBinding({...field,OptionLoadingMode:'invalid'},{}),/Unsupported/);
  assert.throws(()=>readOptionBinding({...field,OptionSearchMode:'invalid'},{}),/Unsupported/);
  assert.throws(()=>readOptionBinding({ColumnName:'x',ChoiceGroupId:1,ControlType:'CMB',ChoiceValueMode:'invalid'},{}),/Invalid choice/);
});


test('wire: reject malformed rows, wrong scalar type, duplicate IDs and out-of-context resolve without discarding sibling success', async()=>{
  let mode='invalid'; const cache=new DropdownOptionsCache(async queries=>({sources:queries.map(q=>{
    const result=ok(q); if(q.sourceKey==='Country')return result;
    if(mode==='invalid')return {...result,items:[{id:1,value:'1',displayText:'bad'}]};
    if(mode==='duplicate')return {...result,items:[...result.items,...result.items]};
    if(mode==='resolve')return result;
    return {...result,hasMore:'false'};
  })}));cache.setScope('account');
  const bad=cache.get(list('Department')), good=cache.get(list('Country'));
  await assert.rejects(bad,/envelope/); assert.equal((await good).items[0].value,1);
  mode='duplicate';await assert.rejects(cache.get(list('Department')),/envelope/);
  mode='resolve';await assert.rejects(cache.get({sourceKey:'Department',mode:'resolve',selectedValues:[2]}),/envelope/);
  mode='flag';await assert.rejects(cache.get(list('Department')),/envelope/);
});
test('choice: canonical mapping used for regular rows and preserves inactive numeric current value',()=>{
  const {optionsForGroup,commonOptionsForGroup}=load('choices/data/appChoiceRepository');
  const rows=[{id:'8',groupId:1,name:'Old',code:'O',isActive:false},{id:'9',groupId:1,name:'New',code:'N',isActive:true}];
  assert.deepEqual(optionsForGroup(rows,1,'8','id'),[{value:'8',label:'Old',disabled:true},{value:'9',label:'New',disabled:false}]);
  assert.deepEqual(commonOptionsForGroup(rows,1,'8','id').map(x=>x.value),[8,9]);
  assert.deepEqual(optionsForGroup(rows,1,'','name').map(x=>x.value),['New']);
});
test('choice: reject duplicate page identities without replacing a good snapshot',()=>{
  const row={id:'1',groupId:1};
  assert.throws(()=>replaceChoiceGroup([row],1,[row,row]),/Duplicate/);
  assert.throws(()=>load('choices/data/groupRefresh').mergeChoiceSnapshot([row,row],[],new Map(),new Map()),/Duplicate/);
});
test('action: invalid result does not close or mutate the current caller',()=>{
  const registry=new OptionActionRegistry();registry.register('lookup',{kind:'lookup',component:'p',accepts:()=>true});
  const selected=[];const session=new OptionActionSession(registry,()=>{});
  const id=session.open('lookup','lookup',{callerId:'a',fieldName:'f',contextRevision:'x',context:{},currentValue:null,trigger:null,isCurrent:()=>true,onSelected:i=>selected.push(i)});
  assert.equal(session.complete(id,{status:'closed'}),false);assert.equal(session.complete(id,{status:'selected',item:{id:1,value:{},displayText:'x'}}),false);
  assert.equal(session.complete(id,{status:'unknown'}),false);assert.equal(session.complete(id,{status:'selected',item:{id:1,value:'code',displayText:'good'}}),true);assert.equal(selected.length,1);
});

test('source context: wrong or missing parent cells fail closed; sibling source survives', async () => {
  let cell = 8;
  const cache = new DropdownOptionsCache(async queries => ({sources: queries.map(q => q.sourceKey === 'StateByCountry' ? {...ok(q),items:[{id:1,value:1,displayText:'State',cells: cell === null ? {} : {countryId:cell}}]} : ok(q))}));
  cache.setScope('account');
  const q={sourceKey:'StateByCountry',mode:'resolve',filters:{countryId:7},selectedValues:[1]};
  const bad=cache.get(q), good=cache.get(list('Department'));
  await assert.rejects(bad,/envelope/); assert.equal((await good).items[0].value,1);
  cell=null; await assert.rejects(cache.get(q),/envelope/);
  cell=7; assert.equal((await cache.get(q)).items[0].cells.countryId,7);
});
test('action: caller-specific identity validation keeps popup open before selection',()=>{
  const registry=new OptionActionRegistry();registry.register('dept',{kind:'lookup',component:'p',accepts:()=>true});
  const selected=[];const session=new OptionActionSession(registry,()=>{});
  const id=session.open('dept','lookup',{callerId:'a',fieldName:'f',contextRevision:'x',context:{},currentValue:null,trigger:null,isCurrent:()=>true,acceptSelection:i=>typeof i.id==='number'&&i.id===i.value,onSelected:i=>selected.push(i)});
  assert.equal(session.complete(id,{status:'selected',item:{id:2,value:3,displayText:'wrong'}}),false);
  assert.equal(session.complete(id,{status:'selected',item:{id:2,value:2,displayText:'right'}}),true);
  assert.deepEqual(selected.map(i=>i.value),[2]);
});
test('source policy: all 12 sources retain exact identity types and nullable parent metadata',()=>{
  const {OPTION_SOURCES,isSourceOptionItem,sourceParentPolicy}=load('dropdownOptions/contracts');
  for(const source of OPTION_SOURCES){
    const parent=sourceParentPolicy(source),filters=parent?{[parent.key]:11}:{};
    const value=source==='PhoneOwner'?'7':7;
    const row={id:7,value,displayText:'label',cells:filters};
    assert.equal(isSourceOptionItem(row,{sourceKey:source,mode:'search',searchText:'ab',filters}),true,source);
    assert.equal(isSourceOptionItem({...row,id:8},{sourceKey:source,mode:'list',filters}),false,source);
    assert.equal(isSourceOptionItem({...row,disabled:true},{sourceKey:source,mode:'list',filters}),false,source);
    assert.equal(isSourceOptionItem({...row,disabled:true},{sourceKey:source,mode:'resolve',filters,selectedValues:[value]}),true,source);
  }
});

test('inactive choice labels remain visible in lists without exposing inactive selections',()=>{
 const {choiceLabelsForGroup,optionsForGroup}=load('choices/data/appChoiceRepository');
 const rows=[{id:'1',groupId:1,code:'OLD',name:'Old',isActive:false},{id:'2',groupId:1,code:'NEW',name:'New',isActive:true},{id:'3',groupId:2,code:'OTHER',name:'Other',isActive:true}];
 assert.deepEqual([...choiceLabelsForGroup(rows,1,'id',c=>'Localized '+c.name)],[['1','Localized Old'],['2','Localized New']]);
 assert.deepEqual(optionsForGroup(rows,1,'','id').map(x=>x.value),['2']);
});

test('final closure: explicit independent entity ManageActionKey; choices and lookup retain existing action identity', () => {
  const schema = { ColumnName: 'countryId', ControlType: 'DRP', SourceKey: 'Country' };
  assert.equal(readOptionBinding(schema, {}).manageActionKey, undefined);
  assert.equal(readOptionBinding({...schema, ManageActionKey:'manage.country'}, {}).manageActionKey, 'manage.country');
  assert.throws(() => readOptionBinding({...schema, ControlType:'LKP', ManageActionKey:'manage.country'}, {}), /ManageActionKey/);
  assert.throws(() => readOptionBinding({ColumnName:'x', ControlType:'DRP', ChoiceGroupId:1, ManageActionKey:'manage.country'}, {}), /ManageActionKey/);
  assert.equal(readOptionBinding({ColumnName:'x', ControlType:'DRP', ChoiceGroupId:1, ActionKey:'manage.appChoices'}, {}).actionKey,'manage.appChoices');
});
test('final closure: generic entity management and choice group cancellation preserve independent contracts', () => {
  const registry = new OptionActionRegistry();
  registry.register('manage.state', {kind:'manage',manageDomain:'entity',component:'state',accepts:c=>c.sourceKey==='StateByCountry' && c.countryId===3});
  registry.register('manage.appChoices', {kind:'manage',component:'choice',accepts:c=>c.groupId===1});
  let state; const selected=[];
  const origin={callerId:'x',fieldName:'stateId',contextRevision:'1',currentValue:2,context:{sourceKey:'StateByCountry',countryId:3},trigger:null,isCurrent:()=>true,acceptSelection:i=>i.cells?.countryId===3,onSelected:i=>selected.push(i)};
  const session=new OptionActionSession(registry,v=>state=v);
  let id=session.open('manage.state','manage',origin);
  assert.equal(session.complete(id,{status:'closed',dataChanged:false,groupId:1}),false);
  session.setBusy(id,true);assert.equal(session.cancel(id),false);session.markDataChanged(id);assert.equal(state.dataChanged,true);session.setBusy(id,false);
  assert.equal(session.cancel(id),true);assert.equal(selected.length,0);
  id=session.open('manage.state','manage',origin);
  assert.equal(session.complete(id,{status:'selected',dataChanged:false,item:{id:4,value:4,displayText:'State',cells:{countryId:7}}}),false);
  const result={status:'selected',dataChanged:false,item:{id:4,value:4,displayText:'State',cells:{countryId:3}}};
  assert.equal(session.complete(id,result),true);assert.equal(session.complete(id,result),false);assert.equal(selected.length,1);
  id=session.open('manage.appChoices','manage',{...origin,context:{groupId:1}});
  assert.equal(session.cancel(id),true);assert.equal(selected.length,1);
});
