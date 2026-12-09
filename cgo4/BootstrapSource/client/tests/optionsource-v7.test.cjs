const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { execFileSync } = require('node:child_process');
const root = resolve(__dirname, '../packages/my-bs-controls/src');
const out = mkdtempSync(join(tmpdir(), 'option-v7-'));
after(() => rmSync(out, { recursive: true, force: true }));
execFileSync('tsc', ['--strict','--noUnusedLocals','--noUnusedParameters','--target','es2022','--module','commonjs','--rootDir',root,'--outDir',out, ...['forms/schemaSelection.ts','forms/normalizeSchemaFormField.ts','components/controls/shared/BsControlType.ts'].map(f=>join(root,f))], {stdio:'inherit'});
const { resolveSchemaStaticOptions, resolveSelectionPlaceholder } = require(join(out,'forms/schemaSelection.js'));
const { normalizeSchemaFormField: norm } = require(join(out,'forms/normalizeSchemaFormField.js'));
const { canonicalSelectionAlias: alias, getBsControlTypeDefinition: def } = require(join(out,'components/controls/shared/BsControlType.js'));
const field = (overrides={})=>({ColumnName:'test',ColumnHeader:'Test',ControlType:'CMB',...overrides});
const t = (key, fallback)=>({Web:'वेब',SelectPlaceholder:'चुनें…',Pick:'चुनें'}[key]??fallback);
const defaults={selectionPlaceholder:'Select…',selectionPlaceholderKey:'SelectPlaceholder'};
test('V7 typed and legacy static options retain keys, order, disabled and localization',()=>{
 const options=['raw',{Value:'web',LabelKey:'Web',Label:'Web'},{Value:0,Disabled:true},{Value:'',Label:''}];
 assert.deepEqual(resolveSchemaStaticOptions(options,t),[{value:'raw',label:'raw'},{value:'web',label:'वेब',disabled:undefined},{value:'0',label:'0',disabled:true},{value:'',label:'',disabled:undefined}]);
 assert.equal(resolveSchemaStaticOptions(options,(_k,f)=>f)[1].label,'Web');
 assert.equal(norm(field({Options:options})).Options,options);
});
test('V7 placeholder precedence and empty override',()=>{
 assert.equal(resolveSelectionPlaceholder('',{PlaceholderKey:'Pick'},defaults,t),'');
 assert.equal(resolveSelectionPlaceholder('Explicit',{PlaceholderKey:'Pick'},defaults,t),'Explicit');
 assert.equal(resolveSelectionPlaceholder(undefined,{PlaceholderKey:'Pick',Placeholder:'Pick'},defaults,t),'चुनें');
 assert.equal(resolveSelectionPlaceholder(undefined,{PlaceholderKey:'Missing',Placeholder:'Fallback'},defaults,t),'Fallback');
 assert.equal(resolveSelectionPlaceholder(undefined,{Placeholder:''},defaults,t),'');
 assert.equal(resolveSelectionPlaceholder(undefined,{},defaults,t),'चुनें…');
 assert.equal(resolveSelectionPlaceholder(undefined,{}, {selectionPlaceholder:'Custom',selectionPlaceholderKey:''},t),'Custom');
});
test('V7 canonical aliases preserve families and special legacy search policy',()=>{
 for(const [old,current] of [['DDL','DRP'],['CHS','CMB'],['GCB','CMB'],['ELK','LKP'],['CLK','LKP'],['MSL','MCB']]) {
  assert.equal(alias(old),current);
  assert.equal(def(old).componentType,def(current).componentType);
 }
 assert.equal(def('MSL').dropdownSearch,false);assert.equal(def('MCB').dropdownSearch,true);
 assert.equal(alias('TZP'),'TZP');assert.equal(def('TZP').componentType,'Combobox');
});
test('V7 source exclusivity, action independence and invalid control configurations',()=>{
 for(const config of [{Options:[],SourceKey:'Department'},{Options:[],ChoiceGroupId:1},{SourceKey:'Department',ChoiceGroupId:1}]) assert.throws(()=>norm(field(config)),/Conflicting option sources/);
 assert.equal(norm(field({ControlType:'LKP',ActionKey:'lookup.custom'})).ActionKey,'lookup.custom');
 assert.equal(norm(field({ChoiceGroupId:1,ChoiceValueMode:'id',ActionKey:'manage.appChoices'})).ChoiceGroupId,1);
 assert.throws(()=>norm(field({ControlType:'LKP',ChoiceGroupId:1})),/AppChoices requires/);
 assert.throws(()=>norm(field({ControlType:'TXT',SourceKey:'Department'})),/Entity options require/);
});
test('V7 physical and virtual identities; reject bad and duplicate options',()=>{
 assert.equal(norm(field({TableId:8370,ColumnId:83730,PhysicalColumnName:'GenderChoiceId'})).ColumnId,83730);
 assert.equal(norm(field({IsVirtual:true})).IsVirtual,true);
 for(const bad of [{ColumnId:1},{TableId:0,ColumnId:1},{TableId:1,ColumnId:-1},{TableId:1,ColumnId:2,IsVirtual:true}])assert.throws(()=>norm(field(bad)),/metadata identity/);
 for(const options of [['x',{Value:'x'}],[{Value:0},{Value:'0'}],[{Value:Infinity}],[{Value:null}]])assert.throws(()=>norm(field({Options:options})),/static option/);
});
