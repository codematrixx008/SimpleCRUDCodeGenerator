const assert = require('node:assert/strict');
const {readOptionBinding}=require('./schemaBinding.js');
const inv=require(require('node:path').resolve(process.argv[2]));
const cols=inv.referenceSeedRows.AppColumns;
const props=new Map(inv.referenceSeedRows.AppColumnProperties.map(p=>[p.ColumnId,p]));
const selected=cols.filter(c=>c.SourceKey||c.ChoiceGroupId);
const clean=(x)=>Object.fromEntries(Object.entries(x).filter(([_,v])=>v!==null&&v!==undefined));
function schema(c){const p=props.get(c.ColumnId)||{};return clean({...c,ColumnName:c.FieldName,OptionLoadingMode:p.OptionLoadingMode,OptionSearchMode:p.OptionSearchMode,OptionDependsOn:p.OptionDependsOnJson?JSON.parse(p.OptionDependsOnJson):undefined,OptionColumns:p.OptionColumnsJson?JSON.parse(p.OptionColumnsJson):undefined,...(p.ControlSettingsJson?JSON.parse(p.ControlSettingsJson):{})});}
for(const c of selected){const s=schema(c);const b=readOptionBinding(s,{countryId:7,stateId:8});assert.equal(b.kind,c.ChoiceGroupId?'choice':'entity');if(c.ChoiceGroupId){assert.equal(b.group,c.ChoiceGroupId);assert.equal(b.mode,'id');}else{assert.equal(b.sourceKey,c.SourceKey);assert.equal(b.ready,true);}if(c.ActionKey)assert.equal(b.actionKey,c.ActionKey);console.log(`PASS actual AR02 readOptionBinding: ${c.ColumnId} ${c.FieldName} ${b.kind}`);}
for(const c of selected.filter(c=>props.get(c.ColumnId)?.OptionDependsOnJson)){const s=schema(c);const b=readOptionBinding(s,{});assert.equal(b.ready,false);assert.equal(s.ResetOnFilterChange,false);const [key]=Object.keys(s.OptionDependsOn);assert.equal(readOptionBinding(s,{[s.OptionDependsOn[key]]:17}).filters[key],17);assert.throws(()=>readOptionBinding({...s,OptionDependsOn:{unknown:'other'}},{}));console.log(`PASS actual cascade missing parent, ready parent and wrong filter: ${c.ColumnId}`);}
const s=schema(selected.find(x=>x.SourceKey==='Department'));
assert.throws(()=>readOptionBinding({...s,OptionLoadingMode:'eager',OptionSearchMode:'server'},{}));assert.throws(()=>readOptionBinding({...s,ChoiceGroupId:2},{}));assert.throws(()=>readOptionBinding({...s,SourceKey:'UnregisteredProbe'},{}));
console.log('PASS actual framework invalid combination/conflicting binding/unregistered source rejection');
console.log(`Actual TS framework execution; ${selected.length} seed fields. Metadata projected by test, not native C# generated output.`);
